import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { createEngineGateway } from '../../core/engineGateway/index.js';
import Grade from '../../legacy/models/Grade.js';
import KeyStage from '../../legacy/models/KeyStage.js';
import Quiz from '../../legacy/models/Quiz.js';
import QuizAttempt from '../../legacy/models/QuizAttempt.js';
import SchoolSubject from '../../legacy/models/SchoolSubject.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import Topic from '../../legacy/models/Topic.js';
import Unit from '../../legacy/models/Unit.js';
import User from '../../legacy/models/User.js';
import { FakeEngine } from '../../test/fakeEngine.js';
import { skillQuestQuizModule } from './index.js';
import { TopicQuizPool, TopicQuizSession } from './model.js';
import {
  COLD_BATCH,
  mark,
  pick,
  POOL_TARGET,
  QUESTIONS_PER_QUIZ,
  resolveTarget,
  setBackgroundRunner,
} from './service.js';

const SECRET = 'test-engine-secret-0123456789';
const GENERATE = '/tools/skill-quest-quiz/generate';

let engine: FakeEngine;
let app: ReturnType<typeof createApp>;
let learner: { id: string; cookie: string };
let topicId: string;
let adminQuizId: string;

async function signIn(email: string): Promise<{ id: string; cookie: string }> {
  const user = await User.create({
    email,
    password_hash: 'x',
    name: email,
    role: 'student',
    hasActiveSubscription: true,
    subscriptionPlan: 'full-access',
  });
  const token = jwt.sign({ id: user._id.toString(), email }, process.env.JWT_SECRET as string);
  return { id: user._id.toString(), cookie: `student_token=${token}` };
}

/** KS3 → Year 8 → Science → Cells and organisation → Specialised cells, in Mongo. */
async function seedCurriculum(): Promise<void> {
  const keyStage = await KeyStage.create({ key: 'ks3', name: 'KS3' });
  const grade = await Grade.create({ key: 'year-8', name: 'Year 8', keyStageId: keyStage._id });
  const subject = await SchoolSubject.create({
    key: 'science',
    name: 'Science',
    gradeId: grade._id,
  });
  const unit = await Unit.create({
    key: 'cells',
    name: 'Cells and organisation',
    subjectId: subject._id,
    gradeId: grade._id,
  });
  const topic = await Topic.create({
    key: 'specialised-cells',
    name: 'Specialised cells',
    gradeId: grade._id,
    subjectId: subject._id,
    unitId: unit._id,
  });
  topicId = topic._id.toString();

  const quiz = await Quiz.create({
    title: 'Specialised cells',
    subject: 'science',
    unit: 'Cells and organisation',
    topicId: topic._id,
    // Hand-typed questions nobody should be marked against any more. Left where they are.
    questions: [
      { text: 'Typed by an admin', choices: ['a', 'b', 'c', 'd'], correctIndex: 3, explanation: 'x' },
    ],
  });
  adminQuizId = quiz._id.toString();
}

function engineQuestion(n: number) {
  return {
    id: `sq-${n}`,
    type: 'mcq',
    stem: `Which feature helps specialised cell ${n} do its job?`,
    options: [`Right ${n}`, `Wrong a${n}`, `Wrong b${n}`, `Wrong c${n}`],
    correctIndex: 0,
    answer: `Right ${n}`,
    explanation: `Because feature ${n} is what the job needs.`,
    marks: 1,
    difficulty: 'foundation',
  };
}

function batch(count: number, from = 1) {
  return {
    json: {
      questions: Array.from({ length: count }, (_, i) => engineQuestion(from + i)),
      requested: count,
      kept: count,
      model: 'fake',
      promptVersion: 'skill-quest-quiz.topic@1',
    },
  };
}

beforeAll(async () => {
  engine = new FakeEngine();
  await engine.start();
  const config = loadConfig({
    ...process.env,
    ENGINE_BASE_URL: engine.baseUrl,
    ENGINE_SERVICE_SECRET: SECRET,
    FEATURES_ENABLED: 'skill-quest-quiz',
  });
  app = createApp({
    config,
    modules: [skillQuestQuizModule],
    engine: createEngineGateway(config),
    cache: createMemoryCache(),
  });
  learner = await signIn('quizzed@sq.test');
  await seedCurriculum();
});

afterAll(async () => {
  await engine.stop();
  await Promise.all([
    KeyStage.deleteMany({}),
    Grade.deleteMany({}),
    SchoolSubject.deleteMany({}),
    Unit.deleteMany({}),
    Topic.deleteMany({}),
    Quiz.deleteMany({}),
    User.deleteMany({ email: /@sq.test$/ }),
  ]);
});

/**
 * Pool top-ups are detached in production (#698). Collected here instead, so a case can await
 * them: a write landing after its own test has finished is a flake in whatever file runs next.
 */
let background: Array<() => Promise<void>> = [];

/** Run what production would have detached, now, and in order. */
const settle = async () => {
  while (background.length > 0) {
    for (const work of background.splice(0)) await work();
  }
};

beforeEach(async () => {
  engine.requests.length = 0;
  background = [];
  // The thunk is stored rather than called: calling it here would start the top-up *during* the
  // request, which is the one thing this change is meant to stop.
  setBackgroundRunner((work) => {
    background.push(work);
  });
  await Promise.all([
    TopicQuizPool.deleteMany({}),
    TopicQuizSession.deleteMany({}),
    QuizAttempt.deleteMany({}),
    SkillProgress.deleteMany({}),
  ]);
});

describe('resolving what the url points at', () => {
  it('reads the curriculum position off an admin quiz and off a bare topic alike', async () => {
    const viaQuiz = await resolveTarget(adminQuizId);
    const viaTopic = await resolveTarget(topicId);

    for (const target of [viaQuiz, viaTopic]) {
      expect(target).not.toBeNull();
      expect(target!.topicId).toBe(topicId);
      expect(target!.subject).toBe('science');
      expect(target!.labels).toMatchObject({
        keyStage: 'KS3',
        yearGroup: 'Year 8',
        subject: 'Science',
        unit: 'Cells and organisation',
        topic: 'Specialised cells',
      });
    }
    // The id in the url is kept, so a bookmark to an admin quiz stays that url.
    expect(viaQuiz!.id).toBe(adminQuizId);
    expect(viaTopic!.id).toBe(topicId);
  });

  it('is nothing at all for an id that is not a quiz or a topic', async () => {
    expect(await resolveTarget('not-an-id')).toBeNull();
    expect(await resolveTarget('5f2b4c6263da94914a5cfaaa')).toBeNull();
  });
});

describe('starting a quiz', () => {
  it('generates from the curriculum and never sends an answer to the browser', async () => {
    engine.on('POST', GENERATE, () => batch(POOL_TARGET));

    const res = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    expect(res.status).toBe(200);
    expect(res.body.generated).toBe(true);
    expect(res.body.questions).toHaveLength(QUESTIONS_PER_QUIZ);

    const body = JSON.stringify(res.body);
    expect(body).not.toContain('correctIndex');
    expect(body).not.toContain('explanation');
    for (const question of res.body.questions) {
      expect(question.choices).toHaveLength(4);
      expect(question.text).toBeTruthy();
    }

    // The engine was asked about this topic, in the admin curriculum's own words.
    const sent = engine.requests.at(-1)!.body as { labels: Record<string, string> };
    expect(sent.labels).toMatchObject({
      keyStage: 'KS3',
      yearGroup: 'Year 8',
      subject: 'Science',
      unit: 'Cells and organisation',
      topic: 'Specialised cells',
    });
  });

  it('ignores the questions an admin typed, and leaves them alone', async () => {
    engine.on('POST', GENERATE, () => batch(POOL_TARGET));

    const res = await request(app).get(`/api/quizzes/${adminQuizId}`).set('Cookie', learner.cookie);
    expect(res.status).toBe(200);
    expect(JSON.stringify(res.body)).not.toContain('Typed by an admin');

    const untouched = await Quiz.findById(adminQuizId).lean();
    expect(untouched?.questions).toHaveLength(1);
  });

  it('comes back to the same questions on a refresh, without generating again', async () => {
    engine.on('POST', GENERATE, () => batch(COLD_BATCH));

    const first = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    const again = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);

    expect(again.body.sessionId).toBe(first.body.sessionId);
    expect(again.body.questions).toEqual(first.body.questions);
    // Losing your place because the page reloaded is not forgivable; nor is paying twice for it.
    // One call while the learner waited, and nothing on the refresh.
    expect(engine.requests.filter((r) => r.path === GENERATE)).toHaveLength(1);
  });

  it('makes the first learner wait for five questions, not for the whole pool (#698)', async () => {
    engine.on('POST', GENERATE, () => batch(COLD_BATCH));

    const res = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    expect(res.status).toBe(200);

    // What they waited for: one call, for the quiz plus a little headroom — not the pool's twenty.
    const waitedFor = engine.requests.filter((r) => r.path === GENERATE);
    expect(waitedFor).toHaveLength(1);
    expect((waitedFor[0].body as { count: number }).count).toBe(COLD_BATCH);
    expect(COLD_BATCH).toBeLessThan(POOL_TARGET);
  });

  it('fills the pool behind the learner, so the next one waits for nothing', async () => {
    engine.on('POST', GENERATE, () => batch(COLD_BATCH));
    await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);

    const servedWith = await TopicQuizPool.findOne({ topicId }).lean();
    expect(servedWith?.questions.length).toBe(COLD_BATCH);

    // Now let the detached work run, as it would have while the learner was answering.
    engine.on('POST', GENERATE, () => batch(POOL_TARGET, 100));
    await settle();

    const afterTopUp = await TopicQuizPool.findOne({ topicId }).lean();
    expect(afterTopUp?.questions.length).toBe(POOL_TARGET);
  });

  it('serves a thin pool immediately and tops it up afterwards', async () => {
    // Enough to ask, short of POOL_MIN: nobody should wait to fill it.
    engine.on('POST', GENERATE, () => batch(QUESTIONS_PER_QUIZ));
    await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    await settle();
    await TopicQuizSession.deleteMany({});
    engine.requests.length = 0;

    const res = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    expect(res.status).toBe(200);
    // The second learner was served from the pool with no call of their own.
    expect(engine.requests.filter((r) => r.path === GENERATE)).toHaveLength(0);
  });

  it('does not let a failed top-up touch the quiz it was served with', async () => {
    engine.on('POST', GENERATE, () => batch(COLD_BATCH));
    const res = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    expect(res.status).toBe(200);

    engine.on('POST', GENERATE, () => ({ status: 503, json: { error: { code: 'LLM_DOWN', message: 'no' } } }));
    await expect(settle()).rejects.toThrow();

    // The learner's five are still there and still answerable.
    const session = await TopicQuizSession.findById(res.body.sessionId);
    expect(session!.questions).toHaveLength(QUESTIONS_PER_QUIZ);
    expect((await TopicQuizPool.findOne({ topicId }).lean())?.questions.length).toBe(COLD_BATCH);
  });

  it('reuses the pool for the next learner instead of generating again', async () => {
    engine.on('POST', GENERATE, () => batch(POOL_TARGET));
    await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);

    const second = await signIn('second@sq.test');
    engine.requests.length = 0;
    const res = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', second.cookie);

    expect(res.status).toBe(200);
    expect(res.body.questions).toHaveLength(QUESTIONS_PER_QUIZ);
    expect(engine.requests).toHaveLength(0);
  });

  it('says so plainly when nothing can be generated', async () => {
    engine.on('POST', GENERATE, () => ({ status: 503, json: { error: { code: 'LLM_DOWN', message: 'no' } } }));

    const res = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    // Half a quiz would be worse: the learner would be marked on whatever arrived.
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('QUIZ_NOT_READY');
    expect(await TopicQuizSession.countDocuments()).toBe(0);
  });

  it('needs somebody signed in', async () => {
    expect((await request(app).get(`/api/quizzes/${topicId}`)).status).toBe(401);
  });
});

describe('marking it', () => {
  async function start() {
    engine.on('POST', GENERATE, () => batch(POOL_TARGET));
    const res = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    const session = await TopicQuizSession.findById(res.body.sessionId);
    return { res, session: session! };
  }

  it('marks against the stored questions and reports the same shape as before', async () => {
    const { session } = await start();
    const right = (session.questions as Array<{ correctIndex: number }>).map((q) => q.correctIndex);

    const res = await request(app)
      .post(`/api/quizzes/${topicId}/attempt`)
      .set('Cookie', learner.cookie)
      .send({ answers: right });

    expect(res.status).toBe(200);
    expect(res.body.attempt).toMatchObject({
      correct: QUESTIONS_PER_QUIZ,
      total: QUESTIONS_PER_QUIZ,
      scorePct: 100,
      passed: true,
    });
    expect(res.body.review).toHaveLength(QUESTIONS_PER_QUIZ);
    expect(res.body.review[0]).toMatchObject({ qi: 0, isCorrect: true });
    expect(res.body.review[0].explanation).toBeTruthy();

    const attempt = await QuizAttempt.findOne({ userId: learner.id }).lean();
    expect(attempt?.scorePct).toBe(100);

    // The topic is the skill, so progress lands on it without any guessing.
    const progress = await SkillProgress.findOne({ userId: learner.id, skillId: topicId }).lean();
    expect(progress?.status).toBe('champion');
    expect(progress?.points).toBeGreaterThan(0);
  });

  it('cannot be fooled by answers the browser invents', async () => {
    const { session } = await start();
    const wrong = (session.questions as Array<{ correctIndex: number }>).map(
      (q) => (q.correctIndex + 1) % 4,
    );

    const res = await request(app)
      .post(`/api/quizzes/${topicId}/attempt`)
      .set('Cookie', learner.cookie)
      .send({ answers: wrong });

    expect(res.body.attempt).toMatchObject({ correct: 0, scorePct: 0, passed: false });
    expect(res.body.review.every((row: { isCorrect: boolean }) => !row.isCorrect)).toBe(true);
  });

  it('refuses to mark a quiz that was never started', async () => {
    const res = await request(app)
      .post(`/api/quizzes/${topicId}/attempt`)
      .set('Cookie', learner.cookie)
      .send({ answers: [0, 0, 0, 0, 0] });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('QUIZ_SESSION_EXPIRED');
  });

  it('will not mark the same session twice', async () => {
    const { session } = await start();
    const answers = (session.questions as Array<{ correctIndex: number }>).map((q) => q.correctIndex);
    const url = `/api/quizzes/${topicId}/attempt`;

    expect((await request(app).post(url).set('Cookie', learner.cookie).send({ answers })).status).toBe(200);
    expect((await request(app).post(url).set('Cookie', learner.cookie).send({ answers })).status).toBe(409);
  });

  it('gives a retake a different set of questions', async () => {
    engine.on('POST', GENERATE, () => batch(POOL_TARGET));
    const first = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    const session = await TopicQuizSession.findById(first.body.sessionId);
    await request(app)
      .post(`/api/quizzes/${topicId}/attempt`)
      .set('Cookie', learner.cookie)
      .send({ answers: (session!.questions as Array<{ correctIndex: number }>).map((q) => q.correctIndex) });

    const retake = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    expect(retake.body.sessionId).not.toBe(first.body.sessionId);
    const before = first.body.questions.map((q: { text: string }) => q.text);
    const after = retake.body.questions.map((q: { text: string }) => q.text);
    // Sampled from a pool of ten, so the same five in the same order would be a bug, not luck.
    expect(after).not.toEqual(before);
  });
});

describe('what the topic page is told afterwards', () => {
  it('is not started until it is, and then carries the score', async () => {
    const before = await request(app)
      .get(`/api/quizzes/${topicId}/attempt/last`)
      .set('Cookie', learner.cookie);
    expect(before.status).toBe(200);
    expect(before.body).toMatchObject({ attempt: null, status: 'not_started' });

    engine.on('POST', GENERATE, () => batch(POOL_TARGET));
    const started = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    const session = await TopicQuizSession.findById(started.body.sessionId);
    await request(app)
      .post(`/api/quizzes/${topicId}/attempt`)
      .set('Cookie', learner.cookie)
      .send({ answers: (session!.questions as Array<{ correctIndex: number }>).map((q) => q.correctIndex) });

    const after = await request(app)
      .get(`/api/quizzes/${topicId}/attempt/last`)
      .set('Cookie', learner.cookie);
    // The legacy route looks the attempt up by an admin quiz id, which a generated quiz has not
    // got, so the badge used to read "Not yet tested" however many times a learner passed.
    expect(after.body.status).toBe('champion');
    expect(after.body.attempt).toMatchObject({
      correct: QUESTIONS_PER_QUIZ,
      total: QUESTIONS_PER_QUIZ,
      scorePct: 100,
      passed: true,
    });
  });
});

describe('the marking itself', () => {
  const questions = [
    { questionId: 'a', text: 'A', choices: ['w', 'x', 'y', 'z'], correctIndex: 2, explanation: 'because', difficulty: 'foundation' },
    { questionId: 'b', text: 'B', choices: ['w', 'x', 'y', 'z'], correctIndex: 0, explanation: 'because', difficulty: 'foundation' },
  ];

  it('counts a skipped question as wrong without pretending it was answered', () => {
    const marked = mark(questions, [2, null], 70);
    expect(marked).toMatchObject({ correct: 1, total: 2, scorePct: 50, passed: false });
    expect(marked.review[1]).toMatchObject({ yourIndex: null, yourText: '', isCorrect: false });
    expect(marked.review[1].correctText).toBe('w');
  });

  it('ignores an answer that is not a choice at all', () => {
    expect(mark(questions, ['2', 99], 70).correct).toBe(0);
  });

  it('samples without repeating and without asking for more than it has', () => {
    const pool = [1, 2, 3, 4, 5];
    const taken = pick(pool, 3);
    expect(new Set(taken).size).toBe(3);
    expect(pick(pool, 99)).toHaveLength(5);
  });
});

describe('questions that promise a picture (#911)', () => {
  /** The question from the live quiz: four numbers to choose from and no stars on the screen. */
  function starsWithout() {
    return {
      id: 'sq-stars',
      type: 'mcq',
      stem: 'How many stars can you see?',
      options: ['9', '8', '7', '6'],
      correctIndex: 1,
      answer: '8',
      explanation: 'There are 8 stars.',
      marks: 1,
      difficulty: 'foundation',
    };
  }

  function starsWith() {
    return {
      ...starsWithout(),
      visual: { renderType: 'counting_objects', object: 'star', count: 8, columns: 4 },
    };
  }

  it('never serves one with nothing to look at', async () => {
    engine.on('POST', GENERATE, () => ({
      json: {
        // A quiz's worth of good questions plus the broken one, so dropping it still leaves
        // enough to serve and the absence below means something.
        questions: [
          starsWithout(),
          ...Array.from({ length: QUESTIONS_PER_QUIZ }, (_, i) => engineQuestion(i + 1)),
        ],
        requested: QUESTIONS_PER_QUIZ + 1,
        kept: QUESTIONS_PER_QUIZ + 1,
        model: 'fake',
        promptVersion: 'skill-quest-quiz.topic@2',
      },
    }));

    const res = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    expect(res.status).toBe(200);
    const stems = res.body.questions.map((q: { text: string }) => q.text);
    expect(stems).not.toContain('How many stars can you see?');
  });

  it('serves it, with its picture, once the picture is there', async () => {
    engine.on('POST', GENERATE, () => ({
      json: {
        // Exactly a quiz's worth, so every one of them is served: the pool is sampled, and a
        // pool bigger than the quiz would leave this assertion to chance.
        questions: [
          starsWith(),
          ...Array.from({ length: QUESTIONS_PER_QUIZ - 1 }, (_, i) => engineQuestion(i + 1)),
        ],
        requested: QUESTIONS_PER_QUIZ,
        kept: QUESTIONS_PER_QUIZ,
        model: 'fake',
        promptVersion: 'skill-quest-quiz.topic@2',
      },
    }));

    const res = await request(app).get(`/api/quizzes/${topicId}`).set('Cookie', learner.cookie);
    expect(res.status).toBe(200);
    const stars = res.body.questions.find(
      (q: { text: string }) => q.text === 'How many stars can you see?',
    );
    expect(stars).toBeTruthy();
    // The browser is told what to draw. It is not told which option is right.
    expect(stars.visual).toMatchObject({ renderType: 'counting_objects', object: 'star', count: 8 });
    expect(JSON.stringify(res.body)).not.toContain('correctIndex');
  });
});
