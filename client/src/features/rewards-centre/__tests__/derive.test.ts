import { describe, expect, it } from 'vitest';
import { DEFAULT_REWARDS } from '../catalogue';
import { buildRewardViews, rewardProgress } from '../derive';

describe('rewardProgress', () => {
  it('never invents XP and marks 2,000 XP as the tuition milestone', () => {
    expect(rewardProgress(1240, 2000)).toMatchObject({ remaining: 760, eligible: false, percent: 62 });
    expect(rewardProgress(2000, 2000).eligible).toBe(true);
  });
});

describe('catalogue', () => {
  it('keeps the seven product milestones in one configurable list', () => {
    expect(DEFAULT_REWARDS.map((item) => [item.id, item.requiredXp])).toEqual([
      ['new-explorer', 250],
      ['profile-banner', 500],
      ['quiz-champion-item', 1000],
      ['tuition-30', 2000],
      ['profile-theme', 3000],
      ['tuition-50', 5000],
      ['tuition-session', 10000],
    ]);
    expect(DEFAULT_REWARDS.find((item) => item.featured)?.discountPercent).toBe(30);
  });
});

describe('buildRewardViews', () => {
  it('unlocks by lifetime XP and keeps claimed rewards claimed', () => {
    const views = buildRewardViews(DEFAULT_REWARDS, 1240, [
      { id: 'c1', rewardId: 'new-explorer', studentId: 's1', status: 'claimed', claimedAt: '2026-10-01T00:00:00.000Z' },
    ]);
    expect(views.find((item) => item.id === 'new-explorer')?.status).toBe('claimed');
    expect(views.find((item) => item.id === 'quiz-champion-item')?.status).toBe('unlocked');
    expect(views.find((item) => item.id === 'tuition-30')?.status).toBe('locked');
  });
});
