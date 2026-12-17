import request from 'supertest';
import { Router } from 'express';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { Session } from '../../core/auth/index.js';
import { createMemoryCache, type Cache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';
import User from '../../legacy/models/User.js';
import { authModule } from '../auth/index.js';
import { authMobileModule } from './index.js';

let app: ReturnType<typeof createApp>;
let cache: Cache;

const PASSWORD = 'correct horse battery';

const TEST_ENV = {
  ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
  REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
  ACCESS_TOKEN_TTL: '15m',
  REFRESH_TOKEN_TTL: '3d',
  SESSION_MAX_LIFETIME: '90d',
};

/** A real `studentAuth`-gated route (#mobile-token-auth) — the exact middleware every legacy
 *  feature route imports, not a stand-in for it. */
const studentProbeModule = {
  key: 'student-probe',
  mount(appInstance: ReturnType<typeof createApp>) {
    const router = Router();
    router.get('/student-probe/whoami', studentAuth, (req, res) => {
      res.json({ id: (req as unknown as { student: { id: string; email: string } }).student.id });
    });
    appInstance.use('/api', router);
  },
};

function makeApp(overrides: Record<string, string> = {}) {
  const config = loadConfig({ ...process.env, ...TEST_ENV, ...overrides });
  return createApp({
    config,
    modules: [authModule, authMobileModule, studentProbeModule],
    engine: null,
    cache,
  });
}

beforeAll(async () => {
  // `studentAuth`'s Bearer path (#mobile-token-auth) reads `ACCESS_TOKEN_SECRET` straight from
  // `process.env` — the same pre-existing pattern `getJwtSecret()` already used for the cookie
  // path — rather than through the scoped `Config` object `makeApp` builds below. The two must
  // agree for a token this test mints to verify at all; in a real deploy they are the same
  // `process.env` read twice, so this only has to be said here, for the test harness.
  process.env.ACCESS_TOKEN_SECRET = TEST_ENV.ACCESS_TOKEN_SECRET;
  cache = createMemoryCache();
  app = makeApp();
});

const OURS = /@mobileauth.test$/;

async function clearOurUsers(): Promise<void> {
  const ids = (await User.find({ email: OURS }).select('_id').lean()).map((row) => String(row._id));
  await Promise.all([
    User.deleteMany({ email: OURS }),
    Session.deleteMany({ userId: { $in: ids } }),
    cache.clear(),
  ]);
}

beforeEach(clearOurUsers);
afterAll(clearOurUsers);

async function signUp(email: string, role = 'student') {
  return request(app).post('/api/auth/register').send({ email, password: PASSWORD, name: 'Test learner', role });
}

function webLogin(email: string) {
  return request(app).post('/api/auth/login').send({ email, password: PASSWORD });
}

function mobileLogin(email: string, password = PASSWORD) {
  return request(app).post('/api/auth/mobile/login').send({ email, password });
}

function webCookies(res: request.Response): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return (raw ?? []).map((line) => line.split(';')[0]).join('; ');
}

describe('mobile login', () => {
  it('signs a student in and returns tokens in the body, no cookies', async () => {
    await signUp('student1@mobileauth.test');
    const res = await mobileLogin('student1@mobileauth.test');
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).toEqual(expect.any(String));
    expect(res.body.expiresIn).toBe(15 * 60);
    expect(res.body.user.email).toBe('student1@mobileauth.test');
    expect(res.body.user.role).toBe('student');
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  it('refuses a wrong password with the same error as the website', async () => {
    await signUp('student2@mobileauth.test');
    const res = await mobileLogin('student2@mobileauth.test', 'wrong password');
    expect(res.status).toBe(401);
    expect(res.body.code).toBe('INVALID_CREDENTIALS');
    expect(res.body.accessToken).toBeUndefined();
  });

  it('refuses a non-student account with the website\'s own wrong-role error, server-decided', async () => {
    await signUp('parent1@mobileauth.test', 'parent');
    const res = await mobileLogin('parent1@mobileauth.test');
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('WRONG_ROLE');
  });

  it('shares the failed-login limit and lockout with the website', async () => {
    await signUp('shared1@mobileauth.test');
    // Seven wrong mobile attempts, then one more wrong one on the website: eight total, the
    // lockout threshold (`FAILURES_BEFORE_LOCK`), counted on the one account across both surfaces.
    for (let i = 0; i < 7; i += 1) await mobileLogin('shared1@mobileauth.test', 'wrong');
    const eighth = await request(app)
      .post('/api/auth/login')
      .send({ email: 'shared1@mobileauth.test', password: 'wrong' });
    expect(eighth.status).toBe(401);
    expect(eighth.body.code).toBe('INVALID_CREDENTIALS');
    // The account is now locked; even the correct password is refused until the lock lifts.
    const stillLocked = await mobileLogin('shared1@mobileauth.test');
    expect(stillLocked.status).toBe(401);
  });
});

describe('web and mobile sessions coexist', () => {
  it('a web login then a mobile login both stay signed in', async () => {
    await signUp('coexist1@mobileauth.test');
    const web = await webLogin('coexist1@mobileauth.test');
    const mobile = await mobileLogin('coexist1@mobileauth.test');
    expect(web.status).toBe(200);
    expect(mobile.status).toBe(200);

    const me = await request(app).get('/api/auth/me').set('Cookie', webCookies(web));
    expect(me.body.loggedIn).toBe(true);
    const probe = await request(app)
      .get('/api/student-probe/whoami')
      .set('Authorization', `Bearer ${mobile.body.accessToken}`);
    expect(probe.status).toBe(200);
  });

  it('a mobile login then a web login both stay signed in (the reverse order)', async () => {
    await signUp('coexist2@mobileauth.test');
    const mobile = await mobileLogin('coexist2@mobileauth.test');
    const web = await webLogin('coexist2@mobileauth.test');
    expect(mobile.status).toBe(200);
    expect(web.status).toBe(200);

    const probe = await request(app)
      .get('/api/student-probe/whoami')
      .set('Authorization', `Bearer ${mobile.body.accessToken}`);
    expect(probe.status).toBe(200);
    const me = await request(app).get('/api/auth/me').set('Cookie', webCookies(web));
    expect(me.body.loggedIn).toBe(true);
  });

  it('a second mobile login evicts only the first mobile session, not the web one', async () => {
    await signUp('coexist3@mobileauth.test');
    const web = await webLogin('coexist3@mobileauth.test');
    const mobileFirst = await mobileLogin('coexist3@mobileauth.test');
    const mobileSecond = await mobileLogin('coexist3@mobileauth.test');
    expect(mobileSecond.status).toBe(200);

    // The web session is untouched.
    const me = await request(app).get('/api/auth/me').set('Cookie', webCookies(web));
    expect(me.body.loggedIn).toBe(true);

    // The first mobile session's refresh token is dead; the second's still works.
    const refreshOld = await request(app)
      .post('/api/auth/mobile/refresh')
      .send({ refreshToken: mobileFirst.body.refreshToken });
    expect(refreshOld.status).toBe(401);
    const refreshNew = await request(app)
      .post('/api/auth/mobile/refresh')
      .send({ refreshToken: mobileSecond.body.refreshToken });
    expect(refreshNew.status).toBe(200);
  });
});

describe('refresh tokens are locked to their own endpoint', () => {
  it('a web refresh token is rejected by the mobile refresh endpoint', async () => {
    await signUp('crosstype1@mobileauth.test');
    const web = await webLogin('crosstype1@mobileauth.test');
    const webRefresh = webCookies(web)
      .split('; ')
      .find((part) => part.startsWith('rl_refresh='))
      ?.split('=')[1];
    expect(webRefresh).toBeTruthy();

    const res = await request(app).post('/api/auth/mobile/refresh').send({ refreshToken: webRefresh });
    expect(res.status).toBe(401);
  });

  it('a mobile refresh token is rejected by the website refresh endpoint', async () => {
    await signUp('crosstype2@mobileauth.test');
    const mobile = await mobileLogin('crosstype2@mobileauth.test');

    const res = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `rl_refresh=${mobile.body.refreshToken}`);
    expect(res.status).toBe(401);
  });

  it('reusing an old mobile refresh token fails and ends the mobile session', async () => {
    await signUp('reuse1@mobileauth.test');
    const login = await mobileLogin('reuse1@mobileauth.test');
    const first = await request(app)
      .post('/api/auth/mobile/refresh')
      .send({ refreshToken: login.body.refreshToken });
    expect(first.status).toBe(200);

    // The original token, already rotated away, comes back: a replay.
    const replay = await request(app)
      .post('/api/auth/mobile/refresh')
      .send({ refreshToken: login.body.refreshToken });
    expect(replay.status).toBe(401);

    // The whole family is gone, so even the token the first refresh just issued is dead.
    const afterReplay = await request(app)
      .post('/api/auth/mobile/refresh')
      .send({ refreshToken: first.body.refreshToken });
    expect(afterReplay.status).toBe(401);
  });
});

describe('mobile logout', () => {
  it('ends the session so its refresh token no longer works', async () => {
    await signUp('logout1@mobileauth.test');
    const login = await mobileLogin('logout1@mobileauth.test');
    const out = await request(app)
      .post('/api/auth/mobile/logout')
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .send({});
    expect(out.status).toBe(200);

    const res = await request(app)
      .post('/api/auth/mobile/refresh')
      .send({ refreshToken: login.body.refreshToken });
    expect(res.status).toBe(401);
  });
});

describe('studentAuth over Bearer', () => {
  it('accepts a student access token and rejects a non-student one', async () => {
    await signUp('studentbearer1@mobileauth.test', 'student');
    await signUp('parentbearer1@mobileauth.test', 'parent');
    const student = await mobileLogin('studentbearer1@mobileauth.test');
    const studentWebLogin = await webLogin('parentbearer1@mobileauth.test');

    const asStudent = await request(app)
      .get('/api/student-probe/whoami')
      .set('Authorization', `Bearer ${student.body.accessToken}`);
    expect(asStudent.status).toBe(200);
    expect(asStudent.body.id).toBe(student.body.user.id);

    // A parent has no mobile login at all; prove the *role* check with a parent's own website
    // access token over Bearer, which is exactly what the middleware is guarding against.
    const parentAccess = webCookies(studentWebLogin)
      .split('; ')
      .find((part) => part.startsWith('rl_access='))
      ?.split('=')[1];
    const asParent = await request(app)
      .get('/api/student-probe/whoami')
      .set('Authorization', `Bearer ${parentAccess}`);
    expect(asParent.status).toBe(401);
  });

  it('still accepts the student_token cookie unchanged', async () => {
    await signUp('studentcookie1@mobileauth.test');
    const web = await webLogin('studentcookie1@mobileauth.test');
    const res = await request(app).get('/api/student-probe/whoami').set('Cookie', webCookies(web));
    expect(res.status).toBe(200);
  });
});
