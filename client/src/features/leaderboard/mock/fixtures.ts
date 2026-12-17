import type { LeaderboardEntry } from '../types';

export function rankEntries(rows: Omit<LeaderboardEntry, 'rank'>[]): LeaderboardEntry[] {
  const sorted = [...rows].sort(
    (a, b) => b.xp - a.xp || a.displayName.localeCompare(b.displayName) || a.id.localeCompare(b.id),
  );
  let lastXp: number | null = null;
  let lastRank = 0;
  return sorted.map((row, index) => {
    const rank = lastXp === row.xp ? lastRank : index + 1;
    lastXp = row.xp;
    lastRank = rank;
    return { ...row, rank };
  });
}
