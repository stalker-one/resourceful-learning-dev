import type { LeaderboardBoard, LeaderboardPrivacy, LeaderboardScope } from './types';

export class LeaderboardError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = 'LeaderboardError';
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
    throw new LeaderboardError(
      response.status,
      body?.code ?? 'LEADERBOARD_REQUEST_FAILED',
      body?.message ?? `Leaderboard request failed (${response.status})`,
    );
  }
  return response.json() as Promise<T>;
}

export function fetchBoard(scope: LeaderboardScope, childId?: string): Promise<LeaderboardBoard> {
  const params = new URLSearchParams({ scope });
  if (childId) params.set('childId', childId);
  return request<LeaderboardBoard>(`/api/leaderboard?${params.toString()}`);
}

export function savePrivacy(patch: Partial<LeaderboardPrivacy> & { yearGroup?: string }): Promise<{ privacy: LeaderboardPrivacy & { yearGroup?: string } }> {
  return request('/api/leaderboard/privacy', { method: 'PATCH', body: JSON.stringify(patch) });
}

export function saveFriends(friendIds: string[]): Promise<{ friendIds: string[] }> {
  return request('/api/leaderboard/friends', { method: 'PUT', body: JSON.stringify({ friendIds }) });
}
