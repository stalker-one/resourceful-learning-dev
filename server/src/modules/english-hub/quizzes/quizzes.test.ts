/**
 * English Hub quizzes and Act by Act (#928).
 *
 * What is worth protecting: learners see published quizzes only (a 404 otherwise, so the page
 * hides its quiz step); grading happens here, and XP is awarded once per quiz however often it is
 * retaken; completion belongs to the learner and survives signing out; generated quizzes are
 * stored once as drafts; and Act by Act is the published full text, act by act.
 */

import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../app.js';
import { createMemoryCache } from '../../../core/cache/index.js';
import { loadConfig } from '../../../core/config/index.js';
import { createEngineGateway } from '../../../core/engineGateway/index.js';
import { FakeEngine } from '../../../test/fakeEngine.js';
import { EnglishHubFullText, EnglishHubReadProgress, EnglishHubScene } from '../fullText/model.js';
import { saveDraft } from '../fullText/service.js';
import { importDraft } from '../fullText/schemas.js';
import { englishHubModule } from '../index.js';
import { EnglishHubArticle } from '../model.js';
import { EnglishHubSectionContent } from '../sections/model.js';
import { EnglishHubQuiz, EnglishHubQuizAttempt, EnglishHubQuizGeneration } from './model.js';

const SECRET = 'english-hub-quiz-secret';
const JWT = process.env.JWT_SECRET || 'test-secret';
const FLAGS_BEFORE = process.env.FEATURES_ENABLED;

let engine: FakeEngine;
let app: ReturnType<typeof createApp>;
let articleId: string;
const adminCookie = () => `admin_token=${jwt.sign({ id: 'admin-1', email: 'a@x.test' }, JWT)}`;
const studentCookie = (id = 'learner-1') => `student_token=${jwt.sign({ id, email: `${id}@x.test` }, JWT)}`;

const HUB = '/api/english-hub/articles/macbeth';
const ADMIN = () => `/api/english-hub/admin/articles/${articleId}/quizzes`;

function scene(key: string, label: string, title: string, speaker: string, text: string, note = true) {
  return {
    key,
    label,
    title,
    location: '',
    lines: [{ id: 'l1', kind: 'speech', speaker, text, noteId: note ? 'n1' : null }],
    notes: note
      ? [
          {
            id: 'n1',
            quote: text,
            meaning: `What ${key} means.`,
            simpleEnglish: 'Simply.',
            whyItMatters: 'It matters.',
            analysis: `Analysis of ${key}.`,
            related: [{ kind: 'theme', label: 'Themes: Ambition', sectionKey: 'themes' }],
          },
        ]
      : [],
    recap: { whatHappened: `Events of ${key}. More detail.`, whyItMatters: `Why ${key} matters.`, quote: text, checkHref: null },
  };
}

const TEXT = importDraft.parse({
  articleTitle: 'Macbeth',
  kind: 'play',
  status: 'draft',
  parts: [
    {
      key: 'act-1',
      label: 'Act 1',
      scenes: [
        scene('1-1', 'Scene 1', 'The Witches Meet', 'All', 'Fair is foul, and foul is fair'),
        scene('1-2', 'Scene 2', 'A Bloody Battle', 'Duncan', 'What bloody man is that?', false),
      ],
    },
    { key: 'act-2', label: 'Act 2', scenes: [scene('2-1', 'Scene 1', 'The Dagger', 'Macbeth', 'Is this a dagger')] },
  ],
  stats: { parts: 2, scenes: 3, lines: 3, notes: 2 },
  warnings: [],
});

function engineQuiz(key: string, kind: 'check' | 'final', n: number) {
  return {
    key,
    kind,
    title: kind === 'check' ? `Quick Check: ${key}` : 'Final Quiz: Macbeth',
    status: 'draft',
    warnings: [],
    questions: Array.from({ length: n }, (_, i) => ({
      id: `q${i + 1}`,
      tag: 'Recall',
      prompt: `Question ${i + 1} on ${key}?`,
      options: [
        { id: 'a', label: `Wrong ${i}` },
        { id: 'b', label: `Right ${i}` },
        { id: 'c', label: `Wrong two ${i}` },
        { id: 'd', label: `Wrong three ${i}` },
      ],
      answerId: 'b',
      explanation: 'Because.',
      takeaway: null,
      sceneKey: key === 'act-2' ? '2-1' : '1-1',
    })),
  };
}

beforeAll(async () => {
  process.env.FEATURES_ENABLED = 'english-hub';
  engine = new FakeEngine();
  await engine.start();
  const config = loadConfig({
    ...process.env,
    ENGINE_BASE_URL: engine.baseUrl,
    ENGINE_SERVICE_SECRET: SECRET,
    FEATURES_ENABLED: 'english-hub',
  });
  app = createApp({ config, modules: [englishHubModule], engine: createEngineGateway(config), cache: createMemoryCache() });
});

afterAll(async () => {
  await engine.stop();
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  engine.requests.length = 0;
  await Promise.all(
    [EnglishHubScene, EnglishHubFullText, EnglishHubReadProgress, EnglishHubQuiz, EnglishHubQuizAttempt, EnglishHubQuizGeneration, EnglishHubSectionContent, EnglishHubArticle].map(
      (model) => model.deleteMany({}),
    ),
  );
  const article = await EnglishHubArticle.create({
    title: 'Macbeth',
    author: 'William Shakespeare',
    slug: 'macbeth',
    category: 'shakespeare',
    published: true,
  });
  articleId = String(article._id);
  await saveDraft(article._id, TEXT, 'job-text');
});

async function publishText() {
  await EnglishHubFullText.updateOne({ articleId }, { $set: { status: 'published' } });
}

/** Generate through the routes, as the admin page does, and return the polled list. */
async function generated() {
  engine.on('POST', '/tools/english-hub/quizzes', () => ({ status: 202, json: { jobId: 'quiz-job' } }));
  engine.on('GET', '/jobs/quiz-job', () => ({
    json: {
      status: 'succeeded',
      result: {
        output: {
          quizzes: [engineQuiz('act-1', 'check', 5), engineQuiz('act-2', 'check', 6), engineQuiz('final', 'final', 10)],
          warnings: [],
        },
      },
    },
  }));
  const started = await request(app).post(`${ADMIN()}/generate`).set('Cookie', adminCookie()).send({});
  expect(started.status).toBe(202);
  return request(app).get(ADMIN()).set('Cookie', adminCookie());
}

async function publishQuiz(key: string) {
  const res = await request(app).patch(`${ADMIN()}/${key}`).set('Cookie', adminCookie()).send({ published: true });
  expect(res.status).toBe(200);
}

describe('Act by Act from the full text', () => {
  it('is a 404 until the text is published', async () => {
    expect((await request(app).get(`${HUB}/acts`)).status).toBe(404);
  });

  it('lists the acts, with progress only when signed in', async () => {
    await publishText();
    const res = await request(app).get(`${HUB}/acts`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      acts: [
        { key: 'act-1', label: 'Act 1', title: 'The Witches Meet' },
        { key: 'act-2', label: 'Act 2', title: 'The Dagger' },
      ],
      progress: null,
    });
    const mine = await request(app).get(`${HUB}/acts`).set('Cookie', studentCookie());
    expect(mine.body.progress).toEqual({ completedActKeys: [] });
  });

  it('builds an act from its scenes, recaps and notes', async () => {
    await publishText();
    const res = await request(app).get(`${HUB}/acts/act-1`);
    expect(res.status).toBe(200);
    const act = res.body.act;
    expect(act).toMatchObject({ key: 'act-1', label: 'Act 1', heading: 'Act 1', quizKey: null });
    expect(act.summary).toBe('Events of 1-1. Events of 1-2.');
    expect(act.scenes[0]).toMatchObject({
      sceneKey: '1-1',
      title: 'The Witches Meet',
      blurb: 'Events of 1-1.',
      whyItMatters: 'Why 1-1 matters.',
      quote: { text: 'Fair is foul, and foul is fair', speaker: 'All' },
      keyAnalysis: 'Analysis of 1-1.',
      themes: ['Ambition'],
      characters: [{ name: 'All', imageUrl: '' }],
    });
    expect(act.quotes).toEqual([
      expect.objectContaining({ text: 'Fair is foul, and foul is fair', speaker: 'All', sceneKey: '1-1', usefulFor: ['Ambition'] }),
    ]);
    expect((await request(app).get(`${HUB}/acts/act-9`)).status).toBe(404);
  });

  it('sends each scene recap on to its act', async () => {
    await publishText();
    const res = await request(app).get(`${HUB}/full-text/scenes/2-1`);
    expect(res.body.scene.recap.checkHref).toBe('/english-hub/macbeth/act-by-act?act=act-2');
  });
});

describe('generating quizzes', () => {
  it('sends the stored text to the engine and stores the quizzes once, as drafts', async () => {
    const res = await generated();
    expect(res.status).toBe(200);
    expect(res.body.generation).toMatchObject({ status: 'succeeded', percent: 100 });
    expect(res.body.quizzes).toEqual([
      { key: 'act-1', kind: 'check', title: 'Quick Check: act-1', status: 'draft', questionCount: 5 },
      { key: 'act-2', kind: 'check', title: 'Quick Check: act-2', status: 'draft', questionCount: 6 },
      { key: 'final', kind: 'final', title: 'Final Quiz: Macbeth', status: 'draft', questionCount: 10 },
    ]);

    const sent = engine.requests.find((r) => r.path === '/tools/english-hub/quizzes')!.body as {
      parts: { key: string; scenes: { key: string; lines: unknown[] }[] }[];
      includeFinal: boolean;
    };
    expect(sent.includeFinal).toBe(true);
    expect(sent.parts.map((p) => p.key)).toEqual(['act-1', 'act-2']);
    expect(sent.parts[0]!.scenes.map((s) => s.key)).toEqual(['1-1', '1-2']);

    const calls = engine.requests.length;
    await request(app).get(ADMIN()).set('Cookie', adminCookie());
    expect(engine.requests.length).toBe(calls);
  });

  it('needs an imported text, and refuses a second run while one is going', async () => {
    await EnglishHubScene.deleteMany({});
    await EnglishHubFullText.deleteMany({});
    expect((await request(app).post(`${ADMIN()}/generate`).set('Cookie', adminCookie()).send({})).status).toBe(400);

    await saveDraft(articleId, TEXT, 'job-text');
    engine.on('POST', '/tools/english-hub/quizzes', () => ({ status: 202, json: { jobId: 'slow' } }));
    engine.on('GET', '/jobs/slow', () => ({ json: { status: 'running', percent: 30, stage: 'draft' } }));
    await request(app).post(`${ADMIN()}/generate`).set('Cookie', adminCookie()).send({});
    const polled = await request(app).get(ADMIN()).set('Cookie', adminCookie());
    expect(polled.body.generation).toMatchObject({ status: 'running', percent: 30 });
    expect((await request(app).post(`${ADMIN()}/generate`).set('Cookie', adminCookie()).send({})).status).toBe(409);
  });

  it('is for admins only', async () => {
    expect((await request(app).get(ADMIN())).status).toBe(401);
  });
});

describe('learners taking a quiz', () => {
  it('cannot see a draft; a published quiz appears on its act', async () => {
    await publishText();
    await generated();
    expect((await request(app).get(`${HUB}/quizzes/act-1`)).status).toBe(404);

    await publishQuiz('act-1');
    const quiz = await request(app).get(`${HUB}/quizzes/act-1`);
    expect(quiz.status).toBe(200);
    expect(quiz.body.quiz).toMatchObject({ key: 'act-1', kind: 'check', title: 'Quick Check: act-1' });
    expect(quiz.body.quiz.questions[0]).toEqual({
      id: 'q1',
      tag: 'Recall',
      prompt: 'Question 1 on act-1?',
      options: expect.any(Array),
      answerId: 'b',
      explanation: 'Because.',
    });
    expect((await request(app).get(`${HUB}/acts/act-1`)).body.act.quizKey).toBe('act-1');
    expect((await request(app).get(`${HUB}/acts/act-2`)).body.act.quizKey).toBeNull();
  });

  it('is graded here, with XP once and completion that sticks', async () => {
    await publishText();
    await generated();
    await publishQuiz('act-1');
    const answers = [
      { questionId: 'q1', optionId: 'b' },
      { questionId: 'q2', optionId: 'b' },
      { questionId: 'q3', optionId: 'a' },
      { questionId: 'q4', optionId: 'b' },
      { questionId: 'q5', optionId: 'c' },
    ];
    const first = await request(app).post(`${HUB}/quizzes/act-1/attempts`).set('Cookie', studentCookie()).send({ answers });
    expect(first.status).toBe(200);
    expect(first.body).toEqual({ correct: 3, total: 5, xpAwarded: 30, completedKeys: ['act-1'] });

    const again = await request(app).post(`${HUB}/quizzes/act-1/attempts`).set('Cookie', studentCookie()).send({ answers });
    expect(again.body).toMatchObject({ correct: 3, xpAwarded: 0, completedKeys: ['act-1'] });

    const acts = await request(app).get(`${HUB}/acts`).set('Cookie', studentCookie());
    expect(acts.body.progress).toEqual({ completedActKeys: ['act-1'] });
    const someoneElse = await request(app).get(`${HUB}/acts`).set('Cookie', studentCookie('learner-2'));
    expect(someoneElse.body.progress).toEqual({ completedActKeys: [] });

    expect((await request(app).post(`${HUB}/quizzes/act-1/attempts`).send({ answers })).status).toBe(401);
    expect(
      (await request(app).post(`${HUB}/quizzes/act-2/attempts`).set('Cookie', studentCookie()).send({ answers })).status,
    ).toBe(404);
  });
});

describe('an uploaded Final Challenge (#1231)', () => {
  function uploaded(n: number, id: (i: number) => string = (i) => `q${i}`) {
    return Array.from({ length: n }, (_, k) => ({
      id: id(k + 1),
      tag: 'Recall',
      prompt: `Uploaded question ${k + 1}?`,
      options: ['a', 'b', 'c', 'd'].map((o) => ({ id: o, label: `Option ${o}` })),
      answerId: 'a',
      explanation: 'From the document.',
    }));
  }

  async function publishUpload(questions: unknown[]) {
    const data = { quiz: { key: 'final', kind: 'final', title: 'Final Challenge: Macbeth', questions } };
    await EnglishHubSectionContent.create({ articleId, sectionKey: 'final-quiz', status: 'published', data, liveData: data });
  }

  it('shows every uploaded question, even when a generated final is published', async () => {
    await publishText();
    await generated();
    await publishQuiz('final');
    expect((await request(app).get(`${HUB}/quizzes/final`)).body.quiz.questions).toHaveLength(10);

    await publishUpload(uploaded(36));
    const quiz = await request(app).get(`${HUB}/quizzes/final`);
    expect(quiz.body.quiz.questions).toHaveLength(36);
    expect(quiz.body.quiz.questions[35].prompt).toBe('Uploaded question 36?');

    const answers = Array.from({ length: 36 }, (_, k) => ({ questionId: `q${k + 1}`, optionId: 'a' }));
    const graded = await request(app).post(`${HUB}/quizzes/final/attempts`).set('Cookie', studentCookie()).send({ answers });
    expect(graded.status).toBe(200);
    expect(graded.body).toMatchObject({ correct: 36, total: 36 });
  });

  it('numbers the questions afresh when two share an id', async () => {
    await publishText();
    await publishUpload(uploaded(4, (i) => `q${((i - 1) % 2) + 1}`));
    const ids = (await request(app).get(`${HUB}/quizzes/final`)).body.quiz.questions.map((q: { id: string }) => q.id);
    expect(ids).toEqual(['q1', 'q2', 'q3', 'q4']);
  });
});

describe('admin review', () => {
  it('edits, reorders and removes questions, and removes a quiz', async () => {
    await generated();
    const edited = await request(app)
      .put(`${ADMIN()}/act-1/questions/q1`)
      .set('Cookie', adminCookie())
      .send({
        tag: 'Analysis',
        prompt: 'A better question?',
        options: [
          { id: 'a', label: 'One' },
          { id: 'b', label: 'Two' },
          { id: 'c', label: 'Three' },
          { id: 'd', label: 'Four' },
        ],
        answerId: 'c',
        explanation: 'Clearer.',
      });
    expect(edited.status).toBe(200);
    expect(edited.body.quiz.questions[0]).toMatchObject({ prompt: 'A better question?', answerId: 'c', sceneKey: '1-1' });

    const badAnswer = await request(app)
      .put(`${ADMIN()}/act-1/questions/q1`)
      .set('Cookie', adminCookie())
      .send({ tag: 'Recall', prompt: 'x?', options: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }], answerId: 'z', explanation: '' });
    expect(badAnswer.status).toBe(400);

    const reordered = await request(app)
      .patch(`${ADMIN()}/act-1`)
      .set('Cookie', adminCookie())
      .send({ order: ['q5', 'q4', 'q3', 'q2', 'q1'] });
    expect(reordered.body.quiz.questions.map((q: { id: string }) => q.id)).toEqual(['q5', 'q4', 'q3', 'q2', 'q1']);
    expect(
      (await request(app).patch(`${ADMIN()}/act-1`).set('Cookie', adminCookie()).send({ order: ['q1'] })).status,
    ).toBe(400);

    const trimmed = await request(app).delete(`${ADMIN()}/act-1/questions/q5`).set('Cookie', adminCookie());
    expect(trimmed.body.quiz.questions).toHaveLength(4);

    expect((await request(app).delete(`${ADMIN()}/final`).set('Cookie', adminCookie())).status).toBe(204);
    const list = await request(app).get(ADMIN()).set('Cookie', adminCookie());
    expect(list.body.quizzes.map((q: { key: string }) => q.key)).toEqual(['act-1', 'act-2']);
  });
});
