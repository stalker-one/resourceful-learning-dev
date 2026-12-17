import type { ChildSummary } from './types';

const DAY_MS = 86_400_000;

export function lastActiveLabel(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'Not started yet';
  const then = new Date(iso);
  const minutes = Math.max(0, Math.round((now.getTime() - then.getTime()) / 60_000));
  if (minutes < 5) return 'Active now';
  if (minutes < 60) return `Active ${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `Active ${hours} h ago`;
  const days = Math.floor((now.getTime() - then.getTime()) / DAY_MS);
  if (days === 1) return 'Active yesterday';
  return `Active ${days} days ago`;
}

export function minutesLabel(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function goalPct(child: Pick<ChildSummary, 'weekMinutes' | 'weeklyGoalMinutes'>): number {
  if (child.weeklyGoalMinutes <= 0) return 0;
  return Math.min(100, Math.round((child.weekMinutes / child.weeklyGoalMinutes) * 100));
}

/**
 * An independent child needs a parent's look when they have gone quiet for three days or are
 * well behind their weekly goal late in the week. Supervised children are never flagged — the
 * parent is the one starting their sessions.
 */
export function needsAttention(child: ChildSummary, now: Date = new Date()): boolean {
  if (child.mode !== 'independent') return false;
  const quietDays = child.lastActiveAt ? (now.getTime() - new Date(child.lastActiveAt).getTime()) / DAY_MS : Infinity;
  if (quietDays >= 3) return true;
  const dayOfWeek = (now.getDay() + 6) % 7; // Monday = 0
  return dayOfWeek >= 3 && goalPct(child) < 40;
}

/** Learned this week or in the last seven days (#1071). */
export function isActive(child: Pick<ChildSummary, 'weekMinutes' | 'lastActiveAt'>, now: Date = new Date()): boolean {
  if (child.weekMinutes > 0) return true;
  if (!child.lastActiveAt) return false;
  return now.getTime() - new Date(child.lastActiveAt).getTime() < 7 * DAY_MS;
}

/**
 * On track this week (#1071). With a weekly goal: at the pace the days so far ask for (with some
 * slack), or the goal met. Without one: learning in the last two days. A goal is no longer
 * required to count as on track — a family without goals used to read "0 on track" for ever.
 */
export function isOnTrack(
  child: Pick<ChildSummary, 'weekMinutes' | 'weeklyGoalMinutes' | 'lastActiveAt'>,
  now: Date = new Date(),
): boolean {
  if (child.weeklyGoalMinutes > 0) {
    const daysSoFar = ((now.getDay() + 6) % 7) + 1; // Monday = 1
    const pace = child.weeklyGoalMinutes * (daysSoFar / 7) * 0.7;
    return child.weekMinutes >= pace || goalPct(child) >= 100;
  }
  if (!child.lastActiveAt) return false;
  return now.getTime() - new Date(child.lastActiveAt).getTime() < 2 * DAY_MS;
}

export function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] ?? name;
}

/** Whole hours as "3 hours"; otherwise same as `minutesLabel`. */
function compactDuration(minutes: number): string {
  if (minutes > 0 && minutes % 60 === 0) {
    const hours = minutes / 60;
    return hours === 1 ? '1 hour' : `${hours} hours`;
  }
  return minutesLabel(minutes);
}

/** Compact pair for the child card, e.g. `{ done: '0 min', goal: '3 hours' }`. */
export function weekGoalPair(child: Pick<ChildSummary, 'weekMinutes' | 'weeklyGoalMinutes'>): {
  done: string;
  goal: string;
} {
  return {
    done: compactDuration(child.weekMinutes),
    goal: compactDuration(child.weeklyGoalMinutes),
  };
}

export type ChildStatusTone = 'success' | 'warn' | 'info' | 'violet';

/** Soft status chip on the child card. */
export function childStatusBadge(
  child: ChildSummary,
  now: Date = new Date(),
): { label: string; tone: ChildStatusTone } {
  if (!child.lastActiveAt && child.weekMinutes === 0 && child.xp === 0) {
    return { label: 'Getting started', tone: 'success' };
  }
  if (needsAttention(child, now)) return { label: 'Needs a check-in', tone: 'warn' };
  if (goalPct(child) >= 100) return { label: 'Goal met', tone: 'success' };
  if (isOnTrack(child, now)) return { label: 'On track', tone: 'info' };
  if (child.weekMinutes === 0 && child.xp === 0) {
    return { label: 'Getting started', tone: 'success' };
  }
  return { label: 'A little behind', tone: 'warn' };
}

/** One-line nudge on the child card from real week/goal data. */
export function encourage(child: ChildSummary, now: Date = new Date()): { title: string; body: string } {
  const name = firstName(child.name);
  const pct = goalPct(child);
  const left = Math.max(0, child.weeklyGoalMinutes - child.weekMinutes);
  if (!child.lastActiveAt && child.weekMinutes === 0 && child.xp === 0) {
    return {
      title: "Let's get started!",
      body: `A little bit of practice each day can build ${name}'s habit.`,
    };
  }
  if (needsAttention(child, now)) {
    return {
      title: 'Time for a check-in',
      body: `A short session this week will help ${name} get back on track.`,
    };
  }
  if (pct >= 100) {
    return { title: 'Goal met!', body: `${name} hit this week's learning goal. Nice work.` };
  }
  if (pct >= 70) {
    return {
      title: 'Almost there!',
      body: `Just ${minutesLabel(left)} more to reach this week's goal.`,
    };
  }
  if (pct >= 40) {
    return { title: 'Good start!', body: 'Try to keep a steady routine this week to stay on track.' };
  }
  return {
    title: "Let's get started!",
    body: `A little bit of practice each day can build ${name}'s habit.`,
  };
}

/** Progress-page tip from real subjects / focus areas. */
export function progressTip(
  child: Pick<ChildSummary, 'name' | 'focusAreas'> & {
    subjects: Array<{ subject: string; progressPct: number }>;
  },
): string {
  const who = firstName(child.name);
  const ranked = [...child.subjects].sort((a, b) => b.progressPct - a.progressPct);
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];
  if (!best) return `${who} has not started any subjects yet. Open a topic together to get going.`;
  if (worst && best.subject !== worst.subject && best.progressPct - worst.progressPct >= 8) {
    return `${who} is doing well in ${best.subject}. A little extra practice in ${worst.subject} could make a big difference.`;
  }
  if (child.focusAreas[0]) {
    return `A little extra practice on ${child.focusAreas[0]} could help ${who} this week.`;
  }
  return `${who} is on track. Keep the weekly goal in sight.`;
}
