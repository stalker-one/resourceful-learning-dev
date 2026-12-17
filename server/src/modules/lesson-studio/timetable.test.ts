import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import User from '../../legacy/models/User.js';
import { StudioClass } from './classes.js';
import { StudioDayLayout } from './dayLayoutModel.js';
import { StudioSlot } from './slotModel.js';
import { caller, signIn, studioApp } from './testkit.js';
import { addDays, expand, isoDay, weekStart, type SlotView } from './timetable.js';
import { figures } from './today.js';

const FLAGS_BEFORE = process.env.FEATURES_ENABLED;
const call = caller(studioApp());
let teacher: string;
let classId: string;

afterAll(() => {
  if (FLAGS_BEFORE === undefined) delete process.env.FEATURES_ENABLED;
  else process.env.FEATURES_ENABLED = FLAGS_BEFORE;
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), StudioClass.deleteMany({}), StudioSlot.deleteMany({}), StudioDayLayout.deleteMany({})]);
  teacher = (await signIn('teacher@timetable.test')).cookie;
  classId = (await call('post', '/classes', teacher).send({ name: '9X Maths', subject: 'Mathematics' })).body.id;
});

// 2026-12-07 is a Monday.
const LESSON = { kind: 'lesson', classId: '', room: 'M4', period: 'P1', day: 1, start: '09:00', end: '10:00' };

const LAYOUT = {
  start: '08:45',
  end: '15:15',
  days: [1, 2, 3, 4, 5],
  lessons: 6,
  lessonMinutes: 50,
  pattern: 'same',
  perDay: [{ day: 5, lessons: 4 }],
  breaks: [
    { kind: 'lunch', start: '12:15', minutes: 45 },
    { kind: 'break', start: '10:25', minutes: 15 },
  ],
};

describe('The school day (#1268)', () => {
  it('has no layout at first, then saves one with breaks in time order, and keeps it per teacher', async () => {
    expect((await call('get', '/day-layout', teacher)).body).toEqual({ layout: null });
    const saved = await call('put', '/day-layout', teacher).send(LAYOUT);
    expect(saved.status).toBe(200);
    expect(saved.body.layout).toMatchObject({ start: '08:45', end: '15:15', lessons: 6, lessonMinutes: 50, pattern: 'same' });
    expect(saved.body.layout.breaks.map((item: { kind: string }) => item.kind)).toEqual(['break', 'lunch']);
    // A day of its own only counts when the days differ.
    expect(saved.body.layout.perDay).toEqual([]);

    const varies = await call('put', '/day-layout', teacher).send({ ...LAYOUT, pattern: 'varies', days: [5, 1, 1], perDay: [{ day: 5, lessons: 4 }, { day: 3, lessons: 5 }] });
    expect(varies.body.layout).toMatchObject({ days: [1, 5], pattern: 'varies', perDay: [{ day: 5, lessons: 4 }] });
    expect((await call('get', '/day-layout', teacher)).body.layout.days).toEqual([1, 5]);
    expect(await StudioDayLayout.countDocuments({})).toBe(1);

    const other = (await signIn('other@timetable.test')).cookie;
    expect((await call('get', '/day-layout', other)).body.layout).toBeNull();
  });

  it('refuses a day that ends before it starts, no school days, and a break outside the day', async () => {
    expect((await call('put', '/day-layout', teacher).send({ ...LAYOUT, end: '08:00' })).status).toBe(400);
    expect((await call('put', '/day-layout', teacher).send({ ...LAYOUT, days: [] })).status).toBe(400);
    expect((await call('put', '/day-layout', teacher).send({ ...LAYOUT, breaks: [{ kind: 'lunch', start: '15:00', minutes: 30 }] })).status).toBe(400);
    expect((await call('put', '/day-layout', teacher).send({ ...LAYOUT, lessons: 0 })).status).toBe(400);
  });

  it('runs a daily block on every school day: Monday to Friday, or the layout’s days', async () => {
    const made = await call('post', '/slots', teacher).send({ kind: 'other', title: 'Registration', day: 3, repeat: 'daily', start: '08:45', end: '09:00' });
    expect(made.body).toMatchObject({ repeat: 'daily', day: 3 });
    const weekly = await call('post', '/slots', teacher).send({ ...LESSON, classId });
    expect(weekly.body.repeat).toBe('weekly');

    const week = async () => (await call('get', '/timetable?from=2026-12-07&to=2026-12-13', teacher)).body.occurrences as Array<{ title: string; date: string }>;
    expect((await week()).filter((item) => item.title === 'Registration').map((item) => item.date)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-11',
    ]);
    await call('put', '/day-layout', teacher).send({ ...LAYOUT, days: [1, 2, 3, 4, 6] });
    expect((await week()).filter((item) => item.title === 'Registration').map((item) => item.date)).toEqual([
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
      '2026-12-10',
      '2026-12-12',
    ]);
    expect((await week()).filter((item) => item.title === '9X Maths')).toHaveLength(1);
  });
});

describe('Timetable slots', () => {
  it('adds a lesson for a class, taking the subject from it, and lists slots by day and time', async () => {
    const made = await call('post', '/slots', teacher).send({ ...LESSON, classId });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ kind: 'lesson', className: '9X Maths', subject: 'Mathematics', room: 'M4' });
    await call('post', '/slots', teacher).send({ kind: 'lunch', title: 'Lunch', day: 1, start: '12:00', end: '12:45' });
    await call('post', '/slots', teacher).send({ ...LESSON, classId, start: '08:00', end: '08:50' });

    const list = await call('get', '/slots', teacher);
    expect(list.body.slots.map((slot: { start: string }) => slot.start)).toEqual(['08:00', '09:00', '12:00']);
  });

  it('refuses a lesson without one of the teacher’s classes, and times the wrong way round', async () => {
    expect((await call('post', '/slots', teacher).send(LESSON)).status).toBe(400);
    const other = (await signIn('other@timetable.test')).cookie;
    expect((await call('post', '/slots', other).send({ ...LESSON, classId })).status).toBe(400);
    expect((await call('post', '/slots', teacher).send({ ...LESSON, classId, end: '08:00' })).status).toBe(400);
    expect((await call('post', '/slots', teacher).send({ ...LESSON, classId, start: '9am' })).status).toBe(400);
  });

  it('edits and removes a slot, and keeps it from other teachers', async () => {
    const id = (await call('post', '/slots', teacher).send({ ...LESSON, classId })).body.id;
    const edited = await call('put', `/slots/${id}`, teacher).send({ ...LESSON, classId, room: 'M7' });
    expect(edited.body.room).toBe('M7');
    const other = (await signIn('other@timetable.test')).cookie;
    expect((await call('put', `/slots/${id}`, other).send({ kind: 'other', title: 'x', day: 1, start: '09:00', end: '10:00' })).status).toBe(404);
    expect((await call('delete', `/slots/${id}`, other)).status).toBe(404);
    expect((await call('delete', `/slots/${id}`, teacher)).status).toBe(204);
    expect((await call('get', '/slots', teacher)).body.slots).toHaveLength(0);
  });

  it('drops a class’s slots when the class is deleted', async () => {
    await call('post', '/slots', teacher).send({ ...LESSON, classId });
    await call('post', '/slots', teacher).send({ kind: 'planning', title: 'PPA', day: 2, start: '13:00', end: '14:00' });
    await call('delete', `/classes/${classId}`, teacher);
    const left = (await call('get', '/slots', teacher)).body.slots;
    expect(left.map((slot: { kind: string }) => slot.kind)).toEqual(['planning']);
  });
});

describe('Timetable occurrences', () => {
  it('repeats slots weekly between their first and last dates, each lesson needing planning', async () => {
    await call('post', '/slots', teacher).send({ ...LESSON, classId, from: '2026-12-08' });
    await call('post', '/slots', teacher).send({ kind: 'meeting', title: 'Staff briefing', day: 3, start: '08:00', end: '08:30', until: '2026-12-09' });

    const res = await call('get', '/timetable?from=2026-12-07&to=2026-12-20', teacher);
    expect(res.status).toBe(200);
    const shown = res.body.occurrences.map((item: { date: string; title: string; status: string | null }) => [item.date, item.title, item.status]);
    expect(shown).toEqual([
      ['2026-12-09', 'Staff briefing', null],
      ['2026-12-14', '9X Maths', 'needs-planning'],
    ]);
  });

  it('refuses a range that is backwards or longer than six weeks', async () => {
    expect((await call('get', '/timetable?from=2026-12-20&to=2026-12-07', teacher)).status).toBe(400);
    expect((await call('get', '/timetable?from=2026-12-01&to=2027-02-01', teacher)).status).toBe(400);
    expect((await call('get', '/timetable?from=2026-12-01', teacher)).status).toBe(400);
  });

  it('fills Today from the timetable', async () => {
    await call('post', '/slots', teacher).send({ ...LESSON, classId, day: 3 });
    await call('post', '/slots', teacher).send({ ...LESSON, classId, day: 4 });
    await call('post', '/slots', teacher).send({ kind: 'lunch', title: 'Lunch', day: 3, start: '12:00', end: '12:45' });
    const today = (await call('get', '/today?date=2026-12-09', teacher)).body;
    expect(today.stats).toEqual({ lessonsToday: 1, readyToday: 0, needsPlanning: 2, lessonsThisWeek: 2 });
    expect(today.week).toEqual({ ready: 0, total: 2 });
    expect(today.timetable.map((item: { title: string }) => item.title)).toEqual(['9X Maths', 'Lunch']);
  });
});

describe('Timetable dates', () => {
  it('works in calendar days whatever the time zone', () => {
    expect(isoDay('2026-12-07')).toBe(1);
    expect(isoDay('2026-12-13')).toBe(7);
    expect(weekStart('2026-12-13')).toBe('2026-12-07');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-29', -1)).toBe('2027-03-28');
  });

  it('counts ready and taught lessons as ready', () => {
    const slot: SlotView = { id: 's1', kind: 'lesson', title: '', classId: 'c', className: '9X', subject: 'Maths', room: '', period: '', day: 1, start: '09:00', end: '10:00', from: '', until: '' };
    const week = expand([slot, { ...slot, id: 's2', day: 2 }], '2026-12-07', '2026-12-13', new Map([['s1:2026-12-07', { id: 'l1', status: 'taught' as const }]]));
    expect(week.map((item) => item.status)).toEqual(['taught', 'needs-planning']);
    expect(figures(week, '2026-12-07')).toEqual({
      stats: { lessonsToday: 1, readyToday: 1, needsPlanning: 1, lessonsThisWeek: 2 },
      week: { ready: 1, total: 2 },
    });
  });
});
