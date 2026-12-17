/**
 * The single path from the server to the AI engine (ADR-0003).
 *
 * Tool modules never build engine URLs or headers themselves: they call `engine.get`,
 * `engine.post` or `engine.stream` with a path, a body and the user on whose behalf the call is
 * made. This module adds the service secret, the signed user context, the request id, a timeout
 * per call class, retries on idempotent calls, and a circuit breaker so an engine outage turns
 * into a fast `503 ENGINE_UNAVAILABLE` instead of a pile of hung requests.
 */

import type { Config } from '../config/index.js';
import { AppError } from '../errors/index.js';
import { currentRequestId, logger } from '../logger/index.js';
import { CircuitBreaker } from './breaker.js';
import { parseSse } from './sse.js';
import type {
  CallClass,
  EngineGatewayState,
  EngineRequestOptions,
  EngineResponse,
  EngineUserContext,
  SseEvent,
} from './types.js';
import { userContextHeaders } from './userContext.js';

export * from './types.js';
export { CircuitBreaker } from './breaker.js';
export { formatSse, parseSse, relaySse, writeSseHeaders } from './sse.js';
export {
  encodeUserContext,
  signUserContext,
  USER_CONTEXT_HEADER,
  USER_SIGNATURE_HEADER,
  userContextHeaders,
  verifyUserContextSignature,
} from './userContext.js';

export const SERVICE_SECRET_HEADER = 'x-service-secret';
export const REQUEST_ID_HEADER = 'x-request-id';

export type EngineGatewayOptions = {
  baseUrl: string;
  serviceSecret: string;
  timeouts?: Partial<Record<CallClass, number>>;
  /** Retries for idempotent calls on transient failures (network, 502/503/504). */
  retries?: number;
  retryDelayMs?: number;
  breaker?: { threshold: number; cooldownMs: number };
  fetchImpl?: typeof fetch;
};

const DEFAULT_TIMEOUTS: Record<CallClass, number> = {
  read: 10_000,
  generate: 120_000,
  // Per idle gap between events; the engine sends progress well within this.
  stream: 60_000,
};

const TRANSIENT_STATUS = new Set([502, 503, 504]);

/** Engine error envelope: `{ error: { code, message, request_id, details } }`. */
type EngineErrorBody = {
  error?: { code?: string; message?: string; request_id?: string; details?: unknown };
};

export class EngineGateway {
  private readonly timeouts: Record<CallClass, number>;
  private readonly retries: number;
  private readonly retryDelayMs: number;
  private readonly breaker: CircuitBreaker;
  private readonly fetchImpl: typeof fetch;
  readonly baseUrl: string;
  private readonly serviceSecret: string;

  constructor(options: EngineGatewayOptions) {
    this.baseUrl = options.baseUrl.replace(/\/+$/, '');
    this.serviceSecret = options.serviceSecret;
    this.timeouts = { ...DEFAULT_TIMEOUTS, ...options.timeouts };
    this.retries = options.retries ?? 2;
    this.retryDelayMs = options.retryDelayMs ?? 250;
    this.breaker = new CircuitBreaker(options.breaker ?? { threshold: 5, cooldownMs: 30_000 });
    this.fetchImpl = options.fetchImpl ?? fetch;
  }

  state(): EngineGatewayState {
    return {
      configured: true,
      breaker: this.breaker.state,
      consecutiveFailures: this.breaker.consecutiveFailures,
    };
  }

  get<T = unknown>(path: string, options: EngineRequestOptions = {}): Promise<T> {
    return this.request<T>('GET', path, options).then((r) => r.body);
  }

  post<T = unknown>(path: string, options: EngineRequestOptions = {}): Promise<T> {
    return this.request<T>('POST', path, { callClass: 'generate', ...options }).then((r) => r.body);
  }

  /**
   * A GET whose body is passed through untouched (a PDF, an image): the caller streams
   * `response.body` to its own client. Engine error envelopes still become `AppError`s and the
   * circuit sees the outcome; there are no retries, a file download is not idempotent enough.
   */
  async fetchRaw(path: string, options: EngineRequestOptions = {}): Promise<Response> {
    if (!this.breaker.allow()) {
      throw unavailable('The AI engine is temporarily unavailable', { breaker: 'open' });
    }
    let response: Response;
    try {
      response = await this.send('GET', path, { callClass: 'generate', ...options, headers: { Accept: '*/*', ...options.headers } });
    } catch (err) {
      this.breaker.failure();
      throw err;
    }
    if (response.status >= 400) {
      const failure = await errorFromResponse(response, path);
      if (failure.transient) this.breaker.failure();
      else this.breaker.success();
      throw failure.error;
    }
    this.breaker.success();
    return response;
  }

  /**
   * One request with the class timeout, retries when idempotent, and breaker accounting.
   * Engine error envelopes become `AppError`s carrying the engine's code and status; transport
   * failures and timeouts become `ENGINE_UNAVAILABLE` / `ENGINE_TIMEOUT`.
   */
  async request<T = unknown>(
    method: string,
    path: string,
    options: EngineRequestOptions = {},
  ): Promise<EngineResponse<T>> {
    const idempotent = options.idempotent ?? method === 'GET';
    const attempts = idempotent ? this.retries + 1 : 1;
    let lastError: AppError | undefined;

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      if (!this.breaker.allow()) {
        throw unavailable('The AI engine is temporarily unavailable', { breaker: 'open' });
      }
      let response: Response;
      try {
        response = await this.send(method, path, options);
      } catch (err) {
        // Timeouts and transport failures: the engine did not answer at all.
        this.breaker.failure();
        if (err instanceof AppError && attempt < attempts && !options.signal?.aborted) {
          lastError = err;
          await sleep(this.retryDelayMs * attempt);
          continue;
        }
        throw err;
      }
      const failure = response.status >= 400 ? await errorFromResponse(response, path) : null;
      if (failure?.transient) {
        this.breaker.failure();
        lastError = failure.error;
        if (attempt < attempts) {
          await sleep(this.retryDelayMs * attempt);
          continue;
        }
        throw failure.error;
      }
      // The engine answered (even with a 4xx or its own 503 envelope): the circuit is healthy.
      this.breaker.success();
      if (failure) throw failure.error;
      const body = (response.status === 204 ? undefined : await response.json()) as T;
      return { status: response.status, body, headers: response.headers };
    }
    throw lastError ?? unavailable('The AI engine did not answer');
  }

  /**
   * Opens an SSE stream and yields its events. Retries never apply: once events flow they
   * cannot be replayed. The idle timeout aborts a stream that stops sending events.
   */
  async *stream(
    path: string,
    options: EngineRequestOptions = {},
  ): AsyncGenerator<SseEvent> {
    if (!this.breaker.allow()) {
      throw unavailable('The AI engine is temporarily unavailable', { breaker: 'open' });
    }
    const idleMs = options.timeoutMs ?? this.timeouts.stream;
    const controller = new AbortController();
    const onOuterAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onOuterAbort, { once: true });

    let idleTimer = setTimeout(() => controller.abort(new Error('idle')), idleMs);
    const touch = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => controller.abort(new Error('idle')), idleMs);
    };

    let response: Response;
    try {
      response = await this.send(options.body === undefined ? 'GET' : 'POST', path, {
        ...options,
        callClass: 'stream',
        signal: controller.signal,
        headers: { Accept: 'text/event-stream', ...options.headers },
        rawTimeout: false,
      });
    } catch (err) {
      clearTimeout(idleTimer);
      options.signal?.removeEventListener('abort', onOuterAbort);
      if (options.signal?.aborted) return;
      this.breaker.failure();
      if (err instanceof AppError) throw err;
      if (controller.signal.aborted) {
        throw new AppError('ENGINE_TIMEOUT', 504, 'The AI engine did not start streaming in time', {
          path,
          timeoutMs: idleMs,
        });
      }
      throw unavailable('Could not reach the AI engine', { path, reason: describe(err) });
    }
    if (response.status >= 400 || !response.body) {
      clearTimeout(idleTimer);
      options.signal?.removeEventListener('abort', onOuterAbort);
      const failure = await errorFromResponse(response, path);
      if (failure.transient) this.breaker.failure();
      else this.breaker.success();
      throw failure.error;
    }
    this.breaker.success();

    try {
      for await (const event of parseSse(response.body, controller.signal)) {
        touch();
        yield event;
      }
    } catch (err) {
      if (controller.signal.aborted && !options.signal?.aborted) {
        throw new AppError('ENGINE_TIMEOUT', 504, 'The AI engine stopped streaming', { path });
      }
      if (options.signal?.aborted) return;
      throw unavailable('The AI engine stream failed', { path, reason: describe(err) });
    } finally {
      clearTimeout(idleTimer);
      options.signal?.removeEventListener('abort', onOuterAbort);
    }
  }

  private async send(
    method: string,
    path: string,
    options: EngineRequestOptions & { rawTimeout?: boolean },
  ): Promise<Response> {
    const url = new URL(this.baseUrl + (path.startsWith('/') ? path : `/${path}`));
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
    }
    const headers: Record<string, string> = {
      [SERVICE_SECRET_HEADER]: this.serviceSecret,
      Accept: 'application/json',
      ...options.headers,
    };
    const requestId = currentRequestId();
    if (requestId) headers[REQUEST_ID_HEADER] = requestId;
    if (options.user) Object.assign(headers, userContextHeaders(options.user, this.serviceSecret));
    let body: string | undefined;
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
      body = JSON.stringify(options.body);
    }

    const callClass = options.callClass ?? (method === 'GET' ? 'read' : 'generate');
    const timeoutMs = options.timeoutMs ?? this.timeouts[callClass];
    const signals: AbortSignal[] = [];
    if (options.signal) signals.push(options.signal);
    if (options.rawTimeout !== false) signals.push(AbortSignal.timeout(timeoutMs));
    const signal = signals.length === 1 ? signals[0] : signals.length > 1 ? AbortSignal.any(signals) : undefined;

    const started = Date.now();
    try {
      const response = await this.fetchImpl(url, { method, headers, body, signal });
      logger.debug(
        { method, path, status: response.status, ms: Date.now() - started },
        'engine request',
      );
      return response;
    } catch (err) {
      const timedOut = isTimeout(err);
      logger.warn(
        { method, path, ms: Date.now() - started, reason: describe(err), timedOut },
        'engine request failed',
      );
      if (timedOut) {
        throw new AppError('ENGINE_TIMEOUT', 504, 'The AI engine did not answer in time', {
          path,
          timeoutMs,
        });
      }
      if (options.signal?.aborted) throw err;
      throw unavailable('Could not reach the AI engine', { path, reason: describe(err) });
    }
  }
}

export function createEngineGateway(config: Config): EngineGateway | null {
  const { baseUrl, serviceSecret } = config.engine;
  if (!baseUrl || !serviceSecret) return null;
  return new EngineGateway({
    baseUrl,
    serviceSecret,
    timeouts: config.engine.timeouts,
    breaker: config.engine.breaker,
  });
}

/** The gateway from the module context, or a clear 503 when the engine is not configured. */
export function requireEngine(engine: EngineGateway | null | undefined): EngineGateway {
  if (!engine) {
    throw new AppError('ENGINE_NOT_CONFIGURED', 503, 'The AI engine is not configured on this server');
  }
  return engine;
}

type Failure = { error: AppError; transient: boolean };

/**
 * An error response → the error to raise and whether it counts against the circuit.
 *
 * An engine envelope (`{ error: { code } }`) means the engine is up and answering — its code and
 * status pass through unchanged (a 503 `SYNC_PENDING` is the engine's decision, not an outage)
 * and nothing is retried. A bare 502/503/504 with no envelope comes from a proxy or a crashed
 * process: that is transient.
 */
async function errorFromResponse(response: Response, path: string): Promise<Failure> {
  let parsed: EngineErrorBody | undefined;
  try {
    parsed = (await response.json()) as EngineErrorBody;
  } catch {
    parsed = undefined;
  }
  const engineError = parsed?.error;
  if (engineError?.code) {
    const details: Record<string, unknown> = { path };
    if (engineError.details !== undefined) details.engine = engineError.details;
    if (engineError.request_id) details.engineRequestId = engineError.request_id;
    const status = response.status >= 500 && !TRANSIENT_STATUS.has(response.status) ? 502 : response.status;
    return {
      error: new AppError(engineError.code, status, engineError.message ?? 'Engine error', details),
      transient: false,
    };
  }
  if (TRANSIENT_STATUS.has(response.status)) {
    return {
      error: unavailable('The AI engine is temporarily unavailable', { path, status: response.status }),
      transient: true,
    };
  }
  return {
    error: new AppError(
      'ENGINE_ERROR',
      response.status >= 500 ? 502 : response.status,
      'The AI engine returned an error',
      { path, status: response.status },
    ),
    transient: response.status >= 500,
  };
}

function unavailable(message: string, details?: Record<string, unknown>): AppError {
  return new AppError('ENGINE_UNAVAILABLE', 503, message, details);
}

function isTimeout(err: unknown): boolean {
  return err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError' && /timeout/i.test(err.message));
}

function describe(err: unknown): string {
  if (err instanceof Error) {
    const cause = (err as Error & { cause?: unknown }).cause;
    const causeText = cause instanceof Error ? `: ${cause.message}` : '';
    return `${err.name}${err.message ? ` ${err.message}` : ''}${causeText}`;
  }
  return String(err);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type { EngineUserContext };
