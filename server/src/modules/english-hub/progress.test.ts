/**
 * #997: a learner's real progress on each text's card, and the Final Challenge taking Extract
 * walkthrough's place in an older text's sidebar.
 */

import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { englishHubModule } from './index.js';
import { EnglishHubArticle, EnglishHubSection } from './model.js';
import { EnglishHubFullText, EnglishHubReadProgress, EnglishHubScene } from './fullText/model.js';
import { EnglishHubQuiz, EnglishHubQuizAttempt } from './quizzes/model.js';
import { EnglishHubSectionContent } from './sections/model.js';

const JWT = process.env.JWT_SECRET || 'test-secret';
const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const studentCookie = (id = 'learner-1') => `student_token=${jwt.sign({ id, email: `${id}@x.test` }, JWT)}`;

let app: ReturnType<typeof createApp>;
let articleId: string;

beforeAll(() => {
  process.env.FEATURES_ENABLED = 'english-hub';
  const config = loadConfig({ ...process.env, FEATURES_ENABLED: 'english-hub' });
  app = createApp({ config, modules: [englishHubModule], cache: createMemoryCache() });
});

afterAll(() => {
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all(
    [
      EnglishHubArticle,
      EnglishHubSection,
      EnglishHubFullText,
      EnglishHubScene,
      EnglishHubReadProgress,
      EnglishHubQuiz,
      EnglishHubQuizAttempt,
      EnglishHubSectionContent,
    ].map((m) => m.deleteMany({})),
  );
  const article = await EnglishHubArticle.create({
    title: 'Macbeth',
    author: 'William Shakespeare',
    slug: 'macbeth',
    category: 'shakespeare',
    published: true,
  });
  articleId = String(article._id);
});

const question = { id: 'q1', prompt: 'Who?', options: [{ id: 'a', label: 'A' }], answerId: 'a' };

/** Three scenes, an act check and an imported final quiz: five units. */
async function publishedText() {
  await EnglishHubFullText.create({ articleId, kind: 'play', status: 'published', parts: [] });
  await EnglishHubScene.insertMany(
    ['1-1', '1-2', '1-3'].map((key, order) => ({ articleId, key, order, partKey: 'act-1' })),
  );
  await EnglishHubQuiz.create({ articleId, key: 'act-1', kind: 'check', status: 'published', questions: [question] });
  await EnglishHubSectionContent.create({
    articleId,
    sectionKey: 'final-quiz',
    status: 'published',
    data: { quiz: { title: 'Final Quiz', questions: [question] } },
  });
}

describe('progress on a text', () => {
  it('counts the scenes read and quizzes taken by the signed-in learner', async () => {
    await publishedText();
    await EnglishHubReadProgress.create({ userId: 'learner-1', articleId, readSceneKeys: ['1-1', '1-2', 'gone'] });
    await EnglishHubQuizAttempt.create({
      userId: 'learner-1',
      articleId,
      quizKey: 'final',
      kind: 'final',
      correct: 1,
      total: 1,
      xpAwarded: 10,
      answers: [],
    });

    const mine = await request(app).get('/api/english-hub/articles').set('Cookie', studentCookie());
    expect(mine.status).toBe(200);
    // 2 scenes + the final quiz of 5 units; a key no longer in the text does not count.
    expect(mine.body.articles[0].progressPct).toBe(60);

    const page = await request(app).get('/api/english-hub/articles/macbeth').set('Cookie', studentCookie());
    expect(page.body.article.progressPct).toBe(60);

    const someoneElse = await request(app).get('/api/english-hub/articles').set('Cookie', studentCookie('learner-2'));
    expect(someoneElse.body.articles[0].progressPct).toBe(0);
    const signedOut = await request(app).get('/api/english-hub/articles');
    expect(signedOut.body.articles[0].progressPct).toBe(0);
  });

  it('is 0% while nothing is published for the text', async () => {
    const res = await request(app).get('/api/english-hub/articles').set('Cookie', studentCookie());
    expect(res.body.articles[0].progressPct).toBe(0);
  });
});

describe('the Final Challenge in the sidebar', () => {
  it('replaces an older text’s Extract walkthrough entry', async () => {
    await EnglishHubSection.create({
      articleId,
      key: 'extract-walkthrough',
      navGroup: 'exam',
      navLabel: 'Extract walkthrough',
      icon: 'search',
      pageTitle: 'Extract walkthrough',
      sortOrder: 80,
      published: true,
    });

    const res = await request(app).get('/api/english-hub/articles/macbeth');
    expect(res.body.nav.find((n: { key: string }) => n.key === 'extract-walkthrough')).toBeUndefined();
    expect(res.body.nav).toContainEqual(
      expect.objectContaining({ key: 'final-quiz', navLabel: 'Final Challenge', icon: 'trophy', navGroup: 'exam', sortOrder: 80 }),
    );
    const section = await request(app).get('/api/english-hub/articles/macbeth/sections/final-quiz');
    expect(section.status).toBe(200);
    expect(section.body.section.pageTitle).toBe('Final Challenge');
  });
});
