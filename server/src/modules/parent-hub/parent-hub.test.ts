import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import type { Mail, Mailer } from '../../core/mailer/index.js';
import QuizAttempt from '../../legacy/models/QuizAttempt.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import User from '../../legacy/models/User.js';
import { authModule } from '../auth/index.js';
import { ParentChild } from './model.js';
import { parentHubModule } from './index.js';
import { StudyTimeDay } from './studyTime.js';
import { LearningActivity } from '../../core/learningProfile/index.js';
import { londonYmd } from './week.js';
import { RevisionPlanSet } from './revisionPlans.js';

let app: ReturnType<typeof createApp>;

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

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;

function testConfig() {
  return loadConfig({
    ...process.env,
    ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
    FEATURES_ENABLED: 'parent-hub',
  });
}

beforeAll(() => {
  process.env.FEATURES_ENABLED = 'parent-hub';
  app = createApp({
    config: testConfig(),
    modules: [authModule, parentHubModule],
    engine: null,
    cache: createMemoryCache(),
  });
});

afterAll(() => {
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await User.deleteMany({});
  await ParentChild.deleteMany({});
  await QuizAttempt.deleteMany({});
  await SkillProgress.deleteMany({});
  await StudyTimeDay.deleteMany({});
});

async function signInParent(email = 'parent@hub.test') {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'correct horse battery', name: 'Pat Parent', role: 'parent' });
  expect([200, 201]).toContain(res.status);
  return cookieHeader(cookiesOf(res));
}

describe('parent-hub', () => {
  it('welcomes people who sign up, but never emails a child added from the dashboard (#1088)', async () => {
    const sent: Mail[] = [];
    const mailer: Mailer = {
      enabled: true,
      async send(mail) {
        sent.push(mail);
        return true;
      },
    };
    const withMail = createApp({
      config: testConfig(),
      modules: [authModule, parentHubModule],
      engine: null,
      cache: createMemoryCache(),
      mailer,
    });

    const student = await request(withMail)
      .post('/api/auth/register')
      .send({ email: 'student@hub.test', password: 'correct horse battery', name: 'Sam Student', role: 'student' });
    expect(student.status).toBe(201);
    const parent = await request(withMail)
      .post('/api/auth/register')
      .send({ email: 'parent@hub.test', password: 'correct horse battery', name: 'Pat Parent', role: 'parent' });
    expect(parent.status).toBe(201);
    expect(sent.map((mail) => mail.to)).toEqual(['student@hub.test', 'parent@hub.test']);

    const child = await request(withMail)
      .post('/api/parent/children')
      .set('Cookie', cookieHeader(cookiesOf(parent)))
      .send({ name: 'Leo Khan', password: 'king', yearGroup: 'Year 7', mode: 'supervised', weeklyGoalMinutes: 180 });
    expect(child.status).toBe(201);
    expect(await User.countDocuments({ name: 'Leo Khan' })).toBe(1);
    expect(sent).toHaveLength(2);
  });

  it('creates a child with a parent-set password and switches with that password', async () => {
    const jar = await signInParent();

    const created = await request(app)
      .post('/api/parent/children')
      .set('Cookie', jar)
      .send({
        name: 'Leo Khan',
        password: 'king',
        yearGroup: 'Year 7',
        mode: 'supervised',
        weeklyGoalMinutes: 180,
      });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      name: 'Leo Khan',
      email: null,
      mode: 'supervised',
      username: 'leo.khan',
      temporaryPassword: 'king',
    });
    const stored = await User.findById(created.body.id).lean();
    expect(stored?.email).toMatch(/@family\.local$/);

    const list = await request(app).get('/api/parent/children').set('Cookie', jar);
    expect(list.status).toBe(200);
    expect(list.body.children).toHaveLength(1);
    expect(list.body.children[0].email).toBeNull();

    const denied = await request(app)
      .post(`/api/parent/children/${created.body.id}/session`)
      .set('Cookie', jar)
      .send({ password: 'wrong' });
    expect(denied.status).toBe(401);

    const switched = await request(app)
      .post(`/api/parent/children/${created.body.id}/session`)
      .set('Cookie', jar)
      .send({ password: 'king' });
    expect(switched.status).toBe(200);
    expect(switched.body.redirectTo).toBe('/skill-quest');
    expect(switched.body.yearGroup).toBe('Year 7');
    const childCookies = cookiesOf(switched);
    expect(childCookies.rl_access).toBeTruthy();
    expect(childCookies.rl_parent_return).toBeTruthy();

    const me = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookieHeader(childCookies));
    expect(me.body.user).toMatchObject({ role: 'student' });

    const returned = await request(app)
      .post('/api/parent/session/return')
      .set('Cookie', cookieHeader(childCookies));
    expect(returned.status).toBe(200);
    expect(returned.body.redirectTo).toBe('/parent');
    const returnedCookies = cookiesOf(returned);
    expect(returnedCookies.rl_access).toBeTruthy();
    expect(returnedCookies.rl_parent_return || '').toBe('');

    const parentMe = await request(app)
      .get('/api/auth/me')
      .set('Cookie', cookieHeader({ ...childCookies, ...returnedCookies }));
    expect(parentMe.body.user).toMatchObject({ role: 'parent', email: 'parent@hub.test' });

    const deniedReturn = await request(app)
      .post('/api/parent/session/return')
      .set('Cookie', cookieHeader({ ...childCookies, ...returnedCookies }));
    expect(deniedReturn.status).toBe(401);
  });

  it('lets a parent disable friend requests', async () => {
    const jar = await signInParent('friends@hub.test');
    const created = await request(app)
      .post('/api/parent/children')
      .set('Cookie', jar)
      .send({
        name: 'Noah',
        password: 'block',
        yearGroup: 'Year 5',
        mode: 'independent',
        weeklyGoalMinutes: 120,
      });
    expect(created.status).toBe(201);
    expect(created.body.allowFriendRequests).toBe(true);

    const patched = await request(app)
      .patch(`/api/parent/children/${created.body.id}`)
      .set('Cookie', jar)
      .send({ allowFriendRequests: false });
    expect(patched.status).toBe(200);
    expect(patched.body.allowFriendRequests).toBe(false);
  });

  it('stops a full-access parent at one child and a family plan at three', async () => {
    const single = await signInParent('single@hub.test');
    await User.updateOne(
      { email: 'single@hub.test' },
      { $set: { subscriptionPlan: 'full-access', hasActiveSubscription: true } },
    );
    const first = await request(app)
      .post('/api/parent/children')
      .set('Cookie', single)
      .send({ name: 'Zil', password: 'year9', yearGroup: 'Year 9', mode: 'independent', weeklyGoalMinutes: 60 });
    expect(first.status).toBe(201);
    const second = await request(app)
      .post('/api/parent/children')
      .set('Cookie', single)
      .send({ name: 'Hasnain', password: 'year7', yearGroup: 'Year 7', mode: 'independent', weeklyGoalMinutes: 60 });
    expect(second.status).toBe(403);
    expect(second.body.code).toBe('PARENT_CHILD_LIMIT');

    const family = await signInParent('family@hub.test');
    await User.updateOne(
      { email: 'family@hub.test' },
      { $set: { subscriptionPlan: 'family-access', hasActiveSubscription: true } },
    );
    for (const name of ['Ada', 'Bea', 'Cid']) {
      const created = await request(app)
        .post('/api/parent/children')
        .set('Cookie', family)
        .send({ name, password: 'share', yearGroup: 'Year 4', mode: 'supervised', weeklyGoalMinutes: 60 });
      expect(created.status).toBe(201);
    }
    const fourth = await request(app)
      .post('/api/parent/children')
      .set('Cookie', family)
      .send({ name: 'Dee', password: 'share', yearGroup: 'Year 4', mode: 'supervised', weeklyGoalMinutes: 60 });
    expect(fourth.status).toBe(403);
    expect(fourth.body.code).toBe('PARENT_CHILD_LIMIT');
  });

  it('deletes a child account', async () => {
    const jar = await signInParent('delete@hub.test');
    const created = await request(app)
      .post('/api/parent/children')
      .set('Cookie', jar)
      .send({
        name: 'Mia',
        password: 'flower',
        yearGroup: 'Year 2',
        mode: 'independent',
        weeklyGoalMinutes: 60,
      });
    expect(created.status).toBe(201);

    const deleted = await request(app)
      .delete(`/api/parent/children/${created.body.id}`)
      .set('Cookie', jar);
    expect(deleted.status).toBe(204);

    const list = await request(app).get('/api/parent/children').set('Cookie', jar);
    expect(list.body.children).toHaveLength(0);
    expect(await User.findById(created.body.id)).toBeNull();
  });

  it('counts quiz work toward the child’s weekly study time', async () => {
    const jar = await signInParent('time@hub.test');
    const created = await request(app)
      .post('/api/parent/children')
      .set('Cookie', jar)
      .send({
        name: 'Zara',
        password: 'focus',
        yearGroup: 'Year 8',
        mode: 'independent',
        weeklyGoalMinutes: 180,
      });
    expect(created.status).toBe(201);
    expect(created.body.weekMinutes).toBe(0);

    await QuizAttempt.create({
      userId: created.body.id,
      quizId: new mongoose.Types.ObjectId(),
      answers: [0, 1, 2, 3, 0],
      correctCount: 4,
      totalQuestions: 5,
      scorePct: 80,
      passed: true,
    });
    await SkillProgress.create({
      userId: created.body.id,
      skillId: new mongoose.Types.ObjectId(),
      status: 'stronger',
      points: 20,
    });

    const list = await request(app).get('/api/parent/children').set('Cookie', jar);
    expect(list.body.children[0].weekMinutes).toBe(8);
    expect(list.body.children[0].xp).toBe(20);
    expect(list.body.children[0].lastActiveAt).toBeTruthy();

    const detail = await request(app)
      .get(`/api/parent/children/${created.body.id}`)
      .set('Cookie', jar);
    expect(detail.body.weekMinutes).toBe(8);
    expect(detail.body.week.some((day: { minutes: number }) => day.minutes > 0)).toBe(true);
  });

  it('counts every tool and tracked time without counting twice, and builds a streak (#1071)', async () => {
    const jar = await signInParent('tools@hub.test');
    const created = await request(app)
      .post('/api/parent/children')
      .set('Cookie', jar)
      .send({ name: 'Amir', password: 'focus', yearGroup: 'Year 9', mode: 'independent', weeklyGoalMinutes: 120 });
    const id = created.body.id as string;

    // Flashcards logged 12 minutes today; the page timer tracked 20 minutes today.
    await LearningActivity.create({ userId: id, feature: 'flashcards', kind: 'flashcards.reviewed', ref: 'deck1', minutes: 12, meta: { deck: 'Cells' }, at: new Date() });
    await StudyTimeDay.create({ userId: id, date: londonYmd(new Date()), minutes: 20 });
    // Yesterday: only a Revision Roulette challenge.
    const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000);
    await LearningActivity.create({ userId: id, feature: 'revision-roulette', kind: 'challenge.completed', ref: 's1', minutes: 10, at: yesterday });

    const detail = await request(app).get(`/api/parent/children/${id}`).set('Cookie', jar);
    expect(detail.status).toBe(200);
    const today = detail.body.week.find((day: { date: string }) => day.date === londonYmd(new Date()));
    // The larger of tracked (20) and logged (12): never 32.
    expect(today.minutes).toBe(20);
    expect(detail.body.streakDays).toBeGreaterThanOrEqual(1);
    expect(detail.body.recent.map((row: { kind: string }) => row.kind)).toContain('flashcards');
    expect(detail.body.recent.find((row: { kind: string }) => row.kind === 'flashcards').title).toBe('Cells');
    expect(detail.body.lastActiveAt).toBeTruthy();
    expect(detail.body.homework).toEqual([]);
  });

  it('keeps a student’s Revision Planner on their account and shows this week to the parent (#1130)', async () => {
    const student = await request(app)
      .post('/api/auth/register')
      .send({ email: 'planner@hub.test', password: 'correct horse battery', name: 'Pia Planner', role: 'student' });
    const studentJar = cookieHeader(cookiesOf(student));
    const today = londonYmd(new Date());
    const plan = { id: 'plan-1', date: today, time: '16:00', type: 'other', subject: 'Maths', topic: 'Fractions', duration: 30, completed: false, notes: 'secret' };

    // Study time reaches the account too: this answered 404 to every student before (#1130).
    const tracked = await request(app).post('/api/learning/study-time').set('Cookie', studentJar).send({ seconds: 120 });
    expect(tracked.status).toBe(200);
    expect(tracked.body.minutes).toBe(2);

    const empty = await request(app).get('/api/learning/revision-plans').set('Cookie', studentJar);
    expect({ status: empty.status, body: empty.body }).toEqual({ status: 200, body: { plans: [], updatedAt: null } });
    const saved = await request(app)
      .put('/api/learning/revision-plans')
      .set('Cookie', studentJar)
      .send({ plans: [plan, { ...plan, completed: true }] });
    expect(saved.status).toBe(200);
    // The same id twice is one session, the later one.
    expect(saved.body.count).toBe(1);
    const back = await request(app).get('/api/learning/revision-plans').set('Cookie', studentJar);
    expect(back.body.plans).toHaveLength(1);
    expect(back.body.plans[0]).toMatchObject({ id: 'plan-1', subject: 'Maths', completed: true });

    const bad = await request(app)
      .put('/api/learning/revision-plans')
      .set('Cookie', studentJar)
      .send({ plans: [{ ...plan, date: 'tomorrow' }] });
    expect(bad.status).toBe(400);

    // A parent has no planner of their own, but sees their child's week.
    const jar = await signInParent('planner-parent@hub.test');
    expect((await request(app).get('/api/learning/revision-plans').set('Cookie', jar)).status).toBe(403);
    const created = await request(app)
      .post('/api/parent/children')
      .set('Cookie', jar)
      .send({ name: 'Ola', password: 'focus', yearGroup: 'Year 9', mode: 'independent', weeklyGoalMinutes: 120 });
    const id = created.body.id as string;
    await RevisionPlanSet.create({
      userId: id,
      plans: [
        { ...plan, id: 'this-week', pastPaperId: 'paper-9' },
        { ...plan, id: 'long-ago', date: '2020-01-06' },
      ],
    });
    const detail = await request(app).get(`/api/parent/children/${id}`).set('Cookie', jar);
    expect(detail.status).toBe(200);
    expect(detail.body.plans).toEqual([
      { id: 'this-week', date: today, time: '16:00', subject: 'Maths', topic: 'Fractions', duration: 30, completed: false, kind: 'past-paper' },
    ]);
    expect(JSON.stringify(detail.body.plans)).not.toContain('secret');
  });

  it('refuses students', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'kid@hub.test', password: 'correct horse battery', name: 'Kid', role: 'student' });
    const jar = cookieHeader(cookiesOf(res));
    const list = await request(app).get('/api/parent/children').set('Cookie', jar);
    expect(list.status).toBe(403);
  });
});
