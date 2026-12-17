import type { PublicGame, SetupState } from './types';

async function getJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { credentials: 'include', ...init });
  if (!response.ok) {
    throw new Error(`Word Quest request failed (${response.status})`);
  }
  return response.json() as Promise<T>;
}

export function createGame(setup: SetupState): Promise<PublicGame> {
  return getJson('/api/word-quest/games', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(setup),
  });
}

export function getGame(id: string): Promise<PublicGame> {
  return getJson(`/api/word-quest/games/${id}`);
}

export function guessLetter(id: string, letter: string): Promise<PublicGame> {
  return getJson(`/api/word-quest/games/${id}/guess`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ letter }),
  });
}

export function requestHint(id: string): Promise<PublicGame> {
  return getJson(`/api/word-quest/games/${id}/hint`, { method: 'POST' });
}

export function nextRound(id: string): Promise<PublicGame> {
  return getJson(`/api/word-quest/games/${id}/next`, { method: 'POST' });
}
