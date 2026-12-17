import crypto from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { Session } from '../../core/auth/index.js';
import { FAILURES_BEFORE_LOCK } from '../../core/auth/lockout.js';
import { passwordProblem } from '../../core/auth/passwordPolicy.js';
import { hashPassword, needsRehash, verifyPassword } from '../../core/auth/passwords.js';
import { ttlToMs } from '../../core/auth/tokens.js';
import { createMemoryCache, type Cache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import type { Mail, Mailer } from '../../core/mailer/index.js';
import User from '../../legacy/models/User.js';
import { authModule, roleOf } from './index.js';

let app: ReturnType<typeof createApp>;
/** Same stack with the one-session rule off, for the tests that are about something else. */
let manyDevices: ReturnType<typeof createApp>;
let cache: Cache;

/** The cookies a response set, by name. */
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

function attributesOf(res: request.Response, name: string): string {
  const raw = res.headers['set-cookie'] as unknown as string[] | undefined;
  return (raw ?? []).find((line) => line.startsWith(`${name}=`)) ?? '';
}

function cookieHeader(jar: Record<string, string>): string {
  return Object.entries(jar)
    .filter(([, value]) => value)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');
}

const PASSWORD = 'correct horse battery';

const TEST_ENV = {
  ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
  REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
  ACCESS_TOKEN_TTL: '15m',
  REFRESH_TOKEN_TTL: '3d',
  SESSION_MAX_LIFETIME: '90d',
};

async function signUp(email: string, password = PASSWORD, role = 'student') {
  return request(app).post('/api/auth/register').send({ email, password, name: 'Test learner', role });
}

/** Register against a specific app, for the suites that need their own session rules. */
async function signUpOn(target: ReturnType<typeof createApp>, email: string, role = 'student') {
  return request(target)
    .post('/api/auth/register')
    .send({ email, password: PASSWORD, name: 'Test learner', role });
}

function login(target: ReturnType<typeof createApp>, email: string) {
  return request(target).post('/api/auth/login').send({ email, password: PASSWORD });
}

/**
 * A mailer that accepts everything and keeps it, so a test can read what would have been sent.
 *
 * Without one, `EMAIL_ENABLED: 'true'` builds the real nodemailer transport and the verification
 * route answers 502 when there is no SMTP server to talk to. That used to pass on a developer's
 * machine, by **actually sending the email** through the credentials in their `.env`, and failed on
 * a runner that has none (#836).
 */
function recordingMailer(): Mailer & { sent: Mail[] } {
  const sent: Mail[] = [];
  return {
    sent,
    enabled: true,
    async send(mail: Mail) {
      sent.push(mail);
      return true;
    },
  };
}

/** All apps share the one cache, so a revocation on one is visible to the others. */
function makeApp(overrides: Record<string, string> = {}, mailer?: Mailer) {
  const config = loadConfig({ ...process.env, ...TEST_ENV, ...overrides });
  return createApp({ config, modules: [authModule], engine: null, cache, mailer });
}

beforeAll(async () => {
  cache = createMemoryCache();
  app = makeApp();
  // The logout tests are about logout, not about the one-session rule, and they need a second
  // device to still be signed in — so they run against a stack that allows one (#481).
  manyDevices = makeApp({ SESSION_SINGLE_DEVICE: 'false' });
});

const OURS = /@auth.test$/;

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

describe('passwords', () => {
  it('hashes at cost 12 and refuses a wrong password', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(hash).toMatch(/^\$2[aby]\$12\$/);
    expect(await verifyPassword('correct horse battery', hash)).toBe(true);
    expect(await verifyPassword('wrong', hash)).toBe(false);
    // An unknown account still costs a comparison, so timing does not give it away.
    expect(await verifyPassword('anything', '')).toBe(false);
  });

  it('spots a hash made with a weaker cost', async () => {
    expect(needsRehash('$2a$10$abcdefghijklmnopqrstuv')).toBe(true);
    expect(needsRehash(await hashPassword('x'))).toBe(false);
  });
});

describe('roles', () => {
  it('maps the legacy vocabulary onto the product roles', () => {
    expect(roleOf({ role: 'admin' })).toBe('platform_admin');
    expect(roleOf({ role: 'student', isOwner: true })).toBe('platform_admin');
    expect(roleOf({ role: 'teacher' })).toBe('teacher');
    expect(roleOf({ role: 'school_admin' })).toBe('school_admin');
    expect(roleOf({ role: undefined })).toBe('student');
  });
});

describe('POST /api/auth/register and /login', () => {
  it('signs a new account in and sets both session cookies', async () => {
    const res = await signUp('new@auth.test');
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'new@auth.test', role: 'student', schoolId: 'default' });
    expect(res.body.user.password_hash).toBeUndefined();

    const jar = cookiesOf(res);
    expect(jar.rl_access).toBeTruthy();
    expect(jar.rl_refresh).toBeTruthy();
    expect(attributesOf(res, 'rl_access')).toMatch(/HttpOnly/i);
    expect(attributesOf(res, 'rl_access')).toMatch(/SameSite=Lax/i);
    // The refresh token is only ever sent to the endpoint that rotates it.
    expect(attributesOf(res, 'rl_refresh')).toMatch(/Path=\/api\/auth\/refresh/i);
    // One live session, and the raw token is not what was stored.
    const sessions = await Session.find({ userId: res.body.user.id });
    expect(sessions).toHaveLength(1);
    expect(sessions[0].refreshHash).not.toBe(jar.rl_refresh);
  });

  it('refuses a duplicate email and a weak password', async () => {
    await signUp('taken@auth.test');
    const again = await signUp('taken@auth.test');
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('EMAIL_IN_USE');

    const weak = await request(app)
      .post('/api/auth/register')
      .send({ email: 'weak@auth.test', password: 'short' });
    expect(weak.status).toBe(400);
    expect(weak.body.code).toBe('VALIDATION_ERROR');
  });

  it('registers a school / tuition centre admin when a school name is given', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({
        email: 'centre@auth.test',
        password: 'correct horse battery',
        name: 'Amira',
        role: 'school_admin',
        schoolName: 'River Tuition',
      });
    expect(res.status).toBe(201);
    expect(res.body.user).toMatchObject({ email: 'centre@auth.test', role: 'school_admin' });
  });

  it('answers the same way for a wrong password and an unknown account', async () => {
    await signUp('known@auth.test');
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'known@auth.test', password: 'not the password' });
    const missing = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@auth.test', password: 'not the password' });
    expect(wrong.status).toBe(401);
    expect(missing.status).toBe(401);
    expect(wrong.body.message).toBe(missing.body.message);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('refuses a sign-in aimed at the wrong role', async () => {
    await signUp('parent@auth.test', 'correct horse battery', 'parent');
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'parent@auth.test', password: 'correct horse battery', role: 'teacher' });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('WRONG_ROLE');
  });

  it('upgrades a weakly hashed password when its owner signs in', async () => {
    const legacy = await User.create({
      email: 'legacy@auth.test',
      password_hash: await hashPassword('correct horse battery').then((h) => h.replace('$12$', '$10$')),
      role: 'student',
    });
    // A cost-10 hash cannot verify after the edit, so store a real one at cost 10 instead.
    const bcrypt = (await import('bcryptjs')).default;
    await User.updateOne({ _id: legacy._id }, { $set: { password_hash: await bcrypt.hash('correct horse battery', 10) } });

    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'legacy@auth.test', password: 'correct horse battery' });
    expect(res.status).toBe(200);

    // The re-hash is detached, so sign-in is not held up by it. Waiting a fixed 250ms for it was
    // a guess at how long bcrypt takes, and on a loaded CI box cost-12 hashing plus the write
    // runs over — polling asks the only question that matters: has it happened yet?
    await vi.waitFor(
      async () => {
        const after = await User.findById(legacy._id).lean();
        const hash = (after as unknown as { password_hash: string }).password_hash;
        expect(needsRehash(hash)).toBe(false);
      },
      { timeout: 5000, interval: 50 },
    );
  });
});

describe('GET /api/auth/me', () => {
  it('reports who is signed in, and 401s for a stranger', async () => {
    const signed = await signUp('me@auth.test');
    const jar = cookiesOf(signed);

    const me = await request(app).get('/api/auth/me').set('Cookie', cookieHeader({ rl_access: jar.rl_access }));
    expect(me.status).toBe(200);
    expect(me.body).toMatchObject({ loggedIn: true, user: { email: 'me@auth.test' } });

    const anon = await request(app).get('/api/auth/me');
    expect(anon.status).toBe(401);
    expect(anon.body).toEqual({ loggedIn: false });
  });
});

describe('POST /api/auth/refresh', () => {
  it('rotates the token and keeps the learner signed in', async () => {
    const signed = await signUp('rotate@auth.test');
    const first = cookiesOf(signed);

    const refreshed = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `rl_refresh=${first.rl_refresh}`);
    expect(refreshed.status).toBe(200);
    const second = cookiesOf(refreshed);
    expect(second.rl_refresh).toBeTruthy();
    expect(second.rl_refresh).not.toBe(first.rl_refresh);
    // The legacy cookie is renewed too, so old routes do not sign the learner out after a week.
    expect(second.student_token).toBeTruthy();

    // The new access token works.
    const me = await request(app).get('/api/auth/me').set('Cookie', `rl_access=${second.rl_access}`);
    expect(me.body.user.email).toBe('rotate@auth.test');

    // Two rows in the family: the rotated one and its replacement.
    const rows = await Session.find({ userId: signed.body.user.id }).sort({ createdAt: 1 });
    expect(rows).toHaveLength(2);
    expect(rows[0].familyId).toBe(rows[1].familyId);
    expect(rows[0].rotatedAt).toBeTruthy();
  });

  it('revokes the whole family when a rotated token is used again', async () => {
    const signed = await signUp('reuse@auth.test');
    const first = cookiesOf(signed);
    const good = await request(app).post('/api/auth/refresh').set('Cookie', `rl_refresh=${first.rl_refresh}`);
    const second = cookiesOf(good);

    // The stolen (already rotated) token comes back.
    const replay = await request(app).post('/api/auth/refresh').set('Cookie', `rl_refresh=${first.rl_refresh}`);
    expect(replay.status).toBe(401);

    // Everything descended from that login is dead: the honest token no longer refreshes,
    const honest = await request(app).post('/api/auth/refresh').set('Cookie', `rl_refresh=${second.rl_refresh}`);
    expect(honest.status).toBe(401);
    // and the access token it was paired with stops being accepted.
    const me = await request(app).get('/api/auth/me').set('Cookie', `rl_access=${second.rl_access}`);
    expect(me.status).toBe(401);

    const live = await Session.countDocuments({ userId: signed.body.user.id, revokedAt: { $exists: false } });
    expect(live).toBe(0);
    const revoked = await Session.find({ userId: signed.body.user.id, revokedReason: 'reuse' });
    expect(revoked.length).toBeGreaterThan(0);
  });

  it('refuses a refresh with no token at all', async () => {
    const res = await request(app).post('/api/auth/refresh');
    expect(res.status).toBe(401);
  });
});

describe('logout', () => {
  it('ends this session but leaves the other device signed in', async () => {
    const laptop = cookiesOf(await signUpOn(manyDevices, 'two@auth.test'));
    const phone = cookiesOf(await login(manyDevices, 'two@auth.test'));

    const out = await request(manyDevices).post('/api/auth/logout').set('Cookie', `rl_access=${laptop.rl_access}`);
    expect(out.status).toBe(200);
    expect(attributesOf(out, 'rl_access')).toMatch(/Expires=Thu, 01 Jan 1970|Max-Age=0/i);

    expect((await request(manyDevices).get('/api/auth/me').set('Cookie', `rl_access=${laptop.rl_access}`)).status).toBe(401);
    expect((await request(manyDevices).get('/api/auth/me').set('Cookie', `rl_access=${phone.rl_access}`)).status).toBe(200);
  });

  it('logout-all ends every session the account has', async () => {
    const laptop = cookiesOf(await signUpOn(manyDevices, 'all@auth.test'));
    const phone = cookiesOf(await login(manyDevices, 'all@auth.test'));

    const out = await request(manyDevices).post('/api/auth/logout-all').set('Cookie', `rl_access=${laptop.rl_access}`);
    expect(out.status).toBe(200);
    expect(out.body.sessionsEnded).toBe(2);

    expect((await request(manyDevices).get('/api/auth/me').set('Cookie', `rl_access=${phone.rl_access}`)).status).toBe(401);
    expect((await request(manyDevices).post('/api/auth/refresh').set('Cookie', `rl_refresh=${phone.rl_refresh}`)).status).toBe(401);
  });

  it('needs a session of its own', async () => {
    expect((await request(app).post('/api/auth/logout-all')).status).toBe(401);
  });
});

describe('session rules (#481)', () => {
  it('ends the previous session when the account signs in again', async () => {
    const laptop = cookiesOf(await signUp('single@auth.test'));
    expect((await request(app).get('/api/auth/me').set('Cookie', `rl_access=${laptop.rl_access}`)).status).toBe(200);

    const phone = cookiesOf(await login(app, 'single@auth.test'));

    // The laptop's access token stops working at once, not at its 15-minute expiry: its family
    // is on the denylist that `requireAuth` checks.
    expect((await request(app).get('/api/auth/me').set('Cookie', `rl_access=${laptop.rl_access}`)).status).toBe(401);
    expect((await request(app).get('/api/auth/me').set('Cookie', `rl_access=${phone.rl_access}`)).status).toBe(200);
  });

  it('tells the displaced device why it was signed out', async () => {
    const laptop = cookiesOf(await signUp('why@auth.test'));
    await login(app, 'why@auth.test');

    const refused = await request(app).post('/api/auth/refresh').set('Cookie', `rl_refresh=${laptop.rl_refresh}`);
    expect(refused.status).toBe(401);
    expect(refused.body.code).toBe('SESSION_REPLACED');
    expect(refused.body.details.reason).toBe('another-device');
    expect(refused.body.message).toMatch(/another device/i);
  });

  it('does not record a displaced device as a stolen token', async () => {
    const signed = await signUp('notreuse@auth.test');
    const userId = signed.body.user.id as string;
    const laptop = cookiesOf(signed);
    await login(app, 'notreuse@auth.test');

    // The laptop's token was revoked, never rotated. Calling that a reuse would raise a security
    // warning on every second sign-in and bury the one that matters.
    await request(app).post('/api/auth/refresh').set('Cookie', `rl_refresh=${laptop.rl_refresh}`);
    expect(await Session.countDocuments({ userId, revokedReason: 'reuse' })).toBe(0);
    expect(await Session.countDocuments({ userId, revokedReason: 'another-device' })).toBeGreaterThan(0);
  });

  it('lets an exempt role keep concurrent sessions', async () => {
    // Staff roles are granted, never self-selected, so this one is seeded rather than registered.
    await User.create({
      email: 'admin@auth.test',
      password_hash: await hashPassword(PASSWORD),
      name: 'Admin',
      role: 'admin',
    });
    const first = cookiesOf(await login(app, 'admin@auth.test'));
    const second = cookiesOf(await login(app, 'admin@auth.test'));

    expect((await request(app).get('/api/auth/me').set('Cookie', `rl_access=${first.rl_access}`)).status).toBe(200);
    expect((await request(app).get('/api/auth/me').set('Cookie', `rl_access=${second.rl_access}`)).status).toBe(200);
  });

  it('refuses a refresh once the idle window has passed, and says so', async () => {
    const signed = await signUp('stale@auth.test');
    const jar = cookiesOf(signed);
    // Age the row past its window rather than waiting three days for it.
    await Session.updateOne(
      { userId: signed.body.user.id },
      { $set: { expiresAt: new Date(Date.now() - 1_000) } },
    );

    const refused = await request(app).post('/api/auth/refresh').set('Cookie', `rl_refresh=${jar.rl_refresh}`);
    expect(refused.status).toBe(401);
    expect(refused.body.code).toBe('SESSION_IDLE');
    expect(refused.body.details.reason).toBe('idle');
  });

  it('stops rotating once the login reaches the absolute cap', async () => {
    const signed = await signUp('capped@auth.test');
    const userId = signed.body.user.id as string;

    // Rotate once first. This is exactly what would reset a cap built on `createdAt`, so the
    // test only means something with a rotation in the middle.
    const rotated = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `rl_refresh=${cookiesOf(signed).rl_refresh}`);
    expect(rotated.status).toBe(200);

    // Move the login itself back past the cap.
    await Session.updateMany(
      { userId },
      { $set: { familyStartedAt: new Date(Date.now() - ttlToMs('91d')) } },
    );

    const refused = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `rl_refresh=${cookiesOf(rotated).rl_refresh}`);
    expect(refused.status).toBe(401);
    expect(refused.body.code).toBe('SESSION_EXPIRED');
    expect(refused.body.details.reason).toBe('max-lifetime');
  });

  it('carries the login time forward through a rotation', async () => {
    const signed = await signUp('carry@auth.test');
    const userId = signed.body.user.id as string;
    const started = (await Session.findOne({ userId }))?.familyStartedAt?.getTime();
    expect(started).toBeTypeOf('number');

    const rotated = await request(app)
      .post('/api/auth/refresh')
      .set('Cookie', `rl_refresh=${cookiesOf(signed).rl_refresh}`);
    expect(rotated.status).toBe(200);

    const live = await Session.findOne({ userId, rotatedAt: { $exists: false } });
    expect(live?.familyStartedAt?.getTime()).toBe(started);
  });

  it('leaves the session uncapped when the cap is 0', async () => {
    const uncapped = makeApp({ SESSION_MAX_LIFETIME: '0' });
    const signed = await signUpOn(uncapped, 'uncapped@auth.test');
    const userId = signed.body.user.id as string;
    await Session.updateMany(
      { userId },
      { $set: { familyStartedAt: new Date(Date.now() - ttlToMs('365d')) } },
    );

    const refreshed = await request(uncapped)
      .post('/api/auth/refresh')
      .set('Cookie', `rl_refresh=${cookiesOf(signed).rl_refresh}`);
    expect(refreshed.status).toBe(200);
  });
});

describe('session configuration', () => {
  it('defaults to one device, a 3-day idle window and a 90-day cap', () => {
    // Blank means unset, so this exercises the defaults rather than the test environment.
    const config = loadConfig({
      ...process.env,
      ...TEST_ENV,
      REFRESH_TOKEN_TTL: '',
      SESSION_MAX_LIFETIME: '',
      SESSION_SINGLE_DEVICE: '',
      SESSION_SINGLE_DEVICE_EXEMPT_ROLES: '',
    });
    expect(config.auth.refreshTtl).toBe('30d');
    expect(config.auth.maxLifetime).toBe('90d');
    expect(config.auth.singleDevice).toBe(true);
    expect(config.auth.singleDeviceExemptRoles).toEqual(['platform_admin']);
  });

  it('reads a comma-separated exempt list', () => {
    const config = loadConfig({
      ...process.env,
      ...TEST_ENV,
      SESSION_SINGLE_DEVICE_EXEMPT_ROLES: 'platform_admin, teacher ,',
    });
    expect(config.auth.singleDeviceExemptRoles).toEqual(['platform_admin', 'teacher']);
  });
});

describe('PUT /api/auth/profile', () => {
  it('renames the signed-in learner only', async () => {
    const jar = cookiesOf(await signUp('rename@auth.test'));
    const res = await request(app)
      .put('/api/auth/profile')
      .set('Cookie', `rl_access=${jar.rl_access}`)
      .send({ name: 'New name' });
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe('New name');

    expect((await request(app).put('/api/auth/profile').send({ name: 'Nobody' })).status).toBe(401);
    const empty = await request(app)
      .put('/api/auth/profile')
      .set('Cookie', `rl_access=${jar.rl_access}`)
      .send({ name: '   ' });
    expect(empty.status).toBe(400);
  });
});

describe('token lifetimes', () => {
  it('reads the configured TTLs', () => {
    expect(ttlToMs('15m')).toBe(15 * 60 * 1000);
    expect(ttlToMs('30d')).toBe(30 * 24 * 60 * 60 * 1000);
    expect(ttlToMs('45')).toBe(45_000);
    expect(ttlToMs('nonsense')).toBe(0);
  });
});

describe('what a password may be (#631)', () => {
  it('refuses the ones an attacker tries first, and accepts a real one', () => {
    expect(passwordProblem('short1')).toMatch(/at least 10/);
    expect(passwordProblem('Password123')).toMatch(/commonly used/);
    expect(passwordProblem('P@ssword12')).toMatch(/commonly used/);
    expect(passwordProblem('aaaaaaaaaa')).toMatch(/too easy/);
    // A run up the alphabet that is not itself on the list is still refused for being a run.
    expect(passwordProblem('defghijklm')).toMatch(/too easy/);
    expect(passwordProblem('abcdefghij')).toMatch(/commonly used/);
    expect(passwordProblem('resourceful')).toMatch(/commonly used/);
    expect(passwordProblem('correct horse battery')).toBeNull();
  });

  it('refuses a password built out of the account it belongs to', () => {
    expect(passwordProblem('amelia-tunnel', { email: 'amelia@school.test' })).toMatch(/email address/);
    expect(passwordProblem('tunnel-amelia', { name: 'Amelia Khan' })).toMatch(/your own name/);
    // A short local part is too ordinary a word to refuse on.
    expect(passwordProblem('anne-tunnel-9', { email: 'an@school.test' })).toBeNull();
  });

  it('is enforced at sign-up, on the password field', async () => {
    const weak = await request(app)
      .post('/api/auth/register')
      .send({ email: 'weak@auth.test', password: 'password123', name: 'Test learner', role: 'student' });
    expect(weak.status).toBe(400);
    expect(weak.body.code).toBe('VALIDATION_ERROR');
    expect(JSON.stringify(weak.body.details)).toMatch(/password/);
    expect(await User.countDocuments({ email: 'weak@auth.test' })).toBe(0);
  });
});

describe('a password spray costs something (#631)', () => {
  const email = 'sprayed@auth.test';

  async function wrongPassword() {
    return request(app).post('/api/auth/login').send({ email, password: 'not-the-password' });
  }

  it('locks the account after enough wrong guesses, and says nothing new when it does', async () => {
    expect((await signUp(email)).status).toBe(201);

    for (let attempt = 0; attempt < FAILURES_BEFORE_LOCK; attempt += 1) {
      const res = await wrongPassword();
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('INVALID_CREDENTIALS');
    }

    // The next one is refused before bcrypt — same code, same message, same status, so a lock is
    // not a way of finding out that the account exists.
    const locked = await wrongPassword();
    expect(locked.status).toBe(401);
    expect(locked.body.code).toBe('INVALID_CREDENTIALS');
    expect(locked.body.message).toBe('Email or password is incorrect');
    expect(locked.headers['retry-after']).toBe('60');

    // And the right password is refused too while the lock stands, which is the point of it.
    expect((await login(app, email)).status).toBe(401);
  });

  it('never catches somebody who mistypes and then gets it right', async () => {
    expect((await signUp(email)).status).toBe(201);
    for (let attempt = 0; attempt < 3; attempt += 1) expect((await wrongPassword()).status).toBe(401);

    const good = await login(app, email);
    expect(good.status).toBe(200);

    // Signing in cleared the ladder, so three more mistakes still do not lock the account.
    for (let attempt = 0; attempt < 3; attempt += 1) expect((await wrongPassword()).status).toBe(401);
    expect((await login(app, email)).status).toBe(200);
  });

  it('counts an address that does not exist, so guessing one gives nothing away', async () => {
    const ghost = () => request(app).post('/api/auth/login').send({ email: 'ghost@auth.test', password: 'x' });
    for (let attempt = 0; attempt < FAILURES_BEFORE_LOCK; attempt += 1) {
      expect((await ghost()).status).toBe(401);
    }
    const locked = await ghost();
    expect(locked.status).toBe(401);
    expect(locked.headers['retry-after']).toBe('60');
  });
});

describe('registration is not free (#631)', () => {
  it('refuses more than the hourly limit from one address', async () => {
    // Its own stack with a small cap: the limit is what is under test, not the number 15, and the
    // suite as a whole runs with the cap lifted so fixtures can make accounts in bulk (#645).
    const cap = 3;
    const capped = makeApp({ AUTH_REGISTER_PER_HOUR: String(cap) });
    const register = (email: string) =>
      request(capped)
        .post('/api/auth/register')
        .send({ email, password: PASSWORD, name: 'Test learner', role: 'student' });

    for (let n = 0; n < cap; n += 1) {
      expect((await register(`bulk${n}@auth.test`)).status).toBe(201);
    }
    const refused = await register('bulk-over@auth.test');
    expect(refused.status).toBe(429);
    expect(refused.body.code).toBe('TOO_MANY_REQUESTS');
    expect(refused.headers['retry-after']).toBe('3600');
    expect(await User.countDocuments({ email: 'bulk-over@auth.test' })).toBe(0);
  });

  it('does not burn the quota on failed password checks (#778)', async () => {
    const cap = 2;
    const capped = makeApp({ AUTH_REGISTER_PER_HOUR: String(cap) });
    for (let n = 0; n < 6; n += 1) {
      const weak = await request(capped)
        .post('/api/auth/register')
        .send({ email: `weak${n}@auth.test`, password: 'short', name: 'Test learner', role: 'student' });
      expect(weak.status).toBe(400);
    }
    for (let n = 0; n < cap; n += 1) {
      const ok = await request(capped)
        .post('/api/auth/register')
        .send({ email: `ok${n}@auth.test`, password: PASSWORD, name: 'Test learner', role: 'student' });
      expect(ok.status).toBe(201);
    }
    const refused = await request(capped)
      .post('/api/auth/register')
      .send({ email: 'ok-over@auth.test', password: PASSWORD, name: 'Test learner', role: 'student' });
    expect(refused.status).toBe(429);
  });

  it('reads the cap from the environment, so a fixture is not an attack', () => {
    expect(loadConfig({ ...process.env, ...TEST_ENV }).auth.registerPerHour).toBe(10000);
    expect(
      loadConfig({ ...process.env, ...TEST_ENV, AUTH_REGISTER_PER_HOUR: '15' }).auth.registerPerHour,
    ).toBe(15);
  });
});

describe('an address nobody has proved (#631)', () => {
  /** Stand in for the email: hold a token and write its hash where the mail's would be. */
  async function plantToken(email: string, expiresAt: Date): Promise<string> {
    const token = crypto.randomBytes(32).toString('base64url');
    await User.updateOne(
      { email },
      {
        $set: {
          emailVerifyTokenHash: crypto.createHash('sha256').update(token).digest('hex'),
          emailVerifyExpiresAt: expiresAt,
        },
      },
    );
    return token;
  }

  it('is unverified on the session, and stays that way until the link is followed', async () => {
    const created = await signUp('unproven@auth.test');
    expect(created.status).toBe(201);
    expect(created.body.user.emailVerified).toBe(false);

    const jar = cookiesOf(created);
    const me = await request(app).get('/api/auth/me').set('Cookie', cookieHeader(jar));
    expect(me.body.user.emailVerified).toBe(false);

    // With email off, asking for a link is refused rather than quietly accepted — a verified
    // count that filled up from mails nobody could send would mean nothing.
    // A stack with email explicitly off, rather than whatever the default happens to be.
    const noEmail = makeApp({ EMAIL_ENABLED: 'false' });
    const asked = await request(noEmail).post('/api/auth/verify/request').set('Cookie', cookieHeader(jar));
    expect(asked.status).toBe(503);
    expect(asked.body.code).toBe('EMAIL_DISABLED');
  });

  it('welcomes a new member by first name, once, for every sign-up role (#1084)', async () => {
    const mailer = recordingMailer();
    const withEmail = makeApp({ EMAIL_ENABLED: 'true' }, mailer);
    for (const role of ['student', 'parent', 'teacher', 'school_admin']) {
      const email = `welcome-${role}@auth.test`;
      const res = await request(withEmail)
        .post('/api/auth/register')
        .send({ email, password: PASSWORD, name: 'Sara Khan', role, schoolName: 'Oak School' });
      expect(res.status).toBe(201);
      const mine = mailer.sent.filter((mail) => mail.to === email);
      expect(mine).toHaveLength(1);
      expect(mine[0].subject).toBe('Welcome to Resourceful Learning');
      expect(mine[0].text).toContain('Hi Sara,');
    }

    // A second attempt at the same address is refused, and is not a second welcome.
    const before = mailer.sent.length;
    const again = await request(withEmail)
      .post('/api/auth/register')
      .send({ email: 'welcome-student@auth.test', password: PASSWORD, name: 'Sara Khan', role: 'student' });
    expect(again.status).toBe(409);
    expect(mailer.sent).toHaveLength(before);
  });

  it('still creates the account when the welcome email fails (#1084)', async () => {
    const broken: Mailer = {
      enabled: true,
      async send() {
        throw new Error('smtp down');
      },
    };
    const withEmail = makeApp({ EMAIL_ENABLED: 'true' }, broken);
    const res = await request(withEmail)
      .post('/api/auth/register')
      .send({ email: 'welcome-broken@auth.test', password: PASSWORD, name: 'Sam', role: 'student' });
    expect(res.status).toBe(201);
    expect(await User.findOne({ email: 'welcome-broken@auth.test' }).lean()).not.toBeNull();
  });

  it('asks for a link when email is on, and the link is single use', async () => {
    const mailer = recordingMailer();
    const withEmail = makeApp({ EMAIL_ENABLED: 'true' }, mailer);
    const created = await request(withEmail)
      .post('/api/auth/register')
      .send({ email: 'proving@auth.test', password: PASSWORD, name: 'Test learner', role: 'student' });
    expect(created.status).toBe(201);

    const asked = await request(withEmail)
      .post('/api/auth/verify/request')
      .set('Cookie', cookieHeader(cookiesOf(created)));
    expect(asked.status).toBe(202);
    // 202 means the message left the building, so check that it did and that the link is in it.
    // The first mail is the welcome every new member gets (#1084).
    expect(mailer.sent).toHaveLength(2);
    expect(mailer.sent[1].to).toBe('proving@auth.test');
    expect(mailer.sent[1].text).toContain('/verify-email?token=');
    const stored = (await User.findOne({ email: 'proving@auth.test' }).lean()) as { emailVerifyTokenHash?: string } | null;
    // The token itself is never stored, only its hash.
    expect(stored?.emailVerifyTokenHash).toMatch(/^[a-f0-9]{64}$/);

    const token = await plantToken('proving@auth.test', new Date(Date.now() + 60_000));
    const confirmed = await request(withEmail).post('/api/auth/verify/confirm').send({ token });
    expect(confirmed.status).toBe(200);
    expect(confirmed.body.user.emailVerified).toBe(true);

    // Used once and then no good, and an invented token is refused the same way.
    expect((await request(withEmail).post('/api/auth/verify/confirm').send({ token })).status).toBe(400);
    const invented = await request(withEmail)
      .post('/api/auth/verify/confirm')
      .send({ token: crypto.randomBytes(32).toString('base64url') });
    expect(invented.status).toBe(400);
    expect(invented.body.code).toBe('VERIFY_TOKEN_INVALID');
  });

  it('refuses a link that has gone stale', async () => {
    const withEmail = makeApp({ EMAIL_ENABLED: 'true' }, recordingMailer());
    expect((await signUp('stale@auth.test')).status).toBe(201);
    const token = await plantToken('stale@auth.test', new Date(Date.now() - 1_000));
    expect((await request(withEmail).post('/api/auth/verify/confirm').send({ token })).status).toBe(400);
  });
});

describe('forgetting the password (#883)', () => {
  const ADDRESS = 'forgetful@auth.test';

  /** The hash and expiry the route stored, which is all that is ever written down. */
  async function storedReset(email: string) {
    return (await User.findOne({ email }).lean()) as {
      passwordResetTokenHash?: string | null;
      passwordResetExpiresAt?: Date | null;
    } | null;
  }

  /** Put a known token on an account, standing in for the one that went out by email. */
  async function plantReset(email: string, expiresAt: Date): Promise<string> {
    const token = crypto.randomBytes(32).toString('base64url');
    await User.updateOne(
      { email },
      {
        $set: {
          passwordResetTokenHash: crypto.createHash('sha256').update(token).digest('hex'),
          passwordResetExpiresAt: expiresAt,
        },
      },
    );
    return token;
  }

  it('answers the same for an address with no account, and sends nothing', async () => {
    const mailer = recordingMailer();
    const withEmail = makeApp({ EMAIL_ENABLED: 'true' }, mailer);

    const res = await request(withEmail)
      .post('/api/auth/password/forgot')
      .send({ email: 'nobody@auth.test' });

    // 202 and the same body as a real account: anything else answers "is this person
    // registered here", which is the question this endpoint must never answer.
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ success: true });
    expect(mailer.sent).toHaveLength(0);
  });

  it('emails a link, and writes down only its hash', async () => {
    const mailer = recordingMailer();
    const withEmail = makeApp({ EMAIL_ENABLED: 'true' }, mailer);
    expect((await signUpOn(withEmail, ADDRESS)).status).toBe(201);

    const res = await request(withEmail).post('/api/auth/password/forgot').send({ email: ADDRESS });

    expect(res.status).toBe(202);
    // The first mail is the welcome every new member gets (#1084).
    expect(mailer.sent).toHaveLength(2);
    expect(mailer.sent[1].to).toBe(ADDRESS);
    expect(mailer.sent[1].text).toContain('/reset-password?token=');

    const stored = await storedReset(ADDRESS);
    expect(stored?.passwordResetTokenHash).toMatch(/^[a-f0-9]{64}$/);
    // The token itself is in the email and nowhere else — not in the response, not in the record.
    expect(JSON.stringify(res.body)).not.toContain('token');
  });

  it('refuses to pretend when email is switched off', async () => {
    const noEmail = makeApp({ EMAIL_ENABLED: 'false' });

    const res = await request(noEmail).post('/api/auth/password/forgot').send({ email: ADDRESS });

    // The one refusal that leaks nothing: it is true for every address alike.
    expect(res.status).toBe(503);
    expect(res.body.code).toBe('EMAIL_DISABLED');
  });

  it('changes the password, ends every session, and spends the token', async () => {
    const mailer = recordingMailer();
    const withEmail = makeApp({ EMAIL_ENABLED: 'true' }, mailer);
    expect((await signUpOn(withEmail, ADDRESS)).status).toBe(201);
    const token = await plantReset(ADDRESS, new Date(Date.now() + 60_000));

    const res = await request(withEmail)
      .post('/api/auth/password/reset')
      .send({ token, password: 'raft of otters sailing' });
    expect(res.status).toBe(200);

    // The old password is no good, the new one is.
    expect((await login(withEmail, ADDRESS)).status).toBe(401);
    const back = await request(withEmail)
      .post('/api/auth/login')
      .send({ email: ADDRESS, password: 'raft of otters sailing' });
    expect(back.status).toBe(200);

    // Used once: the same link again is refused like any other dead token.
    const again = await request(withEmail)
      .post('/api/auth/password/reset')
      .send({ token, password: 'another raft of otters' });
    expect(again.status).toBe(400);
    expect(again.body.code).toBe('RESET_TOKEN_INVALID');

    const stored = await storedReset(ADDRESS);
    expect(stored?.passwordResetTokenHash ?? null).toBeNull();
  });

  it('refuses a stale link, and an invented one, the same way', async () => {
    const withEmail = makeApp({ EMAIL_ENABLED: 'true' }, recordingMailer());
    expect((await signUpOn(withEmail, ADDRESS)).status).toBe(201);
    const stale = await plantReset(ADDRESS, new Date(Date.now() - 1_000));

    for (const token of [stale, crypto.randomBytes(32).toString('base64url')]) {
      const res = await request(withEmail)
        .post('/api/auth/password/reset')
        .send({ token, password: 'raft of otters sailing' });
      // One answer for expired and for never-existed: saying which helps nobody honest.
      expect(res.status).toBe(400);
      expect(res.body.code).toBe('RESET_TOKEN_INVALID');
    }
  });

  it('holds the new password to the same rules, knowing whose account it is', async () => {
    const withEmail = makeApp({ EMAIL_ENABLED: 'true' }, recordingMailer());
    expect((await signUpOn(withEmail, ADDRESS)).status).toBe(201);
    const token = await plantReset(ADDRESS, new Date(Date.now() + 60_000));

    const res = await request(withEmail)
      .post('/api/auth/password/reset')
      .send({ token, password: 'password123' });

    expect(res.status).toBe(400);
    // Still spendable: a refused password must not burn the link somebody is mid-way through.
    const stored = await storedReset(ADDRESS);
    expect(stored?.passwordResetTokenHash).toMatch(/^[a-f0-9]{64}$/);
  });
});

describe('the counter behind all of it', () => {
  it('counts inside one window and lets the window end', async () => {
    const counter = createMemoryCache();
    expect(await counter.incr('k', 60)).toBe(1);
    expect(await counter.incr('k', 60)).toBe(2);
    // A later hit must not push the expiry out, or a steady trickle never resets.
    expect(await counter.incr('k', 600)).toBe(3);
    await counter.del('k');
    expect(await counter.incr('k', 60)).toBe(1);
  });
});
