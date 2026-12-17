/**
 * Game integration (#993): a game signs RL students in through RL, reads them, and adds XP once
 * per game within the caps; the game developer's own login reaches this screen and nothing else.
 */

import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import type { Mail } from '../../core/mailer/index.js';
import { GameXpAward } from '../../core/xp/index.js';
import ApiKey from '../../legacy/models/ApiKey.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import User from '../../legacy/models/User.js';
import { authModule } from '../auth/index.js';
import { legacyModule } from '../legacy/index.js';
import { gameIntegrationModule } from './index.js';
import { GameAuthCode, GameDeveloper, GameSettings } from './model.js';

const JWT = process.env.JWT_SECRET || 'test-secret';
const REDIRECT = 'https://game.example.com/rl/callback';
let app: ReturnType<typeof createApp>;
const sent: Mail[] = [];

const adminCookie = () => `admin_token=${jwt.sign({ userId: 'admin-1' }, JWT)}`;

function cookiesOf(res: request.Response): Record<string, string> {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  const out: Record<string, string> = {};
  for (const line of raw ?? []) {
    const [pair] = line.split(';');
    const index = pair!.indexOf('=');
    out[pair!.slice(0, index)] = pair!.slice(index + 1);
  }
  return out;
}

const jar = (cookies: Record<string, string>) =>
  Object.entries(cookies)
    .filter(([, v]) => v)
    .map(([k, v]) => `${k}=${v}`)
    .join('; ');

beforeAll(() => {
  const config = loadConfig({
    ...process.env,
    ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
    CLIENT_URI: 'https://rl.example.com',
  });
  app = createApp({
    config,
    modules: [authModule, gameIntegrationModule, legacyModule],
    engine: null,
    cache: createMemoryCache(),
    mailer: { enabled: true, async send(mail: Mail) { sent.push(mail); return true; } },
  });
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    SkillProgress.deleteMany({}),
    ApiKey.deleteMany({}),
    GameXpAward.deleteMany({}),
    GameSettings.deleteMany({}),
    GameAuthCode.deleteMany({}),
    GameDeveloper.deleteMany({}),
  ]);
});

afterAll(() => undefined);

async function student(email = 'amaan@example.com') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'correct horse battery', name: 'Amaan Khan', role: 'student' });
  expect([200, 201]).toContain(res.status);
  return { cookie: jar(cookiesOf(res)), id: String(res.body.user.id || res.body.user._id) };
}

async function setUp(rules?: Record<string, number>) {
  const settings = await request(app)
    .patch('/api/game-console/settings')
    .set('Cookie', adminCookie())
    .send({ gameName: 'Word Blaster', redirectUris: [REDIRECT], ...(rules ? { rules } : {}) });
  expect(settings.status).toBe(200);
  const key = await request(app).post('/api/game-console/keys').set('Cookie', adminCookie()).send({ name: 'Word Blaster server' });
  expect(key.status).toBe(201);
  return key.body.key as string;
}

async function signInToGame(apiKey: string, cookie: string) {
  const allowed = await request(app).get('/api/game/authorize').query({ redirectUri: REDIRECT });
  expect(allowed.body).toEqual({ gameName: 'Word Blaster', allowed: true });
  const auth = await request(app).post('/api/game/authorize').set('Cookie', cookie).send({ redirectUri: REDIRECT, state: 'xyz' });
  expect(auth.status).toBe(200);
  const back = new URL(auth.body.redirectTo);
  expect(`${back.origin}${back.pathname}`).toBe(REDIRECT);
  expect(back.searchParams.get('state')).toBe('xyz');
  const code = back.searchParams.get('code')!;
  const token = await request(app).post('/api/v1/game/token').set('x-api-key', apiKey).send({ code, redirectUri: REDIRECT });
  expect(token.status).toBe(200);
  return { code, token: token.body.accessToken as string, body: token.body };
}

describe('a game signs a student in through RL', () => {
  it('swaps a one-time code for a token, then reads the student and adds XP once per game', async () => {
    const apiKey = await setUp();
    const me = await student();
    await SkillProgress.create({ userId: me.id, skillId: '64b000000000000000000001', status: 'champion', points: 30 });
    const { code, token, body } = await signInToGame(apiKey, me.cookie);
    expect(body.student).toMatchObject({ id: me.id, displayName: 'AmaanKhan', xp: { total: 30, game: 0, skillQuest: 30 } });

    // A code works once.
    const again = await request(app).post('/api/v1/game/token').set('x-api-key', apiKey).send({ code, redirectUri: REDIRECT });
    expect(again.status).toBe(400);

    const profile = await request(app).get('/api/v1/game/me').set('x-api-key', apiKey).set('Authorization', `Bearer ${token}`);
    expect(profile.body.student.id).toBe(me.id);

    // Default rules: 5 per game + 2 per correct answer, at most 50.
    const first = await request(app)
      .post('/api/v1/game/xp')
      .set('x-api-key', apiKey)
      .set('Authorization', `Bearer ${token}`)
      .send({ gameId: 'match-001', correctAnswers: 4, totalQuestions: 5 });
    expect(first.status).toBe(201);
    expect(first.body).toMatchObject({ awarded: 13, duplicate: false, xp: { total: 43, game: 13 } });

    const repeat = await request(app)
      .post('/api/v1/game/xp')
      .set('x-api-key', apiKey)
      .set('Authorization', `Bearer ${token}`)
      .send({ gameId: 'match-001', correctAnswers: 4 });
    expect(repeat.status).toBe(200);
    expect(repeat.body).toMatchObject({ awarded: 13, duplicate: true, xp: { total: 43 } });

    // The game's XP is in the student's RL total (the navbar's number).
    const summary = await request(app).get('/api/skillquest/summary').set('Cookie', me.cookie);
    expect(summary.body.totalPoints).toBe(43);
  });

  it('applies the daily cap', async () => {
    const apiKey = await setUp({ xpPerGame: 10, xpPerCorrectAnswer: 0, maxXpPerGame: 50, dailyCap: 15, weeklyCap: 100 });
    const me = await student();
    const { token } = await signInToGame(apiKey, me.cookie);
    const post = (gameId: string) =>
      request(app).post('/api/v1/game/xp').set('x-api-key', apiKey).set('Authorization', `Bearer ${token}`).send({ gameId });
    expect((await post('g1')).body).toMatchObject({ awarded: 10, capped: false });
    expect((await post('g2')).body).toMatchObject({ awarded: 5, capped: true });
    expect((await post('g3')).body).toMatchObject({ awarded: 0, capped: true });
    const read = await request(app).get('/api/v1/game/xp').set('x-api-key', apiKey).set('Authorization', `Bearer ${token}`);
    expect(read.body.caps).toMatchObject({ gameXpToday: 15, remainingToday: 0 });
  });

  it('refuses addresses, keys and tokens that are not the game’s own', async () => {
    const apiKey = await setUp();
    const me = await student();

    const elsewhere = await request(app)
      .post('/api/game/authorize')
      .set('Cookie', me.cookie)
      .send({ redirectUri: 'https://evil.example.com/steal' });
    expect(elsewhere.status).toBe(400);
    expect((await request(app).post('/api/game/authorize').send({ redirectUri: REDIRECT })).status).toBe(401);

    const { token } = await signInToGame(apiKey, me.cookie);
    expect((await request(app).get('/api/v1/game/me').set('Authorization', `Bearer ${token}`)).status).toBe(401);

    // A token works only with the key it was issued to.
    const other = await request(app).post('/api/game-console/keys').set('Cookie', adminCookie()).send({ name: 'Other game' });
    const crossed = await request(app).get('/api/v1/game/me').set('x-api-key', other.body.key).set('Authorization', `Bearer ${token}`);
    expect(crossed.status).toBe(401);

    // A study-materials key cannot use the game API.
    const study = await request(app)
      .post('/api/admin/api-keys')
      .set('Cookie', adminCookie())
      .send({ name: 'Partner', scopes: ['study-materials:read'] });
    expect((await request(app).get('/api/v1/game/config').set('x-api-key', study.body.key)).status).toBe(403);
  });
});

describe('the game integration screen', () => {
  it('gives the game developer a login that reaches this screen and nothing else', async () => {
    const created = await request(app)
      .post('/api/game-console/developers')
      .set('Cookie', adminCookie())
      .send({ email: 'dev@game.example.com', name: 'Game Dev' });
    expect(created.status).toBe(201);

    const login = await request(app)
      .post('/api/game-console/login')
      .send({ email: 'dev@game.example.com', password: created.body.password });
    expect(login.status).toBe(200);
    const dev = jar(cookiesOf(login));

    const overview = await request(app).get('/api/game-console/overview').set('Cookie', dev);
    expect(overview.body).toMatchObject({ role: 'developer', developers: [] });
    expect(overview.body.apiBase).toBe('https://rl.example.com/api/v1/game');

    // Their own redirect addresses: yes. The XP rules and other logins: no.
    expect((await request(app).patch('/api/game-console/settings').set('Cookie', dev).send({ redirectUris: [REDIRECT] })).status).toBe(200);
    expect(
      (await request(app).patch('/api/game-console/settings').set('Cookie', dev).send({ rules: { xpPerGame: 999, xpPerCorrectAnswer: 0, maxXpPerGame: 999, dailyCap: 999, weeklyCap: 999 } })).status,
    ).toBe(403);
    expect((await request(app).post('/api/game-console/developers').set('Cookie', dev).send({ email: 'x@y.com' })).status).toBe(403);
    // And nothing in the admin.
    expect((await request(app).get('/api/admin/api-keys').set('Cookie', dev)).status).toBe(401);

    const wrong = await request(app).post('/api/game-console/login').send({ email: 'dev@game.example.com', password: 'nope' });
    expect(wrong.status).toBe(401);
    expect((await request(app).get('/api/game-console/overview')).status).toBe(401);
  });

  it('only accepts https (or localhost) addresses to send students back to', async () => {
    const bad = await request(app)
      .patch('/api/game-console/settings')
      .set('Cookie', adminCookie())
      .send({ redirectUris: ['http://game.example.com/cb'] });
    expect(bad.status).toBe(400);
    const local = await request(app)
      .patch('/api/game-console/settings')
      .set('Cookie', adminCookie())
      .send({ redirectUris: ['http://localhost:3000/cb'] });
    expect(local.status).toBe(200);
  });

  it('makes test students who can sign in, stay off leaderboards and can be removed', async () => {
    const made = await request(app).post('/api/game-console/test-accounts').set('Cookie', adminCookie());
    expect(made.status).toBe(201);
    expect(made.body.email).toMatch(/@test\.resourcefullearning\.invalid$/);

    const login = await request(app).post('/api/auth/login').send({ email: made.body.email, password: made.body.password });
    expect(login.status).toBe(200);

    await SkillProgress.create({ userId: made.body.id, skillId: '64b000000000000000000002', status: 'champion', points: 99 });
    const real = await student('real@example.com');
    const board = await request(app).get('/api/skillquest/leaderboard').set('Cookie', real.cookie);
    expect(board.body.students.map((s: { userId: string }) => s.userId)).not.toContain(made.body.id);

    const overview = await request(app).get('/api/game-console/overview').set('Cookie', adminCookie());
    expect(overview.body.testAccounts.map((t: { id: string }) => t.id)).toContain(made.body.id);

    // A real student can never be deleted from here.
    expect((await request(app).delete(`/api/game-console/test-accounts/${real.id}`).set('Cookie', adminCookie())).status).toBe(404);
    expect((await request(app).delete(`/api/game-console/test-accounts/${made.body.id}`).set('Cookie', adminCookie())).status).toBe(204);
    expect(await User.findById(made.body.id)).toBeNull();
    expect(await User.findById(real.id)).not.toBeNull();
  });
});

describe('signing in and up on the game’s own screens (#1169)', () => {
  const PASSWORD = 'correct horse battery';

  it('signs a student in with email and password, as RL sign-in does', async () => {
    const apiKey = await setUp();
    await student('player@example.com');
    const ok = await request(app).post('/api/v1/game/login').set('x-api-key', apiKey).send({ email: 'Player@Example.com', password: PASSWORD });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ tokenType: 'Bearer', student: { displayName: expect.any(String) } });
    const me = await request(app).get('/api/v1/game/me').set('x-api-key', apiKey).set('Authorization', `Bearer ${ok.body.accessToken}`);
    expect(me.status).toBe(200);

    const wrong = await request(app).post('/api/v1/game/login').set('x-api-key', apiKey).send({ email: 'player@example.com', password: 'nope' });
    const nobody = await request(app).post('/api/v1/game/login').set('x-api-key', apiKey).send({ email: 'nobody@example.com', password: PASSWORD });
    expect([wrong.status, nobody.status]).toEqual([401, 401]);
    expect(wrong.body.code).toBe(nobody.body.code);
    // The game's key is required.
    expect((await request(app).post('/api/v1/game/login').send({ email: 'player@example.com', password: PASSWORD })).status).toBe(401);
  });

  it('only lets students in', async () => {
    const apiKey = await setUp();
    await request(app).post('/api/auth/register').send({ email: 'mum@example.com', password: PASSWORD, name: 'Mum', role: 'parent' });
    const res = await request(app).post('/api/v1/game/login').set('x-api-key', apiKey).send({ email: 'mum@example.com', password: PASSWORD });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('GAME_STUDENTS_ONLY');
  });

  it('signs a 13-year-old up with no parent, and they are signed straight in', async () => {
    const apiKey = await setUp();
    sent.length = 0;
    const res = await request(app)
      .post('/api/v1/game/signup')
      .set('x-api-key', apiKey)
      .send({ name: 'Zara Ali', email: 'zara@example.com', password: PASSWORD, age: 13, username: 'ZaraPlays' });
    expect(res.status).toBe(201);
    expect(res.body.student.displayName).toBe('ZaraPlays');
    const user = await User.findOne({ email: 'zara@example.com' }).lean();
    expect(user).toMatchObject({ role: 'student', signupSource: 'game', signupAge: 13, parentEmail: '' });
    expect(sent.map((m) => m.to)).toEqual(['zara@example.com']);
    const again = await request(app).post('/api/v1/game/signup').set('x-api-key', apiKey).send({ name: 'Zara', email: 'zara@example.com', password: PASSWORD, age: 13 });
    expect(again.status).toBe(409);
  });

  it('needs a parent or guardian under 13, and tells them', async () => {
    const apiKey = await setUp();
    const body = { name: 'Leo Khan', email: 'leo@example.com', password: PASSWORD, age: 10 };
    const noParent = await request(app).post('/api/v1/game/signup').set('x-api-key', apiKey).send(body);
    expect(noParent.status).toBe(400);
    expect(JSON.stringify(noParent.body)).toMatch(/parent or guardian/);
    expect((await request(app).post('/api/v1/game/signup').set('x-api-key', apiKey).send({ ...body, parentEmail: 'leo@example.com' })).status).toBe(400);

    sent.length = 0;
    const ok = await request(app).post('/api/v1/game/signup').set('x-api-key', apiKey).send({ ...body, parentEmail: 'mum.khan@example.com' });
    expect(ok.status).toBe(201);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(sent.map((m) => m.to).sort()).toEqual(['leo@example.com', 'mum.khan@example.com']);
    expect(sent.find((m) => m.to === 'mum.khan@example.com')!.text).toContain('Word Blaster');
    const user = await User.findOne({ email: 'leo@example.com' }).lean();
    expect(user).toMatchObject({ signupAge: 10, parentEmail: 'mum.khan@example.com' });
    expect(user?.parentNotifiedAt).toBeTruthy();
  });

  it('keeps RL password rules', async () => {
    const apiKey = await setUp();
    const res = await request(app).post('/api/v1/game/signup').set('x-api-key', apiKey).send({ name: 'Sam', email: 'sam@example.com', password: 'password', age: 15 });
    expect(res.status).toBe(400);
  });
});
