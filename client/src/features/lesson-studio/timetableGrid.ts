/**
 * My Timetable helpers (#1236): calendar days as YYYY-MM-DD strings (worked in UTC so no time
 * zone can shift them), and the week grid.
 *
 * The week grid is a table, not absolutely placed boxes: its rows are the times the teacher's own
 * blocks start and end, and a block spans its rows with `rowSpan`. So a 50-minute lesson sits in
 * exactly the rows it covers, with no inline positioning. The time now is added as one more row
 * edge in the current week, and the now line is drawn along that edge.
 */

import type { BreakKind, DayLayout, Occurrence, SlotKind } from './types';

const toUtc = (date: string) => new Date(`${date}T00:00:00Z`);

export const addDays = (date: string, days: number): string => {
  const next = toUtc(date);
  next.setUTCDate(next.getUTCDate() + days);
  return next.toISOString().slice(0, 10);
};

/** ISO weekday: Monday 1 … Sunday 7. */
export const isoDay = (date: string): number => ((toUtc(date).getUTCDay() + 6) % 7) + 1;

export const weekStart = (date: string): string => addDays(date, 1 - isoDay(date));

export const weekDays = (monday: string, count = 7): string[] => Array.from({ length: count }, (_, i) => addDays(monday, i));

/** Today's date and time where the teacher is. */
export function nowIn(timezone: string, at = new Date()): { date: string; time: string } {
  const parts = (zone: string | undefined) =>
    Object.fromEntries(
      new Intl.DateTimeFormat('en-GB', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
        .formatToParts(at)
        .map((part) => [part.type, part.value]),
    );
  let p: Record<string, string>;
  try {
    p = parts(timezone);
  } catch {
    p = parts(undefined);
  }
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export const dayName = (day: number): string => DAY_NAMES[day - 1] ?? '';

const formatUtc = (date: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', ...options }).format(toUtc(date));

/** "Mon 7 Dec", or the long form "Wednesday 9 December" (no comma, the UK house style). */
export function dayLabel(date: string, long = false): string {
  const weekday = formatUtc(date, { weekday: long ? 'long' : 'short' });
  return `${weekday} ${formatUtc(date, { day: 'numeric', month: long ? 'long' : 'short' })}`;
}

/** "7 – 13 December 2026", "28 December 2026 – 3 January 2027". */
export function rangeLabel(from: string, to: string): string {
  const format = formatUtc;
  if (from === to) return `${dayLabel(from, true)} ${from.slice(0, 4)}`;
  const sameYear = from.slice(0, 4) === to.slice(0, 4);
  const sameMonth = sameYear && from.slice(5, 7) === to.slice(5, 7);
  const start = format(from, sameMonth ? { day: 'numeric' } : sameYear ? { day: 'numeric', month: 'long' } : { day: 'numeric', month: 'long', year: 'numeric' });
  return `${start} – ${format(to, { day: 'numeric', month: 'long', year: 'numeric' })}`;
}

export const minutesOf = (time: string): number => {
  const [h, m] = time.split(':').map(Number);
  return (h ?? 0) * 60 + (m ?? 0);
};

export const clockOf = (minutes: number): string => {
  const bounded = Math.max(0, Math.min(minutes, 23 * 60 + 59));
  return `${String(Math.floor(bounded / 60)).padStart(2, '0')}:${String(bounded % 60).padStart(2, '0')}`;
};

/**
 * The end once the start moves (#1261): the block keeps its length, so a one-hour lesson moved
 * to 14:00 ends at 15:00. With no sensible length yet (no end, or an end before the start), the
 * lesson length is used.
 */
export function endAfterMove(current: { start: string; end: string }, start: string, fallback: number): string {
  if (!start) return current.end;
  const length = current.start && current.end ? minutesOf(current.end) - minutesOf(current.start) : 0;
  return clockOf(minutesOf(start) + (length > 0 ? length : fallback));
}

export const KIND_LABELS: Record<SlotKind, string> = {
  lesson: 'Lesson',
  planning: 'Planning time',
  lunch: 'Lunch',
  meeting: 'Meeting',
  other: 'Other',
};

export const SLOT_KINDS = Object.keys(KIND_LABELS) as SlotKind[];

/**
 * The days a week shows: Monday to Friday, plus the weekend when something is on it or the
 * school is open then.
 */
export function visibleDays(monday: string, items: Occurrence[], layout: DayLayout | null = null): string[] {
  const weekend = items.some((item) => item.day >= 6) || Boolean(layout?.days.some((day) => day >= 6));
  return weekDays(monday, weekend ? 7 : 5);
}

// --- The school day (#1268) ----------------------------------------------------------------------

export const DEFAULT_SCHOOL_DAYS = [1, 2, 3, 4, 5];

/** A first layout to start from: a typical secondary day. */
export const STARTER_LAYOUT: DayLayout = {
  start: '08:45',
  end: '14:45',
  days: DEFAULT_SCHOOL_DAYS,
  lessons: 6,
  lessonMinutes: 50,
  pattern: 'same',
  perDay: [],
  breaks: [
    { kind: 'break', start: '10:25', minutes: 15 },
    { kind: 'lunch', start: '12:20', minutes: 45 },
  ],
};

export const BREAK_LABELS: Record<BreakKind, string> = { break: 'Break', lunch: 'Lunch' };

export type LessonPeriod = { kind: 'lesson'; number: number; label: string; start: string; end: string };
export type BreakPeriod = { kind: BreakKind; label: string; start: string; end: string; minutes: number };
export type Period = LessonPeriod | BreakPeriod;

/** How many lessons a school day has: its own number when the days vary. */
export function lessonsOn(layout: DayLayout, day: number): number {
  if (!layout.days.includes(day)) return 0;
  const own = layout.pattern === 'varies' ? layout.perDay.find((item) => item.day === day) : undefined;
  return own?.lessons ?? layout.lessons;
}

/**
 * One day's periods in order. Lessons follow each other from the start of the day; a break or
 * lunch sits at its own time, placed before the first lesson that would run into it (so any gap
 * before it is free time). Breaks after the last lesson are left out: the teaching day is over.
 */
export function dayPeriods(layout: DayLayout, day: number): Period[] {
  const count = lessonsOn(layout, day);
  const breaks = [...layout.breaks].sort((a, b) => a.start.localeCompare(b.start));
  const out: Period[] = [];
  let now = minutesOf(layout.start);
  let next = 0;
  for (let number = 1; number <= count; number += 1) {
    while (next < breaks.length && minutesOf(breaks[next].start) < now + layout.lessonMinutes) {
      const item = breaks[next];
      next += 1;
      const from = Math.max(now, minutesOf(item.start));
      out.push({ kind: item.kind, label: BREAK_LABELS[item.kind], start: clockOf(from), end: clockOf(from + item.minutes), minutes: item.minutes });
      now = from + item.minutes;
    }
    out.push({ kind: 'lesson', number, label: `P${number}`, start: clockOf(now), end: clockOf(now + layout.lessonMinutes) });
    now += layout.lessonMinutes;
  }
  return out;
}

/** When a day's last lesson ends, or '' on a day the school is closed. */
export const lastLessonEnds = (layout: DayLayout, day: number): string => dayPeriods(layout, day).at(-1)?.end ?? '';

/** What is wrong with a layout before it is saved, in the teacher's words. */
export function layoutProblem(layout: DayLayout): string {
  if (!layout.days.length) return 'Choose at least one school day.';
  if (!layout.start || !layout.end || layout.end <= layout.start) return 'The day must end after it starts.';
  const tooMany = (count: number) => count < 1 || count > 12;
  if (tooMany(layout.lessons)) return 'Choose between 1 and 12 lessons a day.';
  const odd = layout.pattern === 'varies' ? layout.perDay.find((item) => layout.days.includes(item.day) && tooMany(item.lessons)) : undefined;
  if (odd) return `Choose between 1 and 12 lessons on ${dayName(odd.day)}.`;
  if (layout.lessonMinutes < 10 || layout.lessonMinutes > 180) return 'A lesson must be between 10 and 180 minutes.';
  const length = layout.breaks.find((item) => item.minutes < 5 || item.minutes > 120);
  if (length) return `${BREAK_LABELS[length.kind]} must be between 5 and 120 minutes.`;
  const outside = layout.breaks.find((item) => item.start < layout.start || minutesOf(item.start) + item.minutes > minutesOf(layout.end));
  if (outside) return `${BREAK_LABELS[outside.kind]} at ${outside.start} is outside the school day.`;
  return '';
}

/** A gentle warning: a day whose lessons run past the end of the day. */
export function layoutOverrun(layout: DayLayout): string {
  for (const day of layout.days) {
    const ends = lastLessonEnds(layout, day);
    if (ends && ends > layout.end) return `On ${dayName(day)} the lessons run to ${ends}, after the day ends at ${layout.end}.`;
  }
  return '';
}

export type GridCell =
  | { kind: 'free'; period?: LessonPeriod }
  | { kind: 'covered' }
  | { kind: 'blocks'; span: number; items: Occurrence[] };

export type GridRow = {
  start: string;
  end: string;
  now: boolean;
  cells: GridCell[];
  /** The period starting on this row on some school day, for the time column (#1268). */
  period?: string;
  /**
   * A break or lunch across every school day shown, with nothing else on: drawn as a band. A
   * break split by the now line spans several rows; only its first row (`bandStart`) is labelled.
   */
  band?: BreakPeriod;
  bandStart?: boolean;
};

/**
 * Rows between consecutive block edges; for each day, overlapping blocks share one cell that
 * spans every row they cover. `now` (when it falls in the shown days and hours) adds an edge.
 * With a school day layout (#1268) its periods add edges too: a free cell where a lesson period
 * starts carries that period, and a break or lunch with nothing on it becomes a band.
 */
export function buildWeekGrid(items: Occurrence[], days: string[], now?: { date: string; time: string }, layout: DayLayout | null = null): GridRow[] {
  const shown = items.filter((item) => days.includes(item.date));
  const periods = days.map((date) => (layout ? dayPeriods(layout, isoDay(date)) : []));
  if (!shown.length && !periods.some((list) => list.length)) return [];
  const edges = new Set<string>();
  shown.forEach((item) => {
    edges.add(item.start);
    edges.add(item.end);
  });
  periods.flat().forEach((period) => {
    edges.add(period.start);
    edges.add(period.end);
  });
  const sorted = [...edges].sort();
  const first = sorted[0] ?? '';
  const last = sorted[sorted.length - 1] ?? '';
  const nowEdge = now && days.includes(now.date) && now.time > first && now.time < last ? now.time : '';
  if (nowEdge) edges.add(nowEdge);
  const bounds = [...edges].sort();

  const rows: GridRow[] = bounds.slice(0, -1).map((start, index) => ({
    start,
    end: bounds[index + 1] ?? start,
    now: start === nowEdge,
    cells: days.map(() => ({ kind: 'free' }) as GridCell),
  }));

  days.forEach((date, column) => {
    const today = shown.filter((item) => item.date === date).sort((a, b) => a.start.localeCompare(b.start) || a.end.localeCompare(b.end));
    const clusters: Array<{ start: string; end: string; items: Occurrence[] }> = [];
    for (const item of today) {
      const open = clusters[clusters.length - 1];
      if (open && item.start < open.end) {
        open.items.push(item);
        if (item.end > open.end) open.end = item.end;
      } else {
        clusters.push({ start: item.start, end: item.end, items: [item] });
      }
    }
    for (const cluster of clusters) {
      const from = bounds.indexOf(cluster.start);
      const to = bounds.indexOf(cluster.end);
      const startRow = rows[from];
      if (!startRow) continue;
      startRow.cells[column] = { kind: 'blocks', span: to - from, items: cluster.items };
      for (let row = from + 1; row < to; row += 1) {
        const covered = rows[row];
        if (covered) covered.cells[column] = { kind: 'covered' };
      }
    }
  });

  if (layout) {
    const open = days.map((date) => layout.days.includes(isoDay(date)));
    periods.forEach((list, column) => {
      for (const period of list) {
        const row = rows.find((item) => item.start === period.start);
        if (!row) continue;
        if (period.kind === 'lesson') {
          row.period = row.period ?? period.label;
          if (row.cells[column]?.kind === 'free') row.cells[column] = { kind: 'free', period };
        }
      }
    });
    for (const row of rows) {
      const breaks = periods.map((list) => list.find((period): period is BreakPeriod => period.kind !== 'lesson' && period.start <= row.start && row.end <= period.end));
      const first = breaks.find(Boolean);
      // A day whose lessons are over (a short Friday) does not stop the band.
      const over = (column: number) => (periods[column]?.at(-1)?.end ?? '') <= row.start;
      const everywhere = open.every((isOpen, column) => !isOpen || breaks[column]?.start === first?.start || over(column));
      const empty = row.cells.every((cell) => cell.kind === 'free');
      if (first && everywhere && empty) {
        row.band = first;
        row.bandStart = first.start === row.start;
      }
    }
  }
  return rows;
}

/** Occurrences by date, in date order, only dates that have something. */
export function byDate(items: Occurrence[]): Array<{ date: string; items: Occurrence[] }> {
  const groups = new Map<string, Occurrence[]>();
  for (const item of items) groups.set(item.date, [...(groups.get(item.date) ?? []), item]);
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([date, list]) => ({ date, items: list }));
}

/** "50 min", "1 hr 30 min". */
export function lengthLabel(start: string, end: string): string {
  const total = minutesOf(end) - minutesOf(start);
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes} min`;
  return minutes ? `${hours} hr ${minutes} min` : `${hours} hr`;
}

/**
 * Where a timetabled lesson is planned: its saved lesson, or a new plan for that class, slot and
 * date. Null for breaks and blocks without a class.
 */
export function planPathOf(item: Pick<Occurrence, 'kind' | 'classId' | 'slotId' | 'date' | 'lessonId'>, root: string): string | null {
  if (item.kind !== 'lesson' || !item.classId) return null;
  if (item.lessonId) return `${root}/lessons/${item.lessonId}/plan`;
  return `${root}/plan?${new URLSearchParams({ classId: item.classId, slotId: item.slotId, date: item.date }).toString()}`;
}
