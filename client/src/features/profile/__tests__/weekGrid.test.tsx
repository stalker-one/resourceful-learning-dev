import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WeekGrid } from '../components/WeekGrid';
import { dateKey, startOfWeek, weekDaysFrom } from '../utils';

describe('WeekGrid', () => {
  it('offers Add task on an empty day', async () => {
    const days = weekDaysFrom(startOfWeek(new Date('2026-10-15T12:00:00Z')));
    const onAdd = vi.fn();
    render(<WeekGrid weekDays={days} todayKey={dateKey(days[3]!)} plansByDate={{}} onSelectPlan={vi.fn()} onAdd={onAdd} />);

    expect(screen.getByText('Mon')).toBeVisible();
    expect(screen.getAllByRole('button', { name: /Add task/ })).toHaveLength(7);
    await userEvent.click(screen.getAllByRole('button', { name: /Add task/ })[0]!);
    expect(onAdd).toHaveBeenCalledWith(days[0]);
  });

  it('shows teacher homework on the due day', () => {
    const days = weekDaysFrom(startOfWeek(new Date('2026-10-15T12:00:00Z')));
    const monday = dateKey(days[0]!);
    render(
      <WeekGrid
        weekDays={days}
        todayKey={dateKey(days[3]!)}
        plansByDate={{}}
        homeworkByDate={{
          [monday]: [
            {
              id: 'ws_cells_10',
              title: 'Cell structure',
              subject: 'Biology',
              topic: 'Cell structure',
              dueDate: monday,
              minutes: 20,
              kind: 'worksheet',
              href: '/worksheets/ws_cells_10',
              done: false,
              message: null,
            },
          ],
        }}
        onSelectPlan={vi.fn()}
        onAdd={vi.fn()}
      />,
    );

    expect(screen.getByText('Homework (Teacher)')).toBeVisible();
    expect(screen.getByText('Cell structure')).toBeVisible();
  });

  it('shows each session with its length, and ticks it done in place (#1069)', async () => {
    const days = weekDaysFrom(startOfWeek(new Date('2026-10-15T12:00:00Z')));
    const tuesday = dateKey(days[1]!);
    const onTogglePlan = vi.fn();
    render(
      <WeekGrid
        weekDays={days}
        todayKey={dateKey(days[3]!)}
        plansByDate={{ [tuesday]: [{ id: 'p1', type: 'skillquest', subject: 'Maths', topic: 'Fractions', duration: 30 }] }}
        onSelectPlan={vi.fn()}
        onTogglePlan={onTogglePlan}
        onAdd={vi.fn()}
      />,
    );

    expect(screen.getByText('Skill Quest Maths')).toBeVisible();
    expect(screen.getByText('30 min')).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: 'Mark done: Skill Quest Maths' }));
    expect(onTogglePlan).toHaveBeenCalledWith(expect.objectContaining({ id: 'p1' }));
  });
});
