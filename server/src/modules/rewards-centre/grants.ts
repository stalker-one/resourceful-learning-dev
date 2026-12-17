import type { RewardDefinition } from './catalogue.js';

export type RewardGrantDto = {
  rewardId: string;
  type: RewardDefinition['type'];
  /** Stable key the profile or checkout can read (`exclusive-banner`, `new-explorer`, …). */
  assetKey: string;
  code?: string;
  label: string;
};

const ASSET_BY_REWARD_ID: Record<string, string> = {
  'new-explorer': 'new-explorer',
  'profile-banner': 'exclusive-banner',
  'quiz-champion-item': 'quiz-champion',
  'profile-theme': 'exclusive-violet',
  'tuition-30': 'tuition-discount-30',
  'tuition-50': 'tuition-discount-50',
  'tuition-session': 'tuition-free-session',
};

export function buildGrant(reward: RewardDefinition, code?: string): RewardGrantDto {
  const assetKey = ASSET_BY_REWARD_ID[reward.id] ?? reward.id;
  const label = reward.title;
  return {
    rewardId: reward.id,
    type: reward.type,
    assetKey,
    code,
    label,
  };
}
