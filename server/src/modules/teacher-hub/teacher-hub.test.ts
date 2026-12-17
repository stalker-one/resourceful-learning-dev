import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import User from '../../legacy/models/User.js';
import { authModule } from '../auth/index.js';
import { TeacherClass, TeacherStudent } from './model.js';
import { teacherHubModule } from './index.js';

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
  process.env.FEATURES_ENABLED = 'teacher-hub';
  const config = loadConfig({
    ...process.env,
    ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
    FEATURES_ENABLED: 'teacher-hub',
  });
  app = createApp({
    config,
    modules: [authModule, teacherHubModule],
    engine: null,
    cache: createMemoryCache(),
  });
});

afterAll(() => {
  process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await User.deleteMany({});
  await TeacherStudent.deleteMany({});
  await TeacherClass.deleteMany({});
});

async function signIn(role: 'teacher' | 'student' | 'parent', email: string) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'correct horse battery', name: email.split('@')[0], role });
  expect([200, 201]).toContain(res.status);
  return cookieHeader(cookiesOf(res));
}

describe('teacher-hub', () => {
  it('links an existing student by email and lists them', async () => {
    const teacherJar = await signIn('teacher', 'savaira@hub.test');
    await signIn('student', 'learner@hub.test');

    const linked = await request(app)
      .post('/api/teacher/students')
      .set('Cookie', teacherJar)
      .send({ email: 'learner@hub.test' });
    expect(linked.status).toBe(201);
    expect(linked.body).toMatchObject({ name: 'learner', email: 'learner@hub.test' });

    const list = await request(app).get('/api/teacher/students').set('Cookie', teacherJar);
    expect(list.status).toBe(200);
    expect(list.body.students).toHaveLength(1);

    const removed = await request(app)
      .delete(`/api/teacher/students/${linked.body.id}`)
      .set('Cookie', teacherJar);
    expect(removed.status).toBe(204);
    expect((await request(app).get('/api/teacher/students').set('Cookie', teacherJar)).body.students).toHaveLength(0);
  });

  it('refuses parents and missing students', async () => {
    const parentJar = await signIn('parent', 'parent@hub.test');
    expect((await request(app).get('/api/teacher/students').set('Cookie', parentJar)).status).toBe(403);

    const teacherJar = await signIn('teacher', 'teacher@hub.test');
    const missing = await request(app)
      .post('/api/teacher/students')
      .set('Cookie', teacherJar)
      .send({ email: 'nobody@hub.test' });
    expect(missing.status).toBe(404);
  });

  it('issues a class code and reports only linked students', async () => {
    const teacherJar = await signIn('teacher', 'class@hub.test');
    const klass = await request(app).get('/api/teacher/class').set('Cookie', teacherJar);
    expect(klass.status).toBe(200);
    expect(klass.body.code).toMatch(/^CLS-[A-Z0-9]{6}$/);
    expect(klass.body.studentCount).toBe(0);

    await signIn('student', 'in-class@hub.test');
    await request(app)
      .post('/api/teacher/students')
      .set('Cookie', teacherJar)
      .send({ email: 'in-class@hub.test' });

    const reports = await request(app).get('/api/teacher/reports').set('Cookie', teacherJar);
    expect(reports.status).toBe(200);
    expect(reports.body.students).toEqual([
      expect.objectContaining({ email: 'in-class@hub.test', topicsCompleted: 0, minutesWeek: 0 }),
    ]);
  });
});
