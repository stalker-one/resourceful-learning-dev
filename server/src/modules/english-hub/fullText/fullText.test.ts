/**
 * English Hub full text (#925): import from the engine, review, publish, read, progress.
 *
 * What is worth protecting: nothing reaches a learner until an admin publishes it (and a fresh
 * import takes it back to draft); a finished import is stored once however often it is polled; the
 * learner endpoints answer the #923 shape and a 404 otherwise, so the page keeps its Coming soon;
 * progress belongs to the learner; and an admin can fix a scene without breaking its notes.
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
import { EnglishHubArticle } from '../model.js';
import { EnglishHubFullText, EnglishHubReadProgress, EnglishHubScene } from './model.js';

const SECRET = 'english-hub-full-text-secret';
const JWT = process.env.JWT_SECRET || 'test-secret';
const FLAGS_BEFORE = process.env.FEATURES_ENABLED;

let engine: FakeEngine;
let app: ReturnType<typeof createApp>;
let articleId: string;
const adminCookie = () => `admin_token=${jwt.sign({ id: 'admin-1', email: 'a@x.test' }, JWT)}`;
const studentCookie = (id = 'learner-1') => `student_token=${jwt.sign({ id, email: `${id}@x.test` }, JWT)}`;

const LEARNER = '/api/english-hub/articles/macbeth/full-text';
const ADMIN = () => `/api/english-hub/admin/articles/${articleId}/full-text`;

function line(id: string, text: string, extra: Record<string, unknown> = {}) {
  return { id, kind: 'speech', text, speaker: null, noteId: null, ...extra };
}

/** What the engine's `english-hub` import returns (#924): two acts, three scenes. */
function draft() {
  return {
    articleTitle: 'Macbeth',
    kind: 'play',
    status: 'draft',
    parts: [
      {
        key: 'act-1',
        label: 'Act 1',
        scenes: [
          {
            key: '1-1',
            label: 'Scene 1',
            title: 'The Witches Meet',
            location: 'An open place.',
            lines: [
              { id: 'l1', kind: 'direction', text: 'Thunder and lightning. Enter three Witches.' },
              line('l2', 'When shall we three meet again?', { speaker: 'First Witch' }),
              line('l3', 'Fair is foul, and foul is fair:', { speaker: 'All', noteId: 'n1' }),
            ],
            notes: [
              {
                id: 'n1',
                quote: 'Fair is foul, and foul is fair:',
                meaning: 'Good and bad are confused.',
                simpleEnglish: 'Nothing is what it seems.',
                whyItMatters: 'Appearance versus reality runs through the play.',
                analysis: null,
                related: [{ kind: 'theme', label: 'Themes: Appearance', sectionKey: 'themes' }],
              },
            ],
            recap: {
              whatHappened: 'Three witches plan to meet Macbeth.',
              whyItMatters: 'It opens the play in chaos.',
              quote: 'Fair is foul, and foul is fair:',
              checkHref: null,
            },
          },
          {
            key: '1-2',
            label: 'Scene 2',
            title: 'A Bloody Battle',
            location: 'A camp.',
            lines: [line('l1', 'What bloody man is that?', { speaker: 'Duncan' })],
            notes: [],
            recap: null,
          },
        ],
      },
      {
        key: 'act-2',
        label: 'Act 2',
        scenes: [
          {
            key: '2-1',
            label: 'Scene 1',
            title: 'The Dagger',
            location: 'Inverness.',
            lines: [line('l1', 'Is this a dagger which I see before me,', { speaker: 'Macbeth' })],
            notes: [],
            recap: null,
          },
        ],
      },
    ],
    stats: { parts: 2, scenes: 3, lines: 5, notes: 1 },
    warnings: [],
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
  app = createApp({
    config,
    modules: [englishHubModule],
    engine: createEngineGateway(config),
    cache: createMemoryCache(),
  });
});

afterAll(async () => {
  await engine.stop();
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  engine.requests.length = 0;
  await Promise.all([
    EnglishHubScene.deleteMany({}),
    EnglishHubFullText.deleteMany({}),
    EnglishHubReadProgress.deleteMany({}),
    EnglishHubArticle.deleteMany({}),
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

/** Import the draft through the routes, the way the admin page does. */
async function imported(jobId = 'job-1') {
  engine.on('POST', '/tools/english-hub/import', () => ({ status: 202, json: { jobId, status: 'queued' } }));
  engine.on('GET', `/jobs/${jobId}`, () => ({
    json: { id: jobId, status: 'succeeded', stage: 'done', percent: 100, result: { output: draft() } },
  }));
  const started = await request(app)
    .post(`${ADMIN()}/import`)
    .set('Cookie', adminCookie())
    .field('kind', 'play')
    .field('text', 'ACT I\nSCENE I. An open place.\n…');
  expect(started.status).toBe(202);
  const polled = await request(app).get(`${ADMIN()}/import`).set('Cookie', adminCookie());
  expect(polled.status).toBe(200);
  return polled;
}

async function publish() {
  const res = await request(app).patch(ADMIN()).set('Cookie', adminCookie()).send({ published: true });
  expect(res.status).toBe(200);
}

describe('learners', () => {
  it('get a 404 while there is no text, so the page keeps its Coming soon', async () => {
    const res = await request(app).get(LEARNER);
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('ENGLISH_HUB_FULL_TEXT_NOT_FOUND');
  });

  it('cannot read a draft: an import is a model’s draft until an admin publishes it', async () => {
    await imported();
    expect((await request(app).get(LEARNER)).status).toBe(404);
    expect((await request(app).get(`${LEARNER}/scenes/1-1`)).status).toBe(404);
  });

  it('read the published contents, with progress only when signed in', async () => {
    await imported();
    await publish();

    const signedOut = await request(app).get(LEARNER);
    expect(signedOut.status).toBe(200);
    expect(signedOut.body).toEqual({
      parts: [
        {
          key: 'act-1',
          label: 'Act 1',
          scenes: [
            { key: '1-1', label: 'Scene 1', title: 'The Witches Meet' },
            { key: '1-2', label: 'Scene 2', title: 'A Bloody Battle' },
          ],
        },
        { key: 'act-2', label: 'Act 2', scenes: [{ key: '2-1', label: 'Scene 1', title: 'The Dagger' }] },
      ],
      progress: null,
    });

    const signedIn = await request(app).get(LEARNER).set('Cookie', studentCookie());
    expect(signedIn.body.progress).toEqual({ readSceneKeys: [] });
  });

  it('read one scene with its neighbours and place in the text', async () => {
    await imported();
    await publish();

    const res = await request(app).get(`${LEARNER}/scenes/1-2`);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ prevSceneKey: '1-1', nextSceneKey: '2-1', index: 2, total: 3 });

    const first = (await request(app).get(`${LEARNER}/scenes/1-1`)).body;
    expect(first.prevSceneKey).toBeNull();
    expect(first.scene.lines[0]).toEqual({
      id: 'l1',
      kind: 'direction',
      text: 'Thunder and lightning. Enter three Witches.',
    });
    expect(first.scene.lines[2]).toEqual({
      id: 'l3',
      kind: 'speech',
      speaker: 'All',
      text: 'Fair is foul, and foul is fair:',
      noteId: 'n1',
    });
    expect(first.scene.notes[0].related[0]).toEqual({ kind: 'theme', label: 'Themes: Appearance', sectionKey: 'themes' });
    expect(first.scene.recap.quote).toBe('Fair is foul, and foul is fair:');

    expect((await request(app).get(`${LEARNER}/scenes/9-9`)).status).toBe(404);
  });

  it('record what they have read, each learner their own', async () => {
    await imported();
    await publish();

    const marked = await request(app)
      .post(`${LEARNER}/progress`)
      .set('Cookie', studentCookie())
      .send({ sceneKey: '1-1' });
    expect(marked.status).toBe(200);
    expect(marked.body).toEqual({ readSceneKeys: ['1-1'] });
    // Marking twice does not count twice.
    await request(app).post(`${LEARNER}/progress`).set('Cookie', studentCookie()).send({ sceneKey: '1-1' });

    const mine = await request(app).get(LEARNER).set('Cookie', studentCookie());
    expect(mine.body.progress).toEqual({ readSceneKeys: ['1-1'] });
    const theirs = await request(app).get(LEARNER).set('Cookie', studentCookie('learner-2'));
    expect(theirs.body.progress).toEqual({ readSceneKeys: [] });

    expect((await request(app).post(`${LEARNER}/progress`).send({ sceneKey: '1-1' })).status).toBe(401);
    expect(
      (await request(app).post(`${LEARNER}/progress`).set('Cookie', studentCookie()).send({ sceneKey: '9-9' })).status,
    ).toBe(404);
  });
});

describe('admin import', () => {
  it('sends the text to the engine and stores the draft the first time the job is seen done', async () => {
    const polled = await imported();
    expect(polled.body).toMatchObject({
      status: 'draft',
      stats: { parts: 2, scenes: 3, lines: 5, notes: 1 },
      import: { status: 'succeeded', jobId: 'job-1', percent: 100 },
    });

    const sent = engine.requests.find((r) => r.path === '/tools/english-hub/import')!;
    expect(sent.body).toMatchObject({ articleTitle: 'Macbeth', kind: 'play', withNotes: true });
    expect((sent.body as { text: string }).text).toContain('ACT I');
    expect(await EnglishHubScene.countDocuments({ articleId })).toBe(3);

    // Polled again: nothing to do, and the engine is not asked again.
    const calls = engine.requests.length;
    await request(app).get(`${ADMIN()}/import`).set('Cookie', adminCookie());
    expect(engine.requests.length).toBe(calls);
  });

  it('reports progress while the job runs', async () => {
    engine.on('POST', '/tools/english-hub/import', () => ({ status: 202, json: { jobId: 'job-2' } }));
    engine.on('GET', '/jobs/job-2', () => ({ json: { status: 'running', stage: 'draft', percent: 40 } }));
    await request(app).post(`${ADMIN()}/import`).set('Cookie', adminCookie()).field('text', 'ACT I');

    const res = await request(app).get(`${ADMIN()}/import`).set('Cookie', adminCookie());
    expect(res.body.import).toMatchObject({ status: 'running', percent: 40, stage: 'draft' });
    // A second import while one runs is refused.
    const again = await request(app).post(`${ADMIN()}/import`).set('Cookie', adminCookie()).field('text', 'ACT I');
    expect(again.status).toBe(409);
    // So is publishing a half-imported text.
    const publishing = await request(app).patch(ADMIN()).set('Cookie', adminCookie()).send({ published: true });
    expect(publishing.status).toBe(400);
  });

  it('records a failed job, and a draft in a shape it cannot store', async () => {
    engine.on('POST', '/tools/english-hub/import', () => ({ status: 202, json: { jobId: 'job-3' } }));
    engine.on('GET', '/jobs/job-3', () => ({
      json: { status: 'failed', error: { code: 'ENGLISH_HUB_NO_TEXT', message: 'No acts were recognised' } },
    }));
    await request(app).post(`${ADMIN()}/import`).set('Cookie', adminCookie()).field('text', 'x');
    const failed = await request(app).get(`${ADMIN()}/import`).set('Cookie', adminCookie());
    expect(failed.body.import).toMatchObject({ status: 'failed', error: 'No acts were recognised' });

    engine.on('POST', '/tools/english-hub/import', () => ({ status: 202, json: { jobId: 'job-4' } }));
    engine.on('GET', '/jobs/job-4', () => ({ json: { status: 'succeeded', result: { output: { parts: 'nope' } } } }));
    await request(app).post(`${ADMIN()}/import`).set('Cookie', adminCookie()).field('text', 'x');
    const malformed = await request(app).get(`${ADMIN()}/import`).set('Cookie', adminCookie());
    expect(malformed.body.import.status).toBe('failed');
    expect(await EnglishHubScene.countDocuments({ articleId })).toBe(0);
  });

  it('sends an uploaded document to the engine as base64', async () => {
    engine.on('POST', '/tools/english-hub/import', () => ({ status: 202, json: { jobId: 'job-5' } }));
    const res = await request(app)
      .post(`${ADMIN()}/import`)
      .set('Cookie', adminCookie())
      .field('kind', 'novel')
      .attach('file', Buffer.from('CHAPTER I\nIt was a dark night.'), 'carol.txt');
    expect(res.status).toBe(202);
    const sent = engine.requests.find((r) => r.path === '/tools/english-hub/import')!.body as {
      kind: string;
      document: { filename: string; contentBase64: string };
    };
    expect(sent.kind).toBe('novel');
    expect(sent.document.filename).toBe('carol.txt');
    expect(Buffer.from(sent.document.contentBase64, 'base64').toString()).toContain('CHAPTER I');
  });

  it('needs a source, and only one', async () => {
    const none = await request(app).post(`${ADMIN()}/import`).set('Cookie', adminCookie()).field('kind', 'play');
    expect(none.status).toBe(400);
    const both = await request(app)
      .post(`${ADMIN()}/import`)
      .set('Cookie', adminCookie())
      .field('text', 'ACT I')
      .attach('file', Buffer.from('ACT I'), 'a.txt');
    expect(both.status).toBe(400);
  });

  it('previews the structure through the engine without storing anything', async () => {
    engine.on('POST', '/tools/english-hub/parse', () => ({ json: { ...draft(), warnings: ['front matter'] } }));
    const res = await request(app).post(`${ADMIN()}/preview`).set('Cookie', adminCookie()).field('text', 'ACT I');
    expect(res.status).toBe(200);
    expect(res.body.stats.scenes).toBe(3);
    expect((engine.requests.at(-1)!.body as { withNotes: boolean }).withNotes).toBe(false);
    expect(await EnglishHubScene.countDocuments({ articleId })).toBe(0);
  });

  it('takes a published text back to draft when it is imported again', async () => {
    await imported('job-1');
    await publish();
    expect((await request(app).get(LEARNER)).status).toBe(200);

    await imported('job-6');
    expect((await request(app).get(LEARNER)).status).toBe(404);
  });

  it('is for admins only', async () => {
    expect((await request(app).get(ADMIN())).status).toBe(401);
    expect((await request(app).post(`${ADMIN()}/import`).field('text', 'x')).status).toBe(401);
  });
});

describe('admin edits', () => {
  it('retitles a scene, and the contents follow', async () => {
    await imported();
    const res = await request(app)
      .patch(`${ADMIN()}/scenes/1-1`)
      .set('Cookie', adminCookie())
      .send({ title: 'Three Witches' });
    expect(res.status).toBe(200);
    const text = await request(app).get(ADMIN()).set('Cookie', adminCookie());
    expect(text.body.parts[0].scenes[0].title).toBe('Three Witches');
  });

  it('fixes a line', async () => {
    await imported();
    const res = await request(app)
      .patch(`${ADMIN()}/scenes/1-1/lines/l2`)
      .set('Cookie', adminCookie())
      .send({ text: 'When shall we three meet again', speaker: 'First Witch' });
    expect(res.body.scene.lines[1]).toMatchObject({ text: 'When shall we three meet again', speaker: 'First Witch' });
    expect(
      (await request(app).patch(`${ADMIN()}/scenes/1-1/lines/l99`).set('Cookie', adminCookie()).send({ text: 'x' }))
        .status,
    ).toBe(404);
  });

  it('adds, moves and deletes notes without leaving a line pointing at nothing', async () => {
    await imported();
    const body = {
      lineId: 'l2',
      quote: 'When shall we three meet again?',
      meaning: 'They plan their next meeting.',
      simpleEnglish: 'When do we meet next?',
      whyItMatters: 'It sets up the meeting with Macbeth.',
      related: [],
    };
    const added = await request(app).put(`${ADMIN()}/scenes/1-1/notes/new`).set('Cookie', adminCookie()).send(body);
    expect(added.status).toBe(201);
    expect(added.body.noteId).toBe('n2');
    expect(added.body.scene.lines[1].noteId).toBe('n2');

    // A line that already has a note is refused rather than silently orphaning that note.
    const clash = await request(app)
      .put(`${ADMIN()}/scenes/1-1/notes/n2`)
      .set('Cookie', adminCookie())
      .send({ ...body, lineId: 'l3' });
    expect(clash.status).toBe(409);

    const removed = await request(app).delete(`${ADMIN()}/scenes/1-1/notes/n1`).set('Cookie', adminCookie());
    expect(removed.status).toBe(204);
    const moved = await request(app)
      .put(`${ADMIN()}/scenes/1-1/notes/n2`)
      .set('Cookie', adminCookie())
      .send({ ...body, lineId: 'l3' });
    expect(moved.status).toBe(200);
    const lines = moved.body.scene.lines as { id: string; noteId?: string }[];
    expect(lines.find((l) => l.id === 'l3')?.noteId).toBe('n2');
    expect(lines.find((l) => l.id === 'l2')?.noteId).toBeUndefined();

    const text = await request(app).get(ADMIN()).set('Cookie', adminCookie());
    expect(text.body.stats.notes).toBe(1);
  });

  it('unpublishes and removes a text', async () => {
    await imported();
    await publish();
    await request(app).patch(ADMIN()).set('Cookie', adminCookie()).send({ published: false });
    expect((await request(app).get(LEARNER)).status).toBe(404);

    expect((await request(app).delete(ADMIN()).set('Cookie', adminCookie())).status).toBe(204);
    expect(await EnglishHubScene.countDocuments({ articleId })).toBe(0);
    expect((await request(app).get(ADMIN()).set('Cookie', adminCookie())).status).toBe(404);
  });
});
