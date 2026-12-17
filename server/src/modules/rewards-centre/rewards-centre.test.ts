import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import User from '../../legacy/models/User.js';
import { authModule } from '../auth/index.js';
import { Reward, RewardAudit, RewardClaim } from './model.js';
import { rewardsCentreModule } from './index.js';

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
  process.env.FEATURES_ENABLED = 'rewards-centre';
  const config = loadConfig({
    ...process.env,
    ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
    FEATURES_ENABLED: 'rewards-centre',
  });
  app = createApp({
    config,
    modules: [authModule, rewardsCentreModule],
    engine: null,
    cache: createMemoryCache(),
  });
  adminCookie = `admin_token=${jwt.sign({ id: 'admin-1', email: 'admin@example.test' }, JWT)}`;
});

afterAll(() => {
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Reward.deleteMany({}),
    RewardClaim.deleteMany({}),
    RewardAudit.deleteMany({}),
    SkillProgress.deleteMany({}),
  ]);
});

async function signInStudent(email = 'learner@rewards.test') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'correct horse battery', name: 'Learner', role: 'student' });
  expect([200, 201]).toContain(res.status);
  return { cookie: cookieHeader(cookiesOf(res)), id: res.body.user.id as string };
}

describe('rewards-centre', () => {
  it('seeds the catalogue for admin and accepts an edit', async () => {
    const list = await request(app).get('/api/admin/rewards').set('Cookie', adminCookie);
    expect(list.status).toBe(200);
    expect(list.body.rewards.length).toBeGreaterThanOrEqual(7);
    expect(list.body.rewards.some((row: { id: string }) => row.id === 'tuition-30')).toBe(true);

    const saved = await request(app)
      .put('/api/admin/rewards/tuition-30')
      .set('Cookie', adminCookie)
      .send({
        id: 'tuition-30',
        title: '30% off Smart Tuition',
        description: 'Updated copy.',
        type: 'tuition_discount',
        requiredXp: 2100,
        enabled: true,
        featured: true,
        discountPercent: 30,
        expiryDays: 90,
        eligibility: { eligibleServices: ['smart-tuition'], stackable: false },
      });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ requiredXp: 2100, description: 'Updated copy.' });

    const again = await request(app).get('/api/admin/rewards').set('Cookie', adminCookie);
    expect(again.body.rewards.find((row: { id: string }) => row.id === 'tuition-30').requiredXp).toBe(2100);
    expect(again.body.audit[0]).toMatchObject({ action: 'admin_update', rewardId: 'tuition-30' });
  });

  it('lets a student claim an unlocked reward once', async () => {
    const student = await signInStudent();
    await SkillProgress.create({
      userId: student.id,
      skillId: new mongoose.Types.ObjectId(),
      points: 2500,
      status: 'champion',
    });

    const centre = await request(app).get('/api/rewards').set('Cookie', student.cookie);
    expect(centre.status).toBe(200);
    expect(centre.body.totalXp).toBe(2500);
    const tuition = centre.body.rewards.find((row: { id: string }) => row.id === 'tuition-30');
    expect(tuition.status).toBe('unlocked');

    const claimed = await request(app)
      .post('/api/rewards/tuition-30/claim')
      .set('Cookie', student.cookie);
    expect(claimed.status).toBe(200);
    expect(claimed.body.claim.code).toMatch(/^RL-TUITION-30-/);
    expect(claimed.body.grant).toMatchObject({ rewardId: 'tuition-30', assetKey: 'tuition-discount-30' });
    expect(claimed.body.reward.status).toBe('claimed');

    const user = await User.findById(student.id).lean();
    expect(user?.rewardGrants?.some((row: { rewardId?: string }) => row.rewardId === 'tuition-30')).toBe(true);

    const again = await request(app)
      .post('/api/rewards/tuition-30/claim')
      .set('Cookie', student.cookie);
    expect(again.status).toBe(409);
  });

  it('refuses parent and teacher accounts on the learner rewards API', async () => {
    const parent = await request(app)
      .post('/api/auth/register')
      .send({ email: 'parent@rewards.test', password: 'correct horse battery', name: 'Parent', role: 'parent' });
    expect([200, 201]).toContain(parent.status);
    expect((await request(app).get('/api/rewards').set('Cookie', cookieHeader(cookiesOf(parent)))).status).toBe(403);

    const teacher = await request(app)
      .post('/api/auth/register')
      .send({ email: 'teacher@rewards.test', password: 'correct horse battery', name: 'Teacher', role: 'teacher' });
    expect([200, 201]).toContain(teacher.status);
    expect((await request(app).post('/api/rewards/tuition-30/claim').set('Cookie', cookieHeader(cookiesOf(teacher)))).status).toBe(403);
  });

  it('enforces first-topic eligibility and grants digital badges', async () => {
    const student = await signInStudent('explorer-eligible@rewards.test');
    await SkillProgress.create({
      userId: student.id,
      skillId: new mongoose.Types.ObjectId(),
      points: 300,
      status: 'learning',
    });

    const blocked = await signInStudent('explorer-blocked@rewards.test');
    await SkillProgress.create({
      userId: blocked.id,
      skillId: new mongoose.Types.ObjectId(),
      points: 400,
      status: 'not_started',
    });
    const blockedClaim = await request(app)
      .post('/api/rewards/new-explorer/claim')
      .set('Cookie', blocked.cookie);
    expect(blockedClaim.status).toBe(409);

    const claimed = await request(app)
      .post('/api/rewards/new-explorer/claim')
      .set('Cookie', student.cookie);
    expect(claimed.status).toBe(200);
    expect(claimed.body.grant).toMatchObject({ type: 'digital', assetKey: 'new-explorer' });

    const user = await User.findById(student.id).lean();
    expect(user?.rewardGrants?.[0]?.assetKey).toBe('new-explorer');
  });
});
