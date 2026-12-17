import type { CharacterSummary } from '../../types';

/**
 * The short line under a character's name. An imported character can come without a `role`
 * (Lady Macbeth did), so it falls back to the tagline, then the first sentence of "Who is…".
 */
export function shortLine(c: Pick<CharacterSummary, 'role' | 'tagline' | 'overview'>): string {
  const role = (c.role || '').trim();
  if (role) return role;
  const tagline = (c.tagline || '').trim();
  if (tagline) return tagline;
  const who = (c.overview?.whoIs || '').trim();
  return /^.*?[.!?](?=\s|$)/.exec(who)?.[0] ?? who;
}
