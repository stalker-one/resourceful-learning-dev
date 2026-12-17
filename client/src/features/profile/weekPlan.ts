/**
 * "Plan my week" (#1031): a student picks a few subjects, how many sessions and how long, and the
 * sessions are spread over the rest of the week for them — instead of adding them one by one
 * through the five-step form.
 *
 * Kept pure (no storage, no clock beyond what it is given) so the spreading is tested on its own.
 */

import { dateKey } from './utils';

export type WeekPlanChoices = {
  subjects: string[];
  sessions: number;
  minutes: number;
  /** `HH:MM` on a school day. */
  time: string;
};

export type PlannedSession = {
  type: 'other';
  date: string;
  time: string;
  duration: number;
  activity: string;
  subject: string;
  topic: string;
};

/** Weekend sessions start in the morning rather than after school. */
const WEEKEND_TIME = '10:00';

/**
 * Sessions for the days of `weekDays` from `todayKey` on. Sunday is a rest day unless there are
 * more sessions than the other days left; days already holding plans are used last; subjects take
 * turns so no subject gets every session.
 */
export function planWeek(
  choices: WeekPlanChoices,
  weekDays: Date[],
  todayKey: string,
  existingByDate: Record<string, unknown[]>,
): PlannedSession[] {
  const subjects = choices.subjects.map((s) => s.trim()).filter(Boolean);
  const count = Math.max(0, Math.floor(choices.sessions));
  if (!subjects.length || !count) return [];

  const ahead = weekDays.filter((day) => dateKey(day) >= todayKey);
  if (!ahead.length) return [];
  const restDays = ahead.filter((day) => day.getDay() !== 0);
  const pool = count <= restDays.length && restDays.length ? restDays : ahead;

  // Spread evenly through the week, then prefer the quieter of neighbouring candidates.
  const busy = (day: Date) => (existingByDate[dateKey(day)] ?? []).length;
  const ordered = [...pool].sort((a, b) => busy(a) - busy(b) || a.getTime() - b.getTime());
  const days: Date[] = [];
  if (count <= pool.length) {
    const quiet = new Set(ordered.slice(0, count).map(dateKey));
    // Keep the even spacing when nothing is planned yet; otherwise the quietest days win.
    const even = Array.from({ length: count }, (_, i) => pool[Math.floor((i * pool.length) / count)]!);
    const anyBusy = pool.some((day) => busy(day) > 0);
    days.push(...(anyBusy ? pool.filter((day) => quiet.has(dateKey(day))) : even));
  } else {
    for (let i = 0; i < count; i += 1) days.push(pool[i % pool.length]!);
    days.sort((a, b) => a.getTime() - b.getTime());
  }

  return days.map((day, i) => {
    const subject = subjects[i % subjects.length]!;
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    return {
      type: 'other' as const,
      date: dateKey(day),
      time: weekend ? WEEKEND_TIME : choices.time,
      duration: choices.minutes,
      activity: 'Practice',
      subject,
      topic: `${subject} revision`,
    };
  });
}
