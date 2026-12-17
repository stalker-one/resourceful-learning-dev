import type { RouletteDraft, RouletteResult, SpinHistoryItem } from './types';

export class RouletteError extends Error {
  readonly code: string;

  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.name = 'RouletteError';
    this.code = code;
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: 'include', ...init });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { code?: string; message?: string } | null;
    throw new RouletteError(
      body?.code ?? 'ROULETTE_REQUEST_FAILED',
      body?.message ?? `Roulette request failed (${response.status})`,
      response.status,
    );
  }
  return response.json() as Promise<T>;
}

export function spinRoulette(draft: RouletteDraft): Promise<RouletteResult> {
  return request('/api/roulette/spin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      subjectIds: draft.subjectIds,
      unitIds: draft.segments.map((segment) => segment.unitId),
      minutes: draft.minutes,
      keyStage: draft.keyStage || 'KS3',
      yearGroup: draft.yearGroup,
      excludeTopicIds: draft.seenTopicIds,
    }),
  });
}

export function completeSpin(id: string): Promise<{ id: string; status: string; xpEarned: number }> {
  return request(`/api/roulette/spins/${id}/complete`, { method: 'POST' });
}

export function getSpinHistory(limit = 5): Promise<{ items: SpinHistoryItem[] }> {
  return request(`/api/roulette/history?limit=${limit}`);
}

/** Turns a failure into something a learner can act on. */
export function describeError(error: unknown): { title: string; message: string } {
  const code = error instanceof RouletteError ? error.code : '';
  const message = error instanceof Error ? error.message : '';
  switch (code) {
    case 'ROULETTE_NO_TOPICS':
      return {
        title: 'Nothing to spin for yet',
        message: 'Those subjects have no topics for your year in the curriculum. Try another subject.',
      };
    case 'ENGINE_UNAVAILABLE':
    case 'ENGINE_TIMEOUT':
      return { title: 'The wheel is stuck', message: 'The service did not answer in time. Try again in a moment.' };
    default:
      return { title: 'Could not spin', message: message || 'Something went wrong on our side.' };
  }
}
