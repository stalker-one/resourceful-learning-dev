/** Lifetime XP per level. Levels never reset (#338). */
export const XP_PER_LEVEL = 500;
export const WEEKLY_GOAL_XP = 300;
export const WEEKLY_GOAL_BONUS = 50;
export const NEXT_REWARD_XP = 2000;

export type LevelProgress = {
  level: number;
  into: number;
  need: number;
  percent: number;
  nextLevel: number;
  rangeStart: number;
  rangeEnd: number;
};

export function levelFromXp(total: number): LevelProgress {
  const xp = Math.max(0, Math.floor(total || 0));
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const into = xp % XP_PER_LEVEL;
  return {
    level,
    into,
    need: XP_PER_LEVEL,
    percent: (into / XP_PER_LEVEL) * 100,
    nextLevel: level + 1,
    rangeStart: (level - 1) * XP_PER_LEVEL,
    rangeEnd: level * XP_PER_LEVEL - 1,
  };
}

/** Monday 00:00 Europe/London as YYYY-MM-DD. */
export function ukWeekStartKey(now = new Date()): string {
  const london = new Date(now.toLocaleString('en-US', { timeZone: 'Europe/London' }));
  const day = london.getDay();
  const offset = day === 0 ? -6 : 1 - day;
  london.setDate(london.getDate() + offset);
  const y = london.getFullYear();
  const m = String(london.getMonth() + 1).padStart(2, '0');
  const d = String(london.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function weeklyGoalState(weekXp: number) {
  const earned = Math.max(0, Math.floor(weekXp || 0));
  return {
    earned,
    target: WEEKLY_GOAL_XP,
    bonus: WEEKLY_GOAL_BONUS,
    percent: Math.min(100, (earned / WEEKLY_GOAL_XP) * 100),
    reached: earned >= WEEKLY_GOAL_XP,
  };
}

export function nextRewardState(total: number) {
  const xp = Math.max(0, Math.floor(total || 0));
  return {
    target: NEXT_REWARD_XP,
    remaining: Math.max(0, NEXT_REWARD_XP - xp),
    reached: xp >= NEXT_REWARD_XP,
  };
}
