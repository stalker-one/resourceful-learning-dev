/**
 * Which way a learning screen should look and move, decided by key stage.
 *
 * A seven-year-old and a seventeen-year-old are not the same audience. The younger one is helped
 * by colour, motion and one big thing at a time; the older one is revising under time pressure and
 * is patronised by the same treatment — they want density, calm, and nothing bouncing while they
 * read. Every tool that teaches should ask this question once, here, rather than each growing its
 * own idea of "young".
 *
 * Two bands, deliberately, not five. A per-year palette would be five sets of tokens to keep in
 * step and five chances for one to drift; the real break in what people need is between primary /
 * lower secondary and exam years.
 *
 * - `playful`  — EYFS, KS1, KS2, KS3. Colour, animation, generous type, one card at a time.
 * - `focused`  — KS4 (GCSE), KS5 (A Level). Restrained, dense, quick to scan. Motion only where
 *   it carries meaning, never for delight.
 *
 * This lives in `core` rather than in a feature because Skill Quest, the quiz and the flashcards
 * must agree about it; a copy per feature is how two screens end up disagreeing about Year 9.
 */

export type KeyStageBand = 'playful' | 'focused';

export type KeyStageHint = {
  /** The key stage name or id as the curriculum gives it: "KS 3", "GCSE", "A Levels". */
  keyStage?: string | { id?: string; name?: string; key?: string } | null;
  /** The year label, which is often the only reliable signal: "Year 7", "Y10", "Reception". */
  gradeName?: string | null;
};

function text(value: KeyStageHint['keyStage']): string {
  if (!value) return '';
  if (typeof value === 'string') return value;
  return `${value.name ?? ''} ${value.key ?? ''} ${value.id ?? ''}`;
}

/**
 * The exam years, by every name the curriculum has used for them.
 *
 * `\b` on the year numbers matters more than it looks: without it `year 1` matches inside
 * "Year 10", and the whole of GCSE would be handed the primary-school treatment.
 */
const FOCUSED = [
  /\bks\s*[45]\b/,
  /\bkey\s*stage\s*[45]\b/,
  /\bgcse\b/,
  /\ba\s*levels?\b/,
  /\bas\s*level\b/,
  /\bsixth\s*form\b/,
  /\byear\s*1[0123]\b/,
  /\by1[0123]\b/,
];

/**
 * Which band this learner's year belongs to.
 *
 * Unknown means `playful`. The younger treatment is the safer default: it is readable by
 * everybody, where the dense one is genuinely harder for a child — and an empty or unrecognised
 * year is far more likely to be a primary learner whose profile is incomplete than a sixth-former.
 */
export function keyStageBand(hint: KeyStageHint): KeyStageBand {
  const blob = `${text(hint.keyStage)} ${hint.gradeName ?? ''}`.toLowerCase();
  return FOCUSED.some((pattern) => pattern.test(blob)) ? 'focused' : 'playful';
}

/** Reception to Year 6, by every name the curriculum gives it. `\b` keeps "Year 1" out of "Year 10". */
const EARLY = [
  /\beyfs\b/,
  /\bearly\s*years\b/,
  /\breception\b/,
  /\bnursery\b/,
  /\bks\s*[12]\b/,
  /\bkey\s*stage\s*[12]\b/,
  /\byear\s*[1-6]\b/,
  /\by[1-6]\b/,
];

/** KS3 is playful but not early. */
const LOWER_SECONDARY = [/\bks\s*3\b/, /\bkey\s*stage\s*3\b/, /\byear\s*[789]\b/, /\by[789]\b/];

/**
 * Year 7, which keeps the lively screen (#982).
 *
 * The first year of secondary is eleven years old in September and was in Year 6 in July.
 * Cutting the colour, the characters and the stars at the school gate treats a change of
 * building as a change of child. Year 8 upward settles down, which is where the real break is.
 *
 * Tested before `LOWER_SECONDARY`, because a profile usually says both — "KS 3" *and*
 * "Year 7" — and the year is the more specific of the two.
 */
const FIRST_OF_SECONDARY = [/\byear\s*7\b/, /\by7\b/];

/**
 * True for the youngest learners: Reception, KS1, KS2 — and Year 7 (#968, #982). They get the
 * most visual, rewarding treatment (stars, confetti, sounds, the full scene) on top of
 * `playful`. Year 8 upward is playful but not early, and an unknown year is not early either:
 * the extras are something to opt a child into, not a default for a profile we know nothing
 * about.
 */
export function isEarlyYears(hint: KeyStageHint): boolean {
  const blob = `${text(hint.keyStage)} ${hint.gradeName ?? ''}`.toLowerCase();
  if (FOCUSED.some((pattern) => pattern.test(blob))) return false;
  if (FIRST_OF_SECONDARY.some((pattern) => pattern.test(blob))) return true;
  if (LOWER_SECONDARY.some((pattern) => pattern.test(blob))) return false;
  return EARLY.some((pattern) => pattern.test(blob));
}

/** True when this band should animate for delight rather than only for meaning. */
export function bandAnimates(band: KeyStageBand): boolean {
  return band === 'playful';
}

/**
 * The class name a screen puts on its root so its stylesheet can branch once.
 *
 * Returned as a data attribute value rather than a CSS Module class because the band crosses
 * module boundaries: the page, its cards and its buttons all want to read it, and threading one
 * class through every component is how half of them end up missing it.
 */
export function bandAttribute(band: KeyStageBand): { 'data-band': KeyStageBand } {
  return { 'data-band': band };
}
