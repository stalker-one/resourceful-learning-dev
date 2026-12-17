import type { CurriculumOption } from './types';

/** Hub sometimes omits Early Years; learners still need to pick it on profile / onboarding (#786). */
export const EYFS_KEY_STAGE: CurriculumOption<string> = { id: 'EYFS', name: 'EYFS' };

/** Used when `/curriculum/years?keyStage=EYFS` is empty so the year dropdown is still usable. */
export const EYFS_YEAR_FALLBACKS: CurriculumOption<string>[] = [
  { id: 'Nursery', name: 'Nursery' },
  { id: 'Reception', name: 'Reception' },
];

function isEyfsOption(option: CurriculumOption<string>): boolean {
  const blob = `${option.id} ${option.name}`.toLowerCase();
  return /\beyfs\b/.test(blob) || blob.includes('early years') || blob.includes('early-years');
}

/** Put EYFS first when the Resource Hub list does not include it. */
export function ensureEyfsKeyStage(
  stages: CurriculumOption<string>[],
): CurriculumOption<string>[] {
  const list = Array.isArray(stages) ? stages.slice() : [];
  if (list.some(isEyfsOption)) return list;
  return [EYFS_KEY_STAGE, ...list];
}

/** Prefer hub years for EYFS; fall back to Nursery / Reception when the mirror has none. */
export function yearsForKeyStage(
  keyStage: string,
  years: CurriculumOption<string>[],
): CurriculumOption<string>[] {
  const list = Array.isArray(years) ? years : [];
  if (list.length > 0) return list;
  if (String(keyStage || '').toUpperCase() === 'EYFS') return EYFS_YEAR_FALLBACKS.slice();
  return list;
}
