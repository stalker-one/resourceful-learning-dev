/**
 * The affiliate programme (#808).
 *
 * What these cases protect is the difference between a programme and a number nobody believes:
 * who may join, when a code starts working, when it stops, and the three things an affiliate
 * would actually try to inflate their own total.
 */

import jwt from 'jsonwebtoken';
import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import User from '../../legacy/models/User.js';
import { SchoolOrg } from '../school-hub/model.js';
import { affiliatesModule } from './index.js';
import { Affiliate, AffiliateReferral } from './model.js';
import { attribute, canApply, mailbox, markVerified, normaliseCode, totalsFor } from './service.js';

const app = createApp({
  config: loadConfig({ ...process.env, FEATURES_ENABLED: 'affiliates' }),
  modules: [affiliatesModule],
  engine: null,
  cache: createMemoryCache(),
});

function adminCookie(email = 'boss@test.local'): string {
  const token = jwt.sign(
    { id: '507f1f77bcf86cd799439011', email, role: 'admin' },
    process.env.JWT_SECRET as string,
  );
  return `admin_token=${token}`;
}

/**
 * A signed-in account, **verified by default**.
 *
 * Registering a company needs a confirmed address (#814), so the ordinary case here is a verified
 * one; the gate gets its own cases with `verified: false` rather than every other test having to
 * opt in.
 */
async function account(email: string, role = 'parent', verified = true) {
  const user = await User.create({
    email,
    password_hash: 'x',
    name: email.split('@')[0],
    role,
    emailVerified: verified,
    emailVerifiedAt: verified ? new Date() : null,
  });
  const id = user._id.toString();
  return { id, cookie: `student_token=${jwt.sign({ id, email }, process.env.JWT_SECRET as string)}` };
}

const APPLICATION = {
  companyName: 'Bright Futures Tutoring',
  contactName: 'Sam',
  website: 'https://bright.example',
  country: 'United Kingdom',
  audience: 'A newsletter of 2,000 parents',
  audienceSize: '1,000 – 10,000',
};

/** Apply and approve in one go, returning the live code. */
async function approvedAffiliate(email: string, role = 'parent') {
  const user = await account(email, role);
  await request(app).post('/api/affiliates/apply').set('Cookie', user.cookie).send(APPLICATION);
  const row = await Affiliate.findOne({ userId: user.id }).lean();
  const res = await request(app)
    .post(`/api/affiliates/admin/${row?._id}/decision`)
    .set('Cookie', adminCookie())
    .send({ decision: 'approved' });
  return { ...user, affiliateId: String(row?._id), code: String(res.body.affiliate.code) };
}

beforeEach(async () => {
  await Affiliate.deleteMany({});
  await AffiliateReferral.deleteMany({});
  await SchoolOrg.deleteMany({});
});

describe('who may join', () => {
  it('lets a parent, a teacher and a school admin apply', async () => {
    for (const role of ['parent', 'teacher', 'school_admin']) {
      const user = await account(`${role}-applicant@test.local`, role);
      const res = await request(app)
        .post('/api/affiliates/apply')
        .set('Cookie', user.cookie)
        .send(APPLICATION);
      expect(res.status).toBe(201);
      expect(res.body.application.status).toBe('pending');
    }
  });

  it('refuses a student on the server, not just in the page', async () => {
    const user = await account('learner@test.local', 'student');

    const res = await request(app)
      .post('/api/affiliates/apply')
      .set('Cookie', user.cookie)
      .send(APPLICATION);

    expect(res.status).toBe(403);
    expect(res.body.code).toBe('NOT_ELIGIBLE');
    expect(await Affiliate.countDocuments({})).toBe(0);
  });

  it('still shows a student the programme, because that is how a parent hears about it', async () => {
    const user = await account('curious@test.local', 'student');

    const res = await request(app).get('/api/affiliates/me').set('Cookie', user.cookie);

    expect(res.status).toBe(200);
    expect(res.body.eligible).toBe(false);
    expect(res.body.eligibleRoles).toEqual(['parent', 'teacher', 'school_admin']);
  });

  it('refuses an unverified address on the server, not just in the page (#814)', async () => {
    const user = await account('unverified@test.local', 'parent', false);

    const res = await request(app)
      .post('/api/affiliates/apply')
      .set('Cookie', user.cookie)
      .send(APPLICATION);

    // An affiliate's address is the one we contact them on and the one the anti-gaming rules
    // compare against, so an address nobody has proved they own undermines both.
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('EMAIL_NOT_VERIFIED');
    expect(await Affiliate.countDocuments({})).toBe(0);
  });

  it('still shows an unverified account the programme, and says it is unverified', async () => {
    const user = await account('unverified-reader@test.local', 'parent', false);

    const res = await request(app).get('/api/affiliates/me').set('Cookie', user.cookie);

    expect(res.status).toBe(200);
    // Eligible by role, blocked by verification — the page needs both to draw the right thing.
    expect(res.body.eligible).toBe(true);
    expect(res.body.emailVerified).toBe(false);
  });

  it('lets them apply once the address is confirmed', async () => {
    const user = await account('confirms-later@test.local', 'parent', false);
    await request(app).post('/api/affiliates/apply').set('Cookie', user.cookie).send(APPLICATION);
    expect(await Affiliate.countDocuments({})).toBe(0);

    await User.updateOne({ _id: user.id }, { $set: { emailVerified: true, emailVerifiedAt: new Date() } });

    const res = await request(app)
      .post('/api/affiliates/apply')
      .set('Cookie', user.cookie)
      .send(APPLICATION);
    expect(res.status).toBe(201);
  });

  it('takes one application per account', async () => {
    const user = await account('twice@test.local');
    await request(app).post('/api/affiliates/apply').set('Cookie', user.cookie).send(APPLICATION);

    const again = await request(app)
      .post('/api/affiliates/apply')
      .set('Cookie', user.cookie)
      .send(APPLICATION);

    expect(again.status).toBe(409);
    expect(await Affiliate.countDocuments({})).toBe(1);
  });

  it('lets a rejected applicant try again rather than making a second account the way back', async () => {
    const user = await account('rejected@test.local');
    await request(app).post('/api/affiliates/apply').set('Cookie', user.cookie).send(APPLICATION);
    const row = await Affiliate.findOne({ userId: user.id }).lean();
    await request(app)
      .post(`/api/affiliates/admin/${row?._id}/decision`)
      .set('Cookie', adminCookie())
      .send({ decision: 'rejected', reason: 'tell us more about your audience' });

    const again = await request(app)
      .post('/api/affiliates/apply')
      .set('Cookie', user.cookie)
      .send({ ...APPLICATION, audience: 'A newsletter of 2,000 parents, weekly since 2021' });

    expect(again.status).toBe(201);
    expect(again.body.application.status).toBe('pending');
    // The old refusal is cleared, not left hanging over the new application.
    expect(again.body.application.decisionReason).toBe('');
  });

  it('refuses anyone who is not signed in', async () => {
    expect((await request(app).get('/api/affiliates/me')).status).toBe(401);
    expect((await request(app).post('/api/affiliates/apply').send(APPLICATION)).status).toBe(401);
  });
});

describe('approval is what creates a code', () => {
  it('gives a pending application nothing to hand out', async () => {
    const user = await account('pending@test.local');
    await request(app).post('/api/affiliates/apply').set('Cookie', user.cookie).send(APPLICATION);

    const me = await request(app).get('/api/affiliates/me').set('Cookie', user.cookie);

    expect(me.body.application.status).toBe('pending');
    expect(me.body.application.code).toBeNull();
    expect(me.body.totals).toBeNull();
    expect(me.body.referrals).toEqual([]);
  });

  it('allocates a code on approval and keeps it through a suspension', async () => {
    const affiliate = await approvedAffiliate('approved@test.local');
    expect(affiliate.code).toMatch(/^[A-Z2-9]{7}$/);

    await request(app)
      .post(`/api/affiliates/admin/${affiliate.affiliateId}/decision`)
      .set('Cookie', adminCookie())
      .send({ decision: 'suspended', reason: 'checking something' });
    const again = await request(app)
      .post(`/api/affiliates/admin/${affiliate.affiliateId}/decision`)
      .set('Cookie', adminCookie())
      .send({ decision: 'approved' });

    // A link printed on a flyer in March still has to work in September.
    expect(again.body.affiliate.code).toBe(affiliate.code);
  });

  it('records who decided and why', async () => {
    const affiliate = await approvedAffiliate('audited@test.local');
    await request(app)
      .post(`/api/affiliates/admin/${affiliate.affiliateId}/decision`)
      .set('Cookie', adminCookie('reviewer@test.local'))
      .send({ decision: 'rejected', reason: 'audience is not ours' });

    const row = await Affiliate.findById(affiliate.affiliateId).lean();
    expect(row?.decisionReason).toBe('audience is not ours');
    expect(row?.decidedByEmail).toBe('reviewer@test.local');
    expect(row?.decidedAt).toBeTruthy();
  });

  it('keeps the admin screens to admins', async () => {
    const user = await account('nosy@test.local');
    expect((await request(app).get('/api/affiliates/admin').set('Cookie', user.cookie)).status).toBe(401);
  });
});

describe('a school is an affiliate that never applied (#810)', () => {
  it('gets its link the first time it looks, already approved', async () => {
    const admin = await account('head@school.test', 'school_admin');
    const org = await SchoolOrg.create({ adminId: admin.id, name: 'Oakfield High' });

    const res = await request(app).get('/api/affiliates/me').set('Cookie', admin.cookie);

    expect(res.status).toBe(200);
    expect(res.body.application.kind).toBe('school');
    expect(res.body.application.status).toBe('approved');
    expect(res.body.application.code).toMatch(/^[A-Z2-9]{7}$/);
    expect(res.body.application.companyName).toBe('Oakfield High');
    expect(String(org._id)).toBeTruthy();
  });

  it('keeps the same code every time, so a printed link stays good', async () => {
    const admin = await account('head2@school.test', 'school_admin');
    await SchoolOrg.create({ adminId: admin.id, name: 'Beech Park' });

    const first = await request(app).get('/api/affiliates/me').set('Cookie', admin.cookie);
    const second = await request(app).get('/api/affiliates/me').set('Cookie', admin.cookie);

    expect(second.body.application.code).toBe(first.body.application.code);
    expect(await Affiliate.countDocuments({ userId: admin.id })).toBe(1);
  });

  it('does not invent one for a school admin with no school', async () => {
    const admin = await account('orphan@school.test', 'school_admin');

    const res = await request(app).get('/api/affiliates/me').set('Cookie', admin.cookie);

    expect(res.body.application).toBeNull();
    expect(await Affiliate.countDocuments({})).toBe(0);
  });

  it('counts a school referral through the one shared path', async () => {
    const admin = await account('head3@school.test', 'school_admin');
    await SchoolOrg.create({ adminId: admin.id, name: 'Elm Academy' });
    const me = await request(app).get('/api/affiliates/me').set('Cookie', admin.cookie);
    const joiner = await account('pupil@school.test', 'student');

    const row = await attribute(joiner.id, me.body.application.code);

    expect(row?.status).toBe('counted');
    // One collection, so the admin list shows schools and partners side by side.
    const list = await request(app).get('/api/affiliates/admin').set('Cookie', adminCookie());
    expect(list.body.affiliates.some((a: { kind: string }) => a.kind === 'school')).toBe(true);
  });
});

describe('one referrer per account (#810)', () => {
  it('writes a single row even when two codes are in play', async () => {
    const school = await account('dual-school@test.local', 'school_admin');
    await SchoolOrg.create({ adminId: school.id, name: 'Dual High' });
    const schoolCode = (await request(app).get('/api/affiliates/me').set('Cookie', school.cookie))
      .body.application.code;
    const partner = await approvedAffiliate('dual-partner@test.local');
    const joiner = await account('once-only@test.local');

    // Whichever arrives first wins; the second finds a row already there and records nothing.
    await attribute(joiner.id, schoolCode);
    await attribute(joiner.id, partner.code);

    // Before the merge these lived in two collections with a unique index each, so the same
    // person was counted twice — once for the school and once for the partner.
    expect(await AffiliateReferral.countDocuments({ userId: joiner.id })).toBe(1);
    expect(await totalsFor(partner.affiliateId)).toMatchObject({ joined: 0 });
  });
});

describe('the link', () => {
  it('resolves only while the affiliate is approved', async () => {
    const affiliate = await approvedAffiliate('linked@test.local');

    const live = await request(app).get(`/api/affiliates/resolve/${affiliate.code}`);
    expect(live.body.ok).toBe(true);
    expect(live.headers['set-cookie']?.join(' ')).toContain('rl_aff');

    await request(app)
      .post(`/api/affiliates/admin/${affiliate.affiliateId}/decision`)
      .set('Cookie', adminCookie())
      .send({ decision: 'suspended' });

    const paused = await request(app).get(`/api/affiliates/resolve/${affiliate.code}`);
    expect(paused.body.ok).toBe(false);
  });

  it('says nothing about whose code it is', async () => {
    const affiliate = await approvedAffiliate('private@test.local');
    const res = await request(app).get(`/api/affiliates/resolve/${affiliate.code}`);
    // A stranger has no business learning which company owns which code.
    expect(Object.keys(res.body)).toEqual(['ok']);
  });

  it('answers an unknown code without an error', async () => {
    const res = await request(app).get('/api/affiliates/resolve/NOSUCH');
    expect(res.status).toBe(200);
    expect(res.body.ok).toBe(false);
  });
});

describe('attribution', () => {
  it('records a sign-up against the affiliate', async () => {
    const affiliate = await approvedAffiliate('counter@test.local');
    const joiner = await account('joined@test.local', 'parent');

    const row = await attribute(joiner.id, affiliate.code, { ip: '1.2.3.4' });

    expect(row?.status).toBe('counted');
    expect(await totalsFor(affiliate.affiliateId)).toMatchObject({ joined: 1, verified: 0 });
  });

  it('records nothing for a suspended affiliate, and does not throw', async () => {
    const affiliate = await approvedAffiliate('paused@test.local');
    await Affiliate.updateOne({ _id: affiliate.affiliateId }, { $set: { status: 'suspended' } });
    const joiner = await account('late@test.local');

    await expect(attribute(joiner.id, affiliate.code)).resolves.toBeNull();
    expect(await AffiliateReferral.countDocuments({})).toBe(0);
  });

  it('never re-points an account at a second affiliate', async () => {
    const first = await approvedAffiliate('first@test.local');
    const second = await approvedAffiliate('second@test.local', 'teacher');
    const joiner = await account('loyal@test.local');

    await attribute(joiner.id, first.code);
    await attribute(joiner.id, second.code);

    expect(await totalsFor(first.affiliateId)).toMatchObject({ joined: 1 });
    expect(await totalsFor(second.affiliateId)).toMatchObject({ joined: 0 });
  });

  it('holds the affiliate referring themselves', async () => {
    const affiliate = await approvedAffiliate('selfie@test.local');

    const row = await attribute(affiliate.id, affiliate.code);

    expect(row?.status).toBe('held');
    expect(String(row?.holdReason)).toContain('own link');
  });

  it('holds a second mailbox of the affiliate’s own', async () => {
    const affiliate = await approvedAffiliate('owner@gmail.com');
    // `o.w.n.e.r+extra@gmail.com` is the same mailbox, and the cheapest trick there is.
    const alias = await account('o.w.n.e.r+extra@gmail.com');

    const row = await attribute(alias.id, affiliate.code);

    expect(row?.status).toBe('held');
    expect(String(row?.holdReason)).toContain('shares a mailbox');
  });

  it('holds a burst from one address', async () => {
    const affiliate = await approvedAffiliate('burst@test.local');
    const statuses: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const joiner = await account(`burst-${i}@test.local`, 'student');
      const row = await attribute(joiner.id, affiliate.code, { ip: '9.9.9.9' });
      statuses.push(String(row?.status));
    }

    // The first few are believed; the rest go in front of a human rather than into the total.
    expect(statuses.slice(0, 3)).toEqual(['counted', 'counted', 'counted']);
    expect(statuses.slice(3)).toEqual(['held', 'held']);
  });

  it('counts verification separately, which is the honest number', async () => {
    const affiliate = await approvedAffiliate('verify@test.local');
    const joiner = await account('verified@test.local');
    await attribute(joiner.id, affiliate.code);

    expect(await markVerified(joiner.id)).toBe(true);
    expect(await totalsFor(affiliate.affiliateId)).toMatchObject({ joined: 1, verified: 1 });
  });
});

describe('what each audience sees', () => {
  it('shows an affiliate their own people, and never an email address', async () => {
    const affiliate = await approvedAffiliate('seer@test.local');
    const joiner = await account('member@test.local', 'parent');
    await attribute(joiner.id, affiliate.code);

    const res = await request(app).get('/api/affiliates/me').set('Cookie', affiliate.cookie);

    expect(res.body.referrals).toHaveLength(1);
    expect(res.body.referrals[0]).toMatchObject({ name: 'member', role: 'parent', verified: false });
    // Following a link is not consent to appear on somebody's contact list (#628).
    expect(JSON.stringify(res.body.referrals)).not.toContain('member@test.local');
  });

  it('never shows one affiliate another’s referrals', async () => {
    const mine = await approvedAffiliate('mine@test.local');
    const theirs = await approvedAffiliate('theirs@test.local', 'teacher');
    const joiner = await account('not-yours@test.local');
    await attribute(joiner.id, theirs.code);

    const res = await request(app).get('/api/affiliates/me').set('Cookie', mine.cookie);

    expect(res.body.referrals).toEqual([]);
    expect(res.body.totals).toMatchObject({ joined: 0 });
  });

  it('gives an admin one company with everyone it referred', async () => {
    const affiliate = await approvedAffiliate('company@test.local');
    const joiner = await account('brought@test.local');
    await attribute(joiner.id, affiliate.code);

    const res = await request(app)
      .get(`/api/affiliates/admin/${affiliate.affiliateId}`)
      .set('Cookie', adminCookie());

    expect(res.status).toBe(200);
    expect(res.body.affiliate.companyName).toBe('Bright Futures Tutoring');
    // The admin does get the applicant's own address: they have to be able to reply to them.
    expect(res.body.affiliate.userEmail).toBe('company@test.local');
    expect(res.body.totals.joined).toBe(1);
    expect(res.body.referrals).toHaveLength(1);
  });

  it('gives an admin everyone referred, across every affiliate', async () => {
    const one = await approvedAffiliate('one@test.local');
    const two = await approvedAffiliate('two@test.local', 'teacher');
    await attribute((await account('a@test.local')).id, one.code);
    await attribute((await account('b@test.local')).id, two.code);

    const res = await request(app)
      .get('/api/affiliates/admin/referrals/all')
      .set('Cookie', adminCookie());

    expect(res.body.referrals).toHaveLength(2);
    // Each row names the company that claimed it, or the list is unreadable.
    expect(res.body.referrals.every((row: { companyName: string }) => row.companyName)).toBe(true);
  });

  it('filters the admin list by status', async () => {
    await approvedAffiliate('live@test.local');
    const waiting = await account('waiting@test.local', 'teacher');
    await request(app).post('/api/affiliates/apply').set('Cookie', waiting.cookie).send(APPLICATION);

    const pending = await request(app)
      .get('/api/affiliates/admin?status=pending')
      .set('Cookie', adminCookie());
    const all = await request(app).get('/api/affiliates/admin').set('Cookie', adminCookie());

    expect(pending.body.affiliates).toHaveLength(1);
    expect(all.body.affiliates).toHaveLength(2);
  });
});

describe('pure helpers', () => {
  it('knows who may apply', () => {
    expect(canApply('parent')).toBe(true);
    expect(canApply('teacher')).toBe(true);
    expect(canApply('school_admin')).toBe(true);
    expect(canApply('student')).toBe(false);
    // Admins approve affiliates; being one too is a conflict, not a perk.
    expect(canApply('platform_admin')).toBe(false);
    expect(canApply(null)).toBe(false);
  });

  it('reduces an address to the mailbox it reaches', () => {
    expect(mailbox('Head+parent@School.org')).toBe('head@school.org');
    expect(mailbox('f.i.r.s.t@gmail.com')).toBe('first@gmail.com');
    expect(mailbox('plain@example.com')).toBe('plain@example.com');
  });

  it('normalises a code the way somebody would type it', () => {
    expect(normaliseCode(' ab12cd ')).toBe('AB12CD');
    expect(normaliseCode(null)).toBe('');
  });
});
