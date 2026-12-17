import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import { getFeatures } from '../../core/features/index.js';
import User from '../../legacy/models/User.js';
import { ExamPlan } from './model.js';
import { examPlanModule } from './index.js';
import { MAX_EXAMS, MAX_PLANS, planDays } from './schemas.js';

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
let app: ReturnType<typeof createApp>;
let learner: string;
let other: string;

async function signIn(email: string, { role = 'student', plan = 'full-access' as string | null } = {}): Promise<string> {
  const user = await User.create({
    email,
    password_hash: 'x',
    name: email,
    role,
    hasActiveSubscription: plan !== null,
    subscriptionPlan: plan,
  });
  return `student_token=${jwt.sign({ id: user._id.toString(), email }, process.env.JWT_SECRET as string)}`;
}

const PLAN = { name: 'Final GCSE Exams', startDate: '2027-05-10', endDate: '2027-06-18' };
const EXAM = { subject: 'Mathematics', paper: 'Paper 1 - Non-calculator', date: '2027-05-10', startTime: '09:00', durationMinutes: 90 };

const call = (method: 'get' | 'post' | 'put' | 'delete', path: string, cookie = learner) =>
  request(app)[method](`/api/exam-plans${path}`).set('Cookie', cookie);

async function makePlan(body = PLAN): Promise<string> {
  const res = await call('post', '').send(body);
  expect(res.status).toBe(201);
  return res.body.id as string;
}

beforeAll(() => {
  process.env.FEATURES_ENABLED = 'exam-plan';
  const config = loadConfig({ ...process.env, FEATURES_ENABLED: 'exam-plan' });
  app = createApp({ config, modules: [examPlanModule], engine: null, cache: createMemoryCache() });
});

afterAll(() => {
  if (FLAGS_BEFORE === undefined) delete process.env.FEATURES_ENABLED;
  else process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), ExamPlan.deleteMany({})]);
  learner = await signIn('learner@exam.test');
  other = await signIn('other@exam.test');
});

describe('exam plans', () => {
  it('creates, lists in date order, edits and deletes a plan', async () => {
    const id = await makePlan();
    await makePlan({ name: 'January Mocks', startDate: '2027-01-11', endDate: '2027-01-22' });

    const list = await call('get', '');
    expect(list.status).toBe(200);
    expect(list.body.plans.map((plan: { name: string }) => plan.name)).toEqual(['January Mocks', 'Final GCSE Exams']);

    const edited = await call('put', `/${id}`).send({ ...PLAN, name: 'Summer exams' });
    expect(edited.body).toMatchObject({ id, name: 'Summer exams', exams: [] });

    expect((await call('delete', `/${id}`)).status).toBe(204);
    expect((await call('get', '')).body.plans).toHaveLength(1);
    expect((await call('delete', `/${id}`)).body.code).toBe('EXAM_PLAN_NOT_FOUND');
  });

  it('refuses dates that make no plan', async () => {
    for (const body of [
      { ...PLAN, name: '   ' },
      { ...PLAN, endDate: '2027-05-09' },
      { ...PLAN, endDate: '2028-05-10' },
      { ...PLAN, startDate: '2027-02-30' },
      { ...PLAN, startDate: 'soon' },
    ]) {
      const res = await call('post', '').send(body);
      expect({ status: res.status, code: res.body.code }).toEqual({ status: 400, code: 'VALIDATION_ERROR' });
    }
    expect(planDays('2027-05-10', '2027-05-10')).toBe(1);
    // Across the clock change, where a local-time sum would lose an hour and a day with it.
    expect(planDays('2027-03-27', '2027-03-29')).toBe(3);
  });

  it('keeps a key stage, and an edit that does not send one leaves it', async () => {
    const id = await makePlan();
    expect((await call('get', '')).body.plans[0].keyStage).toBe('');
    expect((await call('put', `/${id}/key-stage`).send({ keyStage: 'KS4' })).body).toMatchObject({ id, keyStage: 'KS4', name: PLAN.name });
    expect((await call('put', `/${id}`).send({ ...PLAN, name: 'Renamed' })).body).toMatchObject({ name: 'Renamed', keyStage: 'KS4' });
    expect((await call('put', `/${id}`).send({ ...PLAN, keyStage: 'KS3' })).body.keyStage).toBe('KS3');
    expect((await call('put', `/${id}/key-stage`).send({ keyStage: 'GCSE' })).status).toBe(400);
    expect((await call('put', `/${id}/key-stage`, other).send({ keyStage: 'KS4' })).body.code).toBe('EXAM_PLAN_NOT_FOUND');
    expect((await call('post', '').send({ ...PLAN, keyStage: 'KS5' })).body.keyStage).toBe('KS5');
  });

  it('stops at the plan limit', async () => {
    for (let index = 0; index < MAX_PLANS; index += 1) await makePlan();
    const res = await call('post', '').send(PLAN);
    expect({ status: res.status, code: res.body.code }).toEqual({ status: 409, code: 'EXAM_PLAN_LIMIT' });
  });
});

describe('exams', () => {
  it('adds, edits and deletes an exam, in date and time order', async () => {
    const id = await makePlan();
    await call('post', `/${id}/exams`).send({ ...EXAM, subject: 'History', startTime: '13:30', date: '2027-05-14', durationMinutes: 75 });
    await call('post', `/${id}/exams`).send({ ...EXAM, subject: 'Chemistry', date: '2027-05-14' });
    const added = await call('post', `/${id}/exams`).send(EXAM);
    expect(added.status).toBe(201);
    expect(added.body.exams.map((exam: { subject: string }) => exam.subject)).toEqual(['Mathematics', 'Chemistry', 'History']);

    const examId = added.body.exams[0].id as string;
    const moved = await call('put', `/${id}/exams/${examId}`).send({ ...EXAM, date: '2027-05-17' });
    expect(moved.body.exams.find((exam: { id: string }) => exam.id === examId)).toMatchObject({ date: '2027-05-17', subject: 'Mathematics' });

    const removed = await call('delete', `/${id}/exams/${examId}`);
    expect(removed.body.exams).toHaveLength(2);
    expect((await call('delete', `/${id}/exams/${examId}`)).body.code).toBe('EXAM_PLAN_EXAM_NOT_FOUND');
    expect((await call('put', `/${id}/exams/${examId}`).send(EXAM)).body.code).toBe('EXAM_PLAN_EXAM_NOT_FOUND');
  });

  it('keeps the unit and topic an exam covers, and reads an exam that has neither', async () => {
    const id = await makePlan();
    const covered = await call('post', `/${id}/exams`).send({ ...EXAM, unitName: 'Algebra', topic: 'Quadratic equations' });
    expect(covered.body.exams[0]).toMatchObject({ unitName: 'Algebra', topic: 'Quadratic equations' });
    const examId = covered.body.exams[0].id as string;
    const cleared = await call('put', `/${id}/exams/${examId}`).send(EXAM);
    expect(cleared.body.exams[0]).toMatchObject({ unitName: '', topic: '' });
    expect((await call('post', `/${id}/exams`).send({ ...EXAM, topic: 'x'.repeat(201) })).status).toBe(400);

    // As one saved before #1157 is stored.
    await ExamPlan.collection.updateOne({}, { $unset: { 'exams.0.unitName': '', 'exams.0.topic': '' } });
    expect((await call('get', '')).body.plans[0].exams[0]).toMatchObject({ subject: 'Mathematics', unitName: '', topic: '' });
  });

  it('keeps every exam between the first and last exam date', async () => {
    const id = await makePlan();
    for (const date of ['2027-05-09', '2027-06-19']) {
      const res = await call('post', `/${id}/exams`).send({ ...EXAM, date });
      expect({ status: res.status, code: res.body.code }).toEqual({ status: 400, code: 'EXAM_PLAN_EXAM_OUTSIDE' });
    }
    const added = await call('post', `/${id}/exams`).send(EXAM);
    const examId = added.body.exams[0].id as string;
    expect((await call('put', `/${id}/exams/${examId}`).send({ ...EXAM, date: '2027-07-01' })).body.code).toBe('EXAM_PLAN_EXAM_OUTSIDE');

    const stranded = await call('put', `/${id}`).send({ ...PLAN, startDate: '2027-05-11' });
    expect({ status: stranded.status, code: stranded.body.code }).toEqual({ status: 409, code: 'EXAM_PLAN_EXAMS_OUTSIDE' });
    expect((await call('put', `/${id}`).send({ ...PLAN, endDate: '2027-05-10' })).status).toBe(200);
  });

  it('refuses a time that is not one, and an exam that runs past midnight', async () => {
    const id = await makePlan();
    for (const body of [
      { ...EXAM, startTime: '9am' },
      { ...EXAM, startTime: '24:00' },
      { ...EXAM, durationMinutes: 0 },
      { ...EXAM, startTime: '23:00', durationMinutes: 90 },
      { ...EXAM, subject: '' },
    ]) {
      expect((await call('post', `/${id}/exams`).send(body)).status).toBe(400);
    }
  });

  it('stops at the exam limit', async () => {
    const id = await makePlan();
    await ExamPlan.updateOne({ _id: id }, { $set: { exams: Array.from({ length: MAX_EXAMS }, () => EXAM) } });
    expect((await call('post', `/${id}/exams`).send(EXAM)).body.code).toBe('EXAM_PLAN_EXAM_LIMIT');
  });
});

describe('who may use it', () => {
  it('never shows or changes another learner’s plan', async () => {
    const id = await makePlan();
    const added = await call('post', `/${id}/exams`).send(EXAM);
    const examId = added.body.exams[0].id as string;

    expect((await call('get', '', other)).body.plans).toEqual([]);
    const attempts = await Promise.all([
      call('put', `/${id}`, other).send({ ...PLAN, name: 'Mine now' }),
      call('delete', `/${id}`, other),
      call('post', `/${id}/exams`, other).send(EXAM),
      call('put', `/${id}/exams/${examId}`, other).send(EXAM),
      call('delete', `/${id}/exams/${examId}`, other),
    ]);
    expect(attempts.map((res) => [res.status, res.body.code])).toEqual(attempts.map(() => [404, 'EXAM_PLAN_NOT_FOUND']));

    const mine = await call('get', '');
    expect(mine.body.plans[0]).toMatchObject({ name: PLAN.name });
    expect(mine.body.plans[0].exams).toHaveLength(1);
  });

  it('needs a signed-in learner on a plan that includes it', async () => {
    expect((await request(app).get('/api/exam-plans')).status).toBe(401);
    expect((await call('get', '', await signIn('teacher@exam.test', { role: 'teacher' }))).status).toBe(403);
    // Listed in the header for everyone, which is not the same as being let in (#1151).
    expect(getFeatures('exam-plan')['exam-plan']).toMatchObject({ enabled: true });
    expect(getFeatures('exam-plan')['exam-plan']!.roles).toBeUndefined();
    const free = await call('get', '', await signIn('free@exam.test', { plan: null }));
    expect({ status: free.status, code: free.body.code }).toEqual({ status: 402, code: 'PLAN_REQUIRED' });
  });

  it('is open to everyone until it is limited to the exam years', async () => {
    expect((await call('get', '')).body.access).toBe('everyone');
    const config = loadConfig({ ...process.env, EXAM_PLAN_ACCESS: 'exam-years' });
    const limited = createApp({ config, modules: [examPlanModule], engine: null, cache: createMemoryCache() });
    const res = await request(limited).get('/api/exam-plans').set('Cookie', learner);
    expect(res.body.access).toBe('exam-years');
    expect(() => loadConfig({ ...process.env, EXAM_PLAN_ACCESS: 'year-11' })).toThrow();
  });

  it('refuses an id that is not one', async () => {
    expect((await call('delete', '/not-an-id')).status).toBe(400);
  });
});
