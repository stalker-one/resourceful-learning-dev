/**
 * Sidebar sections learners can open. Everything else in the seeded nav shows Coming soon.
 * Add a key here when its page ships (#585 Overview, #926 Read the Full Text, Act by Act, Characters, Themes, Context,
 * Key quotations, Music Video (#1001), Essay plans and the Final Challenge, which replaced Extract
 * walkthrough in #997).
 */
export const LIVE_SECTION_KEYS: ReadonlySet<string> = new Set([
  'overview',
  'full-text',
  'act-by-act',
  'characters',
  'themes',
  'context',
  'quotations',
  'music-video',
  'essay-plans',
  'final-quiz',
]);

export function isLiveSection(key: string): boolean {
  return LIVE_SECTION_KEYS.has(key);
}
