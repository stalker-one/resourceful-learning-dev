import { describe, expect, it } from 'vitest';
import { inExamYears } from '../access';
import { hubKeyStage } from '../curriculum';
import { addDays, clamp, clock, durationLabel, mondayOf, monthsOf, rangeLabel, timeRange, todayKey, toMinutes, weekdayIndex, weeksOf } from '../dates';
import { revisionBetween } from '../revision';
import { cheer, closeness, countdown, londonNow, planProgress } from '../progress';
import { subjectLook } from '../subjects';
import { gridHours, placeBlocks } from '../timeGrid';

const PLAN = { startDate: '2027-05-10', endDate: '2027-06-18' };

describe('plan dates', () => {
  it('counts the calendar weeks and months a plan touches', () => {
    expect(weeksOf(PLAN)).toEqual(['2027-05-10', '2027-05-17', '2027-05-24', '2027-05-31', '2027-06-07', '2027-06-14']);
    expect(monthsOf(PLAN)).toEqual(['2027-05', '2027-06']);
    // Starting on a Friday, the first week is the one that Friday is in.
    expect(weeksOf({ startDate: '2027-01-15', endDate: '2027-01-19' })).toEqual(['2027-01-11', '2027-01-18']);
    expect(monthsOf({ startDate: '2026-12-30', endDate: '2027-01-02' })).toEqual(['2026-12', '2027-01']);
  });

  it('does not lose a day where the clocks change', () => {
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
    expect(addDays('2026-10-24', 2)).toBe('2026-10-26');
    expect(mondayOf('2027-03-28')).toBe('2027-03-22');
    expect(weekdayIndex('2027-05-16')).toBe(6);
  });

  it('reads today in the UK, and keeps a date inside the plan', () => {
    expect(todayKey(new Date('2027-05-09T23:30:00Z'))).toBe('2027-05-10');
    expect(clamp(PLAN, '2026-11-30')).toBe('2027-05-10');
    expect(clamp(PLAN, '2027-07-01')).toBe('2027-06-18');
    expect(clamp(PLAN, '2027-05-20')).toBe('2027-05-20');
  });

  it('writes dates and times as the design does', () => {
    expect(rangeLabel(PLAN)).toBe('10 May – 18 June 2027');
    expect(rangeLabel({ startDate: '2026-12-30', endDate: '2027-01-02' })).toBe('30 December 2026 – 2 January 2027');
    expect(timeRange('13:30', 105)).toBe('1:30 pm - 3:15 pm');
    expect(clock(0)).toBe('12:00 am');
    expect(clock(720)).toBe('12:00 pm');
    expect([60, 75, 45].map(durationLabel)).toEqual(['1 hr', '1 hr 15 min', '45 min']);
    expect(toMinutes('9am')).toBeNaN();
  });
});

describe('the hour grid', () => {
  const at = (startTime: string, durationMinutes: number) => ({ startTime, durationMinutes });

  it('puts what overlaps side by side and gives the rest the whole width', () => {
    const placed = placeBlocks([at('13:00', 60), at('09:00', 90), at('09:30', 30), at('10:00', 60)]);
    expect(placed.map(({ start, lane, lanes }) => [start, lane, lanes])).toEqual([
      [540, 0, 2],
      [570, 1, 2],
      [600, 1, 2],
      [780, 0, 1],
    ]);
    // One ending as the next starts is not an overlap.
    expect(placeBlocks([at('09:00', 60), at('10:00', 60)]).map((block) => block.lanes)).toEqual([1, 1]);
  });

  it('runs from 8 am to 8 pm, and stretches for anything outside', () => {
    expect([gridHours([])[0], gridHours([]).at(-1)]).toEqual([8, 20]);
    const stretched = gridHours([at('06:30', 30), at('22:00', 90)]);
    expect([stretched[0], stretched.at(-1)]).toEqual([6, 23]);
    expect(gridHours([{ startTime: '', durationMinutes: 30 }])).toHaveLength(13);
  });
});

describe('revision from the Revision Planner', () => {
  const here = { source: 'exam-plan' };

  it('brings what was planned here in the plan’s weeks, and nothing else', () => {
    const items = revisionBetween(
      [
        { id: 'a', date: '2027-05-10', time: '16:00', subject: 'Biology', topic: 'Cells', duration: 60, ...here },
        { id: 'early', date: '2027-05-09', subject: 'Maths', ...here },
        { id: 'late', date: '2027-06-19', subject: 'Maths', ...here },
        { id: 'last', date: '2027-06-18', subject: 'Maths', topic: 'Maths', activity: 'Practice', completed: true, ...here },
        { id: 'broken', date: 'soon', subject: 'Maths', ...here },
        { date: '2027-05-10', subject: 'No id', ...here },
      ],
      PLAN,
    );
    expect(items.map((item) => item.key)).toEqual(['plan-a', 'plan-last']);
    expect(items[0]).toMatchObject({ planId: 'a', startTime: '16:00', durationMinutes: 60, title: 'Cells' });
    expect(items[1]).toMatchObject({ title: 'Practice', durationMinutes: 30, done: true });
  });

  it('leaves out what the profile planner and Skill Quest added (#1230)', () => {
    const items = revisionBetween(
      [
        { id: 'profile', date: '2027-05-12', type: 'other', activity: 'Learn', subject: 'Maths', source: '' },
        { id: 'quest', date: '2027-05-12', type: 'skillquest', activity: 'Practice', topicId: 't1', subject: 'Maths' },
        { id: 'paper', date: '2027-05-12', type: 'other', activity: 'Exam Practice', pastPaperId: 'p1', subject: 'Maths' },
        { id: 'mine', date: '2027-05-12', type: 'other', activity: 'Revision', subject: 'Maths', ...here },
        // Saved here before the marker existed: still this tool's.
        { id: 'older', date: '2027-05-13', type: 'other', activity: 'Revision', subject: 'Biology' },
      ],
      PLAN,
    );
    expect(items.map((item) => item.key)).toEqual(['plan-mine', 'plan-older']);
  });
});

describe('who it is for', () => {
  it.each([
    ['Year 10', true], ['Year 11', true], ['Year 12', true], ['Year 13', true],
    ['Year 1', false], ['Year 6', false], ['Year 9', false], ['Reception', false],
  ])('%s: %s', (yearGroupName, expected) => {
    expect(inExamYears({ yearGroupName })).toBe(expected);
  });

  it('goes by the year when the key stage is out of date, and lets an unknown year in', () => {
    expect(inExamYears({ keyStage: 'KS3', yearGroupName: 'Year 10' })).toBe(true);
    expect(inExamYears({ keyStage: 'GCSE', yearGroupName: 'Year 9' })).toBe(false);
    expect(inExamYears({ keyStage: 'GCSE' })).toBe(true);
    expect(inExamYears({})).toBe(true);
    expect(inExamYears(null)).toBe(true);
  });
});

describe('subject colours', () => {
  it('follows the design, and is stable for a subject it does not know', () => {
    expect(['Mathematics', 'Biology', 'English Literature', 'Chemistry', 'History', 'Physics'].map((s) => subjectLook(s).tone)).toEqual([
      'indigo', 'mint', 'pink', 'orange', 'yellow', 'sky',
    ]);
    expect(subjectLook('Physical Education').tone).toBe('lime');
    expect(subjectLook('Ancient Runes')).toEqual(subjectLook('Ancient Runes'));
  });
});

describe('progress', () => {
  const exam = (id: string, date: string) => ({ id, subject: 'Maths', paper: '', date, startTime: '09:00', durationMinutes: 90 });
  const plan = { id: 'p', name: 'p', ...PLAN, exams: [exam('a', '2027-05-10'), exam('b', '2027-05-17')] };
  const session = (key: string, done: boolean) => ({
    key, source: 'plan' as const, planId: key, date: '2027-05-12', startTime: '', durationMinutes: 30, subject: 'Maths', title: 't', done,
  });

  it('counts down to the next exam and moves on when one ends', () => {
    expect(planProgress(plan, [], { date: '2027-05-08', minutes: 600 })).toMatchObject({ nextExam: { id: 'a' }, daysLeft: 2, examsDone: 0 });
    expect(planProgress(plan, [], { date: '2027-05-10', minutes: 629 })).toMatchObject({ nextExam: { id: 'a' }, daysLeft: 0 });
    expect(planProgress(plan, [], { date: '2027-05-10', minutes: 630 })).toMatchObject({ nextExam: { id: 'b' }, daysLeft: 7, examsDone: 1 });
    expect(planProgress(plan, [], { date: '2027-06-01', minutes: 0 })).toMatchObject({ nextExam: null, examsDone: 2 });
    expect([0, 1, 9].map(countdown)).toEqual(['Today!', 'Tomorrow', '9 days']);
    expect([0, 20, 34, 40, 161].map(closeness)).toEqual([100, 50, 15, 0, 0]);
    expect(londonNow(new Date('2027-05-09T23:30:00Z'))).toEqual({ date: '2027-05-10', minutes: 30 });
  });

  it('adds up revision, and says something true about it', () => {
    const before = { date: '2027-05-01', minutes: 0 };
    const at = (...done: boolean[]) => planProgress(plan, done.map((value, index) => session(String(index), value)), before);
    expect(at(true, false, false)).toMatchObject({ sessions: 3, sessionsDone: 1, minutes: 90, minutesDone: 30 });
    expect(cheer(at())).toMatch(/first revision session/);
    expect(cheer(at(false))).toMatch(/Ready when you are/);
    expect(cheer(at(true, false, false))).toMatch(/Great start/);
    expect(cheer(at(true, false))).toMatch(/At least halfway/);
    expect(cheer(at(true))).toMatch(/All your planned revision/);
    expect(cheer(planProgress(plan, [], { date: '2027-05-10', minutes: 0 }))).toMatch(/exam day for Maths/);
    expect(cheer(planProgress({ ...plan, exams: [] }, [], before))).toMatch(/first exam/);
    expect(cheer(planProgress(plan, [], { date: '2027-07-01', minutes: 0 }))).toMatch(/Every exam is done/);
  });
});

describe('the Resource Hub key stage', () => {
  it.each([
    ['Year 1', 'KS1'], ['Year 2', 'KS1'], ['Year 3', 'KS2'], ['Year 6', 'KS2'], ['Year 7', 'KS3'], ['Year 9', 'KS3'],
    ['Year 10', 'KS4'], ['Year 11', 'KS4'], ['Year 12', 'KS5'], ['Year 13', 'KS5'], ['GCSE', 'KS4'], ['A Level', 'KS5'],
    ['Reception', ''], ['', ''],
  ])('%s: %s', (yearGroupName, expected) => {
    expect(hubKeyStage({ yearGroupName })).toBe(expected);
  });

  it('goes by the year first, then whatever the key stage is called', () => {
    expect(hubKeyStage({ keyStage: 'KS3', yearGroupName: 'Year 10' })).toBe('KS4');
    expect(['KS 4', 'Key Stage 4', 'GCSE'].map((keyStage) => hubKeyStage({ keyStage }))).toEqual(['KS4', 'KS4', 'KS4']);
    expect(hubKeyStage(null)).toBe('');
  });
});
