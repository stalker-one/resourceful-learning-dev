import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getFeatures } from '../../core/features/index.js';
import User from '../../legacy/models/User.js';
import { StudioProfile, HUB_CURRICULUM } from './profile.js';
import { caller, signIn, studioApp } from './testkit.js';
import { firstNameOf, localDate } from './today.js';

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
let call: ReturnType<typeof caller>;
let teacher: string;

beforeAll(() => {
  call = caller(studioApp());
});

afterAll(() => {
  if (FLAGS_BEFORE === undefined) delete process.env.FEATURES_ENABLED;
  else process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), StudioProfile.deleteMany({})]);
  teacher = (await signIn('teacher@studio.test')).cookie;
});

const PROFILE = {
  schoolName: 'SGA',
  country: 'United Arab Emirates',
  curriculumKind: 'other',
  curriculumName: 'US Common Core',
  timezone: 'Asia/Dubai',
  paperSize: 'A4',
  defaultDuration: 55,
  planningLayout: 'detailed',
};

describe('LessonStudio access', () => {
  it('is plan-gated like My Exam Planner, plus the Teacher plan, with no role limit', () => {
    const flag = getFeatures('lesson-studio')['lesson-studio'];
    expect(flag.enabled).toBe(true);
    expect(flag.roles).toBeUndefined();
    expect(flag.plans).toEqual(expect.arrayContaining(['full-access', 'family-access', 'school-pro-teacher', 'insider', 'teacher-individual']));
    expect(getFeatures('')['lesson-studio'].enabled).toBe(false);
  });

  it('refuses a visitor with 401 and a free account with 402', async () => {
    expect((await call('get', '/today', 'student_token=nope')).status).toBe(401);
    const free = await signIn('free@studio.test', { plan: null });
    const refused = await call('get', '/today', free.cookie);
    expect(refused.status).toBe(402);
  });

  it('lets any role with a plan in, a learner on Full Access included', async () => {
    const learner = await signIn('learner@studio.test', { role: 'student', plan: 'full-access' });
    expect((await call('get', '/profile', learner.cookie)).status).toBe(200);
  });
});

describe('My Teaching Profile', () => {
  it('answers the defaults before it is saved', async () => {
    const res = await call('get', '/profile', teacher);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      schoolName: '',
      country: 'United Kingdom',
      curriculumKind: 'hub',
      curriculumName: HUB_CURRICULUM,
      timezone: 'Europe/London',
      paperSize: 'A4',
      defaultDuration: 60,
      planningLayout: 'standard',
      defaultTemplateId: '',
      saved: false,
    });
  });

  it('saves a non-UK curriculum by name and keeps it per teacher', async () => {
    const saved = await call('put', '/profile', teacher).send(PROFILE);
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ ...PROFILE, saved: true });

    const other = await signIn('other@studio.test');
    expect((await call('get', '/profile', other.cookie)).body.schoolName).toBe('');
    expect((await call('get', '/profile', teacher)).body.curriculumName).toBe('US Common Core');
  });

  it('names the hub curriculum itself, whatever was typed', async () => {
    const res = await call('put', '/profile', teacher).send({ ...PROFILE, curriculumKind: 'hub', curriculumName: 'anything' });
    expect(res.body.curriculumName).toBe(HUB_CURRICULUM);
  });

  it('asks for a name when the curriculum is not the hub one, and refuses silly durations', async () => {
    const unnamed = await call('put', '/profile', teacher).send({ ...PROFILE, curriculumName: '' });
    expect(unnamed.status).toBe(400);
    const long = await call('put', '/profile', teacher).send({ ...PROFILE, defaultDuration: 600 });
    expect(long.status).toBe(400);
  });
});

describe('Today', () => {
  it('greets the teacher by first name and counts nothing before anything is set up', async () => {
    const res = await call('get', '/today?date=2026-12-09', teacher);
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      date: '2026-12-09',
      teacher: { firstName: 'Samina' },
      stats: { lessonsToday: 0, readyToday: 0, needsPlanning: 0, lessonsThisWeek: 0 },
      week: { ready: 0, total: 0 },
    });
  });

  it('refuses a malformed date', async () => {
    expect((await call('get', '/today?date=9-12-2026', teacher)).status).toBe(400);
  });

  it('works out the local day and the first name', () => {
    expect(localDate('Asia/Dubai', new Date('2026-12-08T21:30:00Z'))).toBe('2026-12-09');
    expect(localDate('Not/AZone', new Date('2026-12-08T21:30:00Z'))).toBe('2026-12-08');
    expect(firstNameOf('  Samina   Haq ')).toBe('Samina');
    expect(firstNameOf(undefined)).toBe('');
  });
});
