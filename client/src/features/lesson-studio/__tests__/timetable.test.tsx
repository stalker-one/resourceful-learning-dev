/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest';
import { cleanup, screen, within } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { mockClass, mockSlot, mockState, resetLessonStudioMocks } from '../mock/handlers';
import { STARTER_LAYOUT, buildWeekGrid, dayPeriods, endAfterMove, layoutOverrun, layoutProblem, lengthLabel, nowIn, rangeLabel, visibleDays } from '../timetableGrid';
import type { DayLayout, Occurrence } from '../types';
import { renderStudio } from './helpers';

vi.mock('../../../core/session', async (original) => ({
  ...(await original<typeof import('../../../core/session')>()),
  useSession: () => ({ status: 'authenticated', user: { id: 'u1', role: 'teacher', name: 'Samina Haq' } }),
}));

// Wednesday 9 December 2026, 10:30 in London. Only Date is faked, so user events still run.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-09T10:30:00Z'));
});

afterAll(() => {
  vi.useRealTimers();
});

beforeEach(() => {
  resetLessonStudioMocks();
});

afterEach(() => {
  cleanup();
});

const seedClass = () => {
  const item = mockClass({ name: '9X Maths', subject: 'Mathematics', duration: 50 });
  mockState.classes = [item];
  return item;
};

const weekTable = () => screen.getByRole('table', { name: 'Week timetable' });

describe('My Timetable', () => {
  it('starts with the school day, and asks for a class first when there is none', async () => {
    renderStudio('/lesson-studio/timetable');
    expect(await screen.findByText('Start with your school day')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Set up your school day' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'add a class first' })).toHaveAttribute('href', '/lesson-studio/classes/new');
  });

  it('adds a lesson for a class, taking its subject and length, and shows it needing planning', async () => {
    seedClass();
    const { user } = renderStudio('/lesson-studio/timetable');
    await user.click(await screen.findByRole('button', { name: 'add a lesson without a layout' }));
    const dialog = screen.getByRole('dialog', { name: 'Add to timetable' });
    expect(within(dialog).getByLabelText('Subject')).toHaveValue('Mathematics');
    expect(within(dialog).getByLabelText('Day')).toHaveValue('3');
    expect(within(dialog).getByLabelText('Ends')).toHaveValue('09:50');
    // Moving the start moves the end with it: the lesson keeps its length.
    const start = within(dialog).getByLabelText('Starts');
    await user.clear(start);
    await user.type(start, '14:00');
    expect(within(dialog).getByLabelText('Ends')).toHaveValue('14:50');
    await user.clear(start);
    await user.type(start, '09:00');
    expect(within(dialog).getByLabelText('Ends')).toHaveValue('09:50');
    await user.type(within(dialog).getByLabelText('Room'), 'M4');
    await user.click(within(dialog).getByRole('button', { name: 'Add to timetable' }));

    const cell = await within(await screen.findByRole('table', { name: 'Week timetable' })).findByRole('button', { name: /9X Maths/ });
    expect(cell).toHaveTextContent('09:00–09:50 · M4');
    expect(cell).toHaveTextContent('Needs planning');
    expect(mockState.slots[0]).toMatchObject({ kind: 'lesson', day: 3, start: '09:00', end: '09:50', room: 'M4' });
  });

  it('refuses a block that ends before it starts', async () => {
    seedClass();
    mockState.slots = [mockSlot({ kind: 'planning', title: 'PPA', day: 1, start: '13:00', end: '14:00' })];
    const { user } = renderStudio('/lesson-studio/timetable');
    await user.click(await screen.findByRole('button', { name: 'Add to timetable' }));
    const dialog = screen.getByRole('dialog', { name: 'Add to timetable' });
    const end = within(dialog).getByLabelText('Ends');
    await user.clear(end);
    await user.type(end, '08:00');
    await user.click(within(dialog).getByRole('button', { name: 'Add to timetable' }));
    expect(within(dialog).getByText('The block must end after it starts.')).toBeInTheDocument();
    expect(mockState.slots).toHaveLength(1);
  });

  it('opens the details panel for a block, edits it and removes it', async () => {
    const item = seedClass();
    mockState.slots = [mockSlot({ classId: item.id, day: 3, start: '09:00', end: '10:00', room: 'M4', period: 'P1' })];
    const { user } = renderStudio('/lesson-studio/timetable');
    expect(screen.queryByRole('region', { name: 'Selected block' })).not.toBeInTheDocument();

    await user.click(within(await screen.findByRole('table', { name: 'Week timetable' })).getByRole('button', { name: /9X Maths/ }));
    const panel = screen.getByRole('region', { name: 'Selected block' });
    expect(within(panel).getByText('Wednesday 9 December, 09:00–10:00 (1 hr)')).toBeInTheDocument();
    expect(within(panel).getByText('Every Wednesday')).toBeInTheDocument();
    expect(within(panel).getByRole('link', { name: 'View class' })).toHaveAttribute('href', `/lesson-studio/classes/${item.id}`);

    await user.click(within(panel).getByRole('button', { name: 'Edit details' }));
    const dialog = screen.getByRole('dialog', { name: 'Edit timetable block' });
    const room = within(dialog).getByLabelText('Room');
    await user.clear(room);
    await user.type(room, 'M7');
    await user.click(within(dialog).getByRole('button', { name: 'Save changes' }));
    expect(await within(weekTable()).findByText(/09:00–10:00 · M7/)).toBeInTheDocument();

    // The panel stays open on the edited block.
    await user.click(within(screen.getByRole('region', { name: 'Selected block' })).getByRole('button', { name: 'Remove from timetable' }));
    await user.click(within(screen.getByRole('dialog', { name: 'Remove from your timetable?' })).getByRole('button', { name: 'Remove every week' }));
    expect(await screen.findByText('Start with your school day')).toBeInTheDocument();
  });

  it('sets up the school day, then shows its periods with break and lunch across the week (#1268)', async () => {
    seedClass();
    const { user } = renderStudio('/lesson-studio/timetable');
    await user.click(await screen.findByRole('button', { name: 'Timetable layout' }));
    const dialog = screen.getByRole('dialog', { name: 'Timetable layout' });
    // A typical day to start from, previewed as the timetable will draw it.
    const preview = within(dialog).getByRole('region', { name: 'Your day' });
    expect(within(preview).getAllByRole('listitem').map((row) => row.textContent?.replace(/\d+ min free/, ''))).toEqual([
      'P108:45–09:35',
      'P209:35–10:25',
      'Break10:25–10:40',
      'P310:40–11:30',
      'P411:30–12:20',
      'Lunch12:20–13:05',
      'P513:05–13:55',
      'P613:55–14:45',
    ]);
    const lessons = within(dialog).getByLabelText('Lessons a day');
    await user.clear(lessons);
    await user.type(lessons, '5');
    await user.click(within(dialog).getByRole('button', { name: 'Save school day' }));
    expect(mockState.dayLayout).toMatchObject({ start: '08:45', lessons: 5, lessonMinutes: 50, days: [1, 2, 3, 4, 5] });

    const table = await screen.findByRole('table', { name: 'Week timetable' });
    expect(within(table).getByText('Break (15 minutes)')).toHaveAttribute('colspan', '5');
    expect(within(table).getByText('Lunch (45 minutes)')).toBeInTheDocument();
    expect(within(table).queryByRole('button', { name: /P6/ })).not.toBeInTheDocument();

    // "+" in an empty period opens the dialog with that day, period and times.
    await user.click(within(table).getByRole('button', { name: 'Add a lesson on Thursday 10 December, P3 10:40–11:30' }));
    const add = screen.getByRole('dialog', { name: 'Add to timetable' });
    expect(within(add).getByLabelText('Day')).toHaveValue('4');
    expect(within(add).getByLabelText('Period')).toHaveValue('P3');
    expect(within(add).getByLabelText('Starts')).toHaveValue('10:40');
    expect(within(add).getByLabelText('Ends')).toHaveValue('11:30');
    await user.click(within(add).getByRole('button', { name: 'Add to timetable' }));
    expect(await within(weekTable()).findByRole('button', { name: /9X Maths/ })).toHaveTextContent('10:40–11:30');
    expect(mockState.slots[0]).toMatchObject({ day: 4, period: 'P3', start: '10:40', end: '11:30', repeat: 'weekly' });
  });

  it('adds a block that repeats every school day', async () => {
    seedClass();
    mockState.slots = [mockSlot({ kind: 'planning', title: 'PPA', day: 1, start: '13:00', end: '14:00' })];
    const { user } = renderStudio('/lesson-studio/timetable');
    await user.click(await screen.findByRole('button', { name: 'Add to timetable' }));
    const dialog = screen.getByRole('dialog', { name: 'Add to timetable' });
    await user.selectOptions(within(dialog).getByLabelText('Type'), 'other');
    await user.type(within(dialog).getByLabelText('Name'), 'Registration');
    await user.selectOptions(within(dialog).getByLabelText('Repeats'), 'daily');
    expect(within(dialog).queryByLabelText('Day')).not.toBeInTheDocument();
    expect(within(dialog).getByText('On each school day: Mon, Tue, Wed, Thu, Fri.')).toBeInTheDocument();
    const start = within(dialog).getByLabelText('Starts');
    await user.clear(start);
    await user.type(start, '08:30');
    const end = within(dialog).getByLabelText('Ends');
    await user.clear(end);
    await user.type(end, '08:45');
    await user.click(within(dialog).getByRole('button', { name: 'Add to timetable' }));
    expect(await within(weekTable()).findAllByRole('button', { name: /Registration/ })).toHaveLength(5);
    expect(mockState.slots[1]).toMatchObject({ repeat: 'daily', title: 'Registration' });

    await user.click(within(weekTable()).getAllByRole('button', { name: /Registration/ })[0] as HTMLElement);
    expect(within(screen.getByRole('region', { name: 'Selected block' })).getByText('Every school day')).toBeInTheDocument();
  });

  it('goes to the class and back to the same timetable view, with the block still open', async () => {
    const item = seedClass();
    mockState.slots = [mockSlot({ classId: item.id, day: 3, start: '09:00', end: '10:00' })];
    const { user } = renderStudio('/lesson-studio/timetable');
    await user.click(await screen.findByRole('tab', { name: 'Day' }));
    await screen.findByRole('heading', { name: 'Wednesday 9 December 2026' });
    await user.click((await screen.findAllByRole('button', { name: /9X Maths/ }))[0] as HTMLElement);
    await user.click(within(screen.getByRole('region', { name: 'Selected block' })).getByRole('link', { name: 'View class' }));
    expect(await screen.findByRole('heading', { level: 1, name: '9X Maths' })).toBeInTheDocument();
    const back = within(screen.getByRole('main')).getByRole('link', { name: 'My Timetable' });
    expect(back.getAttribute('href')).toMatch(/^\/lesson-studio\/timetable\?view=day&date=2026-12-09&open=/);
    await user.click(back);
    expect(await screen.findByRole('region', { name: 'Selected block' })).toHaveTextContent('Wednesday 9 December, 09:00–10:00 (1 hr)');
    expect(screen.getByRole('tab', { name: 'Day' })).toHaveAttribute('aria-selected', 'true');
  });

  it('moves between weeks, switches to the day and list views, and draws the now line', async () => {
    const item = seedClass();
    mockState.slots = [
      mockSlot({ classId: item.id, day: 3, start: '09:00', end: '10:00' }),
      mockSlot({ classId: item.id, day: 3, start: '11:00', end: '12:00' }),
      mockSlot({ kind: 'lunch', title: 'Lunch', day: 3, start: '12:00', end: '12:45' }),
    ];
    const { user } = renderStudio('/lesson-studio/timetable');
    expect(await screen.findByRole('heading', { name: '7 – 13 December 2026' })).toBeInTheDocument();
    expect(within(await screen.findByRole('table', { name: 'Week timetable' })).getByText('Now 10:30')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next week' }));
    expect(await screen.findByRole('heading', { name: '14 – 20 December 2026' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Today' }));
    expect(await screen.findByRole('heading', { name: '7 – 13 December 2026' })).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: 'Day' }));
    expect(await screen.findByRole('heading', { name: 'Wednesday 9 December 2026' })).toBeInTheDocument();
    const agenda = await screen.findAllByRole('listitem');
    expect(agenda.map((row) => row.textContent)).toEqual([
      expect.stringContaining('9X Maths'),
      'Now 10:30',
      expect.stringContaining('9X Maths'),
      expect.stringContaining('Lunch'),
    ]);

    await user.click(screen.getByRole('tab', { name: 'List' }));
    expect(await screen.findByRole('heading', { name: /Wednesday 9 December/ })).toBeInTheDocument();
  });
});

describe('Today with a timetable', () => {
  it('lists today’s blocks and counts the lessons', async () => {
    const item = seedClass();
    mockState.slots = [
      mockSlot({ classId: item.id, day: 3, start: '09:00', end: '10:00', room: 'M4' }),
      mockSlot({ classId: item.id, day: 4, start: '09:00', end: '10:00' }),
      mockSlot({ kind: 'lunch', title: 'Lunch', day: 3, start: '12:00', end: '12:45' }),
    ];
    renderStudio('/lesson-studio');
    const today = await screen.findByRole('list', { name: "Today's timetable" });
    expect(within(today).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      expect.stringContaining('9X Maths'),
      expect.stringContaining('Lunch'),
    ]);
    const stats = screen.getByRole('list', { name: 'Your day in numbers' });
    expect(within(stats).getByText('0 of 1')).toBeInTheDocument();
    expect(screen.getByText('0 of 2')).toBeInTheDocument();
    // A lesson opens its planning page (#1285); lunch is not a link.
    const plan = within(today).getByRole('link', { name: /Plan 9X Maths/ });
    expect(plan.getAttribute('href')).toMatch(new RegExp(`^/lesson-studio/plan\\?classId=${item.id}&slotId=`));
    expect(within(today).queryByRole('link', { name: /Lunch/ })).not.toBeInTheDocument();
  });
});

describe('My Timetable look (#1285)', () => {
  it('shows subject, class and room with a plan pill, and saves chosen colours', async () => {
    window.localStorage.clear();
    const item = seedClass();
    mockState.slots = [mockSlot({ classId: item.id, day: 3, start: '09:00', end: '10:00', room: 'M4', period: 'P1' })];
    const { user } = renderStudio('/lesson-studio/timetable');
    const lesson = within(await screen.findByRole('table', { name: 'Week timetable' })).getByRole('button', { name: /Mathematics · 9X Maths/ });
    expect(lesson).toHaveTextContent('09:00–10:00 · M4');
    expect(lesson).toHaveTextContent('Needs planning');

    await user.click(screen.getByRole('button', { name: 'Colours' }));
    const panel = screen.getByRole('region', { name: 'Timetable colours' });
    expect(within(panel).getByRole('combobox', { name: 'Apply to' })).toHaveValue(item.id);
    await user.click(within(panel).getByRole('radio', { name: 'Green' }));
    await user.click(within(panel).getByRole('radio', { name: /Bold/ }));
    expect(within(panel).getByRole('radio', { name: 'Green' })).toHaveAttribute('aria-checked', 'true');
    await user.click(within(panel).getByRole('button', { name: 'Save colours' }));
    expect(await screen.findByText('Your timetable colours are saved.')).toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem('lessonStudio:timetableColours') ?? '{}')).toEqual({ [`class:${item.id}`]: { hue: 'green', shade: 'bold' } });
    window.localStorage.clear();
  });
});

const block = (over: Partial<Occurrence>): Occurrence => ({
  key: `${over.slotId ?? 's'}:${over.date ?? '2026-12-07'}`,
  slotId: 's',
  date: '2026-12-07',
  day: 1,
  start: '09:00',
  end: '10:00',
  kind: 'lesson',
  title: '9X',
  classId: 'c',
  className: '9X',
  subject: 'Maths',
  room: '',
  period: '',
  status: 'needs-planning',
  lessonId: null,
  ...over,
});

describe('School day helpers (#1268)', () => {
  const layout = (over: Partial<DayLayout> = {}): DayLayout => ({ ...STARTER_LAYOUT, ...over });

  it('places lessons from the start, with each break at its own time before the lesson it would cut into', () => {
    const periods = dayPeriods(layout({ lessons: 3, lessonMinutes: 60, start: '09:00', breaks: [{ kind: 'break', start: '10:30', minutes: 15 }] }), 1);
    expect(periods.map((period) => `${period.label} ${period.start}-${period.end}`)).toEqual([
      'P1 09:00-10:00',
      'Break 10:30-10:45',
      'P2 10:45-11:45',
      'P3 11:45-12:45',
    ]);
  });

  it('gives a day its own number of lessons when the days vary, and none on a closed day', () => {
    const varies = layout({ pattern: 'varies', perDay: [{ day: 5, lessons: 4 }] });
    expect(dayPeriods(varies, 5).filter((period) => period.kind === 'lesson')).toHaveLength(4);
    expect(dayPeriods(varies, 1).filter((period) => period.kind === 'lesson')).toHaveLength(6);
    expect(dayPeriods(layout({ perDay: [{ day: 5, lessons: 4 }] }), 5).filter((period) => period.kind === 'lesson')).toHaveLength(6);
    expect(dayPeriods(varies, 6)).toEqual([]);
  });

  it('explains what is wrong with a layout, and warns when lessons run past the end of the day', () => {
    expect(layoutProblem(layout())).toBe('');
    expect(layoutProblem(layout({ days: [] }))).toBe('Choose at least one school day.');
    expect(layoutProblem(layout({ end: '08:00' }))).toBe('The day must end after it starts.');
    expect(layoutProblem(layout({ lessons: 0 }))).toBe('Choose between 1 and 12 lessons a day.');
    expect(layoutProblem(layout({ pattern: 'varies', perDay: [{ day: 2, lessons: 13 }] }))).toBe('Choose between 1 and 12 lessons on Tuesday.');
    expect(layoutProblem(layout({ breaks: [{ kind: 'lunch', start: '14:30', minutes: 45 }] }))).toBe('Lunch at 14:30 is outside the school day.');
    expect(layoutOverrun(layout({ lessons: 8 }))).toBe('On Monday the lessons run to 16:25, after the day ends at 14:45.');
  });

  it('draws an empty week from the layout: period cells to fill, and break bands', () => {
    const days = visibleDays('2026-12-07', [], layout());
    const rows = buildWeekGrid([], days, undefined, layout());
    expect(rows.filter((row) => row.band).map((row) => row.band?.label)).toEqual(['Break', 'Lunch']);
    // The now line inside a break splits it; the band carries on, labelled once.
    const split = buildWeekGrid([], days, { date: '2026-12-09', time: '10:30' }, layout()).filter((row) => row.band?.kind === 'break');
    expect(split.map((row) => [row.start, row.bandStart])).toEqual([
      ['10:25', true],
      ['10:30', false],
    ]);
    expect(rows.filter((row) => row.period).map((row) => row.period)).toEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6']);
    const first = rows[0]?.cells[0];
    expect(first).toMatchObject({ kind: 'free', period: { label: 'P1', start: '08:45', end: '09:35' } });
    expect(visibleDays('2026-12-07', [], layout({ days: [1, 6] }))).toHaveLength(7);
    // A short Friday, over before lunch, still has the lunch band across the week.
    const short = layout({ pattern: 'varies', perDay: [{ day: 5, lessons: 4 }] });
    expect(buildWeekGrid([], days, undefined, short).filter((row) => row.band).map((row) => row.band?.label)).toEqual(['Break', 'Lunch']);
  });
});

describe('Timetable helpers', () => {
  it('builds rows from block edges, spans blocks across them, and adds the now edge', () => {
    const days = ['2026-12-07', '2026-12-08'];
    const rows = buildWeekGrid(
      [
        block({ slotId: 'a', start: '09:00', end: '10:40' }),
        block({ slotId: 'b', date: '2026-12-08', day: 2, start: '09:50', end: '10:40' }),
        block({ slotId: 'c', date: '2026-12-08', day: 2, start: '10:00', end: '11:00' }),
      ],
      days,
      { date: '2026-12-08', time: '10:15' },
    );
    expect(rows.map((row) => row.start)).toEqual(['09:00', '09:50', '10:00', '10:15', '10:40']);
    expect(rows[0]?.cells[0]).toMatchObject({ kind: 'blocks', span: 4 });
    expect(rows[1]?.cells[0]).toEqual({ kind: 'covered' });
    expect(rows[1]?.cells[1]).toMatchObject({ kind: 'blocks', span: 4 });
    expect(rows[1]?.cells[1]?.kind === 'blocks' && rows[1].cells[1].items).toHaveLength(2);
    expect(rows[0]?.cells[1]).toEqual({ kind: 'free' });
    expect(rows.find((row) => row.now)?.start).toBe('10:15');
    expect(buildWeekGrid([], days)).toEqual([]);
  });

  it('shows the weekend only when something is on it', () => {
    expect(visibleDays('2026-12-07', [block({})])).toHaveLength(5);
    expect(visibleDays('2026-12-07', [block({ day: 6, date: '2026-12-12' })])).toHaveLength(7);
  });

  it('moves the end with the start, keeping the block’s length', () => {
    expect(endAfterMove({ start: '09:00', end: '10:00' }, '14:00', 50)).toBe('15:00');
    expect(endAfterMove({ start: '09:00', end: '09:30' }, '13:15', 60)).toBe('13:45');
    // No length yet (or an end before the start): the lesson length.
    expect(endAfterMove({ start: '', end: '10:00' }, '14:00', 50)).toBe('14:50');
    expect(endAfterMove({ start: '14:00', end: '10:00' }, '11:00', 60)).toBe('12:00');
    expect(endAfterMove({ start: '09:00', end: '10:00' }, '', 60)).toBe('10:00');
  });

  it('labels ranges, lengths and the time where the teacher is', () => {
    expect(rangeLabel('2026-12-28', '2027-01-03')).toBe('28 December 2026 – 3 January 2027');
    expect(rangeLabel('2026-11-30', '2026-12-06')).toBe('30 November – 6 December 2026');
    expect(lengthLabel('09:00', '10:30')).toBe('1 hr 30 min');
    expect(lengthLabel('09:00', '09:50')).toBe('50 min');
    expect(nowIn('Asia/Dubai', new Date('2026-12-08T21:30:00Z'))).toEqual({ date: '2026-12-09', time: '01:30' });
  });
});
