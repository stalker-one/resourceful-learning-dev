/**
 * Calendar-day arithmetic on YYYY-MM-DD keys.
 *
 * Everything is done in UTC, because these are days on a wall calendar rather than instants: a
 * local-time sum loses a day either side of the clock change, and exam season starts just after
 * one. Keys compare as strings, so "before" is `<`.
 */
const DAY_MS = 86_400_000;

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const DAY_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_LONG = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

const utc = (key: string) => new Date(`${key}T00:00:00Z`);

export function addDays(key: string, days: number): string {
  return new Date(utc(key).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** 0 for Monday to 6 for Sunday. */
export function weekdayIndex(key: string): number {
  return (utc(key).getUTCDay() + 6) % 7;
}

export function mondayOf(key: string): string {
  return addDays(key, -weekdayIndex(key));
}

export function daysFrom(key: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => addDays(key, index));
}

/** Today in the UK, which is where the exam hall is. */
export function todayKey(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

type Span = { startDate: string; endDate: string };

export const within = (span: Span, key: string) => key >= span.startDate && key <= span.endDate;

export function clamp(span: Span, key: string): string {
  if (key < span.startDate) return span.startDate;
  if (key > span.endDate) return span.endDate;
  return key;
}

/** The plan to open with: the one on now, else the next one, else the last. Plans come in date order. */
export function openingPlan<T extends Span>(plans: T[], today: string): T | undefined {
  return plans.find((plan) => plan.endDate >= today) ?? plans[plans.length - 1];
}

/** The Mondays of every calendar week the plan touches. */
export function weeksOf(span: Span): string[] {
  const weeks: string[] = [];
  for (let monday = mondayOf(span.startDate); monday <= span.endDate; monday = addDays(monday, 7)) weeks.push(monday);
  return weeks;
}

/** The months the plan touches, as YYYY-MM. */
export function monthsOf(span: Span): string[] {
  const first = span.startDate.slice(0, 7);
  const last = span.endDate.slice(0, 7);
  const months: string[] = [];
  for (let key = first; key <= last; ) {
    months.push(key);
    const year = Number(key.slice(0, 4));
    const month = Number(key.slice(5, 7));
    key = month === 12 ? `${year + 1}-01` : `${year}-${String(month + 1).padStart(2, '0')}`;
  }
  return months;
}

const dayOf = (key: string) => Number(key.slice(8, 10));
const monthName = (key: string) => MONTHS[Number(key.slice(5, 7)) - 1] ?? '';

/** "May 2027" from YYYY-MM or YYYY-MM-DD. */
export const monthLabel = (key: string) => `${monthName(key)} ${key.slice(0, 4)}`;
/** "10 May" */
export const dayMonth = (key: string) => `${dayOf(key)} ${monthName(key).slice(0, 3)}`;
/** "Thu 13 May" */
export const shortDay = (key: string) => `${DAY_SHORT[weekdayIndex(key)]} ${dayMonth(key)}`;
/** "Thursday 13 May" */
export const longDay = (key: string) => `${DAY_LONG[weekdayIndex(key)]} ${dayOf(key)} ${monthName(key)}`;

/** "10 May – 18 June 2027", repeating the year only when it changes. */
export function rangeLabel({ startDate, endDate }: Span): string {
  const start = `${dayOf(startDate)} ${monthName(startDate)}`;
  const end = `${dayOf(endDate)} ${monthName(endDate)} ${endDate.slice(0, 4)}`;
  if (startDate === endDate) return end;
  return startDate.slice(0, 4) === endDate.slice(0, 4) ? `${start} – ${end}` : `${start} ${startDate.slice(0, 4)} – ${end}`;
}

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Minutes past midnight; NaN when it is not HH:MM. */
export function toMinutes(time: string): number {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  return match ? Number(match[1]) * 60 + Number(match[2]) : NaN;
}

export function toTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}

/** "9:00 am" */
export function clock(minutes: number): string {
  const hour = Math.floor(minutes / 60) % 24;
  return `${hour % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${hour < 12 ? 'am' : 'pm'}`;
}

export const timeRange = (time: string, duration: number) => `${clock(toMinutes(time))} - ${clock(toMinutes(time) + duration)}`;

/** "1 hr 45 min" */
export function durationLabel(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return [hours ? `${hours} hr` : '', rest ? `${rest} min` : ''].filter(Boolean).join(' ') || '0 min';
}
