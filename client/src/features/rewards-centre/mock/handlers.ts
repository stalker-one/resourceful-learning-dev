import { http, HttpResponse } from 'msw';
import { api } from '../../../mock/apiPath';
import { mockLearner, mockSkillQuestSummary } from '../../../mock/fixtures/session';
import { buildRewardViews } from '../derive';
import type { RewardClaim, RewardDefinition, RewardGrant } from '../types';
import { mockAudit, mockClaims, mockRewards, mockUnlockExample } from './fixtures';

const rewards = mockRewards.map((item) => ({ ...item }));
const claims: RewardClaim[] = [...mockClaims];
const audit = [...mockAudit];

function centrePayload() {
  const totalXp = Number(mockSkillQuestSummary.totalPoints || 0);
  return {
    studentId: mockLearner.id,
    totalXp,
    rewards: buildRewardViews(rewards, totalXp, claims),
    history: claims.filter((item) => item.studentId === mockLearner.id),
    grants: claims
      .filter((item) => item.studentId === mockLearner.id && item.grant)
      .map((item) => item.grant as RewardGrant),
  };
}

function mockCode(reward: RewardDefinition) {
  const token = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `MOCK-${reward.id.toUpperCase()}-${token}`;
}

const ASSET_BY_REWARD_ID: Record<string, string> = {
  'new-explorer': 'new-explorer',
  'profile-banner': 'exclusive-banner',
  'quiz-champion-item': 'quiz-champion',
  'profile-theme': 'exclusive-violet',
  'tuition-30': 'tuition-discount-30',
  'tuition-50': 'tuition-discount-50',
  'tuition-session': 'tuition-free-session',
};

function mockGrant(reward: RewardDefinition, code?: string): RewardGrant {
  return {
    rewardId: reward.id,
    type: reward.type,
    assetKey: ASSET_BY_REWARD_ID[reward.id] ?? reward.id,
    label: reward.title,
    code,
  };
}

export const rewardsCentreHandlers = [
  http.get(api('/api/rewards'), () => HttpResponse.json(centrePayload())),

  http.post(api('/api/rewards/:id/claim'), ({ params }) => {
    const reward = rewards.find((item) => item.id === params.id);
    if (!reward || !reward.enabled) {
      return HttpResponse.json({ code: 'REWARDS_NOT_FOUND', message: 'Reward is not available.' }, { status: 404 });
    }
    const totalXp = Number(mockSkillQuestSummary.totalPoints || 0);
    if (totalXp < reward.requiredXp) {
      return HttpResponse.json({ code: 'REWARDS_NOT_ELIGIBLE', message: 'XP milestone has not been reached.' }, { status: 409 });
    }
    if (claims.some((item) => item.rewardId === reward.id && item.studentId === mockLearner.id && item.status !== 'expired')) {
      return HttpResponse.json({ code: 'REWARDS_ALREADY_CLAIMED', message: 'This reward was already claimed.' }, { status: 409 });
    }
    const now = new Date();
    const expiresAt = reward.expiryDays
      ? new Date(now.getTime() + reward.expiryDays * 24 * 60 * 60 * 1000).toISOString()
      : undefined;
    const code = reward.type === 'tuition_discount' || reward.type === 'free_session' ? mockCode(reward) : undefined;
    const grant = mockGrant(reward, code);
    const claim: RewardClaim = {
      id: `clm_${reward.id}_${now.getTime()}`,
      rewardId: reward.id,
      studentId: mockLearner.id,
      code,
      status: 'claimed',
      claimedAt: now.toISOString(),
      expiresAt,
      grant,
    };
    claims.push(claim);
    audit.unshift({
      id: `evt_claim_${claim.id}`,
      at: claim.claimedAt,
      studentId: mockLearner.id,
      rewardId: reward.id,
      action: 'claim',
      details: { codeIssued: Boolean(claim.code), totalXp },
    });
    return HttpResponse.json({
      claim,
      grant,
      reward: buildRewardViews([reward], totalXp, claims)[0],
      totalXp,
    });
  }),

  http.get(api('/api/admin/rewards'), () => HttpResponse.json({
    rewards,
    audit,
    unlockExample: mockUnlockExample,
  })),

  http.put(api('/api/admin/rewards/:id'), async ({ params, request }) => {
    const body = (await request.json()) as RewardDefinition;
    const index = rewards.findIndex((item) => item.id === params.id);
    const next = { ...body, id: String(params.id) };
    if (index >= 0) rewards[index] = next;
    else rewards.push(next);
    audit.unshift({
      id: `evt_admin_${next.id}_${Date.now()}`,
      at: new Date().toISOString(),
      adminId: 'usr_mock_admin',
      rewardId: next.id,
      action: 'admin_update',
      details: { enabled: next.enabled, requiredXp: next.requiredXp },
    });
    return HttpResponse.json(next);
  }),
];
