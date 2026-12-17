import fs from 'fs';
import jwt from 'jsonwebtoken';
import path from 'path';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { loadConfig } from '../../core/config/index.js';
import { UPLOADS_ROOT } from '../../legacy/utils/localUpload.js';
import { englishHubModule } from './index.js';
import { EnglishHubArticle, EnglishHubBlock, EnglishHubSection } from './model.js';

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const JWT = process.env.JWT_SECRET || 'test-secret';

let app: ReturnType<typeof createApp>;
let adminCookie: string;

beforeAll(() => {
  process.env.FEATURES_ENABLED = 'english-hub';
  const config = loadConfig({
    ...process.env,
    FEATURES_ENABLED: 'english-hub',
  });
  app = createApp({ config, modules: [englishHubModule], engine: null });
  const token = jwt.sign({ id: 'admin-1', email: 'admin@example.test' }, JWT);
  adminCookie = `admin_token=${token}`;
});

afterAll(() => {
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await EnglishHubBlock.deleteMany({});
  await EnglishHubSection.deleteMany({});
  await EnglishHubArticle.deleteMany({});
  const dir = path.join(UPLOADS_ROOT, 'english-hub');
  if (fs.existsSync(dir)) {
    for (const name of fs.readdirSync(dir)) {
      fs.unlinkSync(path.join(dir, name));
    }
  }
});

describe('GET /api/english-hub', () => {
  it('lists categories', async () => {
    const res = await request(app).get('/api/english-hub/categories');
    expect(res.status).toBe(200);
    expect(res.body.categories).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: 'shakespeare', label: 'Shakespeare' }),
        expect.objectContaining({ id: 'modern', label: 'Modern Text' }),
      ]),
    );
  });

  it('lists only published articles by default', async () => {
    await EnglishHubArticle.create([
      {
        title: 'Macbeth',
        author: 'William Shakespeare',
        slug: 'macbeth',
        category: 'shakespeare',
        sectionCount: 8,
        fullTextIncluded: true,
        published: true,
      },
      {
        title: 'Draft',
        author: 'Anon',
        slug: 'draft',
        category: 'poetry',
        published: false,
      },
    ]);

    const res = await request(app).get('/api/english-hub/articles');
    expect(res.status).toBe(200);
    expect(res.body.articles).toHaveLength(1);
    expect(res.body.articles[0]).toMatchObject({
      title: 'Macbeth',
      slug: 'macbeth',
      category: 'shakespeare',
      progressPct: 0,
      fullTextIncluded: true,
    });
  });

  it('returns article shell with nav by slug', async () => {
    const created = await request(app)
      .post('/api/english-hub/articles')
      .set('Cookie', adminCookie)
      .field('title', 'Macbeth')
      .field('author', 'Shakespeare')
      .field('category', 'shakespeare');
    expect(created.status).toBe(201);
    expect(created.body.nav.length).toBeGreaterThan(5);

    const ok = await request(app).get('/api/english-hub/articles/macbeth');
    expect(ok.status).toBe(200);
    expect(ok.body.article.title).toBe('Macbeth');
    expect(ok.body.nav.some((n: { key: string }) => n.key === 'overview')).toBe(true);

    const missing = await request(app).get('/api/english-hub/articles/nope');
    expect(missing.status).toBe(404);
  });
});

describe('section page + blocks', () => {
  it('serves overview section with banner and timeline blocks', async () => {
    const created = await request(app)
      .post('/api/english-hub/articles')
      .set('Cookie', adminCookie)
      .field('title', 'Macbeth')
      .field('author', 'Shakespeare')
      .field('category', 'shakespeare')
      .field('quoteText', 'Fair is foul, and foul is fair.')
      .field('quoteAttribution', 'Macbeth');
    const articleId = created.body.article.id as string;

    const sections = await request(app)
      .get(`/api/english-hub/admin/articles/${articleId}/sections`)
      .set('Cookie', adminCookie);
    expect(sections.status).toBe(200);
    const overview = sections.body.sections.find((s: { key: string }) => s.key === 'overview');
    expect(overview).toBeTruthy();

    const bannered = await request(app)
      .post(`/api/english-hub/admin/sections/${overview.id}/banner`)
      .set('Cookie', adminCookie)
      .attach('file', Buffer.from('banner'), { filename: 'plot.png', contentType: 'image/png' });
    expect(bannered.status).toBe(200);
    expect(bannered.body.bannerImageUrl).toMatch(/^\/api\/uploads\/english-hub\//);

    await request(app)
      .patch(`/api/english-hub/admin/sections/${overview.id}`)
      .set('Cookie', adminCookie)
      .send({
        pageTitle: 'Plot Summary',
        pageDescription: 'Follow the story of Macbeth across five acts.',
      });

    const block = await request(app)
      .post(`/api/english-hub/admin/sections/${overview.id}/blocks`)
      .set('Cookie', adminCookie)
      .field('marker', '1')
      .field('markerTone', 'violet')
      .field('eyebrow', 'ACT 1')
      .field('title', 'The Prophecy')
      .field('description', 'Three witches meet Macbeth.')
      .field('primaryLabel', 'Study Act 1 →')
      .field('secondaryLabel', 'Read more →')
      .field('sortOrder', '1')
      .attach('file', Buffer.from('act1'), { filename: 'act1.png', contentType: 'image/png' });
    expect(block.status).toBe(201);
    expect(block.body.imageUrl).toMatch(/^\/api\/uploads\/english-hub\//);

    const page = await request(app).get('/api/english-hub/articles/macbeth/sections/overview');
    expect(page.status).toBe(200);
    expect(page.body.article.quoteText).toContain('Fair is foul');
    expect(page.body.section.pageTitle).toBe('Plot Summary');
    expect(page.body.section.bannerImageUrl).toBeTruthy();
    expect(page.body.blocks).toHaveLength(1);
    expect(page.body.blocks[0]).toMatchObject({ title: 'The Prophecy', marker: '1' });
    expect(page.body.nav.some((n: { key: string }) => n.key === 'characters')).toBe(true);
  });
});

describe('admin article CRUD + image upload', () => {
  it('creates an article with a cover image under uploads/english-hub', async () => {
    const res = await request(app)
      .post('/api/english-hub/articles')
      .set('Cookie', adminCookie)
      .field('title', 'Romeo and Juliet')
      .field('author', 'William Shakespeare')
      .field('category', 'shakespeare')
      .field('sectionCount', '6')
      .field('fullTextIncluded', 'true')
      .attach('file', Buffer.from('fake-png-bytes'), { filename: 'romeo.png', contentType: 'image/png' });

    expect(res.status).toBe(201);
    expect(res.body.article).toMatchObject({
      title: 'Romeo and Juliet',
      slug: 'romeo-and-juliet',
      category: 'shakespeare',
      sectionCount: 6,
      fullTextIncluded: true,
      kind: 'play',
    });
    expect(res.body.article.imageUrl).toMatch(/^\/api\/uploads\/english-hub\//);
    expect(res.body.nav.length).toBeGreaterThan(0);

    const onDisk = path.join(UPLOADS_ROOT, res.body.article.imageUrl.replace(/^\/api\/uploads\//, ''));
    expect(fs.existsSync(onDisk)).toBe(true);
  });

  it('saves whether a story is a play or a novel (#964)', async () => {
    const created = await request(app)
      .post('/api/english-hub/articles')
      .set('Cookie', adminCookie)
      .send({ title: 'A Christmas Carol', author: 'Charles Dickens', category: 'nineteenth-century', kind: 'novel' });
    expect(created.status).toBe(201);
    expect(created.body.article.kind).toBe('novel');

    const patched = await request(app)
      .patch(`/api/english-hub/articles/${created.body.article.id}`)
      .set('Cookie', adminCookie)
      .send({ kind: 'play' });
    expect(patched.body.kind).toBe('play');

    const bad = await request(app)
      .patch(`/api/english-hub/articles/${created.body.article.id}`)
      .set('Cookie', adminCookie)
      .send({ kind: 'poem' });
    expect(bad.status).toBe(400);
  });

  it('rejects create without an admin cookie', async () => {
    const res = await request(app)
      .post('/api/english-hub/articles')
      .send({ title: 'X', author: 'Y', category: 'poetry' });
    expect(res.status).toBe(401);
  });

  it('refuses an image url or path that is not one of ours', async () => {
    // The browser uploads first and names the file back to us (#604), so the server has to say
    // what it accepts. A url anywhere else is one we would store and serve; a path in another
    // feature's folder is one we would delete on the next edit.
    const hotlinked = await request(app)
      .post('/api/english-hub/articles')
      .set('Cookie', adminCookie)
      .send({
        title: 'Hotlinked',
        author: 'Nobody',
        category: 'poetry',
        imageUrl: 'https://example.com/cover.png',
        imagePath: 'english-hub/cover.png',
      });
    expect(hotlinked.status).toBe(400);

    const elsewhere = await request(app)
      .post('/api/english-hub/articles')
      .set('Cookie', adminCookie)
      .send({
        title: 'Other folder',
        author: 'Nobody',
        category: 'poetry',
        imageUrl: '/api/uploads/english-hub/ok.png',
        imagePath: 'worksheets/someone-elses.png',
      });
    expect(elsewhere.status).toBe(400);

    const ours = await request(app)
      .post('/api/english-hub/articles')
      .set('Cookie', adminCookie)
      .send({
        title: 'Ours',
        author: 'Nobody',
        category: 'poetry',
        imageUrl: '/api/uploads/english-hub/1730300000000-abcd1234.png',
        imagePath: 'english-hub/1730300000000-abcd1234.png',
      });
    expect(ours.status).toBe(201);
    expect(ours.body.article.imageUrl).toBe('/api/uploads/english-hub/1730300000000-abcd1234.png');
  });

  it('patches, replaces image, and deletes (removing the file)', async () => {
    const created = await request(app)
      .post('/api/english-hub/articles')
      .set('Cookie', adminCookie)
      .field('title', 'Jane Eyre')
      .field('author', 'Charlotte Brontë')
      .field('category', 'nineteenth-century')
      .attach('file', Buffer.from('v1'), { filename: 'eyre.png', contentType: 'image/png' });
    expect(created.status).toBe(201);
    const id = created.body.article.id as string;
    const firstPath = path.join(UPLOADS_ROOT, created.body.article.imageUrl.replace(/^\/api\/uploads\//, ''));
    expect(fs.existsSync(firstPath)).toBe(true);

    const patched = await request(app)
      .patch(`/api/english-hub/articles/${id}`)
      .set('Cookie', adminCookie)
      .send({
        sectionCount: 10,
        fullTextIncluded: true,
        overviewGlance: {
          genre: 'Tragedy',
          year: 'c. 1606',
          characters: 'Jane, Rochester',
          signatureQuote: 'Reader, I married him.',
          revisionTip: 'Learn five flexible quotes.',
          contextImageUrl: '/api/uploads/english-hub/context.png',
        },
      });
    expect(patched.status).toBe(200);
    expect(patched.body.sectionCount).toBe(10);
    expect(patched.body.overviewGlance).toMatchObject({
      genre: 'Tragedy',
      year: 'c. 1606',
      characters: 'Jane, Rochester',
      signatureQuote: 'Reader, I married him.',
      revisionTip: 'Learn five flexible quotes.',
      contextImageUrl: '/api/uploads/english-hub/context.png',
    });

    // The Overview's top quotes and their pictures are edited here now (#1132).
    const quote = { theme: 'Ambition and downfall', text: 'Vaulting ambition, which o’erleaps itself', who: 'Macbeth', act: 'Act 1', scene: 'Scene 7', meaning: 'He knows.', analysis: 'A leap.', why: 'His own diagnosis.' };
    const quoted = await request(app)
      .patch(`/api/english-hub/articles/${id}`)
      .set('Cookie', adminCookie)
      .send({
        overviewGlance: {
          topQuotes: [
            { ...quote, imageUrl: '/api/uploads/english-hub/quote1.png', imagePath: 'english-hub/quote1.png' },
            { ...quote, text: 'Look like the innocent flower', imageUrl: '/images/ks2-banner.png' },
          ],
        },
      });
    expect(quoted.status).toBe(200);
    expect(quoted.body.overviewGlance.topQuotes).toHaveLength(2);
    expect(quoted.body.overviewGlance.topQuotes[0]).toMatchObject({ ...quote, imageUrl: '/api/uploads/english-hub/quote1.png' });
    expect(quoted.body.overviewGlance.topQuotes[1].imageUrl).toBe('/images/ks2-banner.png');
    // The rest of the glance is untouched by a quotes-only save.
    expect(quoted.body.overviewGlance.genre).toBe('Tragedy');
    for (const imageUrl of ['https://elsewhere.example/x.png', '/images/../secret.png']) {
      const refused = await request(app)
        .patch(`/api/english-hub/articles/${id}`)
        .set('Cookie', adminCookie)
        .send({ overviewGlance: { topQuotes: [{ ...quote, imageUrl }] } });
      expect(refused.status).toBe(400);
    }

    const imaged = await request(app)
      .post(`/api/english-hub/articles/${id}/image`)
      .set('Cookie', adminCookie)
      .attach('file', Buffer.from('v2'), { filename: 'eyre2.png', contentType: 'image/png' });
    expect(imaged.status).toBe(200);
    expect(imaged.body.imageUrl).not.toBe(created.body.article.imageUrl);
    expect(fs.existsSync(firstPath)).toBe(false);

    const secondPath = path.join(UPLOADS_ROOT, imaged.body.imageUrl.replace(/^\/api\/uploads\//, ''));
    expect(fs.existsSync(secondPath)).toBe(true);

    const deleted = await request(app).delete(`/api/english-hub/articles/${id}`).set('Cookie', adminCookie);
    expect(deleted.status).toBe(204);
    expect(fs.existsSync(secondPath)).toBe(false);
    expect(await EnglishHubArticle.countDocuments()).toBe(0);
    expect(await EnglishHubSection.countDocuments()).toBe(0);
  });
});

describe('feature flag', () => {
  it('stays mounted when a tools-only allowlist omits it', async () => {
    // The English Hub is a shipped page rather than an experimental tool, so a production
    // FEATURES_ENABLED that lists only tools must not turn it into Coming Soon (#436, #413).
    // `SHIPPED_PAGE_FLAGS` in core/features is what keeps it on; this is the guard on that.
    const config = loadConfig({ ...process.env, FEATURES_ENABLED: 'tools-hub' });
    const app = createApp({ config, modules: [englishHubModule], engine: null });
    const res = await request(app).get('/api/english-hub/categories');
    expect(res.status).toBe(200);
  });

  // That a module whose flag really is off looks like an unknown path is the registry's
  // behaviour, not this module's, and `modules.test.ts` covers it against `tools-hub`.
});
