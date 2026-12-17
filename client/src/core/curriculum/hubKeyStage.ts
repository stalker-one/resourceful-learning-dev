import { yearNumberFromLabel } from '../../utils/learnerCurriculum';

/**
 * The learner's key stage as the Resource Hub names it (`KS1` to `KS5`), or '' when their profile
 * does not say. The year decides over the key stage: one left over from last year must not.
 */
export function hubKeyStage(profile: { keyStage?: string; yearGroupName?: string } | null | undefined): string {
  const year = yearNumberFromLabel(profile?.yearGroupName ?? '');
  if (year) {
    if (year <= 2) return 'KS1';
    if (year <= 6) return 'KS2';
    if (year <= 9) return 'KS3';
    return year <= 11 ? 'KS4' : 'KS5';
  }
  // The hub's GCSE year is called "GCSE", so the year can be the name of a stage.
  for (const label of [profile?.yearGroupName, profile?.keyStage]) {
    const text = String(label ?? '').toLowerCase();
    const numbered = /\b(?:ks|key\s*stage)\s*([1-5])\b/.exec(text);
    if (numbered) return `KS${numbered[1]}`;
    if (/\bgcse\b/.test(text)) return 'KS4';
    if (/\ba[\s-]*levels?\b|\bsixth\s*form\b/.test(text)) return 'KS5';
  }
  return '';
}

export const HUB_KEY_STAGES = ['KS1', 'KS2', 'KS3', 'KS4', 'KS5'];

/** "GCSE" and "A Level" are what a learner calls KS4 and KS5. */
export function keyStageLabel(keyStage: string): string {
  if (keyStage === 'KS4') return 'GCSE';
  if (keyStage === 'KS5') return 'A Level';
  return keyStage;
}
