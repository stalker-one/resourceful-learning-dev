import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { authModule } from '../auth/index.js';
import { testApp } from '../../test/app.js';
import { toolsHubModule } from './index.js';
import { ToolSuggestion, ToolSuggestionComment } from './suggestions-model.js';

let app: ReturnType<typeof createApp>;
let adminCookie: string;

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const JWT = process.env.JWT_SECRET || 'test-secret';

function cookiesOf(res: request.Response): Record<string, string> {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const out: Record<string, string> = {};
  for (const line of raw ?? []) {
    const [pair] = line.split(';');
    const index = pair.indexOf('=');
    out[pair.slice(0, index)] = pair.slice(index + 1);
  }
  return out;
}

function cookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

beforeAll(() => {
  process.env.FEATURES_ENABLED = 'tools-hub';
  const config = loadConfig({
    ...process.env,
    ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
    FEATURES_ENABLED: 'tools-hub',
  });
  app = createApp({
    config,
    modules: [authModule, toolsHubModule],
    engine: null,
    cache: createMemoryCache(),
  });
  adminCookie = `admin_token=${jwt.sign({ id: 'admin-1', email: 'admin@example.test' }, JWT)}`;
});

afterAll(() => {
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all([ToolSuggestion.deleteMany({}), ToolSuggestionComment.deleteMany({})]);
});

async function signInStudent(email = `learner-${Date.now()}@example.test`) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'correct horse battery', name: 'Learner', role: 'student' });
  expect([200, 201]).toContain(res.status);
  return { cookie: cookieHeader(cookiesOf(res)), id: res.body.user.id as string };
}

describe('tool-suggestions', () => {
  it('does not break admin login on the legacy route', async () => {
    const { app: fullApp } = testApp({ FEATURES_ENABLED: 'tools-hub' });
    const res = await request(fullApp).post('/api/admin/login').send({});
    expect(res.status).toBe(401);
    expect(res.body).toMatchObject({ success: false, message: 'Invalid credentials' });
  });

  it('hides unmoderated suggestions from other learners', async () => {
    const author = await signInStudent();
    const other = await signInStudent('other@example.test');
    const created = await request(app)
      .post('/api/tool-suggestions')
      .set('Cookie', author.cookie)
      .send({ body: 'A flashcard battle game please' });
    expect(created.status).toBe(201);

    const popular = await request(app).get('/api/tool-suggestions?tab=popular');
    expect(popular.status).toBe(200);
    expect(popular.body.items).toHaveLength(0);

    const mine = await request(app)
      .get('/api/tool-suggestions?tab=mine')
      .set('Cookie', author.cookie);
    expect(mine.body.items).toHaveLength(1);

    const stranger = await request(app)
      .get('/api/tool-suggestions?tab=mine')
      .set('Cookie', other.cookie);
    expect(stranger.body.items).toHaveLength(0);
  });

  it('requires auth to post and keeps comments hidden until released', async () => {
    const anon = await request(app).post('/api/tool-suggestions').send({ body: 'idea' });
    expect(anon.status).toBe(401);

    const author = await signInStudent();
    const suggestionId = new mongoose.Types.ObjectId();
    await ToolSuggestion.create({
      _id: suggestionId,
      title: 'Idea',
      body: 'body',
      moderated: true,
      authorId: author.id,
      authorLabel: 'Learner',
    });

    const posted = await request(app)
      .post(`/api/tool-suggestions/${suggestionId}/comments`)
      .set('Cookie', author.cookie)
      .send({ body: 'Looks fun!' });
    expect(posted.status).toBe(201);
    expect(posted.body.pending).toBe(true);

    const publicList = await request(app).get(`/api/tool-suggestions/${suggestionId}/comments`);
    expect(publicList.body.items).toHaveLength(0);

    const authorList = await request(app)
      .get(`/api/tool-suggestions/${suggestionId}/comments`)
      .set('Cookie', author.cookie);
    expect(authorList.body.items).toHaveLength(1);

    const commentId = authorList.body.items[0].id;
    const released = await request(app)
      .patch(`/api/admin/tool-suggestions/comments/${commentId}`)
      .set('Cookie', adminCookie)
      .send({ hidden: false });
    expect(released.status).toBe(200);

    const after = await request(app).get(`/api/tool-suggestions/${suggestionId}/comments`);
    expect(after.body.items).toHaveLength(1);
  });

  it('returns 401 on admin routes for a signed-in learner', async () => {
    const student = await signInStudent();
    const res = await request(app).get('/api/admin/tool-suggestions').set('Cookie', student.cookie);
    expect(res.status).toBe(401);
  });

  it('returns 400 for invalid suggestion ids', async () => {
    const student = await signInStudent();
    const res = await request(app)
      .post('/api/tool-suggestions/not-an-id/upvote')
      .set('Cookie', student.cookie);
    expect(res.status).toBe(400);
  });
});
