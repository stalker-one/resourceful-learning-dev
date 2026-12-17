/** Stable stand-in XP so seeded student rows are not a wall of zeros. */
const DEMO_XP_MIN = 180;
const DEMO_XP_SPAN = 3460;

export function demoXpFor(userId: string): number {
  const id = String(userId || '');
  let hash = 2166136261;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return DEMO_XP_MIN + (Math.abs(hash) % DEMO_XP_SPAN);
}

/** Keep the viewer's real total; invent XP only for empty classmate rows. */
export function boardXpFor(userId: string, realXp: number, subjectId: string): number {
  const real = Math.max(0, Number(realXp) || 0);
  if (real > 0 || userId === subjectId) return real;
  return demoXpFor(userId);
}
