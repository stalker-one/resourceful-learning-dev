import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import { format } from 'node:util';
import type { NextFunction, Request, Response } from 'express';
import pino, { type Logger } from 'pino';

type RequestContext = { requestId: string };

const context = new AsyncLocalStorage<RequestContext>();

/** The request id of the current async context, if any. */
export function currentRequestId(): string | undefined {
  return context.getStore()?.requestId;
}

const REDACT_PATHS = [
  'req.headers.cookie',
  'req.headers.authorization',
  'res.headers["set-cookie"]',
  'password',
  '*.password',
  'body.password',
  'token',
  '*.token',
  'secret',
  '*.secret',
];

function prettyTransport(): pino.LoggerOptions['transport'] {
  // Human-readable lines for local development; JSON everywhere else (Docker, CI, production).
  if (process.env.NODE_ENV !== 'development' || !process.stdout.isTTY) return undefined;
  return { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname,service' } };
}

export function createLogger(level: string): Logger {
  return pino({
    level,
    transport: prettyTransport(),
    redact: { paths: REDACT_PATHS, censor: '[redacted]' },
    // Every line carries the request id of the async context it was written in.
    mixin: () => {
      const requestId = currentRequestId();
      return requestId ? { requestId } : {};
    },
    base: { service: 'server' },
  });
}

/** Process-wide logger; `configureLogger` sets the level once config is loaded. */
export let logger: Logger = createLogger(process.env.LOG_LEVEL || (process.env.NODE_ENV === 'test' ? 'silent' : 'info'));

export function configureLogger(level: string): Logger {
  logger = createLogger(level);
  return logger;
}

declare module 'express-serve-static-core' {
  interface Request {
    requestId: string;
    log: Logger;
  }
}

/** Assigns a request id (honouring an inbound `x-request-id`), exposes `req.log`, and logs each completed request. */
export function requestLogger(req: Request, res: Response, next: NextFunction): void {
  const inbound = req.header('x-request-id');
  const requestId = inbound && inbound.length <= 128 ? inbound : randomUUID();
  req.requestId = requestId;
  res.setHeader('x-request-id', requestId);
  // The mixin stamps the id from the async context; the 'finish' event fires outside it, so pass it explicitly there.
  req.log = logger;
  const startedAt = process.hrtime.bigint();
  res.on('finish', () => {
    const durationMs = Number(process.hrtime.bigint() - startedAt) / 1e6;
    const line = { requestId, method: req.method, url: req.originalUrl, status: res.statusCode, durationMs: Math.round(durationMs * 10) / 10 };
    if (res.statusCode >= 500) logger.error(line, 'request failed');
    else if (res.statusCode >= 400) logger.warn(line, 'request rejected');
    else logger.info(line, 'request');
  });
  context.run({ requestId }, () => next());
}

/**
 * `console`-shaped logger for the legacy JavaScript routes: keeps their varargs call sites
 * (`log.error('Failed:', err)`) while every line goes through pino with the request id.
 */
function formatArgs(args: unknown[]): { msg: string; err?: unknown } {
  const err = args.find((arg) => arg instanceof Error);
  const parts = args.filter((arg) => !(arg instanceof Error));
  const msg = parts.length > 0 ? format(...(parts as [unknown, ...unknown[]])) : err instanceof Error ? err.message : '';
  return err ? { msg, err } : { msg };
}

export const log = {
  log: (...args: unknown[]) => { const { msg, err } = formatArgs(args); logger.info(err ? { err } : {}, msg); },
  info: (...args: unknown[]) => { const { msg, err } = formatArgs(args); logger.info(err ? { err } : {}, msg); },
  warn: (...args: unknown[]) => { const { msg, err } = formatArgs(args); logger.warn(err ? { err } : {}, msg); },
  error: (...args: unknown[]) => { const { msg, err } = formatArgs(args); logger.error(err ? { err } : {}, msg); },
  debug: (...args: unknown[]) => { const { msg, err } = formatArgs(args); logger.debug(err ? { err } : {}, msg); },
};
