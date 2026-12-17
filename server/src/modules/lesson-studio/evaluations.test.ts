import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import User from '../../legacy/models/User.js';
import { StudioClass } from './classes.js';
import { StudioLesson } from './lessonModel.js';
import { caller, fakeEngine, signIn, studioApp } from './testkit.js';

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const TOOL = '/tools/lesson-studio';
const PLAN = { overview: { title: 'Fractions' } };

const fake = fakeEngine({
  [`${TOOL}/suggest-goals`]: () => ({ goals: ['a', 'b', 'c'], standards: [] }),
});
const call = caller(studioApp(fake.engine));
let teacher: string;
let nine: string;
let eight: string;

afterAll(() => {
  if (FLAGS_BEFORE === undefined) delete process.env.FEATURES_ENABLED;
  else process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

async function lesson(classId: string, topic: string, extra: Record<string, unknown> = {}) {
  const made = await call('post', '/lessons', teacher).send({ classId, topic });
  await StudioLesson.updateOne({ _id: made.body.id }, { $set: { topic, plan: { ...PLAN, overview: { title: topic } }, status: 'ready', ...extra } });
  return made.body.id as string;
}

const reflect = (id: string, body: Record<string, unknown>) => call('put', `/lessons/${id}/evaluation`, teacher).send(body);

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), StudioClass.deleteMany({}), StudioLesson.deleteMany({})]);
  fake.calls.length = 0;
  teacher = (await signIn('teacher@evaluations.test')).cookie;
  nine = (await call('post', '/classes', teacher).send({ name: '9X Maths', subject: 'Mathematics', yearGroup: 'Year 9' })).body.id;
  eight = (await call('post', '/classes', teacher).send({ name: '8B Science', subject: 'Science', yearGroup: 'Year 8' })).body.id;
});

describe('Lesson Evaluations', () => {
  it('lists taught lessons awaiting a reflection and previous reflections, newest first', async () => {
    const older = await lesson(nine, 'Equivalent fractions', { status: 'taught', date: '2026-12-01' });
    const newer = await lesson(eight, 'Forces', { status: 'taught', date: '2026-12-08' });
    await lesson(nine, 'Not taught yet');

    const first = await call('get', '/evaluations', teacher);
    expect(first.status).toBe(200);
    expect(first.body.awaiting.map((row: { id: string }) => row.id)).toEqual([newer, older]);
    expect(first.body.previous).toEqual([]);

    const saved = await reflect(older, { outcome: 'revisit', nextTime: ['More worked examples', 'More worked examples'], notes: 'Simplifying was shaky.' });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ id: older, className: '9X Maths', evaluated: true, evaluation: { outcome: 'revisit', nextTime: ['More worked examples'], useForPlanning: true } });

    const after = await call('get', '/evaluations', teacher);
    expect(after.body.awaiting.map((row: { id: string }) => row.id)).toEqual([newer]);
    expect(after.body.previous.map((row: { id: string }) => row.id)).toEqual([older]);
    expect((await call('get', '/evaluations?q=science', teacher)).body.awaiting.map((row: { id: string }) => row.id)).toEqual([newer]);
    expect((await call('get', `/evaluations?classId=${nine}`, teacher)).body.awaiting).toEqual([]);
  });

  it('records a reflection on a ready lesson, which marks it taught, and can remove it', async () => {
    const id = await lesson(nine, 'Ratio');
    const saved = await reflect(id, { outcome: 'achieved' });
    expect(saved.body).toMatchObject({ status: 'taught', evaluation: { outcome: 'achieved', nextTime: [], notes: '' } });
    const view = await call('get', `/lessons/${id}`, teacher);
    expect(view.body).toMatchObject({ evaluated: true, evaluation: { outcome: 'achieved' } });

    await call('delete', `/lessons/${id}/evaluation`, teacher).expect(204);
    const cleared = await call('get', `/lessons/${id}`, teacher);
    expect(cleared.body).toMatchObject({ status: 'taught', evaluated: false, evaluation: null });
  });

  it('refuses a lesson without a plan, a bad outcome and another teacher', async () => {
    const draft = (await call('post', '/lessons', teacher).send({ classId: nine, topic: 'Draft' })).body.id;
    expect((await reflect(draft, { outcome: 'achieved' })).status).toBe(400);
    const id = await lesson(nine, 'Ratio');
    expect((await reflect(id, { outcome: 'great' })).status).toBe(400);
    const other = (await signIn('other@evaluations.test')).cookie;
    expect((await call('put', `/lessons/${id}/evaluation`, other).send({ outcome: 'achieved' })).status).toBe(404);
    expect((await call('get', '/evaluations', other)).body).toEqual({ awaiting: [], previous: [] });
  });

  it('passes opted-in reflections on the same class to the planner, newest first', async () => {
    const first = await lesson(nine, 'Equivalent fractions', { date: '2026-12-01' });
    const second = await lesson(nine, 'Simplifying fractions', { date: '2026-12-03' });
    const private_ = await lesson(nine, 'Fractions of amounts');
    const otherClass = await lesson(eight, 'Forces');
    await reflect(first, { outcome: 'achieved', nextTime: ['More challenge'] });
    await reflect(second, { outcome: 'revisit', notes: 'Common factors were shaky.' });
    await reflect(private_, { outcome: 'mostly', useForPlanning: false });
    await reflect(otherClass, { outcome: 'mostly' });

    const next = (await call('post', '/lessons', teacher).send({ classId: nine, topic: 'Adding fractions' })).body.id;
    await call('post', `/lessons/${next}/goals`, teacher).send({}).expect(200);
    const context = (fake.calls.find((c) => c.path === `${TOOL}/suggest-goals`)?.body as { context: { reflections: unknown[] } }).context;
    expect(context.reflections).toEqual([
      { lesson: 'Simplifying fractions', date: '2026-12-03', outcome: 'revisit', nextTime: [], notes: 'Common factors were shaky.' },
      { lesson: 'Equivalent fractions', date: '2026-12-01', outcome: 'achieved', nextTime: ['More challenge'], notes: '' },
    ]);
  });
});
