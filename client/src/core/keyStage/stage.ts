import type { KeyStageHint } from './band';

/**
 * Which key stage a learner is in, as a slug (#1021).
 *
 * `keyStageBand` answers "playful or focused", which is the right question for *whether* a screen
 * is decorated. It is the wrong question for *how much*: KS1 and KS2 are both "playful" but a
 * six-year-old and an eleven-year-old do not read the same size type, and KS3 and GCSE are both
 * "focused" without wanting the same background.
 *
 * So this is the finer grain, and it drives two things that both need it: which painted scene the
 * study screen loads, and how large the question is set.
 */
export type StageSlug = 'ks1' | 'ks2' | 'ks3' | 'gcse';

const PATTERNS: [RegExp, StageSlug][] = [
  // Reception and nursery sit with KS1: they are the youngest readers there are.
  [/\b(eyfs|early\s*years|reception|nursery)\b/, 'ks1'],
  [/\bks\s*1\b|\bkey\s*stage\s*1\b/, 'ks1'],
  [/\bks\s*2\b|\bkey\s*stage\s*2\b/, 'ks2'],
  [/\bks\s*3\b|\bkey\s*stage\s*3\b/, 'ks3'],
  [/\bks\s*[45]\b|\bkey\s*stage\s*[45]\b|\bgcse\b|\ba[\s-]?level\b/, 'gcse'],
];

// `\b` keeps "Year 1" out of "Year 10", which is the bug this file exists to avoid repeating.
const YEARS: [RegExp, StageSlug][] = [
  [/\byear\s*[12]\b|\by[12]\b/, 'ks1'],
  [/\byear\s*[3-6]\b|\by[3-6]\b/, 'ks2'],
  [/\byear\s*[7-9]\b|\by[7-9]\b/, 'ks3'],
  [/\byear\s*1[0-3]\b|\by1[0-3]\b/, 'gcse'],
];

/** The learner's key stage, falling back to KS2 — the middle, and the least wrong guess. */
export function keyStageSlug(hint: KeyStageHint): StageSlug {
  const blob = `${hint.keyStage ?? ''} ${hint.gradeName ?? ''}`.toLowerCase();

  // The named stage wins over the year: "KS4, Year 10" is GCSE either way, but a school that
  // labels its years oddly should not override what it called the stage.
  for (const [pattern, slug] of PATTERNS) {
    if (pattern.test(blob)) return slug;
  }
  for (const [pattern, slug] of YEARS) {
    if (pattern.test(blob)) return slug;
  }
  return 'ks2';
}

/** Spread onto the page root so the stylesheet can size type by stage. */
export function stageAttribute(hint: KeyStageHint): { 'data-stage': StageSlug } {
  return { 'data-stage': keyStageSlug(hint) };
}
