import { fetchFeatures } from '../../core/features';
import type { AdminRewardsResponse, ClaimResponse, RewardDefinition, RewardsCentreResponse } from './types';

export class RewardsError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'RewardsError';
  }
}

/** Express 404 or requireFeature NOT_FOUND — no rewards module mounted yet. */
export function isRewardsApiUnavailable(err: unknown): boolean {
  return err instanceof RewardsError && (err.status === 404 || err.code === 'NOT_FOUND');
}

/** True only when GET /api/features lists the flag as enabled. Client defaults do not count. */
export async function isRewardsApiLive(): Promise<boolean> {
  try {
    const payload = await fetchFeatures();
    return payload.features['rewards-centre']?.enabled === true;
  } catch {
    return false;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    ...init,
    headers: init?.body ? { 'Content-Type': 'application/json', ...init.headers } : init?.headers,
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new RewardsError(
      response.status,
      body?.code ?? 'REWARDS_REQUEST_FAILED',
      body?.message ?? `Rewards request failed (${response.status})`,
    );
  }
  return response.json() as Promise<T>;
}

export function getRewardsCentre(): Promise<RewardsCentreResponse> {
  return request('/api/rewards');
}

export function claimReward(rewardId: string): Promise<ClaimResponse> {
  return request(`/api/rewards/${encodeURIComponent(rewardId)}/claim`, { method: 'POST' });
}

export function getAdminRewards(): Promise<AdminRewardsResponse> {
  return request('/api/admin/rewards');
}

export function saveAdminReward(reward: RewardDefinition): Promise<RewardDefinition> {
  return request(`/api/admin/rewards/${encodeURIComponent(reward.id)}`, {
    method: 'PUT',
    body: JSON.stringify(reward),
  });
}
