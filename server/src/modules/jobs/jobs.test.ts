import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { createEngineGateway } from '../../core/engineGateway/index.js';
import {
  createJob,
  hashInput,
  markFailed,
  markRunning,
  markSucceeded,
  serializeJob,
  ToolJob,
  updateProgress,
} from '../../core/jobs/index.js';
import User from '../../legacy/models/User.js';
import { FakeEngine } from '../../test/fakeEngine.js';
import { jobsModule } from './index.js';

const SECRET = 'test-engine-secret-0123456789';
let engine: FakeEngine;
let app: ReturnType<typeof createApp>;
let owner: { id: string; cookie: string };
let other: { id: string; cookie: string };

async function signIn(email: string, role = 'teacher'): Promise<{ id: string; cookie: string }> {
  const user = await User.create({ email, password_hash: 'x', name: email, role, hasActiveSubscription: true, subscriptionPlan: 'full-access' });
  const token = jwt.sign({ id: user._id.toString(), email }, process.env.JWT_SECRET as string);
  return { id: user._id.toString(), cookie: `student_token=${token}` };
}

beforeAll(async () => {
  engine = new FakeEngine();
  await engine.start();
  const config = loadConfig({ ...process.env, ENGINE_BASE_URL: engine.baseUrl, ENGINE_SERVICE_SECRET: SECRET, ENGINE_TIMEOUT_STREAM_MS: '500' });
  app = createApp({ config, modules: [jobsModule], engine: createEngineGateway(config), cache: createMemoryCache() });
  owner = await signIn('owner@example.test');
  other = await signIn('other@example.test', 'student');
});
afterAll(async () => {
  await engine.stop();
});
beforeEach(async () => {
  engine.requests.length = 0;
  await ToolJob.deleteMany({});
});

describe('tool_jobs helpers', () => {
  it('records the lifecycle with timings and a stable input hash', async () => {
    const job = await createJob({ feature: 'worksheet-builder', userId: owner.id, input: { topicId: 431, count: 10 } });
    expect(job.status).toBe('queued');
    expect(job.inputHash).toBe(hashInput('worksheet-builder', { count: 10, topicId: 431 })); // key order irrelevant
    await markRunning(job, 'engine-job-1');
    await updateProgress(job, { stage: 'generate', percent: 40, message: 'Drafting questions' });
    await markSucceeded(job, { resultRef: 'worksheets/abc', result: { questions: 10 } });
    const stored = await ToolJob.findById(job._id);
    expect(stored?.status).toBe('succeeded');
    expect(stored?.progress).toMatchObject({ stage: 'generate', percent: 100 });
    expect(stored?.engineJobId).toBe('engine-job-1');
    expect(stored?.timings.durationMs).toBeGreaterThanOrEqual(0);
    expect(serializeJob(stored!)).toMatchObject({
      id: String(job._id),
      feature: 'worksheet-builder',
      status: 'succeeded',
      resultRef: 'worksheets/abc',
      result: { questions: 10 },
      error: null,
    });
  });

  it('keeps the error of a failed run', async () => {
    const job = await createJob({ feature: 'test-me', userId: owner.id });
    await markFailed(job, { code: 'LLM_BLOCKED', message: 'withheld' });
    expect(serializeJob(job)).toMatchObject({ status: 'failed', error: { code: 'LLM_BLOCKED', message: 'withheld' } });
  });
});

describe('GET /api/jobs/:id', () => {
  it('requires a signed-in learner and only shows the owner their job', async () => {
    const job = await createJob({ feature: 'worksheet-builder', userId: owner.id, input: { topicId: 431 } });
    expect((await request(app).get(`/api/jobs/${job._id}`)).status).toBe(401);
    const mine = await request(app).get(`/api/jobs/${job._id}`).set('Cookie', owner.cookie);
    expect(mine.status).toBe(200);
    expect(mine.body).toMatchObject({ id: String(job._id), status: 'queued', progress: { percent: 0 } });
    const theirs = await request(app).get(`/api/jobs/${job._id}`).set('Cookie', other.cookie);
    expect(theirs.status).toBe(404);
    expect((await request(app).get('/api/jobs/not-an-id').set('Cookie', owner.cookie)).status).toBe(404);
  });
});

describe('GET /api/jobs/:id/events', () => {
  it('relays the engine job stream for a running job with the signed user context', async () => {
    engine.on('GET', '/jobs/engine-7/events', () => ({
      sse: [
        { event: 'progress', data: { stage: 'validate', percent: 70 } },
        { event: 'done', data: { resultRef: 'worksheets/x' } },
      ],
    }));
    const job = await createJob({ feature: 'worksheet-builder', userId: owner.id });
    await markRunning(job, 'engine-7');

    const res = await request(app).get(`/api/jobs/${job._id}/events`).set('Cookie', owner.cookie);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/event-stream');
    expect(res.text).toContain('event: progress\ndata: {"stage":"validate","percent":70}\n\n');
    expect(res.text).toContain('event: done\n');
    const upstream = engine.requests[0];
    expect(upstream.headers['x-service-secret']).toBe(SECRET);
    const context = JSON.parse(Buffer.from(upstream.headers['x-user-context'] as string, 'base64').toString());
    expect(context).toEqual({ user_id: owner.id, role: 'teacher', school_id: 'default', plan: 'full-access' });
    expect(upstream.headers['x-user-signature']).toMatch(/^[0-9a-f]{64}$/);
  });

  it('forwards Last-Event-ID so the engine replays only what was missed', async () => {
    engine.on('GET', '/jobs/engine-9/events', (req) => ({
      sse: req.headers['last-event-id'] === '2'
        ? [{ id: '3', event: 'done', data: { resumed: true } }]
        : [{ id: '1', event: 'progress', data: {} }, { id: '2', event: 'progress', data: {} }, { id: '3', event: 'done', data: {} }],
    }));
    const job = await createJob({ feature: 'worksheet-builder', userId: owner.id });
    await markRunning(job, 'engine-9');
    const res = await request(app).get(`/api/jobs/${job._id}/events`).set('Cookie', owner.cookie).set('Last-Event-ID', '2');
    expect(res.status).toBe(200);
    expect(res.text).toBe(['id: 3', 'event: done', 'data: {"resumed":true}', '', ''].join('\n'));
    expect(engine.requests[0].headers['last-event-id']).toBe('2');
  });

  it('emits one terminal event for a finished job without calling the engine', async () => {
    const job = await createJob({ feature: 'worksheet-builder', userId: owner.id });
    await markSucceeded(job, { resultRef: 'worksheets/done' });
    const res = await request(app).get(`/api/jobs/${job._id}/events`).set('Cookie', owner.cookie);
    expect(res.status).toBe(200);
    expect(res.text).toMatch(/^event: succeeded\ndata: \{.*"resultRef":"worksheets\/done".*\}\n\n$/s);
    expect(engine.requests).toHaveLength(0);
  });

  it('is 409 for a queued job that has no engine stream yet, 404 for someone else\'s', async () => {
    const job = await createJob({ feature: 'worksheet-builder', userId: owner.id });
    const res = await request(app).get(`/api/jobs/${job._id}/events`).set('Cookie', owner.cookie);
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('JOB_NOT_STREAMABLE');
    expect((await request(app).get(`/api/jobs/${job._id}/events`).set('Cookie', other.cookie)).status).toBe(404);
  });

  it('surfaces an engine refusal as the standard error body', async () => {
    engine.on('GET', '/jobs/engine-8/events', () => ({
      engineError: { code: 'NOT_FOUND', message: 'unknown job', status: 404 },
    }));
    const job = await createJob({ feature: 'worksheet-builder', userId: owner.id });
    await markRunning(job, 'engine-8');
    const res = await request(app).get(`/api/jobs/${job._id}/events`).set('Cookie', owner.cookie);
    expect(res.status).toBe(404);
    expect(res.body).toMatchObject({ code: 'NOT_FOUND', message: 'unknown job' });
  });
});
