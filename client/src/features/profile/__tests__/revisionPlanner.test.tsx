// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RevisionPlanner } from '../components/RevisionPlanner';
import { examSessionsFrom, londonNow } from '../examPlanSessions';
import type { AssignedHomework } from '../homework';
import { plannerEntriesByDate, tally } from '../plannerEntries';
import { dateKey, startOfWeek, weekDaysFrom } from '../utils';
import {
  addRevisionPlan,
  getRevisionPlans,
  markTopicPartComplete,
  revisionPlansUnsynced,
  savePastPaperResult,
  setProfileOwner,
} from '../../../utils/profile.js';
import { pullRevisionPlans } from '../../../core/revisionPlans/sync';

const homework: AssignedHomework = {
  id: 'hw1',
  title: 'Cell structure',
  subject: 'Biology',
  topic: 'Cell structure',
  dueDate: '',
  minutes: 20,
  message: null,
  kind: 'worksheet',
  href: '/worksheets/hw1',
  done: false,
  canTick: true,
};

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('one list per day (#1130)', () => {
  it('puts own sessions, homework and exams on their day, and never counts an exam as a task', () => {
    const day = '2027-05-10';
    const plans = [
      { id: 'plan1', exams: [{ id: 'e1', subject: 'Mathematics', paper: 'Paper 1', date: day, startTime: '09:00', durationMinutes: 90 }] },
    ];
    const map = plannerEntriesByDate(
      [{ id: 'p1', date: day, time: '16:00', type: 'other', subject: 'English', topic: 'Macbeth', duration: 30, completed: false }],
      [{ ...homework, dueDate: day }],
      examSessionsFrom(plans, '2027-05-01T12:00'),
    );
    expect(map[day]!.map((e) => e.source)).toEqual(['homework', 'exam-plan', 'plan']);
    expect(map[day]![1]).toMatchObject({ title: 'Mathematics · Paper 1', time: '09:00', canTick: false, done: false });
    expect(tally(map[day]!)).toEqual({ tasks: 2, done: 0, minutes: 50, doneMinutes: 0 });
    expect(examSessionsFrom(null)).toEqual([]);
  });

  it('calls an exam done when it has finished, by the UK clock', () => {
    const plans = [{ id: 'plan1', exams: [{ id: 'e1', subject: 'Mathematics', date: '2027-05-10', startTime: '09:00', durationMinutes: 90 }] }];
    expect(examSessionsFrom(plans, '2027-05-10T10:29')[0]!.done).toBe(false);
    expect(examSessionsFrom(plans, '2027-05-10T10:30')[0]!.done).toBe(true);
    // 23:30 UTC in May is half past midnight the next day in London.
    expect(londonNow(new Date('2027-05-09T23:30:00Z'))).toBe('2027-05-10T00:30');
  });
});

describe('the Revision Planner (#1130)', () => {
  const days = weekDaysFrom(startOfWeek(new Date()));
  const todayKey = dateKey(new Date());

  function show(entriesByDate = {}, extra: Partial<Parameters<typeof RevisionPlanner>[0]> = {}) {
    const props = {
      weekStats: { completed: 0, sessions: 0, hours: 0, mins: 0, doneMinutes: 0 },
      weekLabel: 'This week',
      weekDays: days,
      todayKey,
      plansByDate: {},
      plansCount: 0,
      homeworkByDate: {},
      entriesByDate,
      studyGoal: null,
      onPrevWeek: vi.fn(),
      onNextWeek: vi.fn(),
      onToday: vi.fn(),
      onAdd: vi.fn(),
      onSelectPlan: vi.fn(),
      onSelectHomework: vi.fn(),
      onPlanWeek: vi.fn(),
      onTogglePlan: vi.fn(),
      onToggleEntry: vi.fn(),
      onOpenEntry: vi.fn(),
      ...extra,
    };
    render(
      <MemoryRouter>
        <RevisionPlanner {...props} />
      </MemoryRouter>,
    );
    return props;
  }

  it('Today does something even with nothing planned', async () => {
    const user = userEvent.setup();
    const props = show();
    expect(screen.getByRole('heading', { name: "Today's Plan" })).toBeInTheDocument();
    expect(screen.getByText('Nothing planned for today yet.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Week' }));
    expect(screen.queryByRole('heading', { name: "Today's Plan" })).toBeNull();
    expect(screen.getAllByRole('button', { name: /Add task/ })).toHaveLength(7);

    await user.click(screen.getByRole('button', { name: /View today/ }));
    expect(props.onToday).toHaveBeenCalled();
    expect(screen.getByRole('heading', { name: "Today's Plan" })).toBeInTheDocument();
    await user.click(within(screen.getByRole('region', { name: "Today's Plan" })).getByRole('button', { name: /Add a task/ }));
    expect(props.onAdd).toHaveBeenCalled();
  });

  it('lists the day colour-coded, ticks and starts each task, and shows another day', async () => {
    const user = userEvent.setup();
    const entries = plannerEntriesByDate(
      [{ id: 'p1', date: todayKey, type: 'skillquest', subject: 'Maths', topic: 'Fractions', topicId: 't1', duration: 30 }],
      [{ ...homework, dueDate: todayKey }],
    );
    const props = show(entries);
    const plan = screen.getByRole('region', { name: "Today's Plan" });
    expect(within(plan).getByText('Fractions')).toBeInTheDocument();
    expect(within(plan).getByText('0 of 2 completed')).toBeInTheDocument();
    await user.click(within(plan).getByRole('button', { name: 'Mark done: Fractions' }));
    expect(props.onToggleEntry).toHaveBeenCalledWith(expect.objectContaining({ key: 'plan-p1' }));
    await user.click(within(plan).getByRole('button', { name: 'Start Cell structure' }));
    expect(props.onOpenEntry).toHaveBeenCalledWith(expect.objectContaining({ source: 'homework' }));

    const other = days.find((d) => dateKey(d) !== todayKey)!;
    await user.click(within(screen.getByRole('list', { name: 'Days this week' })).getAllByRole('button')[days.indexOf(other)]!);
    expect(screen.queryByRole('heading', { name: "Today's Plan" })).toBeNull();
    expect(screen.getByText('Nothing planned for this day yet.')).toBeInTheDocument();
  });
});

describe('planner sessions tick themselves off (#1130)', () => {
  beforeEach(() => {
    setProfileOwner(null);
    localStorage.clear();
  });

  it('when the past paper is marked done, or the Skill Quest topic is worked on', () => {
    const today = dateKey(new Date());
    const heard = vi.fn();
    window.addEventListener('profile:plans', heard);
    addRevisionPlan({ type: 'other', date: today, subject: 'Maths', topic: 'Paper 1', pastPaperId: 'pp1' });
    addRevisionPlan({ type: 'skillquest', date: today, subject: 'Science', topic: 'Cells', topicId: 't1' });
    addRevisionPlan({ type: 'skillquest', date: '2099-01-01', subject: 'Science', topic: 'Cells again', topicId: 't1' });
    expect(heard).toHaveBeenCalledWith(expect.objectContaining({ detail: { source: 'local' } }));

    savePastPaperResult('pp1', { score: 40, total: 80 });
    markTopicPartComplete('t1', 'video');
    const [paper, topic, later] = getRevisionPlans();
    expect(paper.completed).toBe(true);
    expect(topic.completed).toBe(true);
    // A session planned for later is not done just because the topic was opened today.
    expect(later.completed).toBe(false);
    window.removeEventListener('profile:plans', heard);
  });
});

describe('the planner follows the account (#1130)', () => {
  beforeEach(() => {
    setProfileOwner(null);
    localStorage.clear();
  });

  function answer(body: unknown) {
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }

  it('uploads a planner that only lived in this browser', async () => {
    addRevisionPlan({ type: 'other', date: '2026-11-23', subject: 'Maths', topic: 'Fractions' });
    const fetch = vi.spyOn(globalThis, 'fetch').mockImplementation(async (_url, init) =>
      init?.method === 'PUT' ? answer({ updatedAt: 'now', count: 1 }) : answer({ plans: [], updatedAt: null }),
    );
    await pullRevisionPlans();
    const put = fetch.mock.calls.find(([, init]) => init?.method === 'PUT');
    expect(JSON.parse(String(put?.[1]?.body)).plans).toHaveLength(1);
    expect(revisionPlansUnsynced()).toBe(false);
  });

  it('takes the account copy when this browser has nothing unsent', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
      answer({ plans: [{ id: 'from-phone', date: '2026-11-24', subject: 'English', topic: 'Macbeth' }], updatedAt: 'now' }),
    );
    await pullRevisionPlans();
    expect(getRevisionPlans().map((p: { id: string }) => p.id)).toEqual(['from-phone']);
    expect(revisionPlansUnsynced()).toBe(false);
  });
});
