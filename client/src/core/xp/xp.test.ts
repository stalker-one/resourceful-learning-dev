import { describe, expect, it } from 'vitest';
import { levelFromXp, nextRewardState, ukWeekStartKey, weeklyGoalState, XP_PER_LEVEL } from './levels';
import { OFFICIAL_TROPHIES, trophyUnlocked } from './trophies';

describe('levelFromXp', () => {
  it('uses 500 XP bands that never reset', () => {
    expect(XP_PER_LEVEL).toBe(500);
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(499).level).toBe(1);
    expect(levelFromXp(499).rangeEnd).toBe(499);
    expect(levelFromXp(500).level).toBe(2);
    expect(levelFromXp(999).level).toBe(2);
    expect(levelFromXp(1000).level).toBe(3);
    expect(levelFromXp(1500).level).toBe(4);
    expect(levelFromXp(2000).level).toBe(5);
    expect(levelFromXp(1250).into).toBe(250);
    expect(levelFromXp(1250).percent).toBe(50);
  });
});

describe('official trophies', () => {
  it('lists the five product trophies', () => {
    expect(OFFICIAL_TROPHIES.map((item) => item.id)).toEqual([
      'new-explorer',
      'quiz-champion',
      'unit-master',
      'streak-star',
      'xp-legend',
    ]);
  });

  it('unlocks only when the need is met', () => {
    const empty = { topics: 0, perfectQuizzes: 0, unitTests: 0, streak: 0, points: 0 };
    expect(trophyUnlocked({ topics: 1 }, empty)).toBe(false);
    expect(trophyUnlocked({ topics: 1 }, { ...empty, topics: 1 })).toBe(true);
    expect(trophyUnlocked({ streak: 14 }, { ...empty, streak: 13 })).toBe(false);
  });
});

describe('ukWeekStartKey', () => {
  it('returns the Monday of the UK week', () => {
    expect(ukWeekStartKey(new Date('2026-10-15T12:00:00Z'))).toBe('2026-10-12');
  });
});

describe('weekly goal and next reward', () => {
  it('marks the 300 XP goal and 2,000 XP reward without inventing totals', () => {
    expect(weeklyGoalState(180).reached).toBe(false);
    expect(weeklyGoalState(300).reached).toBe(true);
    expect(weeklyGoalState(300).bonus).toBe(50);
    expect(nextRewardState(1250).remaining).toBe(750);
    expect(nextRewardState(2000).reached).toBe(true);
  });
});
