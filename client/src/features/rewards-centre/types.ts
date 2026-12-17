export type RewardType =
  | 'tuition_discount'
  | 'free_prize'
  | 'profile_item'
  | 'profile_theme'
  | 'digital'
  | 'gift_card'
  | 'free_session';

export type RewardStatus = 'locked' | 'unlocked' | 'claimed' | 'expired' | 'disabled';

export type RewardEligibility = {
  firstTopic?: boolean;
  perfectQuizzes?: number;
  guardianApproval?: boolean;
  eligibleServices?: string[];
  minAccountAgeDays?: number;
  stackable?: boolean;
};

export type RewardDefinition = {
  id: string;
  title: string;
  description: string;
  type: RewardType;
  requiredXp: number;
  enabled: boolean;
  featured?: boolean;
  discountPercent?: number;
  expiryDays?: number;
  dailyLimit?: number;
  servicePath?: string;
  eligibility: RewardEligibility;
};

export type RewardView = RewardDefinition & {
  status: RewardStatus;
  earnedXp: number;
  remainingXp: number;
  percent: number;
};

export type RewardGrant = {
  rewardId: string;
  type: RewardType;
  assetKey: string;
  label: string;
  code?: string;
};

export type RewardClaim = {
  id: string;
  rewardId: string;
  studentId: string;
  code?: string;
  status: 'claimed' | 'redeemed' | 'expired';
  claimedAt: string;
  expiresAt?: string;
  redeemedAt?: string;
  grant?: RewardGrant;
};

export type RewardsCentreResponse = {
  studentId: string;
  totalXp: number;
  grants?: RewardGrant[];
  rewards: RewardView[];
  history: RewardClaim[];
};

export type ClaimResponse = {
  claim: RewardClaim;
  grant: RewardGrant;
  reward: RewardView;
  totalXp: number;
};

export type RewardAuditEvent = {
  id: string;
  at: string;
  studentId?: string;
  adminId?: string;
  rewardId: string;
  action: 'unlock' | 'claim' | 'redeem' | 'expire' | 'admin_update';
  details: Record<string, unknown>;
};

export type UnlockAuditExample = {
  studentId: string;
  activityType: string;
  activityId: string;
  xpAwarded: number;
  totalXp: number;
  milestoneId: string;
  rewardId: string;
  unlockedAt: string;
};

export type AdminRewardsResponse = {
  rewards: RewardDefinition[];
  audit: RewardAuditEvent[];
  unlockExample: UnlockAuditExample;
};
