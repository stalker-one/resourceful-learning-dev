import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache, type Cache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { createEngineGateway } from '../../core/engineGateway/index.js';
import {
  getProfileSignals,
  LearningActivity,
  LearningMastery,
  recordAttempt,
} from '../../core/learningProfile/index.js';
import User from '../../legacy/models/User.js';
import { FakeEngine, type FakeRequest } from '../../test/fakeEngine.js';
import { revisionRouletteModule, XP_PER_MINUTE } from './index.js';
import { RouletteSpin } from './model.js';

const SECRET = 'test-engine-secret-0123456789';
let engine: FakeEngine;
let app: ReturnType<typeof createApp>;
let learner: { id: string; cookie: string };
let other: { id: string; cookie: string };
let cache: Cache;
/** `requireFeature` reads the flag from the environment, so the suite turns this one on. */
const FLAGS_BEFORE = process.env.FEATURES_ENABLED;

/** The Roulette is a Full Access revision tool, so a learner needs a plan to reach it (#494). */
async function signIn(email: string, plan: string | null = 'full-access'): Promise<{ id: string; cookie: string }> {
  const user = await User.create({
    email,
    password_hash: 'x',
    name: email,
    role: 'student',
    hasActiveSubscription: plan !== null,
    subscriptionPlan: plan,
  });
  const token = jwt.sign({ id: user._id.toString(), email }, process.env.JWT_SECRET as string);
  return { id: user._id.toString(), cookie: `student_token=${token}` };
}

const RESULT = {
  subjectId: 9,
  subjectName: 'Maths',
  unitId: 164,
  unitName: 'UNIT 4: Fractions',
  topicId: 792,
  topic: '2. Adding and subtracting fractions',
  task: {
    kind: '5 questions',
    minutes: 5,
    activity: {
      type: 'test-me',
      ref: '792',
      url: '/test-me?keyStage=KS3&yearGroup=Year 7&subjectId=9&unitId=164&topicId=792',
    },
    blurb: 'Five quick questions on adding fractions. No notes.',
  },
  didYouKnow: 'Fractions turn up in every recipe you have ever followed.',
  reason: 'You have not practised this one yet.',
};

function scriptEngine(result = RESULT) {
  engine.on('POST', '/tools/revision-roulette/spin', () => ({ json: result }));
}

function userContextOf(req: FakeRequest): Record<string, unknown> {
  return JSON.parse(
    Buffer.from(req.headers['x-user-context'] as string, 'base64').toString(),
  ) as Record<string, unknown>;
}

async function spin(cookie: string, body: Record<string, unknown> = {}) {
  return request(app)
    .post('/api/roulette/spin')
    .set('Cookie', cookie)
    .send({ subjectIds: [9], minutes: 5, keyStage: 'KS3', yearGroup: 'Year 7', ...body });
}

beforeAll(async () => {
  process.env.FEATURES_ENABLED = 'revision-roulette';
  engine = new FakeEngine();
  await engine.start();
  const config = loadConfig({
    ...process.env,
    ENGINE_BASE_URL: engine.baseUrl,
    ENGINE_SERVICE_SECRET: SECRET,
    FEATURES_ENABLED: 'revision-roulette',
  });
  cache = createMemoryCache();
  app = createApp({
    config,
    modules: [revisionRouletteModule],
    engine: createEngineGateway(config),
    cache,
  });
  learner = await signIn('spinner@example.test');
  other = await signIn('other-spinner@example.test');
});
afterAll(async () => {
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
  await engine.stop();
});
beforeEach(async () => {
  engine.requests.length = 0;
  // The learner's weak/recent topics are cached for a sitting; each test starts a new one.
  await cache.clear();
  await Promise.all([
    RouletteSpin.deleteMany({}),
    LearningMastery.deleteMany({}),
    LearningActivity.deleteMany({}),
  ]);
});

describe('POST /api/roulette/spin', () => {
  it('returns a challenge and remembers what it landed on', async () => {
    scriptEngine();
    const res = await spin(learner.cookie);
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      topicId: 792,
      topic: '2. Adding and subtracting fractions',
      subjectName: 'Maths',
      status: 'spun',
      minutes: 5,
    });
    expect(res.body.task.activity.url).toContain('/test-me?');
    expect(res.body.didYouKnow).toBeTruthy();
    expect(res.body.id).toMatch(/^[a-f0-9]{24}$/);

    const stored = await RouletteSpin.findById(res.body.id);
    expect(stored?.userId).toBe(learner.id);
    expect(stored?.status).toBe('spun');
  });

  it('tells the engine what the learner is weak on and what they practised this week', async () => {
    scriptEngine();
    await recordAttempt({
      userId: learner.id,
      source: 'test-me',
      questions: [
        { topicId: 431, topicName: 'Quadratics', correct: false },
        { topicId: 431, topicName: 'Quadratics', correct: false },
        { topicId: 792, topicName: 'Fractions', correct: true },
        { topicId: 792, topicName: 'Fractions', correct: true },
      ],
    });

    await spin(learner.cookie);
    const sent = engine.requests.find((item) => item.path === '/tools/revision-roulette/spin')!;
    expect(userContextOf(sent)).toMatchObject({ weak_topic_ids: [431] });
    const body = sent.body as { recentTopicIds: number[]; subjectIds: number[]; minutes: number };
    expect(body.recentTopicIds).toEqual(expect.arrayContaining([431, 792]));
    expect(body).toMatchObject({ subjectIds: [9], minutes: 5 });
  });

  it('reads the learner’s signals once for a sitting, not once per spin', async () => {
    scriptEngine();
    await recordAttempt({
      userId: learner.id,
      source: 'test-me',
      questions: [
        { topicId: 431, topicName: 'Quadratics', correct: false },
        { topicId: 431, topicName: 'Quadratics', correct: false },
      ],
    });
    await spin(learner.cookie);
    // A second spin still knows the weak topic, from the cache rather than another read.
    await spin(learner.cookie);
    const sent = engine.requests.filter((item) => item.path === '/tools/revision-roulette/spin');
    expect(sent).toHaveLength(2);
    expect(userContextOf(sent[1])).toMatchObject({ weak_topic_ids: [431] });
  });

  it('passes the topics already spun in this sitting so "spin again" moves on', async () => {
    scriptEngine();
    await spin(learner.cookie, { excludeTopicIds: [792, 431] });
    const sent = engine.requests.find((item) => item.path === '/tools/revision-roulette/spin')!;
    expect((sent.body as { excludeTopicIds: number[] }).excludeTopicIds).toEqual([792, 431]);
  });

  it('validates the body and requires a signed-in learner', async () => {
    expect((await request(app).post('/api/roulette/spin').send({ subjectIds: [9] })).status).toBe(401);
    const noSubjects = await spin(learner.cookie, { subjectIds: [] });
    expect(noSubjects.status).toBe(400);
    expect(noSubjects.body.code).toBe('VALIDATION_ERROR');
    const badMinutes = await spin(learner.cookie, { minutes: 7 });
    expect(badMinutes.status).toBe(400);
    expect(engine.requests).toHaveLength(0);
  });
});

describe('POST /api/roulette/spins/:id/complete', () => {
  it('credits the time as XP and logs the activity once', async () => {
    scriptEngine();
    const created = await spin(learner.cookie, { minutes: 20 });
    const id = created.body.id as string;

    const done = await request(app)
      .post(`/api/roulette/spins/${id}/complete`)
      .set('Cookie', learner.cookie);
    expect(done.status).toBe(200);
    expect(done.body).toMatchObject({ status: 'completed', xpEarned: 20 * XP_PER_MINUTE });

    const activity = await LearningActivity.findOne({ userId: learner.id });
    expect(activity).toMatchObject({ feature: 'revision-roulette', kind: 'challenge.completed', minutes: 20 });

    // Completing twice is the same answer and does not log a second time.
    const again = await request(app)
      .post(`/api/roulette/spins/${id}/complete`)
      .set('Cookie', learner.cookie);
    expect(again.body).toMatchObject({ status: 'completed', xpEarned: 20 });
    expect(await LearningActivity.countDocuments({ userId: learner.id })).toBe(1);
  });

  it('is another learner’s business only', async () => {
    scriptEngine();
    const created = await spin(learner.cookie);
    const res = await request(app)
      .post(`/api/roulette/spins/${created.body.id}/complete`)
      .set('Cookie', other.cookie);
    expect(res.status).toBe(404);
  });
});

describe('GET /api/roulette/history', () => {
  it('lists the learner’s recent spins, newest first', async () => {
    scriptEngine();
    await spin(learner.cookie, { minutes: 5 });
    await spin(learner.cookie, { minutes: 10 });
    await spin(other.cookie);

    const res = await request(app).get('/api/roulette/history').set('Cookie', learner.cookie);
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.items[0].minutes).toBe(10);
    expect((await request(app).get('/api/roulette/history').set('Cookie', other.cookie)).body.items).toHaveLength(1);
  });
});

describe('learning profile', () => {
  it('answers both of the wheel’s questions from one read', async () => {
    await recordAttempt({
      userId: learner.id,
      source: 'test-me',
      questions: [
        { topicId: 431, topicName: 'Quadratics', correct: false },
        { topicId: 431, topicName: 'Quadratics', correct: false },
        { topicId: 792, topicName: 'Fractions', correct: true },
        { topicId: 792, topicName: 'Fractions', correct: true },
      ],
    });
    const signals = await getProfileSignals(learner.id);
    expect(signals.weakTopicIds).toEqual([431]);
    expect(signals.recentTopicIds).toEqual(expect.arrayContaining([431, 792]));

    // A topic drops out of "recent" once it is old, but stays weak.
    await LearningMastery.updateOne(
      { userId: learner.id, topicId: 431 },
      { $set: { lastSeenAt: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000) } },
    );
    const later = await getProfileSignals(learner.id);
    expect(later.recentTopicIds).toEqual([792]);
    expect(later.weakTopicIds).toEqual([431]);
  });
});
