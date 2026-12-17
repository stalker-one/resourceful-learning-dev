/**
 * #1031 / #934: Plan my week spreads sessions over the rest of the week; Today ticks a session off;
 * set past papers and Skills Quests show in the homework list.
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { HomeworkList } from '../components/HomeworkList';
import { TodayStrip } from '../components/TodayStrip';
import { mapSetHomework } from '../homework';
import { dateKey, startOfWeek, weekDaysFrom } from '../utils';
import { planWeek } from '../weekPlan';

const week = weekDaysFrom(startOfWeek(new Date('2026-11-16T12:00:00Z'))); // Mon 16 – Sun 22 Nov

describe('Plan my week', () => {
  it('spreads sessions over the days left, rests on Sunday and takes subjects in turn', () => {
    const sessions = planWeek({ subjects: ['Maths', 'English'], sessions: 3, minutes: 30, time: '16:30' }, week, dateKey(week[0]!), {});
    expect(sessions).toHaveLength(3);
    expect(sessions.map((s) => s.subject)).toEqual(['Maths', 'English', 'Maths']);
    expect(new Set(sessions.map((s) => s.date)).size).toBe(3);
    expect(sessions.some((s) => s.date === dateKey(week[6]!))).toBe(false);
    expect(sessions.every((s) => s.duration === 30 && s.type === 'other')).toBe(true);
  });

  it('never plans a day that has passed, and uses the quieter days', () => {
    const thursday = dateKey(week[3]!);
    const friday = dateKey(week[4]!);
    const sessions = planWeek({ subjects: ['Science'], sessions: 2, minutes: 20, time: '18:30' }, week, thursday, { [thursday]: [{}, {}] });
    expect(sessions.every((s) => s.date >= thursday)).toBe(true);
    expect(sessions.map((s) => s.date)).not.toContain(thursday);
    expect(sessions.map((s) => s.date)).toContain(friday);
    // Saturday starts in the morning.
    expect(sessions.find((s) => s.date === dateKey(week[5]!))?.time).toBe('10:00');
  });

  it('plans nothing without a subject or once the week is over', () => {
    expect(planWeek({ subjects: [], sessions: 3, minutes: 30, time: '16:30' }, week, dateKey(week[0]!), {})).toEqual([]);
    expect(planWeek({ subjects: ['Maths'], sessions: 3, minutes: 30, time: '16:30' }, week, '2026-12-01', {})).toEqual([]);
  });
});

describe('Today', () => {
  it('ticks a session off in one tap', async () => {
    const onTogglePlan = vi.fn();
    const user = userEvent.setup();
    render(
      <TodayStrip
        plans={[{ id: 'p1', subject: 'Maths', topic: 'Fractions', time: '16:30', duration: 30 }]}
        homework={[]}
        onTogglePlan={onTogglePlan}
        onOpenHomework={vi.fn()}
        onPlanWeek={vi.fn()}
      />,
    );
    expect(screen.getByText('0/1 done')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Mark done: Maths Fractions/ }));
    expect(onTogglePlan).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }));
  });

  it('offers to plan the week when nothing is on', async () => {
    const onPlanWeek = vi.fn();
    const user = userEvent.setup();
    render(<TodayStrip plans={[]} homework={[]} onTogglePlan={vi.fn()} onOpenHomework={vi.fn()} onPlanWeek={onPlanWeek} />);
    await user.click(screen.getByRole('button', { name: /Plan my week/ }));
    expect(onPlanWeek).toHaveBeenCalled();
  });
});

describe('set homework (#934)', () => {
  const items = mapSetHomework([
    { id: 'h1', type: 'past-paper', title: 'Maths (Paper 1)', tags: ['Maths', 'AQA'], href: 'https://x.test/p1.pdf', dueAt: '2026-11-20T23:59:00.000Z', done: false },
    { id: 'h2', type: 'skills-quest', title: 'Cell Structure', tags: ['Biology'], href: '/skill-quest/topic/t1', dueAt: null, done: true },
  ]);

  it('reads what a teacher set', () => {
    expect(items[0]).toMatchObject({ kind: 'past-paper', subject: 'Maths', dueDate: '2026-11-20', href: 'https://x.test/p1.pdf' });
    expect(items[1]).toMatchObject({ kind: 'skills-quest', done: true, dueDate: null });
  });

  it('lets a past paper be marked done, and shows a played quest as done', async () => {
    const onToggleDone = vi.fn();
    const user = userEvent.setup();
    render(<HomeworkList homework={items} onOpen={vi.fn()} onToggleDone={onToggleDone} />);
    expect(screen.getByText('Past paper')).toBeVisible();
    expect(screen.getByText('Skills Quest')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Mark done/ }));
    expect(onToggleDone).toHaveBeenCalledWith(expect.objectContaining({ id: 'h1' }));
    expect(screen.getByText('Done')).toBeVisible();
  });
});
