import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import User from '../../legacy/models/User.js';
import { authModule } from '../auth/index.js';
import { classroomsModule } from './index.js';
import { Classroom, ClassroomMember } from './model.js';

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

beforeAll(() => {
  const config = loadConfig({
    ...process.env,
    ACCESS_TOKEN_SECRET: 'access-secret-for-tests-0123456789',
    REFRESH_TOKEN_SECRET: 'refresh-secret-for-tests-0123456789',
    ACCESS_TOKEN_TTL: '15m',
    REFRESH_TOKEN_TTL: '30d',
  });
  app = createApp({
    config,
    modules: [authModule, classroomsModule],
    engine: null,
    cache: createMemoryCache(),
  });
});

beforeEach(async () => {
  await User.deleteMany({});
  await Classroom.deleteMany({});
  await ClassroomMember.deleteMany({});
});

afterAll(async () => {
  await User.deleteMany({});
});

async function signIn(role: 'teacher' | 'student', email: string) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ email, password: 'correct horse battery', name: email.split('@')[0], role });
  expect([200, 201]).toContain(res.status);
  return cookieHeader(cookiesOf(res));
}

describe('classrooms API', () => {
  it('lets a teacher create one classroom and blocks a second on individual tier', async () => {
    const teacher = await signIn('teacher', 't@school.test');
    const first = await request(app).post('/api/classrooms').set('Cookie', teacher).send({ name: '7A Maths' });
    expect(first.status).toBe(201);
    expect(first.body.code).toMatch(/^[A-Z]+-[A-Z2-9]{4}$/);

    const second = await request(app).post('/api/classrooms').set('Cookie', teacher).send({ name: '7B Maths' });
    expect(second.status).toBe(403);
  });

  it('links the same student user by class code without creating a duplicate account', async () => {
    const teacher = await signIn('teacher', 't2@school.test');
    const student = await signIn('student', 's@student.test');
    const created = await request(app).post('/api/classrooms').set('Cookie', teacher).send({ name: 'Year 8' });
    const code = created.body.code as string;

    const join = await request(app).post('/api/classrooms/join').set('Cookie', student).send({ code });
    expect(join.status).toBe(201);

    const again = await request(app).post('/api/classrooms/join').set('Cookie', student).send({ code });
    expect(again.status).toBe(200);

    expect(await ClassroomMember.countDocuments()).toBe(1);
    expect(await User.countDocuments({ role: 'student' })).toBe(1);

    const list = await request(app).get('/api/classrooms/memberships').set('Cookie', student);
    expect(list.status).toBe(200);
    expect(list.body.classrooms[0]?.teacherName).toBe('t2');
  });

  it('lets the teacher rename and delete their classroom (#804)', async () => {
    const teacher = await signIn('teacher', 't3@school.test');
    const student = await signIn('student', 's3@student.test');
    const created = await request(app).post('/api/classrooms').set('Cookie', teacher).send({ name: 'Yr 11' });
    expect(created.status).toBe(201);
    const id = created.body.id as string;

    await request(app).post('/api/classrooms/join').set('Cookie', student).send({ code: created.body.code });

    const renamed = await request(app)
      .patch(`/api/classrooms/${id}`)
      .set('Cookie', teacher)
      .send({ name: 'Year 11 Science' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.name).toBe('Year 11 Science');
    expect(renamed.body.studentCount).toBe(1);

    const removed = await request(app).delete(`/api/classrooms/${id}`).set('Cookie', teacher);
    expect(removed.status).toBe(204);
    expect(await Classroom.countDocuments({ _id: id })).toBe(0);
    expect(await ClassroomMember.countDocuments({ classroomId: id })).toBe(0);

    const memberships = await request(app).get('/api/classrooms/memberships').set('Cookie', student);
    expect(memberships.body.classrooms).toEqual([]);
  });
});
