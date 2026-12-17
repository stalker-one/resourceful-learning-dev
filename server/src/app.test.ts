import { Router } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { z } from 'zod';
import { AppError } from './core/errors/index.js';
import { validate } from './core/validation/index.js';
import type { ServerModule } from './modules/index.js';
import { testApp } from './test/app.js';

/** A throwaway module exercising the validation and error contracts. */
const probeModule: ServerModule = {
  key: 'probe',
  mount(app) {
    const router = Router();
    router.post('/probe', validate({ body: z.object({ name: z.string().min(2), age: z.coerce.number().int().optional() }) }), (req, res) => {
      res.json({ ok: true, body: req.body });
    });
    router.get('/probe/app-error', () => {
      throw AppError.badRequest('PROBE_REJECTED', 'Probe rejected', { reason: 'test' });
    });
    router.get('/probe/boom', () => {
      throw new Error('kaboom');
    });
    router.get('/probe/request-id', (req, res) => {
      res.json({ requestId: req.requestId });
    });
    app.use('/api', router);
  },
};

describe('app contracts', () => {
  const { app } = testApp({}, [probeModule]);

  it('answers unknown /api paths with the standard 404 body', async () => {
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ code: 'NOT_FOUND', message: 'API route not found' });
    expect(typeof res.body.requestId).toBe('string');
  });

  it('turns zod failures into 400 VALIDATION_ERROR with issues', async () => {
    const res = await request(app).post('/api/probe').send({ name: 'x', age: 'old' });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    const paths = res.body.details.issues.map((issue: { path: string }) => issue.path);
    expect(paths).toEqual(expect.arrayContaining(['body.name', 'body.age']));
  });

  it('hands validated, coerced values to the handler', async () => {
    const res = await request(app).post('/api/probe').send({ name: 'Amaan', age: '12' });
    expect(res.status).toBe(200);
    expect(res.body.body).toEqual({ name: 'Amaan', age: 12 });
  });

  it('renders AppError with its code, status and details', async () => {
    const res = await request(app).get('/api/probe/app-error');
    expect(res.status).toBe(400);
    expect(res.body).toMatchObject({ code: 'PROBE_REJECTED', message: 'Probe rejected', details: { reason: 'test' } });
  });

  it('hides internals of unexpected errors in production and shows them otherwise', async () => {
    const dev = await request(app).get('/api/probe/boom');
    expect(dev.status).toBe(500);
    expect(dev.body).toMatchObject({ code: 'INTERNAL_ERROR', message: 'Server error', details: { error: 'kaboom' } });

    // The session secrets are required outside NODE_ENV=test, and must be named here rather
    // than inherited from whatever the machine happens to have in .env (#836).
    const { app: prodApp } = testApp(
      {
        NODE_ENV: 'production',
        MONGODB_URI: 'mongodb://example.invalid/rl',
        ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
        REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
      },
      [probeModule],
    );
    const prod = await request(prodApp).get('/api/probe/boom');
    expect(prod.status).toBe(500);
    expect(prod.body.details).toBeUndefined();
  });

  it('assigns a request id, echoes it back and honours an inbound one', async () => {
    const fresh = await request(app).get('/api/probe/request-id');
    expect(fresh.headers['x-request-id']).toBe(fresh.body.requestId);
    const given = await request(app).get('/api/probe/request-id').set('x-request-id', 'trace-123');
    expect(given.body.requestId).toBe('trace-123');
  });

  it('rejects malformed JSON with a client error, not a 500', async () => {
    const res = await request(app).post('/api/probe').set('content-type', 'application/json').send('{"name":');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('INVALID_JSON');
  });
});

describe('CORS', () => {
  // The website origin and CORS_EXTRA_ORIGINS both need MONGODB_URI/session secrets set the same
  // way the production-error-shape test above does, since NODE_ENV=production is outside test.
  const PROD_ENV = {
    NODE_ENV: 'production',
    MONGODB_URI: 'mongodb://example.invalid/rl',
    ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
    CLIENT_URI: 'https://example.resourcefullearning.co.uk',
  };

  it('allows localhost:8081 when CORS_EXTRA_ORIGINS names it, even under NODE_ENV=production', async () => {
    const { app: prodApp } = testApp(
      { ...PROD_ENV, CORS_EXTRA_ORIGINS: 'http://localhost:8081' },
      [probeModule],
    );
    const res = await request(prodApp)
      .options('/api/probe')
      .set('Origin', 'http://localhost:8081')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-origin']).toBe('http://localhost:8081');
  });

  it('blocks localhost:8081 under NODE_ENV=production when the variable is unset — unchanged behaviour', async () => {
    const { app: prodApp } = testApp(PROD_ENV, [probeModule]);
    const res = await request(prodApp)
      .options('/api/probe')
      .set('Origin', 'http://localhost:8081')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('never allows an origin not named by CLIENT_URI or CORS_EXTRA_ORIGINS', async () => {
    const { app: prodApp } = testApp(
      { ...PROD_ENV, CORS_EXTRA_ORIGINS: 'http://localhost:8081' },
      [probeModule],
    );
    const res = await request(prodApp)
      .options('/api/probe')
      .set('Origin', 'https://not-allowed.example.com')
      .set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('still allows the website origin (CLIENT_URI) with CORS_EXTRA_ORIGINS set', async () => {
    const { app: prodApp } = testApp(
      { ...PROD_ENV, CORS_EXTRA_ORIGINS: 'http://localhost:8081' },
      [probeModule],
    );
    const res = await request(prodApp)
      .options('/api/probe')
      .set('Origin', PROD_ENV.CLIENT_URI)
      .set('Access-Control-Request-Method', 'POST');
    expect(res.headers['access-control-allow-origin']).toBe(PROD_ENV.CLIENT_URI);
  });
});
