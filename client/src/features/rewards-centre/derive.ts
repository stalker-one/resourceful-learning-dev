import type { RewardClaim, RewardDefinition, RewardStatus, RewardView } from './types';

export function rewardProgress(totalXp: number, requiredXp: number) {
  const earned = Math.max(0, Math.floor(totalXp || 0));
  const required = Math.max(0, Math.floor(requiredXp || 0));
  return {
    earned,
    required,
    remaining: Math.max(0, required - earned),
    percent: required === 0 ? 100 : Math.min(100, (earned / required) * 100),
    eligible: earned >= required,
  };
}

export function viewForReward(
  reward: RewardDefinition,
  totalXp: number,
  claims: RewardClaim[] = [],
  now = new Date(),
): RewardView {
  const progress = rewardProgress(totalXp, reward.requiredXp);
  const claim = claims.find((item) => item.rewardId === reward.id);
  let status: RewardStatus = 'locked';
  if (!reward.enabled) status = 'disabled';
  else if (claim?.status === 'expired' || (claim?.expiresAt && new Date(claim.expiresAt) < now)) status = 'expired';
  else if (claim) status = 'claimed';
  else if (progress.eligible) status = 'unlocked';

  return {
    ...reward,
    ...progress,
    earnedXp: progress.earned,
    remainingXp: progress.remaining,
    status,
  };
}

export function buildRewardViews(rewards: RewardDefinition[], totalXp: number, claims: RewardClaim[] = []): RewardView[] {
  return rewards
    .filter((reward) => reward.enabled)
    .map((reward) => viewForReward(reward, totalXp, claims))
    .sort((a, b) => a.requiredXp - b.requiredXp || a.title.localeCompare(b.title));
}
