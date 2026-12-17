/**
 * #1045: a worksheet in Google Docs is served from our own address as a PDF — inline to print,
 * attached to download — and only when our own content links to it.
 */

import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import Resource from '../../legacy/models/Resource.js';
import Topic from '../../legacy/models/Topic.js';
import { exportUrl, fileProxyModule } from './index.js';

const DOC = '1AbCdEfGhIjKlMnOpQrStUvWxYz0123456789';
const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
let app: ReturnType<typeof createApp>;
let calls: string[] = [];

beforeAll(() => {
  process.env.FEATURES_ENABLED = 'file-proxy';
  const config = loadConfig({ ...process.env, FEATURES_ENABLED: 'file-proxy' });
  app = createApp({ config, modules: [fileProxyModule], engine: null, cache: createMemoryCache() });
});

afterAll(() => {
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  calls = [];
  await Promise.all([Topic.deleteMany({}), Resource.deleteMany({})]);
});

afterEach(() => vi.unstubAllGlobals());

function google(body: string, type: string) {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      calls.push(url);
      return new Response(body, { status: 200, headers: { 'content-type': type } });
    }),
  );
}

async function linkFromTopic() {
  const id = new mongoose.Types.ObjectId();
  await Topic.create({
    key: 'colours',
    name: 'Colours',
    gradeId: id,
    subjectId: id,
    unitId: id,
    resources: { worksheets: [{ title: 'EYFS 1.1', url: `https://docs.google.com/document/d/${DOC}/edit?usp=sharing` }] },
  });
}

describe('Google worksheets as a PDF', () => {
  it('serves a linked Doc as an inline PDF to print, or a download', async () => {
    await linkFromTopic();
    google('%PDF-1.7 fake', 'application/pdf');

    const view = await request(app).get('/api/files/google').query({ kind: 'document', id: DOC, name: 'EYFS 1.1 Colours' });
    expect(view.status).toBe(200);
    expect(view.headers['content-type']).toBe('application/pdf');
    expect(view.headers['content-disposition']).toBe('inline; filename="EYFS 1.1 Colours.pdf"');
    expect(calls).toEqual([`https://docs.google.com/document/d/${DOC}/export?format=pdf`]);

    const save = await request(app).get('/api/files/google').query({ kind: 'document', id: DOC, download: '1' });
    expect(save.headers['content-disposition']).toBe('attachment; filename="worksheet.pdf"');
  });

  it('shows a PDF Google labels as octet-stream, and never hands the preview an attachment (#1047)', async () => {
    await linkFromTopic();
    google('%PDF-1.4 from drive', 'application/octet-stream');
    const pdf = await request(app).get('/api/files/google').query({ kind: 'document', id: DOC });
    expect(pdf.headers['content-type']).toBe('application/pdf');
    expect(pdf.headers['content-disposition']).toMatch(/^inline;/);

    // A Word file in Drive: the preview gets a page pointing to Download, not a download.
    google('PK word bytes', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    const preview = await request(app).get('/api/files/google').query({ kind: 'document', id: DOC, name: 'Place value' });
    expect(preview.status).toBe(200);
    expect(preview.headers['content-type']).toMatch(/^text\/html/);
    expect(preview.headers['content-disposition']).toBeUndefined();
    expect(preview.text).toContain("can't be previewed here");
    expect(preview.text).toContain(`/api/files/google?kind=document&id=${DOC}&download=1&name=Place+value`);

    const save = await request(app).get('/api/files/google').query({ kind: 'document', id: DOC, download: '1' });
    expect(save.headers['content-disposition']).toBe('attachment; filename="worksheet"');
  });

  it('refuses a document our content does not link to, without asking Google', async () => {
    google('%PDF', 'application/pdf');
    const res = await request(app).get('/api/files/google').query({ kind: 'document', id: DOC });
    expect(res.status).toBe(404);
    expect(calls).toEqual([]);
  });

  it('says it is unavailable when Google answers with its sign-in page', async () => {
    await Resource.create({ title: 'Sheet', url: `https://drive.google.com/file/d/${DOC}/view` } as never);
    google('<html>Sign in</html>', 'text/html; charset=utf-8');
    const res = await request(app).get('/api/files/google').query({ kind: 'file', id: DOC });
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('FILE_UNAVAILABLE');
    expect(calls).toEqual([exportUrl('file', DOC)]);
  });

  it('only takes Google document ids', async () => {
    const res = await request(app).get('/api/files/google').query({ kind: 'document', id: '../../etc' });
    expect(res.status).toBe(400);
  });
});
