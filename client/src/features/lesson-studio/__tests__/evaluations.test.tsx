/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { dateLabel, outcomeLabel, taughtOn } from '../evaluationsLib';
import { mockClass, mockLesson, mockPlan, mockSlot, mockState, resetLessonStudioMocks } from '../mock/handlers';
import type { LessonView } from '../types';
import { renderStudio } from './helpers';

vi.mock('../../../core/session', async (original) => ({
  ...(await original<typeof import('../../../core/session')>()),
  useSession: () => ({ status: 'authenticated', user: { id: 'u1', role: 'teacher', name: 'Jordan Patel' } }),
}));

function written(input: Partial<LessonView> & { classId: string; topic: string }): LessonView {
  const lesson = mockLesson(input);
  const plan = mockPlan(lesson);
  return { ...lesson, plan, hasPlan: true, title: input.topic };
}

beforeEach(() => {
  resetLessonStudioMocks();
  mockState.classes = [
    mockClass({ name: '9X Maths', subject: 'Mathematics', yearGroup: 'Year 9' }, { id: 'class-9x' }),
    mockClass({ name: '8B Science', subject: 'Science', yearGroup: 'Year 8' }, { id: 'class-8b' }),
  ];
  mockState.lessons = [
    written({ classId: 'class-9x', topic: 'Equivalent fractions', status: 'taught', date: '2026-12-02' }),
    written({ classId: 'class-8b', topic: 'Balanced forces', status: 'taught', date: '2026-12-08' }),
    written({ classId: 'class-9x', topic: 'Ratio', status: 'ready', date: '2026-12-09' }),
    written({
      classId: 'class-9x',
      topic: 'Place value',
      status: 'taught',
      date: '2026-11-25',
      evaluation: { outcome: 'achieved', nextTime: ['More challenge'], notes: 'Flew through it.', useForPlanning: true, recordedAt: '2026-11-25T15:00:00.000Z' },
    }),
  ];
});

afterEach(cleanup);

const list = (name: string) => screen.findByRole('list', { name });
const titlesIn = (element: HTMLElement) => within(element).getAllByRole('listitem').map((row) => within(row).getAllByRole('link')[0].textContent);

describe('evaluations helpers', () => {
  it('names outcomes and dates', () => {
    expect(outcomeLabel('revisit')).toBe('Needs revisiting');
    expect(taughtOn({ date: '', updatedAt: '2026-12-09T09:00:00.000Z' })).toBe('2026-12-09');
    expect(dateLabel('2026-12-08')).toBe('Tue 8 Dec');
  });
});

describe('Lesson Evaluations', () => {
  it('lists taught lessons awaiting reflection, newest first, and previous reflections', async () => {
    const { user } = renderStudio('/lesson-studio/evaluations');
    expect(titlesIn(await list('Awaiting reflection'))).toEqual(['Balanced forces', 'Equivalent fractions']);
    expect(screen.getByRole('link', { name: 'Lesson Evaluations' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('tab', { name: /Awaiting Reflection\s*\(2\)/ })).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox'), 'maths');
    expect(titlesIn(await list('Awaiting reflection'))).toEqual(['Equivalent fractions']);
    await user.clear(screen.getByRole('searchbox'));
    await user.selectOptions(screen.getByRole('combobox'), 'class-8b');
    expect(titlesIn(await list('Awaiting reflection'))).toEqual(['Balanced forces']);
    await user.selectOptions(screen.getByRole('combobox'), '');

    await user.click(screen.getByRole('tab', { name: /Previous Reflections/ }));
    const previous = await list('Previous reflections');
    expect(previous).toHaveTextContent('Next time: More challenge');
    expect(previous).toHaveTextContent('Used when planning this class');
    expect(within(previous).getByText('Achieved')).toBeInTheDocument();
  });

  it('records a quick reflection, which moves the lesson to previous reflections', async () => {
    const { user } = renderStudio('/lesson-studio/evaluations');
    await user.click(await screen.findByRole('button', { name: 'Quick reflection: Equivalent fractions' }));
    const dialog = await screen.findByRole('dialog', { name: 'Quick reflection' });
    await user.click(within(dialog).getByRole('button', { name: 'Save reflection' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Choose how far the goal was met.');

    await user.click(within(dialog).getByRole('radio', { name: /Needs revisiting/ }));
    const chips = within(dialog).getByRole('group', { name: 'Next time' });
    await user.click(within(chips).getByRole('button', { name: 'More worked examples' }));
    await user.click(within(chips).getByRole('button', { name: 'Check prior knowledge first' }));
    await user.type(within(dialog).getByLabelText('Notes'), 'Simplifying was shaky for P04.');
    expect(within(dialog).getByRole('checkbox', { name: /Use this feedback when planning future lessons/ })).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: 'Save reflection' }));

    expect(await screen.findByText('Reflection saved for “Equivalent fractions”.')).toBeInTheDocument();
    expect(titlesIn(await list('Awaiting reflection'))).toEqual(['Balanced forces']);
    const saved = mockState.lessons.find((lesson) => lesson.title === 'Equivalent fractions');
    expect(saved?.evaluation).toMatchObject({ outcome: 'revisit', nextTime: ['More worked examples', 'Check prior knowledge first'], notes: 'Simplifying was shaky for P04.', useForPlanning: true });

    await user.click(screen.getByRole('tab', { name: /Previous Reflections\s*\(2\)/ }));
    expect(titlesIn(await list('Previous reflections'))).toEqual(['Equivalent fractions', 'Place value']);
    expect(screen.getByText('Needs revisiting')).toBeInTheDocument();
  });

  it('records an evaluation from the timetable details panel', async () => {
    // The timetable opens on the real week; pin it to the mock lessons' week (9 December 2026).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-09T10:30:00Z'));
    onTestFinished(() => {
      vi.useRealTimers();
    });
    mockState.slots = [mockSlot({ classId: 'class-9x', day: 3, start: '09:00', end: '10:00' })];
    const ratio = mockState.lessons.find((lesson) => lesson.title === 'Ratio') as LessonView;
    ratio.slotId = mockState.slots[0].id;
    const { user } = renderStudio('/lesson-studio/timetable');
    await user.click(within(await screen.findByRole('table', { name: 'Week timetable' })).getByRole('button', { name: /9X Maths/ }));
    const panel = screen.getByRole('region', { name: 'Selected block' });
    await user.click(within(panel).getByRole('button', { name: 'Record evaluation' }));
    const dialog = await screen.findByRole('dialog', { name: 'Quick reflection' });
    await user.click(await within(dialog).findByRole('radio', { name: /Mostly/ }));
    await user.click(within(dialog).getByRole('checkbox', { name: /Use this feedback/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save reflection' }));
    expect(await screen.findByText('Reflection saved for “Ratio”.')).toBeInTheDocument();
    expect(mockState.lessons.find((lesson) => lesson.id === ratio.id)).toMatchObject({ status: 'taught', evaluation: { outcome: 'mostly', useForPlanning: false } });
  });

  it('records and edits teaching feedback from My Lessons', async () => {
    const { user } = renderStudio('/lesson-studio/lessons');
    const row = () => within(screen.getByRole('list', { name: 'Lessons' })).getAllByRole('listitem').find((item) => within(item).queryByRole('link', { name: 'Ratio' })) as HTMLElement;
    await waitFor(() => expect(row()).toBeDefined());
    await user.click(within(row()).getByRole('button', { name: 'More actions for Ratio' }));
    await user.click(screen.getByRole('menuitem', { name: 'Record teaching feedback' }));
    const dialog = await screen.findByRole('dialog', { name: 'Quick reflection' });
    await user.click(await within(dialog).findByRole('radio', { name: /Achieved/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Save reflection' }));
    expect(await screen.findByText('Reflection saved for “Ratio”.')).toBeInTheDocument();

    await user.click(within(row()).getByRole('button', { name: 'More actions for Ratio' }));
    await user.click(screen.getByRole('menuitem', { name: 'Edit teaching feedback' }));
    const again = await screen.findByRole('dialog', { name: 'Quick reflection' });
    expect(await within(again).findByRole('radio', { name: /Achieved/ })).toBeChecked();
  });
});
