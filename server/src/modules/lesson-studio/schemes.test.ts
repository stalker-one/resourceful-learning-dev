import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import User from '../../legacy/models/User.js';
import { StudioClass } from './classes.js';
import { StudioLesson } from './lessonModel.js';
import { StudioScheme } from './schemeModel.js';
import { caller, fakeEngine, signIn, studioApp } from './testkit.js';

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const TOOL = '/tools/lesson-studio';

const week = (number: number, extra: Record<string, unknown> = {}) => ({
  number,
  unit: 'Fractions',
  topic: number === 1 ? 'Equivalent fractions' : `Topic ${number}`,
  objective: 'Find equivalent fractions by scaling',
  lessons: ['Scaling fractions', 'Simplifying fractions'],
  assessment: 'Exit quiz',
  support: 'Sentence starters for EAL',
  standards: [{ code: 'MA3.1', text: 'Use equivalent fractions', aiSuggested: true }],
  ...extra,
});

const fake = fakeEngine({
  [`${TOOL}/plan-scheme`]: () => ({ overview: 'Fractions, then ratio.', weeks: [week(1), week(2), week(3)] }),
  [`${TOOL}/regenerate-week`]: (body) => ({ ...week((body as { number: number }).number), topic: 'Fractions in recipes', lessons: ['Recipes', 'Scaling recipes'] }),
});
const call = caller(studioApp(fake.engine));
let teacher: string;
let classId: string;

afterAll(() => {
  if (FLAGS_BEFORE === undefined) delete process.env.FEATURES_ENABLED;
  else process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), StudioClass.deleteMany({}), StudioLesson.deleteMany({}), StudioScheme.deleteMany({})]);
  fake.calls.length = 0;
  teacher = (await signIn('teacher@schemes.test')).cookie;
  classId = (
    await call('post', '/classes', teacher).send({
      name: '9X Maths',
      subject: 'Mathematics',
      yearGroup: 'Year 9',
      duration: 50,
      needs: ['EAL'],
      supportGroups: [{ name: 'EAL', strategy: 'Sentence starters' }],
    })
  ).body.id;
});

const DETAILS = {
  title: 'Number: fractions and ratio',
  layout: 'inclusive',
  units: [
    { title: 'Fractions', hubUnitId: 12, topics: [{ title: 'Equivalent fractions', hubTopicId: 345 }, { title: 'Adding fractions' }] },
    { title: 'Ratio', topics: [] },
  ],
  weekCount: 3,
  lessonsPerWeek: 2,
  startDate: '2027-01-04',
  notes: 'Mock exams in week 3.',
  standards: '',
};

async function scheme(extra: Record<string, unknown> = {}) {
  const made = await call('post', '/schemes', teacher).send({ classId, ...DETAILS, ...extra });
  expect(made.status).toBe(201);
  return made.body as { id: string; [key: string]: unknown };
}

async function generated() {
  const made = await scheme();
  const planned = await call('post', `/schemes/${made.id}/generate`, teacher);
  expect(planned.status).toBe(200);
  return planned.body as { id: string; weeks: Array<Record<string, unknown>>; [key: string]: unknown };
}

describe('Schemes of Learning', () => {
  it('saves a draft from a layout, a class, units and weeks', async () => {
    const made = await scheme();
    expect(made).toMatchObject({
      title: 'Number: fractions and ratio',
      layout: 'inclusive',
      className: '9X Maths',
      subject: 'Mathematics',
      weekCount: 3,
      lessonsPerWeek: 2,
      status: 'draft',
      generated: false,
      weeks: [],
      startDate: '2027-01-04',
    });
    expect((made.units as Array<{ topics: unknown[] }>)[0].topics[0]).toEqual({ title: 'Equivalent fractions', hubTopicId: 345 });
    const bad = await call('post', '/schemes', teacher).send({ classId, ...DETAILS, units: [], weekCount: 30 });
    expect(bad.status).toBe(400);
    const other = (await signIn('other@schemes.test')).cookie;
    expect((await call('post', '/schemes', other).send({ classId, ...DETAILS })).status).toBe(400);
  });

  it('generates every week from the class profile, units and notes', async () => {
    const plan = await generated();
    expect(plan).toMatchObject({ generated: true, overview: 'Fractions, then ratio.', totalLessons: 6, plannedLessons: 0 });
    expect(plan.weeks[0]).toMatchObject({ number: 1, lessons: ['Scaling fractions', 'Simplifying fractions'], planned: [null, null] });
    expect((plan.weeks[0].standards as unknown[])[0]).toEqual({ code: 'MA3.1', text: 'Use equivalent fractions', aiSuggested: true });
    const sent = fake.calls.find((c) => c.path === `${TOOL}/plan-scheme`)?.body as Record<string, unknown>;
    expect(sent).toMatchObject({
      layout: 'inclusive',
      weeks: 3,
      lessonsPerWeek: 2,
      units: [{ title: 'Fractions', topics: ['Equivalent fractions', 'Adding fractions'] }, { title: 'Ratio', topics: [] }],
      notes: 'Mock exams in week 3.\nWeek 1 starts on 2027-01-04.',
    });
    expect(sent.context).toMatchObject({ className: '9X Maths', topic: 'Number: fractions and ratio', durationMinutes: 50, needs: ['EAL'] });
  });

  it('plans under the teacher’s own headings and keeps each own column’s text (#1320)', async () => {
    const columns = [
      { heading: 'Week', field: 'week' },
      { heading: 'Task', field: null, words: 40 },
      { heading: 'Learning/Skills focus', field: 'topic', words: 30 },
      { heading: 'Going for Gold', field: null, words: 100 },
    ];
    fake.replies[`${TOOL}/plan-scheme`] = () => ({
      overview: 'Observation to outcome.',
      weeks: [1, 2, 3].map((n) => week(n, { cells: [{ heading: 'Task', text: `Draw ${n}` }, { heading: 'Going for Gold', text: 'Own photographs' }] })),
    });
    const made = await scheme({ columns, solTemplateId: 'sol-1' });
    expect(made).toMatchObject({ columns: [{ heading: 'Week', field: 'week', words: 0 }, { heading: 'Task', field: null, words: 40 }, {}, {}], solTemplateId: 'sol-1' });
    const planned = await call('post', `/schemes/${made.id}/generate`, teacher);
    expect(planned.body.weeks[1].cells).toEqual([
      { heading: 'Task', text: 'Draw 2' },
      { heading: 'Going for Gold', text: 'Own photographs' },
    ]);
    const sent = fake.calls.find((c) => c.path === `${TOOL}/plan-scheme`)?.body as { columns: unknown[] };
    expect(sent.columns).toEqual(made.columns);

    const edited = await call('patch', `/schemes/${made.id}`, teacher).send({ week: { number: 1, cells: [{ heading: 'Task', text: 'Four drawings' }, { heading: 'Going for Gold', text: 'x'.repeat(2000) }] } });
    expect(edited.body.weeks[0].cells[0]).toEqual({ heading: 'Task', text: 'Four drawings' });
    expect(edited.body.weeks[0].cells[1].text).toHaveLength(2000);
    const tooMany = Array.from({ length: 13 }, (_, i) => ({ heading: `H${i}` }));
    expect((await call('patch', `/schemes/${made.id}`, teacher).send({ columns: tooMany })).status).toBe(400);
    fake.replies[`${TOOL}/plan-scheme`] = () => ({ overview: 'Fractions, then ratio.', weeks: [week(1), week(2), week(3)] });
  });

  it('edits and regenerates one week, keeping the others', async () => {
    const plan = await generated();
    const edited = await call('patch', `/schemes/${plan.id}`, teacher).send({ week: { number: 2, objective: 'Add fractions with different denominators', lessons: ['Common denominators'] } });
    expect(edited.status).toBe(200);
    expect(edited.body.weeks[1]).toMatchObject({ objective: 'Add fractions with different denominators', lessons: ['Common denominators'], topic: 'Topic 2' });
    expect((await call('patch', `/schemes/${plan.id}`, teacher).send({ week: { number: 9, topic: 'x' } })).status).toBe(404);

    const again = await call('post', `/schemes/${plan.id}/weeks/3/regenerate`, teacher).send({ instruction: 'More practical work' });
    expect(again.status).toBe(200);
    expect(again.body.weeks.map((w: { topic: string }) => w.topic)).toEqual(['Equivalent fractions', 'Topic 2', 'Fractions in recipes']);
    const sent = fake.calls.find((c) => c.path === `${TOOL}/regenerate-week`)?.body as { number: number; instruction: string; weeks: unknown[] };
    expect(sent).toMatchObject({ number: 3, instruction: 'More practical work' });
    expect(sent.weeks).toHaveLength(3);
    expect((await call('post', `/schemes/${plan.id}/weeks/7/regenerate`, teacher).send({})).status).toBe(404);
  });

  it('turns a week’s lesson into a Lesson Planner draft, once', async () => {
    const plan = await generated();
    const made = await call('post', `/schemes/${plan.id}/weeks/1/lessons`, teacher).send({ index: 1 });
    expect(made.status).toBe(201);
    expect(made.body.lesson).toMatchObject({
      classId,
      className: '9X Maths',
      topic: 'Simplifying fractions',
      goal: 'Find equivalent fractions by scaling',
      duration: 50,
      status: 'draft',
      step: 1,
      hubTopicId: 345,
      unit: 'Fractions',
      hubUnitId: 12,
    });
    expect(made.body.scheme.weeks[0].planned).toEqual([null, { id: made.body.lesson.id, status: 'draft' }]);
    expect(made.body.scheme.plannedLessons).toBe(1);
    const stored = await StudioLesson.findById(made.body.lesson.id).lean();
    expect(stored).toMatchObject({ schemeId: plan.id, schemeWeek: 1 });

    const again = await call('post', `/schemes/${plan.id}/weeks/1/lessons`, teacher).send({ index: 1 });
    expect(again.status).toBe(200);
    expect(again.body.lesson.id).toBe(made.body.lesson.id);
    expect(await StudioLesson.countDocuments({})).toBe(1);

    // A lesson deleted in My Lessons frees its place in the scheme.
    await call('delete', `/lessons/${made.body.lesson.id}`, teacher).expect(204);
    expect((await call('get', `/schemes/${plan.id}`, teacher)).body.weeks[0].planned).toEqual([null, null]);
    expect((await call('post', `/schemes/${plan.id}/weeks/1/lessons`, teacher).send({ index: 5 })).status).toBe(404);
  });

  it('lists, marks ready, archives and deletes, and keeps other teachers out', async () => {
    const draft = await scheme({ title: 'Algebra' });
    expect((await call('patch', `/schemes/${draft.id}`, teacher).send({ status: 'ready' })).status).toBe(400);
    const plan = await generated();
    await call('patch', `/schemes/${plan.id}`, teacher).send({ status: 'ready' }).expect(200);
    await call('patch', `/schemes/${draft.id}`, teacher).send({ archived: true }).expect(200);

    const active = await call('get', '/schemes', teacher);
    expect(active.body.schemes.map((s: { id: string; status: string }) => [s.id, s.status])).toEqual([[plan.id, 'ready']]);
    expect((await call('get', '/schemes?view=archived', teacher)).body.schemes.map((s: { id: string }) => s.id)).toEqual([draft.id]);
    expect((await call('get', '/schemes?view=all', teacher)).body.schemes).toHaveLength(2);

    const other = (await signIn('other@schemes.test')).cookie;
    expect((await call('get', `/schemes/${plan.id}`, other)).status).toBe(404);
    expect((await call('post', `/schemes/${plan.id}/generate`, other)).status).toBe(404);
    expect((await call('delete', `/schemes/${plan.id}`, other)).status).toBe(404);

    await call('delete', `/schemes/${draft.id}`, teacher).expect(204);
    // Deleting the class takes its schemes with it.
    await call('delete', `/classes/${classId}`, teacher).expect(204);
    expect(await StudioScheme.countDocuments({})).toBe(0);
  });
});
