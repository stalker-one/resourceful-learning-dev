/** Seed catalogue — mirrors client/src/features/rewards-centre/catalogue.ts (#438). */

export type RewardType =
  | 'tuition_discount'
  | 'free_prize'
  | 'profile_item'
  | 'profile_theme'
  | 'digital'
  | 'gift_card'
  | 'free_session';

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

export const DEFAULT_REWARDS: RewardDefinition[] = [
  {
    id: 'new-explorer',
    title: 'New Explorer',
    description: 'Complete your first Skills Quest topic.',
    type: 'digital',
    requiredXp: 250,
    enabled: true,
    eligibility: { firstTopic: true },
    servicePath: '/skill-quest',
  },
  {
    id: 'profile-banner',
    title: 'Exclusive Profile Banner',
    description: 'Unlock a banner for your student profile.',
    type: 'profile_item',
    requiredXp: 500,
    enabled: true,
    eligibility: {},
    servicePath: '/profile',
  },
  {
    id: 'quiz-champion-item',
    title: 'Quiz Champion Profile Item',
    description: 'Score 100% on five quizzes.',
    type: 'profile_item',
    requiredXp: 1000,
    enabled: true,
    eligibility: { perfectQuizzes: 5 },
    servicePath: '/profile',
  },
  {
    id: 'tuition-30',
    title: '30% off Smart Tuition',
    description: 'A unique single-use discount for Smart Tuition checkout.',
    type: 'tuition_discount',
    requiredXp: 2000,
    enabled: true,
    featured: true,
    discountPercent: 30,
    expiryDays: 90,
    eligibility: { eligibleServices: ['smart-tuition'], stackable: false },
    servicePath: '/pricing',
  },
  {
    id: 'profile-theme',
    title: 'Exclusive Profile Theme',
    description: 'An exclusive theme for your profile.',
    type: 'profile_theme',
    requiredXp: 3000,
    enabled: true,
    eligibility: {},
    servicePath: '/profile',
  },
  {
    id: 'tuition-50',
    title: '50% off Smart Tuition',
    description: 'A unique single-use 50% Smart Tuition discount.',
    type: 'tuition_discount',
    requiredXp: 5000,
    enabled: true,
    discountPercent: 50,
    expiryDays: 90,
    eligibility: { eligibleServices: ['smart-tuition'], stackable: false },
    servicePath: '/pricing',
  },
  {
    id: 'tuition-session',
    title: 'One free Smart Tuition session',
    description: 'Redeem one complimentary Smart Tuition session.',
    type: 'free_session',
    requiredXp: 10000,
    enabled: true,
    expiryDays: 180,
    eligibility: { eligibleServices: ['smart-tuition'], guardianApproval: true },
    servicePath: '/pricing',
  },
];

export const UNLOCK_EXAMPLE = {
  studentId: 'usr_example_student',
  activityType: 'skill_quest.topic_completed',
  activityId: 'topic_fractions_intro',
  xpAwarded: 85,
  totalXp: 2000,
  milestoneId: 'xp-2000',
  rewardId: 'tuition-30',
  unlockedAt: '2026-10-15T11:00:00.000Z',
};
