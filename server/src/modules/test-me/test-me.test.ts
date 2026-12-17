import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { createEngineGateway } from '../../core/engineGateway/index.js';
import {
  getWeakTopicIds,
  getWeakTopics,
  LearningActivity,
  LearningMastery,
  recordAttempt,
} from '../../core/learningProfile/index.js';
import User from '../../legacy/models/User.js';
import { FakeEngine, type FakeRequest } from '../../test/fakeEngine.js';
import { mark, normalise, toNumber } from './marking.js';
import { TestMeSession } from './model.js';
import { testMeModule } from './index.js';

const SECRET = 'test-engine-secret-0123456789';
let engine: FakeEngine;
let app: ReturnType<typeof createApp>;
let learner: { id: string; cookie: string };
let other: { id: string; cookie: string };

/** Test Me is sold under Full Access, so a learner needs a plan to reach it at all (#494). */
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

const CURRICULUM = { keyStage: 'KS3', yearGroup: 'Year 7', subjectId: 9, unitId: 161, topicId: 774 };

const QUESTIONS = [
  {
    id: 't774-1',
    type: 'mcq',
    stem: 'Which is the mode of 2, 3, 3, 7?',
    options: ['2', '3', '7', '12'],
    correctIndex: 1,
    answer: '3',
    explanation: 'The mode is the value that appears most often.',
    marks: 1,
    difficulty: 'foundation',
    topicRef: 774,
    topicName: 'Averages and range',
  },
  {
    id: 't774-2',
    type: 'short',
    stem: 'Find the mean of 6, 8 and 10.',
    answer: '8',
    explanation: 'Add them and divide by three.',
    marks: 1,
    difficulty: 'foundation',
    topicRef: 774,
    topicName: 'Averages and range',
  },
  {
    id: 't774-3',
    type: 'short',
    stem: 'Name the middle value of an ordered list.',
    answer: 'median',
    explanation: 'The median is the middle value.',
    marks: 1,
    difficulty: 'foundation',
    topicRef: 774,
    topicName: 'Averages and range',
  },
];

function scriptEngine(questions = QUESTIONS) {
  engine.on('POST', '/tools/test-me/generate', () => ({
    json: { mode: 'topic', questions, pool: { topics: [774], size: 12, generated: false, promptVersion: 'test-me.pool@1' } },
  }));
  engine.on('POST', '/tools/test-me/outcomes', () => ({ status: 204, json: null }));
}

function userContextOf(req: FakeRequest): Record<string, unknown> {
  return JSON.parse(Buffer.from(req.headers['x-user-context'] as string, 'base64').toString()) as Record<string, unknown>;
}

async function startSession(cookie: string, body: Record<string, unknown> = {}) {
  return request(app)
    .post('/api/test-me/sessions')
    .set('Cookie', cookie)
    .send({ curriculum: CURRICULUM, count: 3, ...body });
}

beforeAll(async () => {
  engine = new FakeEngine();
  await engine.start();
  // `requireFeature` resolves the flag from `process.env.FEATURES_ENABLED` at request time, not
  // from the config handed to `createApp`, so the env has to say so too or every route 404s
  // (#836). Test Me is off by default.
  process.env.FEATURES_ENABLED = 'test-me';
  const config = loadConfig({
    ...process.env,
    ENGINE_BASE_URL: engine.baseUrl,
    ENGINE_SERVICE_SECRET: SECRET,
    FEATURES_ENABLED: 'test-me',
  });
  app = createApp({ config, modules: [testMeModule], engine: createEngineGateway(config), cache: createMemoryCache() });
  learner = await signIn('learner@example.test');
  other = await signIn('other@example.test');
});
afterAll(async () => {
  await engine.stop();
  delete process.env.FEATURES_ENABLED;
});
beforeEach(async () => {
  engine.requests.length = 0;
  await Promise.all([TestMeSession.deleteMany({}), LearningMastery.deleteMany({}), LearningActivity.deleteMany({})]);
});

describe('deterministic marking', () => {
  it('reads the number out of an answer however it is written', () => {
    expect(toNumber('40,000')).toBe(40000);
    expect(toNumber('£12.50')).toBe(12.5);
    expect(toNumber('3/4')).toBe(0.75);
    expect(toNumber('7 cm')).toBe(7);
    expect(toNumber('the mode is 7')).toBe(7);
    expect(toNumber('2, 3 and 4')).toBeNull();
    expect(toNumber('median')).toBeNull();
  });

  it('marks multiple choice by index or by option text', () => {
    const question = { type: 'mcq', expected: '3', options: ['2', '3', '7', '12'], correctIndex: 1 };
    expect(mark({ ...question, given: '1' }).correct).toBe(true);
    expect(mark({ ...question, given: '3' }).correct).toBe(false); // index 3 is "12"
    expect(mark({ ...question, given: 'three' }).correct).toBe(false);
    expect(mark({ ...question, given: '' }).correct).toBe(false);
  });

  it('marks numbers with tolerance and the learner’s own rounding', () => {
    const question = { type: 'short', expected: '8', options: null, correctIndex: null };
    expect(mark({ ...question, given: ' 8 ' }).correct).toBe(true);
    expect(mark({ ...question, given: '8.0' }).correct).toBe(true);
    expect(mark({ ...question, given: '9' }).correct).toBe(false);
    const third = { type: 'short', expected: '7.333333', options: null, correctIndex: null };
    expect(mark({ ...third, given: '7.33' }).correct).toBe(true);
    expect(mark({ ...third, given: '7.4' }).correct).toBe(false);
    expect(mark({ type: 'short', expected: '40,000', given: '40000', options: null, correctIndex: null }).correct).toBe(true);
  });

  it('accepts the same words in another order and asks the engine only when unsure', () => {
    const question = { type: 'short', expected: 'the mode is 7', options: null, correctIndex: null };
    // A number in the expected answer makes it a numeric comparison.
    expect(mark({ ...question, given: '7' }).correct).toBe(true);

    const words = { type: 'short', expected: 'photosynthesis', options: null, correctIndex: null };
    expect(mark({ ...words, given: 'Photosynthesis' }).correct).toBe(true);
    expect(mark({ ...words, given: 'photosynthesus' })).toEqual({ correct: false, needsJudgement: true });
    expect(mark({ ...words, given: 'banana' })).toEqual({ correct: false, needsJudgement: false });

    const sentence = { type: 'short', expected: 'it keeps the plant upright', options: null, correctIndex: null };
    expect(mark({ ...sentence, given: 'keeps plant upright' }).correct).toBe(true);
    expect(mark({ ...sentence, given: 'it makes the flower smell' }).needsJudgement).toBe(true);
  });

  it('marks true/false in whatever words the learner used', () => {
    const question = { type: 'true_false', expected: 'true', options: null, correctIndex: null };
    expect(mark({ ...question, given: 'True' }).correct).toBe(true);
    expect(mark({ ...question, given: 'yes' }).correct).toBe(true);
    expect(mark({ ...question, given: 'no' }).correct).toBe(false);
    expect(normalise('  Yes!  ')).toBe('yes');
  });
});

describe('learning profile', () => {
  it('keeps per-topic counters and ranks the weakest topics', async () => {
    const { xp } = await recordAttempt({
      userId: learner.id,
      source: 'test-me',
      questions: [
        { topicId: 774, topicName: 'Averages and range', correct: true },
        { topicId: 774, topicName: 'Averages and range', correct: false },
        { topicId: 827, topicName: 'Cells', correct: true },
      ],
    });
    expect(xp).toBe(20);
    await recordAttempt({
      userId: learner.id,
      source: 'test-me',
      questions: [
        { topicId: 774, topicName: 'Averages and range', correct: false },
        { topicId: 827, topicName: 'Cells', correct: true },
      ],
    });

    const mastery = await LearningMastery.find({ userId: learner.id }).lean();
    const averages = mastery.find((row) => row.topicId === 774);
    expect(averages).toMatchObject({ attempts: 3, correct: 1, topicName: 'Averages and range' });

    const weak = await getWeakTopics(learner.id);
    expect(weak.map((topic) => topic.topicId)).toEqual([774]); // Cells is 2/2, so not weak
    expect(await getWeakTopicIds(learner.id)).toEqual([774]);
  });
});

describe('POST /api/test-me/sessions', () => {
  it('starts a test and never sends the answers to the browser', async () => {
    scriptEngine();
    const res = await startSession(learner.cookie);
    expect(res.status).toBe(201);
    expect(res.body.mode).toBe('topic');
    expect(res.body.questions).toHaveLength(3);

    const serialised = JSON.stringify(res.body);
    expect(serialised).not.toContain('median'); // the third question's answer
    expect(serialised).not.toContain('appears most often'); // an explanation
    expect(res.body.questions[0].options).toEqual([
      { id: '0', label: '2' },
      { id: '1', label: '3' },
      { id: '2', label: '7' },
      { id: '3', label: '12' },
    ]);

    // The answers are kept server-side for marking.
    const stored = await TestMeSession.findById(res.body.id);
    expect(stored?.questions[2].answer).toBe('median');
    expect(stored?.userId).toBe(learner.id);
  });

  it('never asks a question the learner has already been served', async () => {
    scriptEngine();
    const first = await startSession(learner.cookie);
    scriptEngine();
    await startSession(learner.cookie);
    const second = engine.requests.filter((item) => item.path === '/tools/test-me/generate')[1];
    const body = second.body as { excludeQuestionIds: string[] };
    expect(body.excludeQuestionIds).toEqual(expect.arrayContaining(
      (first.body.questions as Array<{ id: string }>).map((question) => question.id),
    ));
  });

  it('sends the learner’s weak topic ids in weakness mode', async () => {
    scriptEngine();
    await recordAttempt({
      userId: learner.id,
      source: 'test-me',
      questions: [
        { topicId: 774, topicName: 'Averages and range', correct: false },
        { topicId: 774, topicName: 'Averages and range', correct: false },
      ],
    });
    const res = await request(app)
      .post('/api/test-me/sessions')
      .set('Cookie', learner.cookie)
      .send({ mode: 'weaknesses', count: 3 });
    expect(res.status).toBe(201);
    const generate = engine.requests.find((item) => item.path === '/tools/test-me/generate')!;
    expect(userContextOf(generate)).toMatchObject({ weak_topic_ids: [774] });
  });

  it('validates the body and requires a signed-in learner', async () => {
    expect((await request(app).post('/api/test-me/sessions').send({ curriculum: CURRICULUM })).status).toBe(401);
    const noTopic = await request(app).post('/api/test-me/sessions').set('Cookie', learner.cookie).send({});
    expect(noTopic.status).toBe(400);
    expect(noTopic.body.code).toBe('VALIDATION_ERROR');
    expect(engine.requests).toHaveLength(0);
  });

  it('forwards the difficulty the learner chose, and defaults to mixed (#288)', async () => {
    scriptEngine();
    await startSession(learner.cookie, { difficulty: 'higher' });
    const higher = engine.requests.filter((item) => item.path === '/tools/test-me/generate').pop()!;
    expect(higher.body).toMatchObject({ difficulty: 'higher' });

    // Nothing asked for a band before #288, so leaving it out must still be what it always was.
    await startSession(learner.cookie);
    const plain = engine.requests.filter((item) => item.path === '/tools/test-me/generate').pop()!;
    expect(plain.body).toMatchObject({ difficulty: 'mixed' });

    expect((await startSession(learner.cookie, { difficulty: 'impossible' })).status).toBe(400);
  });

  it('forwards a spin that has no year group, and refuses one with no subject (#282)', async () => {
    // Revision Roulette can spin without a year group, so its handoff URL leaves it out. The
    // engine resolves it from the topic, so this must reach the engine rather than 400 here.
    scriptEngine();
    const { yearGroup: _yearGroup, ...spun } = CURRICULUM;
    const sent = await request(app)
      .post('/api/test-me/sessions')
      .set('Cookie', learner.cookie)
      .send({ curriculum: spun, count: 3 });
    expect(sent.status).toBe(201);

    // What the mirror cannot supply is still refused here, with a reason, not as a bare 422.
    const { subjectId: _subjectId, ...short } = CURRICULUM;
    const res = await request(app)
      .post('/api/test-me/sessions')
      .set('Cookie', learner.cookie)
      .send({ curriculum: short, count: 3 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(res.body)).toContain('subjectId');
  });
});

describe('answering and results', () => {
  it('marks each answer, finishes the test and records the attempt', async () => {
    scriptEngine();
    const created = await startSession(learner.cookie);
    const id = created.body.id as string;

    const first = await request(app)
      .post(`/api/test-me/sessions/${id}/answers`)
      .set('Cookie', learner.cookie)
      .send({ questionId: 't774-1', answer: '1', seconds: 12 });
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ correct: true, expected: '3', complete: false, answered: 1, total: 3 });
    expect(first.body.explanation).toContain('appears most often');

    // Answering the same question twice is refused.
    const again = await request(app)
      .post(`/api/test-me/sessions/${id}/answers`)
      .set('Cookie', learner.cookie)
      .send({ questionId: 't774-1', answer: '1' });
    expect(again.status).toBe(409);

    await request(app)
      .post(`/api/test-me/sessions/${id}/answers`)
      .set('Cookie', learner.cookie)
      .send({ questionId: 't774-2', answer: '8' });
    const last = await request(app)
      .post(`/api/test-me/sessions/${id}/answers`)
      .set('Cookie', learner.cookie)
      .send({ questionId: 't774-3', answer: 'mean' });
    expect(last.body).toMatchObject({ correct: false, complete: true });

    const results = await request(app).get(`/api/test-me/sessions/${id}/results`).set('Cookie', learner.cookie);
    expect(results.status).toBe(200);
    expect(results.body).toMatchObject({ score: 2, total: 3, complete: true, xpEarned: 20 });
    expect(results.body.questions[2]).toMatchObject({ correct: false, expected: 'median', given: 'mean' });
    // Multiple choice is answered by index; the review shows the option the learner read.
    expect(results.body.questions[0]).toMatchObject({ given: '3' });
    expect(results.body.recommendation).toMatchObject({ type: 'worksheet', topicId: 774 });
    const handover = new URL(results.body.recommendation.url as string, 'http://x').searchParams;
    expect(Object.fromEntries(handover)).toMatchObject({
      keyStage: CURRICULUM.keyStage,
      yearGroup: CURRICULUM.yearGroup,
      subjectId: String(CURRICULUM.subjectId),
      topicId: '774',
    });

    // The profile learned from it, and the engine was told how its questions did.
    const mastery = await LearningMastery.findOne({ userId: learner.id, topicId: 774 }).lean();
    expect(mastery).toMatchObject({ attempts: 3, correct: 2 });
    const activity = await LearningActivity.findOne({ userId: learner.id });
    expect(activity).toMatchObject({ feature: 'test-me', kind: 'test.completed' });
    const outcomes = engine.requests.find((item) => item.path === '/tools/test-me/outcomes');
    expect((outcomes?.body as { outcomes: Record<string, boolean> }).outcomes).toEqual({
      't774-1': true,
      't774-2': true,
      't774-3': false,
    });
  });

  it('asks the engine to judge a near-miss short answer', async () => {
    scriptEngine();
    engine.on('POST', '/tools/test-me/mark', () => ({
      json: { correct: true, explanation: 'Spelling aside, that is the right idea.' },
    }));
    const created = await startSession(learner.cookie);
    const res = await request(app)
      .post(`/api/test-me/sessions/${created.body.id}/answers`)
      .set('Cookie', learner.cookie)
      .send({ questionId: 't774-3', answer: 'medain' });
    expect(res.body).toMatchObject({ correct: true, explanation: 'Spelling aside, that is the right idea.' });
    expect(engine.requests.some((item) => item.path === '/tools/test-me/mark')).toBe(true);

    // A clearly wrong answer is never sent to the model.
    engine.requests.length = 0;
    const wrong = await request(app)
      .post(`/api/test-me/sessions/${created.body.id}/answers`)
      .set('Cookie', learner.cookie)
      .send({ questionId: 't774-2', answer: '11' });
    expect(wrong.body.correct).toBe(false);
    expect(engine.requests.filter((item) => item.path === '/tools/test-me/mark')).toHaveLength(0);
  });

  it('keeps one learner out of another’s test', async () => {
    scriptEngine();
    const created = await startSession(learner.cookie);
    const id = created.body.id as string;
    expect((await request(app).get(`/api/test-me/sessions/${id}`).set('Cookie', other.cookie)).status).toBe(404);
    expect(
      (await request(app).post(`/api/test-me/sessions/${id}/answers`).set('Cookie', other.cookie).send({ questionId: 't774-1', answer: '1' })).status,
    ).toBe(404);
    expect((await request(app).get(`/api/test-me/sessions/${id}/results`).set('Cookie', other.cookie)).status).toBe(404);
    expect((await request(app).get('/api/test-me/sessions/not-an-id').set('Cookie', learner.cookie)).status).toBe(400);
  });

  it('runs a whole-unit test, whose questions have no topic (#1208)', async () => {
    // The engine leaves `topicRef` unset on a unit's questions (#1109); saving used to fail with a 500.
    scriptEngine(QUESTIONS.map((q, i) => ({ ...q, id: `u161-${i}`, topicRef: null, topicName: 'Statistics' })));
    const unit = { ...CURRICULUM, topicId: undefined };
    const created = await startSession(learner.cookie, { curriculum: unit });
    expect(created.status).toBe(201);
    expect(created.body.questions[0]).toMatchObject({ topicRef: null, topicName: 'Statistics' });
    const generate = engine.requests.find((item) => item.path === '/tools/test-me/generate');
    expect((generate?.body as { curriculum: Record<string, unknown> }).curriculum).toEqual(unit);

    const id = created.body.id as string;
    for (const [questionId, answer] of [['u161-0', '1'], ['u161-1', '11'], ['u161-2', 'median']]) {
      const res = await request(app).post(`/api/test-me/sessions/${id}/answers`).set('Cookie', learner.cookie).send({ questionId, answer });
      expect(res.status).toBe(200);
    }

    const results = await request(app).get(`/api/test-me/sessions/${id}/results`).set('Cookie', learner.cookie);
    expect(results.status).toBe(200);
    expect(results.body).toMatchObject({ score: 2, total: 3, complete: true });
    // The miss belongs to the unit, so the advice is a worksheet on that unit, not a topic.
    expect(results.body.recommendation).toMatchObject({ type: 'worksheet', topicId: null, label: 'Statistics' });
    const handover = Object.fromEntries(new URL(results.body.recommendation.url as string, 'http://x').searchParams);
    expect(handover).toMatchObject({ unitId: '161', subjectId: '9' });
    expect(handover).not.toHaveProperty('topicId');
    // No weak spot is filed against a topic the learner never chose.
    expect(await LearningMastery.countDocuments({ userId: learner.id })).toBe(0);
  });
});

describe('GET /api/test-me/weaknesses', () => {
  it('lists the topics the learner keeps getting wrong', async () => {
    await recordAttempt({
      userId: learner.id,
      source: 'test-me',
      questions: [
        { topicId: 774, topicName: 'Averages and range', correct: false },
        { topicId: 774, topicName: 'Averages and range', correct: false },
      ],
    });
    const res = await request(app).get('/api/test-me/weaknesses').set('Cookie', learner.cookie);
    expect(res.status).toBe(200);
    expect(res.body.items).toMatchObject([{ topicId: 774, topicName: 'Averages and range', attempts: 2 }]);
    expect((await request(app).get('/api/test-me/weaknesses').set('Cookie', other.cookie)).body.items).toEqual([]);
  });
});

describe('GET /api/test-me/history', () => {
  it('lists the learner’s recent tests, newest first', async () => {
    scriptEngine();
    const first = await startSession(learner.cookie, { labels: { topic: 'Averages and range' } });
    await request(app)
      .post(`/api/test-me/sessions/${first.body.id}/answers`)
      .set('Cookie', learner.cookie)
      .send({ questionId: 't774-1', answer: '1' });
    await startSession(learner.cookie);
    await startSession(other.cookie);

    const history = await request(app).get('/api/test-me/history').set('Cookie', learner.cookie);
    expect(history.status).toBe(200);
    expect(history.body.items).toHaveLength(2);
    expect(history.body.items[1]).toMatchObject({ id: first.body.id, score: 1, total: 3, topic: 'Averages and range' });
    expect((await request(app).get('/api/test-me/history').set('Cookie', other.cookie)).body.items).toHaveLength(1);
  });
});
