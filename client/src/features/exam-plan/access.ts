import { keyStageBand } from '../../core/keyStage/band';

/**
 * Whether this learner is in an exam year: GCSE or A Level (#1149).
 *
 * A learner whose year we do not know is let in. Their year is asked for at onboarding and kept on
 * the device, so "unknown" is usually a Year 11 on a new laptop rather than a Year 4.
 */
export function inExamYears(profile: { keyStage?: string; yearGroupName?: string } | null | undefined): boolean {
  const keyStage = profile?.keyStage ?? '';
  const gradeName = profile?.yearGroupName ?? '';
  if (!keyStage && !gradeName) return true;
  // The year decides when there is one: a key stage left over from last year must not.
  return keyStageBand(gradeName ? { gradeName } : { keyStage }) === 'focused';
}
