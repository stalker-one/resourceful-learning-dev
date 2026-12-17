import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import User from '../../legacy/models/User.js';
import { authModule } from '../auth/index.js';
import { ParentChild } from '../parent-hub/model.js';
import { parentHubModule } from '../parent-hub/index.js';
import { TeacherStudent } from '../teacher-hub/model.js';
import { teacherHubModule } from '../teacher-hub/index.js';
import { boardXpFor, demoXpFor } from './demoXp.js';
import { leaderboardModule } from './index.js';
import { LeaderboardSettings } from './model.js';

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

beforeAll(() => {
  process.env.FEATURES_ENABLED = 'parent-hub,teacher-hub,leaderboard';
  const config = loadConfig({
    ...process.env,
    ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
    FEATURES_ENABLED: 'parent-hub,teacher-hub,leaderboard',
  });
  app = createApp({
    config,
    modules: [authModule, parentHubModule, teacherHubModule, leaderboardModule],
    engine: null,
    cache: createMemoryCache(),
  });
});

afterAll(() => {
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await User.deleteMany({});
  await SkillProgress.deleteMany({});
  await LeaderboardSettings.deleteMany({});
  await TeacherStudent.deleteMany({});
  await ParentChild.deleteMany({});
});

async function signIn(role: 'student' | 'parent' | 'teacher', email: string, name?: string) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'correct horse battery', name: name || email.split('@')[0], role });
  expect([200, 201]).toContain(res.status);
  return { jar: cookieHeader(cookiesOf(res)), id: String(res.body.user.id || res.body.user._id) };
}

async function awardXp(userId: string, points: number) {
  await SkillProgress.create({
    userId,
    skillId: new mongoose.Types.ObjectId(),
    points,
    status: 'champion',
  });
}

describe('leaderboard', () => {
  it('ranks students by real XP and returns only public fields', async () => {
    const a = await signIn('student', 'a@board.test', 'Ava');
    const b = await signIn('student', 'b@board.test', 'Ben');
    const c = await signIn('student', 'c@board.test', 'Cara');
    await awardXp(a.id, 400);
    await awardXp(b.id, 900);
    await awardXp(c.id, 900);

    const res = await request(app).get('/api/leaderboard?scope=all').set('Cookie', a.jar);
    expect(res.status).toBe(200);
    expect(res.body.viewer).toBe('student');
    expect(res.body.entries.map((row: { displayName: string }) => row.displayName)).toEqual(['Ben', 'Cara', 'Ava']);
    expect(res.body.entries[0].rank).toBe(1);
    expect(res.body.entries[1].rank).toBe(1);
    expect(res.body.entries[2].rank).toBe(3);
    expect(res.body.me).toMatchObject({ displayName: 'Ava', xp: 400, rank: 3, hidden: false });
    const blob = JSON.stringify(res.body);
    expect(blob).not.toMatch(/@board\.test/);
    expect(blob).not.toMatch(/password/i);
    expect(res.body.entries[0]).toEqual({
      id: expect.any(String),
      displayName: 'Ben',
      avatar: '',
      rank: 1,
      xp: 900,
    });
  });

  it('hides a student who opts out of All Students', async () => {
    const a = await signIn('student', 'hide@board.test', 'Hidden');
    const b = await signIn('student', 'open@board.test', 'Open');
    await awardXp(a.id, 500);
    await awardXp(b.id, 100);

    const patched = await request(app)
      .patch('/api/leaderboard/privacy')
      .set('Cookie', a.jar)
      .send({ all: false });
    expect(patched.status).toBe(200);
    expect(patched.body.privacy.all).toBe(false);

    const asOpen = await request(app).get('/api/leaderboard?scope=all').set('Cookie', b.jar);
    expect(asOpen.body.entries.map((row: { displayName: string }) => row.displayName)).toEqual(['Open']);

    const asHidden = await request(app).get('/api/leaderboard?scope=all').set('Cookie', a.jar);
    expect(asHidden.body.me.hidden).toBe(true);
    expect(asHidden.body.me.rank).toBeNull();
    expect(asHidden.body.entries.some((row: { id: string }) => row.id === a.id)).toBe(false);
  });

  it('friends board only includes mutual approved student friends', async () => {
    const a = await signIn('student', 'fa@board.test', 'Finn');
    const b = await signIn('student', 'fb@board.test', 'Faye');
    const c = await signIn('student', 'fc@board.test', 'Fox');
    await awardXp(a.id, 10);
    await awardXp(b.id, 20);
    await awardXp(c.id, 999);

    await request(app).put('/api/leaderboard/friends').set('Cookie', a.jar).send({ friendIds: [b.id, c.id] });
    await request(app).put('/api/leaderboard/friends').set('Cookie', b.jar).send({ friendIds: [a.id] });

    const res = await request(app).get('/api/leaderboard?scope=friends').set('Cookie', a.jar);
    expect(res.status).toBe(200);
    expect(res.body.entries.map((row: { displayName: string }) => row.displayName).sort()).toEqual(['Faye', 'Finn']);
    expect(res.body.entries.some((row: { displayName: string }) => row.displayName === 'Fox')).toBe(false);
  });

  it('class board is classmates who share a teacher, not the whole platform', async () => {
    const teacher = await signIn('teacher', 'tea@board.test', 'Tess');
    const a = await signIn('student', 'ca@board.test', 'Nia');
    const b = await signIn('student', 'cb@board.test', 'Omar');
    const outsider = await signIn('student', 'cc@board.test', 'Pip');
    await awardXp(a.id, 50);
    await awardXp(b.id, 80);
    await awardXp(outsider.id, 5000);

    await request(app).post('/api/teacher/students').set('Cookie', teacher.jar).send({ email: 'ca@board.test' });
    await request(app).post('/api/teacher/students').set('Cookie', teacher.jar).send({ email: 'cb@board.test' });

    const res = await request(app).get('/api/leaderboard?scope=class').set('Cookie', a.jar);
    expect(res.status).toBe(200);
    expect(res.body.entries.map((row: { displayName: string }) => row.displayName)).toEqual(['Omar', 'Nia']);
    expect(res.body.emptyReason).toBeUndefined();
  });

  it('year board groups by saved year group', async () => {
    const a = await signIn('student', 'ya@board.test', 'Yas');
    const b = await signIn('student', 'yb@board.test', 'Yen');
    const other = await signIn('student', 'yc@board.test', 'Yul');
    await awardXp(a.id, 30);
    await awardXp(b.id, 70);
    await awardXp(other.id, 90);
    await request(app).patch('/api/leaderboard/privacy').set('Cookie', a.jar).send({ yearGroup: 'Year 8' });
    await request(app).patch('/api/leaderboard/privacy').set('Cookie', b.jar).send({ yearGroup: 'Year 8' });
    await request(app).patch('/api/leaderboard/privacy').set('Cookie', other.jar).send({ yearGroup: 'Year 9' });

    const res = await request(app).get('/api/leaderboard?scope=year').set('Cookie', a.jar);
    expect(res.body.yearLabel).toBe('Year 8');
    expect(res.body.entries.map((row: { displayName: string }) => row.displayName)).toEqual(['Yen', 'Yas']);
  });

  it('lets a parent view a linked child without appearing on the board', async () => {
    const parent = await signIn('parent', 'pat@board.test', 'Pat');
    const created = await request(app)
      .post('/api/parent/children')
      .set('Cookie', parent.jar)
      .send({
        name: 'Leo',
        password: 'king',
        yearGroup: 'Year 7',
        mode: 'supervised',
        weeklyGoalMinutes: 180,
      });
    expect([200, 201]).toContain(created.status);
    const childId = String(created.body.id);
    await awardXp(childId, 120);

    const res = await request(app).get(`/api/leaderboard?scope=all&childId=${childId}`).set('Cookie', parent.jar);
    expect(res.status).toBe(200);
    expect(res.body.viewer).toBe('parent');
    expect(res.body.me).toBeNull();
    expect(res.body.child).toMatchObject({ displayName: 'Leo', xp: 120 });
    expect(res.body.entries.some((row: { displayName: string }) => row.displayName === 'Pat')).toBe(false);

    const privacy = await request(app).patch('/api/leaderboard/privacy').set('Cookie', parent.jar).send({ all: false });
    expect(privacy.status).toBe(403);
  });

  it('lets a teacher view their class without competing', async () => {
    const teacher = await signIn('teacher', 'view@board.test', 'Vera');
    const student = await signIn('student', 'vs@board.test', 'Sid');
    await awardXp(student.id, 40);
    await request(app).post('/api/teacher/students').set('Cookie', teacher.jar).send({ email: 'vs@board.test' });

    const res = await request(app).get('/api/leaderboard?scope=class').set('Cookie', teacher.jar);
    expect(res.status).toBe(200);
    expect(res.body.viewer).toBe('teacher');
    expect(res.body.me).toBeNull();
    expect(res.body.entries).toEqual([
      expect.objectContaining({ displayName: 'Sid', xp: 40, rank: 1 }),
    ]);
  });

  it('fills empty classmate totals and leaves unset years off My Year', async () => {
    const a = await signIn('student', 'seed-a@board.test', 'Ava');
    const b = await signIn('student', 'seed-b@board.test', 'Ben');
    const c = await signIn('student', 'seed-c@board.test', 'Cara');
    await awardXp(a.id, 40);
    await request(app).patch('/api/leaderboard/privacy').set('Cookie', a.jar).send({ yearGroup: 'Year 7' });

    const all = await request(app).get('/api/leaderboard?scope=all').set('Cookie', a.jar);
    expect(all.status).toBe(200);
    const ben = all.body.entries.find((row: { displayName: string }) => row.displayName === 'Ben');
    const cara = all.body.entries.find((row: { displayName: string }) => row.displayName === 'Cara');
    expect(ben.xp).toBe(demoXpFor(b.id));
    expect(cara.xp).toBe(demoXpFor(c.id));
    expect(all.body.me.xp).toBe(40);

    const year = await request(app).get('/api/leaderboard?scope=year').set('Cookie', a.jar);
    expect(year.body.yearLabel).toBe('Year 7');
    expect(year.body.entries.map((row: { displayName: string }) => row.displayName)).toEqual(['Ava']);

    const unset = await request(app).get('/api/leaderboard?scope=year').set('Cookie', b.jar);
    expect(unset.body.yearLabel).toBe('');
    expect(unset.body.entries).toEqual([]);
    expect(unset.body.emptyReason).toBe('no_year');
  });

  it('keeps a stable demo total for the same student', () => {
    expect(demoXpFor('abc')).toBe(demoXpFor('abc'));
    expect(demoXpFor('abc')).not.toBe(demoXpFor('xyz'));
    expect(boardXpFor('peer', 0, 'me')).toBe(demoXpFor('peer'));
    expect(boardXpFor('me', 0, 'me')).toBe(0);
    expect(boardXpFor('peer', 900, 'me')).toBe(900);
  });

  it('sums SkillProgress rows so a student cannot appear twice', async () => {
    const a = await signIn('student', 'dup@board.test', 'Dee');
    await awardXp(a.id, 15);
    await awardXp(a.id, 25);
    const res = await request(app).get('/api/leaderboard?scope=all').set('Cookie', a.jar);
    expect(res.body.entries.filter((row: { id: string }) => row.id === a.id)).toHaveLength(1);
    expect(res.body.me.xp).toBe(40);
  });
});
