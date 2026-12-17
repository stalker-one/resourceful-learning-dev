import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import User from '../../legacy/models/User.js';
import { StudioClass } from './classes.js';
import { caller, fakeEngine, signIn, studioApp } from './testkit.js';

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const ORGANISE = '/tools/lesson-studio/organise-class';

const fake = fakeEngine({
  [ORGANISE]: () => ({
    suggestions: [{ field: 'need', value: 'EAL', detail: '', pupilCodes: ['AB'], quote: 'AB is new to English' }],
  }),
});
const call = caller(studioApp(fake.engine));
let teacher: string;

afterAll(() => {
  if (FLAGS_BEFORE === undefined) delete process.env.FEATURES_ENABLED;
  else process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), StudioClass.deleteMany({})]);
  fake.calls.length = 0;
  teacher = (await signIn('teacher@classes.test')).cookie;
});

const CLASS = {
  name: '9X Maths',
  subject: 'Mathematics',
  yearGroup: 'Year 9',
  keyStage: 'KS3',
  pupilCount: 28,
  duration: 60,
  attainment: 'mixed',
  needs: ['EAL', 'EAL', 'Dyslexia'],
  priorLearning: 'Ratio and proportion',
  supportGroups: [{ name: 'Reading support', strategy: 'Dual-coded vocabulary' }],
  pupils: [
    { code: 'AB', groups: ['Reading support', 'Not a group'], note: '' },
    { code: 'C.D', groups: [], note: 'Sits near the front' },
  ],
  notes: '',
};

describe('Class Profiles', () => {
  it('adds a class, tidies needs and groups, and lists it A-Z', async () => {
    const made = await call('post', '/classes', teacher).send(CLASS);
    expect(made.status).toBe(201);
    expect(made.body.needs).toEqual(['EAL', 'Dyslexia']);
    expect(made.body.pupils[0].groups).toEqual(['Reading support']);
    await call('post', '/classes', teacher).send({ ...CLASS, name: '7a Science', pupils: [] });

    const list = await call('get', '/classes', teacher);
    expect(list.body.classes.map((item: { name: string }) => item.name)).toEqual(['7a Science', '9X Maths']);
    const one = await call('get', `/classes/${made.body.id}`, teacher);
    expect(one.body).toMatchObject({ name: '9X Maths', keyStage: 'KS3', archived: false });
  });

  it('never stores a pupil name, and refuses a code listed twice', async () => {
    const named = await call('post', '/classes', teacher).send({ ...CLASS, pupils: [{ code: 'Amina Khan', groups: [] }] });
    expect(named.status).toBe(400);
    const twice = await call('post', '/classes', teacher).send({ ...CLASS, pupils: [{ code: 'ab' }, { code: 'AB' }] });
    expect(twice.status).toBe(400);
    const nameless = await call('post', '/classes', teacher).send({ ...CLASS, name: ' ' });
    expect(nameless.status).toBe(400);
  });

  it('counts at least the pupils listed', async () => {
    const made = await call('post', '/classes', teacher).send({ ...CLASS, pupilCount: 0 });
    expect(made.body.pupilCount).toBe(2);
  });

  it('edits, archives, restores and deletes', async () => {
    const id = (await call('post', '/classes', teacher).send(CLASS)).body.id;
    const edited = await call('put', `/classes/${id}`, teacher).send({ ...CLASS, name: '9Y Maths' });
    expect(edited.body.name).toBe('9Y Maths');

    expect((await call('patch', `/classes/${id}`, teacher).send({ archived: true })).body.archived).toBe(true);
    expect((await call('get', '/classes', teacher)).body.classes).toHaveLength(0);
    expect((await call('get', '/classes?view=archived', teacher)).body.classes).toHaveLength(1);
    expect((await call('get', '/classes?view=all', teacher)).body.classes).toHaveLength(1);
    await call('patch', `/classes/${id}`, teacher).send({ archived: false });
    expect((await call('get', '/classes', teacher)).body.classes).toHaveLength(1);

    expect((await call('delete', `/classes/${id}`, teacher)).status).toBe(204);
    expect((await call('get', `/classes/${id}`, teacher)).status).toBe(404);
  });

  it("keeps each teacher's classes to themselves", async () => {
    const id = (await call('post', '/classes', teacher).send(CLASS)).body.id;
    const other = (await signIn('other@classes.test')).cookie;
    expect((await call('get', '/classes', other)).body.classes).toHaveLength(0);
    expect((await call('get', `/classes/${id}`, other)).status).toBe(404);
    expect((await call('put', `/classes/${id}`, other).send(CLASS)).status).toBe(404);
    expect((await call('patch', `/classes/${id}`, other).send({ archived: true })).status).toBe(404);
    expect((await call('delete', `/classes/${id}`, other)).status).toBe(404);
    expect((await call('get', `/classes/${id}`, teacher)).status).toBe(200);
  });

  it('answers 404 for an id that is not one', async () => {
    expect((await call('get', '/classes/not-an-id', teacher)).status).toBe(404);
  });

  it('organises class notes through the engine', async () => {
    const res = await call('post', '/classes/organise', teacher).send({ notes: 'AB is new to English', needOptions: ['EAL'] });
    expect(res.status).toBe(200);
    expect(res.body.suggestions[0]).toMatchObject({ field: 'need', value: 'EAL', quote: 'AB is new to English' });
    expect(fake.calls[0]).toMatchObject({ path: ORGANISE, body: { notes: 'AB is new to English', needOptions: ['EAL'] } });
    expect((await call('post', '/classes/organise', teacher).send({ notes: '' })).status).toBe(400);
  });
});
