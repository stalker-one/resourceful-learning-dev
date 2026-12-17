import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import User from '../../legacy/models/User.js';
import { authModule } from '../auth/index.js';
import { TeacherClass, TeacherStudent } from '../teacher-hub/model.js';
import { teacherHubModule } from '../teacher-hub/index.js';
import { SchoolOrg, SchoolTeacher } from './model.js';
import { schoolHubModule } from './index.js';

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
  process.env.FEATURES_ENABLED = 'school-hub,teacher-hub';
  const config = loadConfig({
    ...process.env,
    ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
    FEATURES_ENABLED: 'school-hub,teacher-hub',
  });
  app = createApp({
    config,
    modules: [authModule, teacherHubModule, schoolHubModule],
    engine: null,
    cache: createMemoryCache(),
  });
});

afterAll(() => {
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    SchoolOrg.deleteMany({}),
    SchoolTeacher.deleteMany({}),
    TeacherStudent.deleteMany({}),
    TeacherClass.deleteMany({}),
  ]);
});

async function signIn(role: 'school_admin' | 'teacher' | 'student' | 'parent', email: string, extra: Record<string, string> = {}) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({
      email,
      password: 'correct horse battery',
      name: email.split('@')[0],
      role,
      ...extra,
    });
  expect([200, 201]).toContain(res.status);
  return { cookie: cookieHeader(cookiesOf(res)), id: res.body.user.id as string };
}

describe('school-hub', () => {
  it('creates an organisation for a school admin and links a teacher within the licence', async () => {
    const admin = await signIn('school_admin', 'centre@hub.test', { schoolName: 'River Tuition' });
    await signIn('teacher', 'savaira@hub.test');

    const overview = await request(app).get('/api/school').set('Cookie', admin.cookie);
    expect(overview.status).toBe(200);
    expect(overview.body).toMatchObject({
      name: 'River Tuition',
      teacherLicenceLimit: 10,
      teacherLicenceUsed: 0,
      studentCount: 0,
    });

    const linked = await request(app)
      .post('/api/school/teachers')
      .set('Cookie', admin.cookie)
      .send({ email: 'savaira@hub.test' });
    expect(linked.status).toBe(201);
    expect(linked.body).toMatchObject({ name: 'savaira', email: 'savaira@hub.test', studentCount: 0 });

    const teachers = await request(app).get('/api/school/teachers').set('Cookie', admin.cookie);
    expect(teachers.status).toBe(200);
    expect(teachers.body.teachers).toHaveLength(1);
  });

  it('refuses parent and student callers and does not leak another school’s teachers', async () => {
    const admin = await signIn('school_admin', 'ours@hub.test', { schoolName: 'Ours' });
    await signIn('teacher', 'only-ours@hub.test');
    await request(app)
      .post('/api/school/teachers')
      .set('Cookie', admin.cookie)
      .send({ email: 'only-ours@hub.test' });

    const other = await signIn('school_admin', 'theirs@hub.test', { schoolName: 'Theirs' });
    const theirs = await request(app).get('/api/school/teachers').set('Cookie', other.cookie);
    expect(theirs.body.teachers).toEqual([]);

    const parent = await signIn('parent', 'parent@hub.test');
    expect((await request(app).get('/api/school').set('Cookie', parent.cookie)).status).toBe(403);

    const student = await signIn('student', 'learner@hub.test');
    expect((await request(app).get('/api/school').set('Cookie', student.cookie)).status).toBe(403);
  });
});
