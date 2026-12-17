/**
 * Age-scaled weekly learning goals for Add / Manage child (#422).
 * Hours rise with year group; "Stay Consistent" is the recommended default.
 */

export type GoalPresetId = 'habit' | 'consistent' | 'push';

export type GoalPreset = {
  id: GoalPresetId;
  title: string;
  badge: string;
  /** Weekly target in minutes. */
  minutes: number;
};

export type GoalBand = {
  /** Human label for the tip, e.g. "Year 9". */
  label: string;
  habitHours: number;
  consistentHours: number;
  pushHours: number;
};

const DAYS_PER_WEEK = 6;

/** Parse a year number from hub labels like "Year 9", "Y10", "Year 12". */
export function yearNumberFromGroup(yearGroup: string): number | null {
  const match = String(yearGroup || '').match(/(\d{1,2})/);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isFinite(n) ? n : null;
}

/**
 * Educator-informed bands from the Recommended Weekly Learning Goals chart (#422).
 * Hours are additional RL time alongside school lessons and homework.
 *
 * | Years     | Habit | Consistent | Push |
 * |-----------|-------|------------|------|
 * | 1–2       | 0.5h  | 1h         | 1.5h |
 * | 3–5       | 1h    | 1.5h       | 2.5h |
 * | 6         | 1.5h  | 2h         | 3h   |
 * | 7–8       | 1.5h  | 2.5h       | 4h   |
 * | 9         | 2h    | 3h         | 5h   |
 * | 10–11+    | 3h    | 5h         | 8h   |
 */
export function bandForYearGroup(yearGroup: string): GoalBand {
  const trimmed = String(yearGroup || '').trim();
  const n = yearNumberFromGroup(trimmed);
  const label = trimmed || 'this year group';

  if (n == null) {
    if (/reception|nursery|eyfs|foundation/i.test(trimmed)) {
      return { label: trimmed || 'Reception', habitHours: 0.5, consistentHours: 1, pushHours: 1.5 };
    }
    // No year yet — Year 9 mid-band defaults from the chart.
    return { label: 'your child', habitHours: 2, consistentHours: 3, pushHours: 5 };
  }

  if (n <= 2) return { label, habitHours: 0.5, consistentHours: 1, pushHours: 1.5 };
  if (n <= 5) return { label, habitHours: 1, consistentHours: 1.5, pushHours: 2.5 };
  if (n === 6) return { label, habitHours: 1.5, consistentHours: 2, pushHours: 3 };
  if (n <= 8) return { label, habitHours: 1.5, consistentHours: 2.5, pushHours: 4 };
  if (n === 9) return { label, habitHours: 2, consistentHours: 3, pushHours: 5 };
  // Year 10–11 (GCSE) and post-16 use the top chart band.
  return { label, habitHours: 3, consistentHours: 5, pushHours: 8 };
}

function hoursToMinutes(hours: number): number {
  return Math.round(hours * 60);
}

export function presetsForYearGroup(yearGroup: string): GoalPreset[] {
  const band = bandForYearGroup(yearGroup);
  return [
    {
      id: 'habit',
      title: 'Light',
      badge: 'Great for starting',
      minutes: hoursToMinutes(band.habitHours),
    },
    {
      id: 'consistent',
      title: 'Regular',
      badge: 'Recommended',
      minutes: hoursToMinutes(band.consistentHours),
    },
    {
      id: 'push',
      title: 'Challenge',
      badge: 'For extra progress',
      minutes: hoursToMinutes(band.pushHours),
    },
  ];
}

export function recommendedMinutes(yearGroup: string): number {
  return presetsForYearGroup(yearGroup).find((p) => p.id === 'consistent')!.minutes;
}

/** Match a stored minutes value to a preset, or `custom`. */
export function matchPreset(yearGroup: string, minutes: number): GoalPresetId | 'custom' {
  const hit = presetsForYearGroup(yearGroup).find((p) => p.minutes === minutes);
  return hit?.id ?? 'custom';
}

export function formatWeeklyHours(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} minutes a week`;
  }
  const hours = minutes / 60;
  if (Number.isInteger(hours)) {
    return `${hours} hour${hours === 1 ? '' : 's'} a week`;
  }
  // Half-hours: "1.5 hours a week"
  const pretty = Number.isInteger(hours * 2) ? hours.toFixed(1) : String(hours);
  return `${pretty} hours a week`;
}

/** "~20 mins a day (6 days)" from a weekly minute total. */
export function formatDailyHint(minutes: number): string {
  const perDay = Math.max(1, Math.round(minutes / DAYS_PER_WEEK));
  return `~${perDay} mins a day (${DAYS_PER_WEEK} days)`;
}

/** Custom goal stepper (#422): 30-minute steps, 30 min … 20 hours. */
export const CUSTOM_GOAL_STEP = 30;
export const CUSTOM_GOAL_MIN = 30;
export const CUSTOM_GOAL_MAX = 20 * 60;

export function clampCustomMinutes(minutes: number): number {
  const stepped = Math.round(minutes / CUSTOM_GOAL_STEP) * CUSTOM_GOAL_STEP;
  return Math.min(CUSTOM_GOAL_MAX, Math.max(CUSTOM_GOAL_MIN, stepped));
}

/** "4 hours 30 minutes" for the custom stepper display. */
export function formatDurationParts(minutes: number): string {
  const total = clampCustomMinutes(minutes);
  const hours = Math.floor(total / 60);
  const mins = total % 60;
  if (hours === 0) return `${mins} minutes`;
  if (mins === 0) return `${hours} hour${hours === 1 ? '' : 's'}`;
  return `${hours} hour${hours === 1 ? '' : 's'} ${mins} minutes`;
}

/** "Around 45 minutes a day, 6 days a week." */
export function formatSuggestedRoutine(minutes: number): string {
  const perDay = Math.max(1, Math.round(clampCustomMinutes(minutes) / DAYS_PER_WEEK));
  return `Around ${perDay} minutes a day, ${DAYS_PER_WEEK} days a week.`;
}
