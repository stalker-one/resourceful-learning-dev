/**
 * #1001: the Music Video page — a link or an uploaded file chosen by the admin — and its sidebar
 * entry on texts seeded before it existed.
 */

import fs from 'node:fs';
import path from 'node:path';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { UPLOADS_ROOT } from '../../legacy/utils/localUpload.js';
import { englishHubModule } from './index.js';
import { EnglishHubArticle, EnglishHubSection } from './model.js';

const JWT = process.env.JWT_SECRET || 'test-secret';
const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const adminCookie = () => `admin_token=${jwt.sign({ id: 'admin-1', email: 'a@x.test' }, JWT)}`;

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
  await Promise.all([EnglishHubArticle.deleteMany({}), EnglishHubSection.deleteMany({})]);
  const article = await EnglishHubArticle.create({
    title: 'Macbeth',
    author: 'William Shakespeare',
    slug: 'macbeth',
    category: 'shakespeare',
    published: true,
  });
  articleId = String(article._id);
});

const FILE = () => `/api/english-hub/articles/${articleId}/music-video/file`;

describe('the Music Video page', () => {
  it('saves a link, title and intro for learners', async () => {
    const saved = await request(app)
      .patch(`/api/english-hub/articles/${articleId}`)
      .set('Cookie', adminCookie())
      .send({ musicVideo: { title: 'The Macbeth Song', intro: 'The plot in four minutes.', linkUrl: 'https://youtu.be/dQw4w9WgXcQ' } });
    expect(saved.status).toBe(200);

    const page = await request(app).get('/api/english-hub/articles/macbeth');
    expect(page.body.article.musicVideo).toEqual({
      title: 'The Macbeth Song',
      intro: 'The plot in four minutes.',
      source: 'link',
      linkUrl: 'https://youtu.be/dQw4w9WgXcQ',
      fileUrl: '',
    });

    const insecure = await request(app)
      .patch(`/api/english-hub/articles/${articleId}`)
      .set('Cookie', adminCookie())
      .send({ musicVideo: { linkUrl: 'javascript:alert(1)' } });
    expect(insecure.status).toBe(400);
  });

  it('plays an uploaded video file, and goes back to the link when it is removed', async () => {
    const uploaded = await request(app)
      .post(FILE())
      .set('Cookie', adminCookie())
      .attach('file', Buffer.from('fake mp4 bytes'), { filename: 'song.mp4', contentType: 'video/mp4' });
    expect(uploaded.status).toBe(201);
    const { fileUrl, source } = uploaded.body.musicVideo;
    expect(source).toBe('file');
    expect(fileUrl).toMatch(/^\/api\/uploads\/english-hub\/[\w-]+\.mp4$/);
    const onDisk = path.join(UPLOADS_ROOT, fileUrl.replace('/api/uploads/', ''));
    expect(fs.existsSync(onDisk)).toBe(true);
    // The admin's own patch never touches the stored file.
    await request(app)
      .patch(`/api/english-hub/articles/${articleId}`)
      .set('Cookie', adminCookie())
      .send({ musicVideo: { title: 'Song' } });
    expect((await EnglishHubArticle.findById(articleId).lean())?.musicVideo?.filePath).toMatch(/^english-hub\//);

    const removed = await request(app).delete(FILE()).set('Cookie', adminCookie());
    expect(removed.status).toBe(200);
    expect(removed.body.musicVideo).toMatchObject({ source: 'link', fileUrl: '', title: 'Song' });
    expect(fs.existsSync(onDisk)).toBe(false);
  });

  it('refuses a file that is not a video, and learners', async () => {
    const wrong = await request(app)
      .post(FILE())
      .set('Cookie', adminCookie())
      .attach('file', Buffer.from('hello'), { filename: 'notes.txt', contentType: 'text/plain' });
    expect(wrong.status).toBe(400);
    expect(wrong.body.code).toBe('ENGLISH_HUB_VIDEO_TYPE');

    const anonymous = await request(app)
      .post(FILE())
      .attach('file', Buffer.from('x'), { filename: 'a.mp4', contentType: 'video/mp4' });
    expect(anonymous.status).toBe(401);
  });

  it('adds the sidebar entry to a text seeded before it existed', async () => {
    const res = await request(app).get('/api/english-hub/articles/macbeth');
    expect(res.body.nav).toEqual([
      expect.objectContaining({ key: 'music-video', navLabel: 'Music Video', navGroup: 'explore', icon: 'video' }),
    ]);
    // Once only.
    await request(app).get('/api/english-hub/articles/macbeth');
    expect(await EnglishHubSection.countDocuments({ articleId, key: 'music-video' })).toBe(1);
  });
});
