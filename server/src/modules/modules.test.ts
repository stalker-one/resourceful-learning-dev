import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { testApp } from '../test/app.js';

describe('GET /api/features', () => {
  it('returns catalogue defaults when the allowlist is unset', async () => {
    const { app } = testApp({ FEATURES_ENABLED: undefined });
    const res = await request(app).get('/api/features');
    expect(res.status).toBe(200);
    expect(res.body.features['tools-hub'].enabled).toBe(true);
    expect(res.body.features['worksheet-builder'].enabled).toBe(true);
  });

  it('treats FEATURES_ENABLED as an allowlist', async () => {
    const { app } = testApp({ FEATURES_ENABLED: 'worksheet-builder' });
    const res = await request(app).get('/api/features');
    expect(res.body.features['tools-hub'].enabled).toBe(false);
    expect(res.body.features['worksheet-builder'].enabled).toBe(true);
  });
});

describe('flag-gated modules', () => {
  it('does not mount a module whose flag is off (looks like an unknown path)', async () => {
    const { app } = testApp({ FEATURES_ENABLED: 'worksheet-builder' });
    const res = await request(app).get('/api/tools-hub');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it('mounts it when the flag is on', async () => {
    const { app } = testApp({ FEATURES_ENABLED: 'tools-hub' });
    const res = await request(app).get('/api/tools-hub');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ key: 'tools-hub', ok: true });
  });
});

describe('GET /api/health', () => {
  it('reports the database state', async () => {
    const { app } = testApp();
    const res = await request(app).get('/api/health');
    // The suite connects mongoose to the in-memory server in setup, so this is the happy path.
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ ok: true, db: 'connected' });
    expect(typeof res.body.uptime).toBe('number');
  });
});

describe('legacy routes keep responding', () => {
  it('serves a legacy public route unchanged', async () => {
    const { app } = testApp();
    const res = await request(app).get('/api/contacts');
    expect(res.status).toBe(200);
    expect(res.body).toEqual([]);
  });

  // This test is about legacy route parity, not about passwords — but it has to offer one the
  // policy accepts. `secret123` was nine characters, which the ten-character minimum now refuses
  // with a 400 (#631, #645).
  const PARITY_PASSWORD = 'correct horse battery';

  it('registers, logs in and reads /api/auth/me, and the legacy cookie still comes with it', async () => {
    const { app } = testApp();
    const agent = request.agent(app);
    const email = `parity-${Date.now()}@example.com`;

    const registered = await agent.post('/api/auth/register').send({ name: 'Parity', email, password: PARITY_PASSWORD, role: 'student' });
    expect(registered.status).toBe(201);
    expect(registered.body).toMatchObject({ success: true, user: { email } });

    const loggedIn = await agent.post('/api/auth/login').send({ email, password: PARITY_PASSWORD, role: 'student' });
    expect(loggedIn.status).toBe(200);
    const cookies = loggedIn.headers['set-cookie']?.join(';') ?? '';
    expect(cookies).toContain('rl_access=');
    expect(cookies).toContain('rl_refresh=');
    // Until every legacy router takes `requireAuth` (#29, #30), they still get their cookie.
    expect(cookies).toContain('student_token=');

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ loggedIn: true, user: { email } });
  });

  it('answers a bad sign-in with the standard error envelope', async () => {
    const { app } = testApp();
    const res = await request(app).post('/api/auth/login').send({});
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(res.body.requestId).toBeTruthy();
  });

  it('still returns the legacy { message } shape for a legacy router', async () => {
    const { app } = testApp();
    const res = await request(app).post('/api/admin/login').send({});
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false, message: 'Invalid credentials' });
  });

  it('serves past papers and filters without login (#885)', async () => {
    const { app } = testApp();
    const list = await request(app).get('/api/past-papers');
    expect(list.status).toBe(200);
    expect(Array.isArray(list.body)).toBe(true);

    const filters = await request(app).get('/api/past-papers/filters');
    expect(filters.status).toBe(200);
    expect(filters.body).toMatchObject({
      boards: expect.any(Array),
      tiers: expect.any(Array),
      papers: expect.any(Array),
      yearSeries: expect.any(Array),
      subjects: expect.any(Array),
      grades: expect.any(Array),
    });
  });
});
