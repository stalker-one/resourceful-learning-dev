/**
 * English Hub section content (#961): one document per page, imported by the engine, reviewed,
 * published, served on the page's learner endpoints, with pictures set one by one.
 */

import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../app.js';
import { createMemoryCache } from '../../../core/cache/index.js';
import { loadConfig } from '../../../core/config/index.js';
import { createEngineGateway } from '../../../core/engineGateway/index.js';
import { FakeEngine } from '../../../test/fakeEngine.js';
import { englishHubModule } from '../index.js';
import { EnglishHubArticle, EnglishHubBlock, EnglishHubSection } from '../model.js';
import { EnglishHubSectionContent } from './model.js';

const JWT = process.env.JWT_SECRET || 'test-secret';
const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
let engine: FakeEngine;
let app: ReturnType<typeof createApp>;
let articleId: string;
const adminCookie = () => `admin_token=${jwt.sign({ id: 'admin-1', email: 'a@x.test' }, JWT)}`;
const HUB = '/api/english-hub/articles/macbeth';
const ADMIN = (section: string) => `/api/english-hub/admin/articles/${articleId}/section-content/${section}`;

const CHARACTERS = {
  characters: [
    { key: 'macbeth', name: 'Macbeth', role: 'Tragic hero', imageUrl: '' },
    { key: 'lady-macbeth', name: 'Lady Macbeth', role: 'Wife', imageUrl: '' },
  ],
};

beforeAll(async () => {
  process.env.FEATURES_ENABLED = 'english-hub';
  engine = new FakeEngine();
  await engine.start();
  const config = loadConfig({
    ...process.env,
    ENGINE_BASE_URL: engine.baseUrl,
    ENGINE_SERVICE_SECRET: 'english-hub-sections-secret',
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
  await Promise.all([
    EnglishHubSectionContent.deleteMany({}),
    EnglishHubArticle.deleteMany({}),
    EnglishHubSection.deleteMany({}),
    EnglishHubBlock.deleteMany({}),
  ]);
  const article = await EnglishHubArticle.create({
    title: 'Macbeth',
    author: 'William Shakespeare',
    slug: 'macbeth',
    category: 'shakespeare',
    published: true,
  });
  articleId = String(article._id);
});

async function imported(section: string, data: Record<string, unknown>, jobId = 'job-1') {
  engine.on('POST', '/tools/english-hub/section-import', () => ({ status: 202, json: { jobId } }));
  engine.on('GET', `/jobs/${jobId}`, () => ({
    json: { status: 'succeeded', result: { output: { sectionKey: section, data, warnings: ['one warning'] } } },
  }));
  const started = await request(app)
    .post(`${ADMIN(section)}/import`)
    .set('Cookie', adminCookie())
    .field('template', JSON.stringify({ characters: [] }))
    .attach('file', Buffer.from('Macbeth: a soldier.'), 'characters.docx');
  expect(started.status).toBe(202);
  return request(app).get(ADMIN(section)).set('Cookie', adminCookie());
}

async function publish(section: string) {
  const res = await request(app).patch(ADMIN(section)).set('Cookie', adminCookie()).send({ published: true });
  expect(res.status).toBe(200);
}

describe('section import', () => {
  it('sends the document and template to the engine and keeps the result as a draft', async () => {
    const res = await imported('characters', CHARACTERS);
    expect(res.body).toMatchObject({ sectionKey: 'characters', status: 'draft', hasContent: true, warnings: ['one warning'] });
    expect(res.body.import).toMatchObject({ status: 'succeeded', source: 'characters.docx' });
    const sent = engine.requests.find((r) => r.path === '/tools/english-hub/section-import')!.body as Record<string, unknown>;
    expect(sent).toMatchObject({ articleTitle: 'Macbeth', sectionKey: 'characters', kind: 'play', template: { characters: [] } });
    expect((sent.document as { filename: string }).filename).toBe('characters.docx');

    // Learners see nothing until it is published.
    expect((await request(app).get(`${HUB}/characters`)).status).toBe(404);
  });

  it("tells the engine when the story is a novel (#964)", async () => {
    await EnglishHubArticle.updateOne({ _id: articleId }, { kind: 'novel' }).exec();
    await imported('act-by-act', { acts: [] });
    const sent = engine.requests.find((r) => r.path === '/tools/english-hub/section-import')!.body as Record<string, unknown>;
    expect(sent.kind).toBe('novel');
  });

  it('needs a document and a template', async () => {
    const none = await request(app).post(`${ADMIN('characters')}/import`).set('Cookie', adminCookie()).field('template', '{}');
    expect(none.status).toBe(400);
    const noTemplate = await request(app).post(`${ADMIN('characters')}/import`).set('Cookie', adminCookie()).field('text', 'x');
    expect(noTemplate.status).toBe(400);
    expect((await request(app).get(ADMIN('nope'))).status).toBe(401);
  });

  it('reports a failed job', async () => {
    engine.on('POST', '/tools/english-hub/section-import', () => ({ status: 202, json: { jobId: 'bad' } }));
    engine.on('GET', '/jobs/bad', () => ({ json: { status: 'failed', error: { message: 'Could not read it' } } }));
    await request(app).post(`${ADMIN('themes')}/import`).set('Cookie', adminCookie()).field('template', '{}').field('text', 'x');
    const res = await request(app).get(ADMIN('themes')).set('Cookie', adminCookie());
    expect(res.body.import).toMatchObject({ status: 'failed', error: 'Could not read it' });
  });
});

describe('learners', () => {
  it('get the published page on its own endpoints', async () => {
    await imported('characters', CHARACTERS);
    await publish('characters');
    const list = await request(app).get(`${HUB}/characters`);
    expect(list.status).toBe(200);
    expect(list.body.characters.map((c: { key: string }) => c.key)).toEqual(['macbeth', 'lady-macbeth']);
    expect(list.body.progress).toBeNull();
    const one = await request(app).get(`${HUB}/characters/lady-macbeth`);
    expect(one.body.character.name).toBe('Lady Macbeth');
    expect((await request(app).get(`${HUB}/characters/banquo`)).status).toBe(404);
  });

  it('get an imported Act by Act and Final Quiz', async () => {
    await imported('act-by-act', { acts: [{ key: 'act-1', label: 'Act 1', title: 'The Prophecy', scenes: [] }] });
    await publish('act-by-act');
    const acts = await request(app).get(`${HUB}/acts`);
    expect(acts.body.acts).toEqual([{ key: 'act-1', label: 'Act 1', title: 'The Prophecy' }]);
    const act = await request(app).get(`${HUB}/acts/act-1`);
    expect(act.body.act).toMatchObject({ key: 'act-1', title: 'The Prophecy', quizKey: null });

    const quiz = {
      key: 'final',
      kind: 'final',
      title: 'Final Quiz: Macbeth',
      questions: [
        {
          id: 'q1',
          tag: 'Recall',
          prompt: 'Who kills Duncan?',
          options: [
            { id: 'a', label: 'Macbeth' },
            { id: 'b', label: 'Banquo' },
          ],
          answerId: 'a',
          explanation: 'Macbeth does.',
        },
      ],
    };
    await imported('final-quiz', { quiz }, 'job-2');
    await publish('final-quiz');
    const final = await request(app).get(`${HUB}/quizzes/final`);
    expect(final.status).toBe(200);
    expect(final.body.quiz).toMatchObject({ key: 'final', kind: 'final', title: 'Final Quiz: Macbeth' });
  });
});

describe('re-uploads and shared pictures (#1186)', () => {
  it('keeps the published page live while a re-upload waits as a draft, with its pictures', async () => {
    await imported('characters', { characters: [{ key: 'macbeth', name: 'Macbeth', imageUrl: '/api/uploads/english-hub/macbeth.png' }] });
    await publish('characters');
    await imported('characters', { characters: [{ key: 'macbeth', name: 'Macbeth (new)', imageUrl: '' }] }, 'job-2');
    // Learners still get the published version...
    const live = await request(app).get(`${HUB}/characters`);
    expect(live.status).toBe(200);
    expect(live.body.characters[0].name).toBe('Macbeth');
    // ...and the draft kept the picture.
    const draft = await request(app).get(ADMIN('characters')).set('Cookie', adminCookie());
    expect(JSON.stringify(draft.body)).toContain('/api/uploads/english-hub/macbeth.png');
    // The admin is told the old version is still what learners see.
    expect(draft.body).toMatchObject({ status: 'draft', liveOnSite: true });
    await publish('characters');
    expect((await request(app).get(`${HUB}/characters`)).body.characters[0]).toMatchObject({
      name: 'Macbeth (new)',
      imageUrl: '/api/uploads/english-hub/macbeth.png',
    });
  });

  it('shows a character picture on every page that names the character', async () => {
    await imported('characters', { characters: [{ key: 'lady-macbeth', name: 'Lady Macbeth', imageUrl: '/api/uploads/english-hub/lady.png' }] });
    await publish('characters');
    await imported('quotations', {
      quotations: [
        { key: 'q1', text: 'Unsex me here', speaker: 'Lady Macbeth', characterKey: 'lady-macbeth', imageUrl: '' },
        { key: 'q2', text: 'Fair is foul', speaker: 'Witches', characterKey: 'witches', imageUrl: '' },
        { key: 'q3', text: 'Out, damned spot', characterKey: 'lady-macbeth', imageUrl: '/api/uploads/english-hub/own.png' },
      ],
      practice: [],
    }, 'job-3');
    await publish('quotations');
    const res = await request(app).get(`${HUB}/quotations`);
    expect(res.body.quotations.map((q: { imageUrl: string }) => q.imageUrl)).toEqual([
      '/api/uploads/english-hub/lady.png',
      '',
      '/api/uploads/english-hub/own.png',
    ]);
  });
});

describe('pictures', () => {
  it('sets one picture by its place in the content, and nothing else', async () => {
    await imported('characters', CHARACTERS);
    const res = await request(app)
      .patch(`${ADMIN('characters')}/image`)
      .set('Cookie', adminCookie())
      .send({ path: 'characters.1.imageUrl', url: '/api/uploads/english-hub/lady.png' });
    expect(res.status).toBe(200);
    expect(res.body.data.characters[1].imageUrl).toBe('/api/uploads/english-hub/lady.png');

    const notImage = await request(app)
      .patch(`${ADMIN('characters')}/image`)
      .set('Cookie', adminCookie())
      .send({ path: 'characters.1.name', url: 'x' });
    expect(notImage.status).toBe(400);
    const nowhere = await request(app)
      .patch(`${ADMIN('characters')}/image`)
      .set('Cookie', adminCookie())
      .send({ path: 'characters.9.imageUrl', url: 'x' });
    expect(nowhere.status).toBe(400);
  });
});

describe('Upload Content with AI (#989)', () => {
  it('asks the engine which section a document is for', async () => {
    engine.on('POST', '/tools/english-hub/detect', () => ({
      json: { sectionKey: 'themes', confidence: 0.9, reason: 'Theme studies.', source: 'model' },
    }));
    const res = await request(app)
      .post(`/api/english-hub/admin/articles/${articleId}/ai-upload/detect`)
      .set('Cookie', adminCookie())
      .attach('file', Buffer.from('Ambition'), 'themes.docx');
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ sectionKey: 'themes', source: 'model' });
    const sent = engine.requests.find((r) => r.path === '/tools/english-hub/detect')!.body as Record<string, unknown>;
    expect(sent).toMatchObject({ articleTitle: 'Macbeth', document: { filename: 'themes.docx' } });

    const nothing = await request(app)
      .post(`/api/english-hub/admin/articles/${articleId}/ai-upload/detect`)
      .set('Cookie', adminCookie());
    expect(nothing.status).toBe(400);
  });

  it("saves an admin's edits to a page, even one too big for the default body limit", async () => {
    await imported('characters', CHARACTERS);
    const long = 'x'.repeat(200_000);
    const res = await request(app)
      .patch(`${ADMIN('characters')}/data`)
      .set('Cookie', adminCookie())
      .send({ data: { characters: [{ key: 'macbeth', name: 'Macbeth', role: long, imageUrl: '' }] } });
    expect(res.status).toBe(200);
    expect(res.body.data.characters).toHaveLength(1);
    const row = await EnglishHubSectionContent.findOne({ sectionKey: 'characters' }).lean();
    expect((row!.data as { characters: { role: string }[] }).characters[0]!.role).toHaveLength(200_000);

    const nothing = await request(app).patch(`${ADMIN('themes')}/data`).set('Cookie', adminCookie()).send({ data: {} });
    expect(nothing.status).toBe(400);
  });

  it('publishes the Overview draft into the Overview fields, keeping pictures and filled fields', async () => {
    const section = await EnglishHubSection.create({
      articleId,
      key: 'overview',
      navGroup: 'overview',
      navLabel: 'Overview',
      pageTitle: 'Old title',
    });
    const kept = await EnglishHubBlock.create({
      articleId,
      sectionId: section._id,
      title: 'Old beat',
      imageUrl: '/api/uploads/english-hub/beat.png',
      secondaryHref: 'hub-band:plot',
    });
    const extra = await EnglishHubBlock.create({ articleId, sectionId: section._id, title: 'Old beat 2', secondaryHref: 'hub-band:plot', sortOrder: 1 });
    await EnglishHubArticle.updateOne({ _id: articleId }, { overviewGlance: { revisionTip: 'Keep me' } }).exec();

    await imported('overview', {
      hero: { eyebrow: 'GCSE', title: 'Macbeth at a Glance', description: 'A tragedy of ambition.' },
      keyFacts: { genre: 'Tragedy', year: '1606', characters: '', signatureQuote: '' },
      revisionTip: '',
      themes: ['Ambition', 'Guilt'],
      plot: { title: 'The plot', description: '', beats: [{ label: 'ACT 1', title: 'The prophecy', description: 'Witches.' }] },
      faqs: [{ q: 'Is Macbeth evil?', a: 'It depends.' }],
      sidebarQuote: { text: 'Fair is foul', attribution: 'Witches' },
    });
    const res = await request(app).patch(ADMIN('overview')).set('Cookie', adminCookie()).send({ published: true });
    expect(res.status).toBe(200);
    expect(res.body.applied).toEqual(
      expect.arrayContaining(['Hero banner', 'Key facts', 'Theme chips', 'Plot section', 'FAQ', 'Sidebar quote']),
    );

    const article = await EnglishHubArticle.findById(articleId).lean();
    expect(article!.overviewGlance).toMatchObject({ genre: 'Tragedy', themes: ['Ambition', 'Guilt'], revisionTip: 'Keep me' });
    expect(article!.quoteText).toBe('Fair is foul');
    expect((await EnglishHubSection.findById(section._id).lean())!.pageTitle).toBe('Macbeth at a Glance');
    const beat = await EnglishHubBlock.findById(kept._id).lean();
    expect(beat).toMatchObject({ title: 'The prophecy', eyebrow: 'ACT 1', imageUrl: '/api/uploads/english-hub/beat.png', published: true });
    // A beat the document no longer has is hidden, not deleted.
    expect((await EnglishHubBlock.findById(extra._id).lean())!.published).toBe(false);
  });
});
