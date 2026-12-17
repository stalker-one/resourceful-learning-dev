import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { createEngineGateway } from '../../core/engineGateway/index.js';
import { ToolJob } from '../../core/jobs/index.js';
import { LearningActivity } from '../../core/learningProfile/index.js';
import Skill from '../../legacy/models/Skill.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import User from '../../legacy/models/User.js';
import { FakeEngine, type FakeRequest } from '../../test/fakeEngine.js';
import { Worksheet } from './model.js';
import { DEFAULT_QUOTAS, monthWindow, quotaLimit } from './policies.js';
import { worksheetsModule } from './index.js';

const SECRET = 'test-engine-secret-0123456789';
let engine: FakeEngine;
let app: ReturnType<typeof createApp>;
let teacher: Account;
let student: Account;
let classmate: Account;
let other: Account;
let admin: Account;

type Account = { id: string; cookie: string };

async function signIn(
  email: string,
  role = 'teacher',
  plan: string | null = 'full-access',
  subject: string | null = null,
): Promise<Account> {
  const user = await User.create({
    email,
    password_hash: 'x',
    name: email,
    role,
    hasActiveSubscription: plan !== null,
    subscriptionPlan: plan,
    subscriptionSubject: subject,
  });
  const token = jwt.sign({ id: user._id.toString(), email }, process.env.JWT_SECRET as string);
  return { id: user._id.toString(), cookie: `student_token=${token}` };
}

const INPUT = {
  curriculum: { keyStage: 'KS3', yearGroup: 'Year 7', subjectId: 9, unitId: 161, topicId: 774 },
  purpose: 'practice',
  lengthMinutes: 10,
  difficulty: 'mixed',
  style: 'colourful',
};

const DOCUMENT = {
  id: 'a1b2c3d4-0000-4000-8000-000000000001',
  title: 'Averages and range',
  subtitle: 'Maths · Year 7',
  objectives: ['Find the mode, median, mean and range'],
  sections: [{ id: 'A', title: 'Core practice', questions: [{ id: 'Q1', type: 'short', stem: 'Find the mode of 4, 7, 2, 7, 5.', answer: '7', marks: 1 }] }],
  footer: { challengeYourself: 'Make your own data set.' },
  meta: { topic: '1. Averages and range', skill: null, timeMinutes: 10, totalMarks: 10, questionCount: 6 },
  provenance: { promptVersion: 'worksheet-builder.generate@1', model: 'fake' },
};

function scriptHappyEngine(jobId = 'engine-job-1') {
  engine.on('POST', '/tools/worksheet-builder/generate', () => ({ status: 202, json: { jobId, status: 'queued' } }));
  engine.on('GET', `/jobs/${jobId}/events`, () => ({
    sse: [
      { id: '1', event: 'progress', data: { stage: 'context', percent: 10 } },
      { id: '2', event: 'progress', data: { stage: 'draft', percent: 45 } },
      { id: '3', event: 'done', data: { jobId, result: { document: DOCUMENT } } },
    ],
  }));
  engine.on('GET', `/jobs/${jobId}`, () => ({ json: { id: jobId, status: 'succeeded', result: { document: DOCUMENT } } }));
}

async function waitFor(predicate: () => Promise<boolean>, ms = 3000): Promise<void> {
  const until = Date.now() + ms;
  while (Date.now() < until) {
    if (await predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error('condition not met in time');
}

function userContextOf(req: FakeRequest): Record<string, unknown> {
  return JSON.parse(Buffer.from(req.headers['x-user-context'] as string, 'base64').toString()) as Record<string, unknown>;
}

beforeAll(async () => {
  engine = new FakeEngine();
  await engine.start();
  const config = loadConfig({
    ...process.env,
    ENGINE_BASE_URL: engine.baseUrl,
    ENGINE_SERVICE_SECRET: SECRET,
    ENGINE_TIMEOUT_STREAM_MS: '1000',
    FEATURES_ENABLED: 'worksheet-builder',
    WORKSHEET_QUOTAS: '{"one-subject":1}',
  });
  app = createApp({ config, modules: [worksheetsModule], engine: createEngineGateway(config), cache: createMemoryCache() });
  teacher = await signIn('teacher@example.test');
  student = await signIn('student@example.test', 'student', null);
  classmate = await signIn('classmate@example.test', 'student', null);
  other = await signIn('other@example.test', 'teacher', 'one-subject');
  admin = await signIn('admin@example.test', 'admin', null);
});
afterAll(async () => {
  await engine.stop();
});
beforeEach(async () => {
  engine.requests.length = 0;
  await Promise.all([Worksheet.deleteMany({}), ToolJob.deleteMany({}), LearningActivity.deleteMany({})]);
});

describe('policies', () => {
  it('limits by plan, exempts admins, and counts a calendar month in UTC', () => {
    expect(quotaLimit({ userId: 'u', role: 'teacher', schoolId: 'default' })).toEqual({ limit: DEFAULT_QUOTAS.free, plan: 'free' });
    expect(quotaLimit({ userId: 'u', role: 'teacher', schoolId: 'default', plan: 'full-access' })).toEqual({ limit: 50, plan: 'full-access' });
    expect(quotaLimit({ userId: 'u', role: 'teacher', schoolId: 'default', plan: 'full-access' }, { 'full-access': 7 }).limit).toBe(7);
    // #966: every paid plan gets 50 (Teacher and School were falling back to the free 0); Insider is unlimited.
    for (const plan of ['one-subject', 'family-access', 'teacher-individual', 'school-pro-teacher', 'some-new-plan']) {
      expect(quotaLimit({ userId: 'u', role: 'teacher', schoolId: 'default', plan }).limit).toBe(50);
    }
    expect(quotaLimit({ userId: 'u', role: 'student', schoolId: 'default', plan: 'insider' }).limit).toBeNull();
    expect(quotaLimit({ userId: 'u', role: 'student', schoolId: 'default', plan: 'insider' }, { insider: 5 }).limit).toBe(5);
    expect(quotaLimit({ userId: 'u', role: 'student', schoolId: 'default', plan: 'free' }, { free: 2 }).limit).toBe(2);
    expect(quotaLimit({ userId: 'u', role: 'platform_admin', schoolId: 'default' }).limit).toBeNull();
    expect(quotaLimit({ userId: 'u', role: 'school_admin', schoolId: 'default' }).limit).toBeNull();
    const window = monthWindow(new Date('2026-09-20T23:59:00Z'));
    expect(window.start.toISOString()).toBe('2026-09-01T00:00:00.000Z');
    expect(window.end.toISOString()).toBe('2026-10-01T00:00:00.000Z');
  });
});

describe('POST /api/worksheets', () => {
  it('creates the record and job, starts the engine job and stores the document when it finishes', async () => {
    scriptHappyEngine();
    const res = await request(app).post('/api/worksheets').set('Cookie', teacher.cookie).send(INPUT);
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ status: 'running' });
    const { id, jobId } = res.body as { id: string; jobId: string };

    const generate = engine.requests.find((r) => r.path === '/tools/worksheet-builder/generate')!;
    expect(generate.body).toMatchObject({ ...INPUT, questionMix: 'rl_recommended', include: { workedExample: false, hints: false }, notes: '', weakAreas: false });
    expect(userContextOf(generate)).toEqual({ user_id: teacher.id, role: 'teacher', school_id: 'default', plan: 'full-access' });

    // Both rows, not just the worksheet: the job is written after it, so waiting on the sheet
    // alone leaves the job assertion below racing a write that has not landed yet.
    await waitFor(async () => (await Worksheet.findById(id))?.status === 'ready');
    await waitFor(async () => (await ToolJob.findById(jobId))?.status === 'succeeded');
    const stored = await Worksheet.findById(id);
    expect(stored).toMatchObject({
      status: 'ready',
      engineJobId: 'engine-job-1',
      engineDocumentId: DOCUMENT.id,
      title: 'Averages and range',
      keyStage: 'KS3',
      subjectId: 9,
      topicId: 774,
      meta: { totalMarks: 10, questionCount: 6 },
    });
    // The worksheet is written before the job record is closed, so wait for the job as well.
    await waitFor(async () => (await ToolJob.findById(jobId))?.status === 'succeeded');
    const job = await ToolJob.findById(jobId);
    expect(job).toMatchObject({ status: 'succeeded', feature: 'worksheet-builder', engineJobId: 'engine-job-1', resultRef: `worksheets/${id}` });
    const activity = await LearningActivity.findOne({ userId: teacher.id });
    expect(activity).toMatchObject({ feature: 'worksheet-builder', kind: 'worksheet.generated', ref: id });

    const detail = await request(app).get(`/api/worksheets/${id}`).set('Cookie', teacher.cookie);
    expect(detail.status).toBe(200);
    expect(detail.body).toMatchObject({ id, status: 'ready', title: 'Averages and range', document: { id: DOCUMENT.id } });
  });

  it('resolves weak areas into the engine user context when asked', async () => {
    scriptHappyEngine('engine-job-w');
    const skill = await Skill.create({ subject: 'maths', unit: 'Number', key: 'fractions', name: 'Fractions of amounts' });
    await SkillProgress.create({ userId: teacher.id, skillId: skill._id, status: 'learning' });
    const res = await request(app).post('/api/worksheets').set('Cookie', teacher.cookie).send({ ...INPUT, weakAreas: true });
    expect(res.status).toBe(202);
    const generate = engine.requests.find((r) => r.path === '/tools/worksheet-builder/generate')!;
    expect(userContextOf(generate)).toMatchObject({ weak_areas: ['Fractions of amounts'] });
  });

  it('validates the body, requires the feature role and sign-in', async () => {
    expect((await request(app).post('/api/worksheets').send(INPUT)).status).toBe(401);
    const bad = await request(app).post('/api/worksheets').set('Cookie', teacher.cookie).send({ ...INPUT, lengthMinutes: 3 });
    expect(bad.status).toBe(400);
    expect(bad.body.code).toBe('VALIDATION_ERROR');
    expect(bad.body.details.issues[0].path).toBe('body.lengthMinutes');
    // Learners may create worksheets when they have a package; body still validated.
    scriptHappyEngine('engine-job-student');
    const payingStudent = await signIn('paying-student@example.test', 'student', 'full-access');
    expect((await request(app).post('/api/worksheets').set('Cookie', payingStudent.cookie).send(INPUT)).status).toBe(202);
  });

  it('refuses free accounts with a subscribe prompt (#887)', async () => {
    const free = await signIn('free@example.test', 'teacher', null);
    const blocked = await request(app).post('/api/worksheets').set('Cookie', free.cookie).send(INPUT);
    expect(blocked.status).toBe(402);
    expect(blocked.body).toMatchObject({
      code: 'PLAN_REQUIRED',
      message: 'Please subscribe to a package to generate the worksheet.',
    });
    const quota = await request(app).get('/api/worksheets/quota').set('Cookie', free.cookie);
    expect(quota.body).toMatchObject({ plan: 'free', limit: 0, remaining: 0 });
  });

  it('enforces the monthly quota per plan and exempts admins', async () => {
    scriptHappyEngine('engine-job-q');
    // `other` is on one-subject with WORKSHEET_QUOTAS limit 1 for this suite.
    expect((await request(app).post('/api/worksheets').set('Cookie', other.cookie).send(INPUT)).status).toBe(202);
    const blocked = await request(app).post('/api/worksheets').set('Cookie', other.cookie).send(INPUT);
    expect(blocked.status).toBe(429);
    expect(blocked.body).toMatchObject({ code: 'WORKSHEET_QUOTA_EXCEEDED', details: { limit: 1, used: 1, plan: 'one-subject' } });
    const quota = await request(app).get('/api/worksheets/quota').set('Cookie', other.cookie);
    expect(quota.body).toMatchObject({ limit: 1, used: 1, remaining: 0, plan: 'one-subject' });

    // Failed runs do not count.
    //
    // Wait for the run to land first. `POST /api/worksheets` answers 202 and leaves a detached
    // `follow()` writing the status as the engine streams its events, so marking the row failed
    // while that is still in flight is a race the follower wins: it writes `ready` back over the
    // `failed` we just set, and the quota counts it again. That is the whole of #876 — about one
    // run in five, and only ever under the load of the full suite.
    await waitFor(async () => (await Worksheet.findOne({ ownerId: other.id }))?.status === 'ready');
    await Worksheet.updateMany({ ownerId: other.id }, { status: 'failed' });
    expect((await request(app).get('/api/worksheets/quota').set('Cookie', other.cookie)).body.used).toBe(0);
    // Admins are exempt.
    for (let i = 0; i < 3; i += 1) {
      expect((await request(app).post('/api/worksheets').set('Cookie', admin.cookie).send(INPUT)).status).toBe(202);
    }
    expect((await request(app).get('/api/worksheets/quota').set('Cookie', admin.cookie)).body).toMatchObject({ limit: null, remaining: null });
  });

  it('marks the worksheet failed when the engine refuses to start', async () => {
    engine.on('POST', '/tools/worksheet-builder/generate', () => ({
      engineError: { code: 'WORKSHEET_INVALID_CURRICULUM', message: 'not in the mirror', status: 422 },
    }));
    const res = await request(app).post('/api/worksheets').set('Cookie', teacher.cookie).send(INPUT);
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('WORKSHEET_INVALID_CURRICULUM');
    const stored = await Worksheet.findOne({ ownerId: teacher.id });
    expect(stored).toMatchObject({ status: 'failed', error: { code: 'WORKSHEET_INVALID_CURRICULUM' } });
    expect((await ToolJob.findOne({ userId: teacher.id }))?.status).toBe('failed');
  });

  it('records an engine failure reported through the job stream', async () => {
    engine.on('POST', '/tools/worksheet-builder/generate', () => ({ status: 202, json: { jobId: 'engine-job-x', status: 'queued' } }));
    engine.on('GET', '/jobs/engine-job-x/events', () => ({
      sse: [{ id: '1', event: 'error', data: { jobId: 'engine-job-x', code: 'TOOL_OUTPUT_REJECTED', message: 'still wrong after repairs' } }],
    }));
    const res = await request(app).post('/api/worksheets').set('Cookie', teacher.cookie).send(INPUT);
    const { id } = res.body as { id: string };
    await waitFor(async () => (await Worksheet.findById(id))?.status === 'failed');
    expect((await Worksheet.findById(id))?.error).toMatchObject({ code: 'TOOL_OUTPUT_REJECTED' });
    const detail = await request(app).get(`/api/worksheets/${id}`).set('Cookie', teacher.cookie);
    expect(detail.body).toMatchObject({ status: 'failed', error: { code: 'TOOL_OUTPUT_REJECTED' } });
    expect(detail.body.document).toBeUndefined();
  });
});

describe('GET /api/worksheets/:id/events', () => {
  it('relays progress, turns the engine done into ready with the record, and stores the outcome', async () => {
    engine.on('POST', '/tools/worksheet-builder/generate', () => ({ status: 202, json: { jobId: 'engine-job-s', status: 'queued' } }));
    // The background follower gets a slow stream; the browser relay sees the same events.
    engine.on('GET', '/jobs/engine-job-s/events', () => ({
      sse: [
        { id: '1', event: 'progress', data: { stage: 'draft', percent: 45 } },
        { id: '2', event: 'done', data: { jobId: 'engine-job-s', result: { document: DOCUMENT } }, delayMs: 50 },
      ],
    }));
    const created = await request(app).post('/api/worksheets').set('Cookie', teacher.cookie).send(INPUT);
    const { id } = created.body as { id: string };
    const stream = await request(app).get(`/api/worksheets/${id}/events`).set('Cookie', teacher.cookie);
    expect(stream.status).toBe(200);
    expect(stream.headers['content-type']).toContain('text/event-stream');
    expect(stream.text).toContain('event: progress\ndata: {"stage":"draft","percent":45}');
    expect(stream.text).toContain('event: ready\n');
    expect(stream.text).toContain('"title":"Averages and range"');
    expect((await Worksheet.findById(id))?.status).toBe('ready');
  });

  it('answers a finished worksheet with one terminal event and forwards Last-Event-ID otherwise', async () => {
    const ready = await Worksheet.create({ ownerId: teacher.id, schoolId: 'default', ownerRole: 'teacher', status: 'ready', input: { ...INPUT, include: {} }, keyStage: 'KS3', yearGroup: 'Year 7', subjectId: 9, topicId: 774, title: 'Done', engineDocumentId: DOCUMENT.id, document: DOCUMENT, assignments: [] });
    const terminal = await request(app).get(`/api/worksheets/${ready._id}/events`).set('Cookie', teacher.cookie);
    expect(terminal.text).toMatch(/^event: ready\ndata: .*"title":"Done"/);
    expect(engine.requests).toHaveLength(0);

    engine.on('GET', '/jobs/engine-job-r/events', (req) => ({
      sse: req.headers['last-event-id'] === '2' ? [{ id: '3', event: 'progress', data: { stage: 'validate', percent: 65 } }] : [{ id: '1', event: 'progress', data: {} }],
    }));
    const running = await Worksheet.create({ ownerId: teacher.id, schoolId: 'default', ownerRole: 'teacher', status: 'running', input: { ...INPUT, include: {} }, keyStage: 'KS3', yearGroup: 'Year 7', subjectId: 9, topicId: 774, engineJobId: 'engine-job-r', assignments: [] });
    const resumed = await request(app).get(`/api/worksheets/${running._id}/events`).set('Cookie', teacher.cookie).set('Last-Event-ID', '2');
    expect(resumed.text).toContain('id: 3\nevent: progress');
    expect(resumed.text).not.toContain('id: 1');
  });
});

describe('My Worksheets, ownership, delete', () => {
  it('lists the caller\'s own worksheets with filters and paging, and never another user\'s', async () => {
    scriptHappyEngine('engine-job-l');
    for (const subjectId of [9, 9, 13]) {
      await request(app).post('/api/worksheets').set('Cookie', teacher.cookie).send({ ...INPUT, curriculum: { ...INPUT.curriculum, subjectId } });
    }
    await request(app).post('/api/worksheets').set('Cookie', other.cookie).send(INPUT);
    await waitFor(async () => (await Worksheet.countDocuments({ status: 'ready' })) === 4);

    const all = await request(app).get('/api/worksheets').set('Cookie', teacher.cookie);
    expect(all.body).toMatchObject({ total: 3, page: 1, limit: 20 });
    expect(all.body.items.map((w: { curriculum: { subjectId: number } }) => w.curriculum.subjectId)).toEqual([13, 9, 9]);
    expect(all.body.items[0].document).toBeUndefined();
    const maths = await request(app).get('/api/worksheets?subjectId=9&limit=1&page=2').set('Cookie', teacher.cookie);
    expect(maths.body).toMatchObject({ total: 2, page: 2, limit: 1 });
    expect(maths.body.items).toHaveLength(1);
    const search = await request(app).get('/api/worksheets?q=averages').set('Cookie', teacher.cookie);
    expect(search.body.total).toBe(3);
    expect((await request(app).get('/api/worksheets?q=nothing+here').set('Cookie', teacher.cookie)).body.total).toBe(0);
    expect((await request(app).get('/api/worksheets?status=bogus').set('Cookie', teacher.cookie)).status).toBe(400);

    const theirs = (await request(app).get('/api/worksheets').set('Cookie', other.cookie)).body;
    expect(theirs.total).toBe(1);
    const mine = all.body.items[0].id as string;
    expect((await request(app).get(`/api/worksheets/${mine}`).set('Cookie', other.cookie)).status).toBe(404);
    expect((await request(app).get('/api/worksheets/000000000000000000000000').set('Cookie', teacher.cookie)).status).toBe(404);
    expect((await request(app).get('/api/worksheets/nope').set('Cookie', teacher.cookie)).status).toBe(400);
  });

  it('narrows by year group, and searches the topic as well as the title (#191)', async () => {
    scriptHappyEngine('engine-job-y');
    for (const yearGroup of ['Year 7', 'Year 7', 'Year 8']) {
      await request(app)
        .post('/api/worksheets')
        .set('Cookie', teacher.cookie)
        .send({ ...INPUT, curriculum: { ...INPUT.curriculum, yearGroup } });
    }
    await waitFor(async () => (await Worksheet.countDocuments({ status: 'ready' })) === 3);

    const year7 = await request(app).get('/api/worksheets?yearGroup=Year%207').set('Cookie', teacher.cookie);
    expect(year7.body.total).toBe(2);
    expect((await request(app).get('/api/worksheets?yearGroup=Year%2011').set('Cookie', teacher.cookie)).body.total).toBe(0);

    // The engine titles the sheet "Averages and range" and the topic is "1. Averages and range",
    // so a search for the topic's number finds it even though the title has no number in it.
    const byTopic = await request(app).get('/api/worksheets?q=1.%20Averages').set('Cookie', teacher.cookie);
    expect(byTopic.body.total).toBe(3);
    expect((await request(app).get('/api/worksheets?q=range').set('Cookie', teacher.cookie)).body.total).toBe(3);

    // Narrowing still respects who is asking.
    expect((await request(app).get('/api/worksheets?yearGroup=Year%207').set('Cookie', other.cookie)).body.total).toBe(0);
  });

  it('renames only for the owner, and only the title (#191)', async () => {
    scriptHappyEngine('engine-job-r');
    const created = await request(app).post('/api/worksheets').set('Cookie', teacher.cookie).send(INPUT);
    const { id } = created.body as { id: string };
    await waitFor(async () => (await Worksheet.countDocuments({ status: 'ready' })) === 1);

    const renamed = await request(app)
      .patch(`/api/worksheets/${id}`)
      .set('Cookie', teacher.cookie)
      .send({ title: 'Friday starter' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.title).toBe('Friday starter');
    expect((await request(app).get(`/api/worksheets/${id}`).set('Cookie', teacher.cookie)).body.title).toBe('Friday starter');

    // Someone else's worksheet is not theirs to rename, and nothing but the title may be sent.
    expect((await request(app).patch(`/api/worksheets/${id}`).set('Cookie', other.cookie).send({ title: 'Mine now' })).status).toBe(404);
    expect((await request(app).patch(`/api/worksheets/${id}`).set('Cookie', teacher.cookie).send({ title: '' })).status).toBe(400);
    expect((await request(app).patch(`/api/worksheets/${id}`).set('Cookie', teacher.cookie).send({ status: 'ready' })).status).toBe(400);
    expect((await request(app).get(`/api/worksheets/${id}`).set('Cookie', teacher.cookie)).body.title).toBe('Friday starter');
  });

  it('deletes only for the owner and cancels a running engine job', async () => {
    engine.on('POST', '/tools/worksheet-builder/generate', () => ({ status: 202, json: { jobId: 'engine-job-d', status: 'queued' } }));
    engine.on('GET', '/jobs/engine-job-d/events', () => ({ sse: [{ id: '1', event: 'progress', data: { stage: 'draft', percent: 40 } }], keepOpen: true }));
    engine.on('DELETE', '/jobs/engine-job-d', () => ({ json: { cancelled: true } }));
    const created = await request(app).post('/api/worksheets').set('Cookie', teacher.cookie).send(INPUT);
    const { id, jobId } = created.body as { id: string; jobId: string };
    expect((await request(app).delete(`/api/worksheets/${id}`).set('Cookie', other.cookie)).status).toBe(404);
    expect((await request(app).delete(`/api/worksheets/${id}`).set('Cookie', student.cookie)).status).toBe(404);
    const gone = await request(app).delete(`/api/worksheets/${id}`).set('Cookie', teacher.cookie);
    expect(gone.status).toBe(204);
    expect(await Worksheet.findById(id)).toBeNull();
    expect((await ToolJob.findById(jobId))?.status).toBe('cancelled');
    expect(engine.requests.some((r) => r.method === 'DELETE' && r.path === '/jobs/engine-job-d')).toBe(true);
    expect((await request(app).delete(`/api/worksheets/${id}`).set('Cookie', teacher.cookie)).status).toBe(404);
  });

  it('catches up a running worksheet from the engine job row when the follower is gone', async () => {
    engine.on('GET', '/jobs/engine-job-old', () => ({ json: { id: 'engine-job-old', status: 'succeeded', result: { document: DOCUMENT } } }));
    const stale = await Worksheet.create({ ownerId: teacher.id, schoolId: 'default', ownerRole: 'teacher', status: 'running', input: { ...INPUT, include: {} }, keyStage: 'KS3', yearGroup: 'Year 7', subjectId: 9, topicId: 774, engineJobId: 'engine-job-old', assignments: [] });
    const detail = await request(app).get(`/api/worksheets/${stale._id}`).set('Cookie', teacher.cookie);
    expect(detail.body).toMatchObject({ status: 'ready', title: 'Averages and range', document: { id: DOCUMENT.id } });
  });
});

describe('PDF download and assignment', () => {
  async function readyWorksheet(): Promise<string> {
    const doc = await Worksheet.create({ ownerId: teacher.id, schoolId: 'default', ownerRole: 'teacher', status: 'ready', input: { ...INPUT, include: {} }, keyStage: 'KS3', yearGroup: 'Year 7', subjectId: 9, topicId: 774, title: 'Averages and range', engineDocumentId: DOCUMENT.id, document: DOCUMENT, assignments: [] });
    return doc._id.toString();
  }

  it('streams the engine PDF with its headers, answers only for the owner', async () => {
    const pdf = Buffer.from('%PDF-1.7 fake worksheet');
    engine.on('GET', `/tools/worksheet-builder/${DOCUMENT.id}/pdf`, (req) => ({
      bytes: pdf,
      headers: {
        'content-type': 'application/pdf',
        'content-disposition': `attachment; filename="averages-and-range${req.query.get('answers') === 'true' ? '-answers' : ''}.pdf"`,
        'x-cache': 'MISS',
      },
    }));
    const id = await readyWorksheet();
    const res = await request(app).get(`/api/worksheets/${id}/pdf`).set('Cookie', teacher.cookie).buffer(true).parse((r, cb) => {
      const chunks: Buffer[] = [];
      r.on('data', (c: Buffer) => chunks.push(c));
      r.on('end', () => cb(null, Buffer.concat(chunks)));
    });
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toBe('attachment; filename="averages-and-range.pdf"');
    expect(res.headers['x-cache']).toBe('MISS');
    expect(Buffer.from(res.body as Buffer).equals(pdf)).toBe(true);
    const upstream = engine.requests.find((r) => r.path.endsWith('/pdf'))!;
    expect(upstream.query.get('answers')).toBe('false');
    expect(upstream.headers['x-service-secret']).toBe(SECRET);

    const answers = await request(app).get(`/api/worksheets/${id}/pdf?answers=true&theme=printer_friendly`).set('Cookie', teacher.cookie);
    expect(answers.headers['content-disposition']).toContain('-answers.pdf');
    const last = engine.requests.at(-1)!;
    expect(last.query.get('answers')).toBe('true');
    expect(last.query.get('theme')).toBe('printer_friendly');
    expect((await request(app).get(`/api/worksheets/${id}/pdf`).set('Cookie', other.cookie)).status).toBe(404);
  });

  it('serves the printed page as HTML, so the preview is the same sheet as the PDF', async () => {
    const sheet = '<!DOCTYPE html><html><body><h1>Averages and range</h1></body></html>';
    engine.on('GET', `/tools/worksheet-builder/${DOCUMENT.id}/html`, () => ({
      bytes: Buffer.from(sheet),
      headers: { 'content-type': 'text/html; charset=utf-8' },
    }));
    const id = await readyWorksheet();

    const res = await request(app).get(`/api/worksheets/${id}/html`).set('Cookie', teacher.cookie);
    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.text).toContain('Averages and range');
    const upstream = engine.requests.find((r) => r.path.endsWith('/html'))!;
    expect(upstream.query.get('answers')).toBe('false');

    // The answer sheet is the owner's, and another teacher cannot see the worksheet at all.
    await request(app).get(`/api/worksheets/${id}/html?answers=true`).set('Cookie', teacher.cookie);
    expect(engine.requests.at(-1)!.query.get('answers')).toBe('true');
    expect((await request(app).get(`/api/worksheets/${id}/html`).set('Cookie', other.cookie)).status).toBe(404);
  });

  it('passes on how many pages the renderer says the sheet prints as', async () => {
    // The preview frames this HTML, which a browser lays out as one strip whatever it prints as,
    // so the count has to survive the trip from the renderer that paginated it (#298).
    const sheet = '<!DOCTYPE html><html><body><h1>Averages and range</h1></body></html>';
    engine.on('GET', `/tools/worksheet-builder/${DOCUMENT.id}/html`, () => ({
      bytes: Buffer.from(sheet),
      headers: { 'content-type': 'text/html; charset=utf-8', 'x-page-count': '2' },
    }));
    const id = await readyWorksheet();

    const res = await request(app).get(`/api/worksheets/${id}/html`).set('Cookie', teacher.cookie);
    expect(res.headers['x-page-count']).toBe('2');

    // A host without the PDF libraries still serves the page; it just cannot say how long it is.
    engine.on('GET', `/tools/worksheet-builder/${DOCUMENT.id}/html`, () => ({
      bytes: Buffer.from(sheet),
      headers: { 'content-type': 'text/html; charset=utf-8' },
    }));
    const quiet = await request(app).get(`/api/worksheets/${id}/html`).set('Cookie', teacher.cookie);
    expect(quiet.status).toBe(200);
    expect(quiet.headers['x-page-count']).toBeUndefined();
  });

  it('refuses a PDF for a worksheet that is not ready and passes engine errors through', async () => {
    const running = await Worksheet.create({ ownerId: teacher.id, schoolId: 'default', ownerRole: 'teacher', status: 'running', input: { ...INPUT, include: {} }, keyStage: 'KS3', yearGroup: 'Year 7', subjectId: 9, topicId: 774, engineJobId: 'j', assignments: [] });
    const notReady = await request(app).get(`/api/worksheets/${running._id}/pdf`).set('Cookie', teacher.cookie);
    expect(notReady.status).toBe(409);
    expect(notReady.body.code).toBe('WORKSHEET_NOT_READY');
    engine.on('GET', `/tools/worksheet-builder/${DOCUMENT.id}/pdf`, () => ({
      engineError: { code: 'RENDER_UNAVAILABLE', message: 'no pango here', status: 503 },
    }));
    const id = await readyWorksheet();
    const unavailable = await request(app).get(`/api/worksheets/${id}/pdf`).set('Cookie', teacher.cookie);
    expect(unavailable.status).toBe(503);
    expect(unavailable.body.code).toBe('RENDER_UNAVAILABLE');
  });

  it('assigns to learners, who then see and print the worksheet but not the answers', async () => {
    engine.on('GET', `/tools/worksheet-builder/${DOCUMENT.id}/pdf`, () => ({
      bytes: Buffer.from('%PDF-1.7'),
      headers: { 'content-type': 'application/pdf', 'content-disposition': 'attachment; filename="x.pdf"' },
    }));
    const id = await readyWorksheet();
    expect((await request(app).post(`/api/worksheets/${id}/assign`).set('Cookie', teacher.cookie).send({ studentIds: [] })).status).toBe(400);
    const unknown = await request(app).post(`/api/worksheets/${id}/assign`).set('Cookie', teacher.cookie).send({ studentIds: [other.id] });
    expect(unknown.status).toBe(400);
    expect(unknown.body.code).toBe('WORKSHEET_UNKNOWN_STUDENTS');

    const assigned = await request(app)
      .post(`/api/worksheets/${id}/assign`)
      .set('Cookie', teacher.cookie)
      .send({ studentIds: [student.id, student.id], dueAt: '2026-10-01T00:00:00.000Z', message: 'For Friday' });
    expect(assigned.status).toBe(200);
    expect(assigned.body.assigned).toBe(1);
    expect(assigned.body.assignments[0]).toMatchObject({ studentId: student.id, assignedBy: teacher.id, dueAt: '2026-10-01T00:00:00.000Z', message: 'For Friday' });
    // Assigning again is idempotent; another teacher cannot assign my worksheet.
    expect((await request(app).post(`/api/worksheets/${id}/assign`).set('Cookie', teacher.cookie).send({ studentIds: [student.id] })).body.assigned).toBe(1);
    expect((await request(app).post(`/api/worksheets/${id}/assign`).set('Cookie', other.cookie).send({ studentIds: [student.id] })).status).toBe(404);

    const list = await request(app).get('/api/worksheets?scope=assigned').set('Cookie', student.cookie);
    expect(list.body.total).toBe(1);
    expect((await request(app).get('/api/worksheets').set('Cookie', student.cookie)).body.total).toBe(0);
    const detail = await request(app).get(`/api/worksheets/${id}`).set('Cookie', student.cookie);
    expect(detail.status).toBe(200);
    expect(detail.body.document.id).toBe(DOCUMENT.id);
    const sheet = await request(app).get(`/api/worksheets/${id}/pdf`).set('Cookie', student.cookie);
    expect(sheet.status).toBe(200);
    // Downstream the server acts for the owner, since it has already authorised the learner.
    expect(userContextOf(engine.requests.at(-1)!)).toMatchObject({ user_id: teacher.id, role: 'teacher' });
    expect((await request(app).get(`/api/worksheets/${id}/pdf?answers=true`).set('Cookie', student.cookie)).status).toBe(403);
    expect((await request(app).delete(`/api/worksheets/${id}`).set('Cookie', student.cookie)).status).toBe(403);
  });

  it('shows a learner their own assignment and none of their classmates (#634)', async () => {
    const id = await readyWorksheet();
    const assigned = await request(app)
      .post(`/api/worksheets/${id}/assign`)
      .set('Cookie', teacher.cookie)
      .send({ studentIds: [student.id, classmate.id], dueAt: '2026-11-06T00:00:00.000Z', message: 'Bring it Friday' });
    expect(assigned.status).toBe(200);
    expect(assigned.body.assigned).toBe(2);

    // The one who was set it sees one row: theirs.
    const list = await request(app).get('/api/worksheets?scope=assigned').set('Cookie', student.cookie);
    expect(list.status).toBe(200);
    expect(list.body.items[0].assignments).toHaveLength(1);
    expect(list.body.items[0].assignments[0].studentId).toBe(student.id);
    expect(JSON.stringify(list.body)).not.toContain(classmate.id);

    const detail = await request(app).get(`/api/worksheets/${id}`).set('Cookie', student.cookie);
    expect(detail.status).toBe(200);
    expect(detail.body.assignments).toHaveLength(1);
    expect(detail.body.assignments[0].studentId).toBe(student.id);
    expect(JSON.stringify(detail.body.assignments)).not.toContain(classmate.id);

    // The teacher who set it still sees the whole class, and so does a platform admin.
    const owner = await request(app).get(`/api/worksheets/${id}`).set('Cookie', teacher.cookie);
    expect(owner.body.assignments).toHaveLength(2);
    const asAdmin = await request(app).get(`/api/worksheets/${id}`).set('Cookie', admin.cookie);
    expect(asAdmin.body.assignments).toHaveLength(2);
  });
});

describe('one-subject plans are held to their subject (#562)', () => {
  /** The hub's subject list, which is how a numeric subjectId becomes a name worth comparing. */
  function scriptSubjects() {
    engine.on('GET', '/curriculum/subjects', () => ({
      json: [
        { id: 9, name: 'Maths' },
        { id: 21, name: 'Chemistry' },
      ],
    }));
  }

  it('lets a maths plan generate maths', async () => {
    scriptSubjects();
    const learner = await signIn('maths-only@ws.test', 'student', 'one-subject', 'maths');
    const res = await request(app).post('/api/worksheets').set('Cookie', learner.cookie).send(INPUT);
    expect(res.status).toBe(202);
  });

  it('refuses the same plan a Chemistry sheet, because Chemistry is Science', async () => {
    scriptSubjects();
    const learner = await signIn('maths-only-2@ws.test', 'student', 'one-subject', 'maths');
    const res = await request(app)
      .post('/api/worksheets')
      .set('Cookie', learner.cookie)
      .send({ ...INPUT, curriculum: { ...INPUT.curriculum, subjectId: 21 } });
    expect(res.status).toBe(402);
    expect(res.body.code).toBe('PLAN_REQUIRED');
    expect(res.body.details).toMatchObject({ subject: 'science', allowed: 'maths' });
  });

  it('leaves full access alone', async () => {
    scriptSubjects();
    const learner = await signIn('full@ws.test', 'student', 'full-access');
    const res = await request(app)
      .post('/api/worksheets')
      .set('Cookie', learner.cookie)
      .send({ ...INPUT, curriculum: { ...INPUT.curriculum, subjectId: 21 } });
    expect(res.status).toBe(202);
  });
});
