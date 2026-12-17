import { Router } from 'express';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AppError } from '../errors/index.js';
import type { NextFunction, Request, Response } from '../http.js';
import type { ServerModule } from '../../modules/index.js';
import { testApp } from '../../test/app.js';
import { FakeEngine } from '../../test/fakeEngine.js';
import { CircuitBreaker } from './breaker.js';
import {
  EngineGateway,
  relaySse,
  type SseEvent,
} from './index.js';
import { parseSse } from './sse.js';
import { encodeUserContext, signUserContext, verifyUserContextSignature } from './userContext.js';

const SECRET = 'test-engine-secret-0123456789';
const USER = { userId: 'u1', role: 'teacher' as const, schoolId: 'default', plan: 'full-access' };

let engine: FakeEngine;

beforeAll(async () => {
  engine = new FakeEngine();
  await engine.start();
});
afterAll(async () => {
  await engine.stop();
});
beforeEach(() => {
  engine.requests.length = 0;
});

function gateway(overrides: Partial<ConstructorParameters<typeof EngineGateway>[0]> = {}) {
  return new EngineGateway({
    baseUrl: engine.baseUrl,
    serviceSecret: SECRET,
    retryDelayMs: 5,
    breaker: { threshold: 3, cooldownMs: 200 },
    timeouts: { read: 500, generate: 500, stream: 500 },
    ...overrides,
  });
}

// --- headers & responses ---------------------------------------------------------------------

describe('EngineGateway.request', () => {
  it('sends the service secret, request id and the signed user context, returns JSON', async () => {
    engine.on('GET', '/curriculum/keystages', () => ({ json: [{ code: 'KS3' }] }));
    const body = await gateway().get<Array<{ code: string }>>('/curriculum/keystages', {
      user: USER,
      query: { keyStage: 'KS3', empty: '', skipped: undefined },
    });
    expect(body).toEqual([{ code: 'KS3' }]);

    const sent = engine.requests[0];
    expect(sent.headers['x-service-secret']).toBe(SECRET);
    expect(sent.query.get('keyStage')).toBe('KS3');
    expect(sent.query.has('empty')).toBe(false);
    const encoded = sent.headers['x-user-context'] as string;
    expect(JSON.parse(Buffer.from(encoded, 'base64').toString('utf8'))).toEqual({
      user_id: 'u1',
      role: 'teacher',
      school_id: 'default',
      plan: 'full-access',
    });
    expect(verifyUserContextSignature(encoded, sent.headers['x-user-signature'] as string, SECRET)).toBe(true);
    expect(verifyUserContextSignature(encoded, 'ab'.repeat(32), SECRET)).toBe(false);
  });

  it('posts JSON bodies with the generate timeout class and no retries', async () => {
    engine.sequence('POST', '/tools/x/run', [{ status: 503, text: 'gateway down' }, { json: { ok: true } }]);
    await expect(gateway().post('/tools/x/run', { body: { topicId: 431 } })).rejects.toMatchObject({
      code: 'ENGINE_UNAVAILABLE',
      status: 503,
    });
    expect(engine.requests).toHaveLength(1);
    expect(engine.requests[0].body).toEqual({ topicId: 431 });
    expect(engine.requests[0].headers['content-type']).toBe('application/json');
  });

  it('passes engine error envelopes through with their code and status', async () => {
    engine.on('GET', '/curriculum/topics/9', () => ({
      engineError: { code: 'NOT_FOUND', message: 'Topic 9 is not in the curriculum mirror', status: 404 },
    }));
    const err = await gateway().get('/curriculum/topics/9').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AppError);
    expect(err).toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
      message: 'Topic 9 is not in the curriculum mirror',
      details: { path: '/curriculum/topics/9', engineRequestId: 'fake-req' },
    });
  });

  it("treats the engine's own 503 envelope as an answer: no retry, breaker stays closed", async () => {
    engine.on('GET', '/curriculum/keystages', () => ({
      engineError: { code: 'SYNC_PENDING', message: 'mirror empty', status: 503 },
    }));
    const gw = gateway();
    for (let i = 0; i < 4; i += 1) {
      await expect(gw.get('/curriculum/keystages')).rejects.toMatchObject({ code: 'SYNC_PENDING', status: 503 });
    }
    expect(engine.requests).toHaveLength(4);
    expect(gw.state()).toMatchObject({ breaker: 'closed', consecutiveFailures: 0 });
  });

  it('retries idempotent GETs on bare 5xx and network failures, then succeeds', async () => {
    engine.sequence('GET', '/flaky', [{ status: 502, text: 'bad gateway' }, { destroy: true }, { json: { ok: 1 } }]);
    const body = await gateway().get('/flaky');
    expect(body).toEqual({ ok: 1 });
    expect(engine.requests).toHaveLength(3);
  });

  it('gives up after the configured retries with ENGINE_UNAVAILABLE', async () => {
    engine.on('GET', '/down', () => ({ status: 503, text: 'nope' }));
    await expect(gateway({ retries: 1 }).get('/down')).rejects.toMatchObject({
      code: 'ENGINE_UNAVAILABLE',
      status: 503,
      details: { path: '/down', status: 503 },
    });
    expect(engine.requests).toHaveLength(2);
  });

  it('times out with ENGINE_TIMEOUT (504) and never hangs', async () => {
    engine.on('GET', '/slow', () => ({ hang: true }));
    const started = Date.now();
    await expect(gateway({ retries: 0, timeouts: { read: 100 } }).get('/slow')).rejects.toMatchObject({
      code: 'ENGINE_TIMEOUT',
      status: 504,
      details: { path: '/slow', timeoutMs: 100 },
    });
    expect(Date.now() - started).toBeLessThan(2_000);
  });

  it('reports unreachable engines as ENGINE_UNAVAILABLE', async () => {
    const gw = new EngineGateway({ baseUrl: 'http://127.0.0.1:1', serviceSecret: SECRET, retries: 0 });
    await expect(gw.get('/x')).rejects.toMatchObject({ code: 'ENGINE_UNAVAILABLE', status: 503 });
  });
});

// --- circuit breaker ------------------------------------------------------------------------------

describe('circuit breaker', () => {
  it('opens after consecutive failures, fails fast, then recovers through a trial call', async () => {
    engine.sequence('GET', '/breaker', [
      { status: 503, text: 'x' },
      { status: 503, text: 'x' },
      { status: 503, text: 'x' },
    ], () => ({ json: { back: true } }));
    const gw = gateway({ retries: 0 });

    for (let i = 0; i < 3; i += 1) await expect(gw.get('/breaker')).rejects.toMatchObject({ code: 'ENGINE_UNAVAILABLE' });
    expect(gw.state()).toMatchObject({ breaker: 'open', consecutiveFailures: 3 });

    // Open: no request reaches the engine.
    await expect(gw.get('/breaker')).rejects.toMatchObject({ code: 'ENGINE_UNAVAILABLE', details: { breaker: 'open' } });
    expect(engine.requests).toHaveLength(3);

    await new Promise((resolve) => setTimeout(resolve, 220));
    expect(gw.state().breaker).toBe('half-open');
    expect(await gw.get('/breaker')).toEqual({ back: true });
    expect(gw.state()).toMatchObject({ breaker: 'closed', consecutiveFailures: 0 });
  });

  it('admits one trial at a time when half-open and re-opens on a failed trial', () => {
    let now = 0;
    const breaker = new CircuitBreaker({ threshold: 2, cooldownMs: 100, now: () => now });
    breaker.failure();
    breaker.failure();
    expect(breaker.state).toBe('open');
    expect(breaker.allow()).toBe(false);
    now = 150;
    expect(breaker.state).toBe('half-open');
    expect(breaker.allow()).toBe(true);
    expect(breaker.allow()).toBe(false); // trial in flight
    breaker.failure();
    expect(breaker.state).toBe('open'); // cooldown restarted at t=150
    now = 260;
    expect(breaker.allow()).toBe(true);
    breaker.success();
    expect(breaker.state).toBe('closed');
  });
});

// --- SSE -----------------------------------------------------------------------------------------

async function collect(events: AsyncIterable<SseEvent>): Promise<SseEvent[]> {
  const out: SseEvent[] = [];
  for await (const event of events) out.push(event);
  return out;
}

describe('SSE parsing and streaming', () => {
  it('parses events, multi-line data, ids and comments per the spec', async () => {
    const text =
      ': hello\n' +
      'event: progress\ndata: {"stage":"context"}\nid: 1\n\n' +
      'data: line one\ndata: line two\n\n' +
      'event: done\r\ndata: {}\r\n\r\n' +
      'data: trailing without blank line';
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        // Split at awkward places to prove the parser reassembles across chunks.
        for (const piece of [text.slice(0, 17), text.slice(17, 60), text.slice(60)]) {
          controller.enqueue(new TextEncoder().encode(piece));
        }
        controller.close();
      },
    });
    expect(await collect(parseSse(stream))).toEqual([
      { event: 'progress', data: '{"stage":"context"}', id: '1' },
      { event: 'message', data: 'line one\nline two', id: '1' },
      { event: 'done', data: '{}', id: '1' },
      { event: 'message', data: 'trailing without blank line', id: '1' },
    ]);
  });

  it('streams engine events as they arrive with the user context attached', async () => {
    engine.on('POST', '/tools/x/generate', () => ({
      sse: [
        { event: 'progress', data: { percent: 10 } },
        { event: 'progress', data: { percent: 60 }, delayMs: 20 },
        { event: 'done', data: { jobId: 'j1' } },
      ],
    }));
    const events = await collect(gateway().stream('/tools/x/generate', { body: { topicId: 431 }, user: USER }));
    expect(events.map((e) => e.event)).toEqual(['progress', 'progress', 'done']);
    expect(JSON.parse(events[2].data)).toEqual({ jobId: 'j1' });
    expect(engine.requests[0].headers.accept).toBe('text/event-stream');
    expect(engine.requests[0].headers['x-user-context']).toBeTypeOf('string');
  });

  it('turns an engine error before the stream opens into an AppError', async () => {
    engine.on('POST', '/tools/x/generate', () => ({
      engineError: { code: 'LLM_BUDGET_EXCEEDED', message: 'too long', status: 400 },
    }));
    await expect(collect(gateway().stream('/tools/x/generate', { body: {} }))).rejects.toMatchObject({
      code: 'LLM_BUDGET_EXCEEDED',
      status: 400,
    });
  });

  it('aborts a stream that goes idle with ENGINE_TIMEOUT', async () => {
    engine.on('POST', '/tools/x/generate', () => ({
      sse: [{ event: 'progress', data: { percent: 1 } }],
      keepOpen: true,
    }));
    const received: string[] = [];
    await expect(
      (async () => {
        for await (const event of gateway({ timeouts: { stream: 100 } }).stream('/tools/x/generate', { body: {} })) {
          received.push(event.event);
        }
      })(),
    ).rejects.toMatchObject({ code: 'ENGINE_TIMEOUT', status: 504 });
    expect(received).toEqual(['progress']);
  });
});

// --- relay through Express ----------------------------------------------------------------------

describe('relaySse', () => {
  const relayModule = (gw: EngineGateway, seen: SseEvent[]): ServerModule => ({
    key: 'relay-probe',
    mount(app) {
      const router = Router();
      router.get('/relay', (req: Request, res: Response, next: NextFunction) => {
        relaySse(req, res, gw.stream('/tools/x/generate', { body: { topicId: 1 } }), {
          heartbeatMs: 30,
          onEvent: (event) => {
            seen.push(event);
          },
        }).catch(next);
      });
      app.use('/api', router);
    },
  });

  it('relays events and heartbeats to the client with SSE headers', async () => {
    engine.on('POST', '/tools/x/generate', () => ({
      sse: [
        { event: 'progress', data: { percent: 10 }, id: '1' },
        { event: 'progress', data: { percent: 90 }, delayMs: 80 },
        { event: 'done', data: { ok: true } },
      ],
    }));
    const seen: SseEvent[] = [];
    const { app } = testApp({}, [relayModule(gateway(), seen)]);
    const res = await request(app).get('/api/relay');
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(res.headers['x-accel-buffering']).toBe('no');
    expect(res.text).toContain('id: 1\nevent: progress\ndata: {"percent":10}\n\n');
    expect(res.text).toContain('event: done\ndata: {"ok":true}\n\n');
    expect(res.text).toContain(': ping\n\n');
    expect(seen.map((e) => e.event)).toEqual(['progress', 'progress', 'done']);
  });

  it('answers the standard error body when the engine refuses before streaming', async () => {
    engine.on('POST', '/tools/x/generate', () => ({
      engineError: { code: 'HUB_NOT_CONFIGURED', message: 'no hub', status: 503 },
    }));
    const { app } = testApp({}, [relayModule(gateway(), [])]);
    const res = await request(app).get('/api/relay');
    expect(res.status).toBe(503);
    expect(res.body).toMatchObject({ code: 'HUB_NOT_CONFIGURED', message: 'no hub' });
  });
});

// --- helpers --------------------------------------------------------------------------------------

describe('user context encoding', () => {
  it('encodes snake_case JSON in base64 and signs it with the shared secret', () => {
    const encoded = encodeUserContext({ userId: 'u', role: 'student', schoolId: 's', weakAreas: ['fractions'] });
    expect(JSON.parse(Buffer.from(encoded, 'base64').toString())).toEqual({
      user_id: 'u',
      role: 'student',
      school_id: 's',
      weak_areas: ['fractions'],
    });
    expect(signUserContext(encoded, SECRET)).toMatch(/^[0-9a-f]{64}$/);
    expect(signUserContext(encoded, SECRET)).not.toBe(signUserContext(encoded, 'other-secret'));
  });
});
