import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import User from '../../legacy/models/User.js';
import { adminPlansModule } from './index.js';
import { PlanGrant } from './model.js';

const app = createApp({
  config: loadConfig({ ...process.env }),
  modules: [adminPlansModule],
  engine: null,
  cache: createMemoryCache(),
});

function adminCookie(email = 'admin@test.local'): string {
  const token = jwt.sign({ id: '507f1f77bcf86cd799439011', email, role: 'admin' }, process.env.JWT_SECRET as string);
  return `admin_token=${token}`;
}

async function learner(email: string, role = 'teacher') {
  const user = await User.create({ email, password_hash: 'x', name: email, role });
  return user._id.toString();
}

beforeEach(async () => {
  await PlanGrant.deleteMany({});
});

describe('admin plan grants', () => {
  it('puts a teacher on a licence without Stripe, and the gates see it', async () => {
    const id = await learner('granted-teacher@test.local');
    const res = await request(app)
      .put(`/api/admin/plans/users/${id}`)
      .set('Cookie', adminCookie())
      .send({ plan: 'school-pro-teacher', reason: 'agreed over email' });

    expect(res.status).toBe(200);
    expect(res.body.plan).toBe('school-pro-teacher');
    expect(res.body.active).toBe(true);

    // Every gate — the paywall, the feature catalogue, the subject check — resolves from the
    // user document, so that is where the grant has to land and nowhere else.
    const stored = await User.findById(id).lean();
    expect(stored?.hasActiveSubscription).toBe(true);
    expect(stored?.subscriptionPlan).toBe('school-pro-teacher');
  });

  it('grants the £1 insider plan, which the allowlist only gates for buyers', async () => {
    const id = await learner('insider-grant@test.local', 'parent');
    const res = await request(app)
      .put(`/api/admin/plans/users/${id}`)
      .set('Cookie', adminCookie())
      .send({ plan: 'insider', reason: 'team member' });

    expect(res.status).toBe(200);
    expect(res.body.plan).toBe('insider');

    const stored = await User.findById(id).lean();
    expect(stored?.hasActiveSubscription).toBe(true);
    expect(stored?.subscriptionPlan).toBe('insider');
  });

  it('writes down who did it and why', async () => {
    const id = await learner('audited@test.local');
    await request(app)
      .put(`/api/admin/plans/users/${id}`)
      .set('Cookie', adminCookie('boss@test.local'))
      .send({ plan: 'full-access', reason: 'support case 42' });

    const [grant] = await PlanGrant.find({ userId: id }).lean();
    expect(grant.action).toBe('granted');
    expect(grant.reason).toBe('support case 42');
    expect(grant.grantedByEmail).toBe('boss@test.local');
  });

  it('insists a One Subject grant names its subject, and keeps it', async () => {
    const id = await learner('one-subject@test.local', 'parent');
    const refused = await request(app)
      .put(`/api/admin/plans/users/${id}`)
      .set('Cookie', adminCookie())
      .send({ plan: 'one-subject' });
    expect(refused.status).toBe(400);

    const ok = await request(app)
      .put(`/api/admin/plans/users/${id}`)
      .set('Cookie', adminCookie())
      .send({ plan: 'one-subject', subject: 'maths' });
    expect(ok.body.subject).toBe('maths');
  });

  it('carries an expiry through, and leaves it open when none is given', async () => {
    const id = await learner('trial@test.local');
    const until = new Date(Date.now() + 7 * 86_400_000).toISOString();
    const trial = await request(app)
      .put(`/api/admin/plans/users/${id}`)
      .set('Cookie', adminCookie())
      .send({ plan: 'full-access', expiresAt: until });
    expect(trial.body.expiresAt).toBe(until);

    const openEnded = await request(app)
      .put(`/api/admin/plans/users/${id}`)
      .set('Cookie', adminCookie())
      .send({ plan: 'full-access' });
    expect(openEnded.body.expiresAt).toBeNull();
  });

  it('grants a 7-day free trial and marks the email as having claimed one', async () => {
    const id = await learner('free-trial@test.local', 'parent');
    const before = Date.now();
    const res = await request(app)
      .put(`/api/admin/plans/users/${id}`)
      .set('Cookie', adminCookie())
      .send({ plan: 'full-access', trialDays: 7, reason: 'support goodwill' });

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(true);
    expect(res.body.trialStatus).toBe('active');
    expect(res.body.trialDays).toBe(7);
    expect(res.body.freeTrialClaimed).toBe(true);
    expect(new Date(res.body.trialEndsAt).getTime()).toBeGreaterThan(before + 6 * 86_400_000);

    const stored = await User.findById(id).lean();
    expect(stored?.trialSource).toBe('admin');
    expect(stored?.trialPlan).toBe('full-access');
    expect(stored?.freeTrialClaimed).toBe(true);
    expect(stored?.hasActiveSubscription).toBe(true);

    const [grant] = await PlanGrant.find({ userId: id }).lean();
    expect(grant.trialDays).toBe(7);
  });

  it('refuses a trial length that is not configured', async () => {
    const id = await learner('bad-trial@test.local');
    const res = await request(app)
      .put(`/api/admin/plans/users/${id}`)
      .set('Cookie', adminCookie())
      .send({ plan: 'full-access', trialDays: 60 });
    expect(res.status).toBe(400);
  });

  it('takes a plan away and keeps the record', async () => {
    const id = await learner('revoked@test.local');
    await request(app).put(`/api/admin/plans/users/${id}`).set('Cookie', adminCookie()).send({ plan: 'full-access' });
    const res = await request(app)
      .delete(`/api/admin/plans/users/${id}`)
      .set('Cookie', adminCookie())
      .send({ reason: 'refunded' });

    expect(res.status).toBe(200);
    expect(res.body.active).toBe(false);
    expect(res.body.plan).toBeNull();
    expect(await PlanGrant.countDocuments({ userId: id })).toBe(2);
  });

  it('says whether Stripe is already paying, so the console does not overwrite it quietly', async () => {
    const user = await User.create({
      email: 'stripe-payer@test.local',
      password_hash: 'x',
      name: 'Payer',
      role: 'parent',
      stripeCustomerId: 'cus_123',
    });
    const res = await request(app)
      .get(`/api/admin/plans/users/${user._id.toString()}`)
      .set('Cookie', adminCookie());
    expect(res.body.stripe).toBe(true);
  });

  it('is closed to everyone without an admin cookie', async () => {
    const id = await learner('not-yours@test.local');
    for (const call of [
      request(app).put(`/api/admin/plans/users/${id}`).send({ plan: 'full-access' }),
      request(app).delete(`/api/admin/plans/users/${id}`).send({}),
      request(app).get('/api/admin/plans/grants'),
    ]) {
      expect((await call).status).toBe(401);
    }
  });
});
