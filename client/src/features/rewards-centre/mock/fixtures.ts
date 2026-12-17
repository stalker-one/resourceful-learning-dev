import { DEFAULT_REWARDS } from '../catalogue';
import type { RewardAuditEvent, RewardClaim, RewardDefinition, UnlockAuditExample } from '../types';

export const mockRewards: RewardDefinition[] = DEFAULT_REWARDS.map((item) => ({ ...item }));

export const mockClaims: RewardClaim[] = [];

export const mockUnlockExample: UnlockAuditExample = {
  studentId: 'usr_mock_student',
  activityType: 'skill_quest.topic_completed',
  activityId: 'topic_fractions_intro',
  xpAwarded: 85,
  totalXp: 2000,
  milestoneId: 'xp-2000',
  rewardId: 'tuition-30',
  unlockedAt: '2026-10-15T11:00:00.000Z',
};

export const mockAudit: RewardAuditEvent[] = [
  {
    id: 'evt_unlock_tuition_30',
    at: '2026-10-15T11:00:00.000Z',
    studentId: 'usr_mock_student',
    rewardId: 'tuition-30',
    action: 'unlock',
    details: mockUnlockExample,
  },
];
