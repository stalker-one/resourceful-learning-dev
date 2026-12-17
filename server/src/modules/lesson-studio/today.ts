/**
 * The Today dashboard (#1234, design slides 12–13).
 *
 *   GET /api/lesson-studio/today?date=YYYY-MM-DD
 *
 * One request for the whole landing page: who the teacher is, their profile, today's timetable and
 * every figure the cards show. Each figure is counted from real records (the timetable, #1236, and
 * the lessons planned for it); with nothing set up it answers zero and an empty list, and the page
 * shows its empty state.
 */

import { Router } from 'express';
import { z } from 'zod';
import User from '../../legacy/models/User.js';
import { validate } from '../../core/validation/index.js';
import { handle, ownerOf } from './access.js';
import { loadProfile, type ProfileView } from './profile.js';
import { addDays, occurrencesFor, weekStart, type Occurrence } from './timetable.js';

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const todayQuerySchema = z.object({
  date: z.string().regex(DATE, 'Use a YYYY-MM-DD date').optional(),
});

export type TodayStats = { lessonsToday: number; readyToday: number; needsPlanning: number; lessonsThisWeek: number };

export type TodaySummary = {
  date: string;
  teacher: { firstName: string };
  profile: ProfileView;
  stats: TodayStats;
  week: { ready: number; total: number };
  /** Today's timetable, every kind of block, in time order. */
  timetable: Occurrence[];
};

/** Today's date where the teacher is, as a calendar day. */
export function localDate(timezone: string, now = new Date()): string {
  try {
    return new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  } catch {
    return now.toISOString().slice(0, 10);
  }
}

export function firstNameOf(name: unknown): string {
  const first = String(name ?? '').trim().split(/\s+/)[0] ?? '';
  return first.slice(0, 40);
}

const isReady = (item: Occurrence) => item.status === 'ready' || item.status === 'taught';

/** The day's and the week's figures from the week's occurrences (Monday to Sunday). */
export function figures(week: Occurrence[], date: string): { stats: TodayStats; week: { ready: number; total: number } } {
  const lessons = week.filter((item) => item.kind === 'lesson');
  const today = lessons.filter((item) => item.date === date);
  const ready = lessons.filter(isReady).length;
  return {
    stats: {
      lessonsToday: today.length,
      readyToday: today.filter(isReady).length,
      needsPlanning: lessons.length - ready,
      lessonsThisWeek: lessons.length,
    },
    week: { ready, total: lessons.length },
  };
}

export async function buildToday(ownerId: string, requested?: string): Promise<TodaySummary> {
  const [profile, user] = await Promise.all([
    loadProfile(ownerId),
    User.findById(ownerId).select('name').lean(),
  ]);
  const date = requested ?? localDate(profile.timezone);
  const monday = weekStart(date);
  const week = await occurrencesFor(ownerId, monday, addDays(monday, 6));
  return {
    date,
    teacher: { firstName: firstNameOf((user as { name?: string } | null)?.name) },
    profile,
    ...figures(week, date),
    timetable: week.filter((item) => item.date === date),
  };
}

export function todayRoutes(router: Router): void {
  router.get(
    '/today',
    validate({ query: todayQuerySchema }),
    handle(async (req, res) => {
      const { date } = req.query as z.infer<typeof todayQuerySchema>;
      res.json(await buildToday(ownerOf(res), date));
    }),
  );
}
