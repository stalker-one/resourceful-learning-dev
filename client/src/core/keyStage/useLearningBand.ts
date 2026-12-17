import { useMemo } from 'react';
import { getProfile } from '../../utils/profile';
import { bandAttribute, isEarlyYears, keyStageBand, type KeyStageBand, type KeyStageHint } from './band';

export type LearningBand = {
  band: KeyStageBand;
  /** Reception to Year 7: the scene, the stars, the sounds. */
  early: boolean;
  /** Spread on the page root so the stylesheet can branch once. */
  attrs: ReturnType<typeof bandAttribute>;
};

/**
 * Which treatment this screen should wear (#982).
 *
 * Four screens were each working this out for themselves — read the profile, build a hint, call
 * `keyStageBand`, call `isEarlyYears` — and a fifth was about to. Four copies of a question with
 * one right answer is how two screens end up disagreeing about Year 7.
 *
 * **What the learner is looking at wins over who they are.** A Year 10 revising a KS3 topic should
 * get the KS3 screen: the hint from the content is tried first, and the learner's own profile is
 * the fallback for a screen that has not loaded anything yet — a picker, usually.
 */
export function useLearningBand(hint?: KeyStageHint): LearningBand {
  const keyStage = hint?.keyStage ?? null;
  const gradeName = hint?.gradeName ?? null;

  return useMemo(() => {
    const profile = (getProfile() || {}) as { keyStage?: string; yearGroupName?: string };
    const resolved: KeyStageHint = {
      keyStage: keyStage || profile.keyStage,
      gradeName: gradeName || profile.yearGroupName,
    };
    const band = keyStageBand(resolved);
    return { band, early: isEarlyYears(resolved), attrs: bandAttribute(band) };
    // `keyStage` can be an object from the curriculum, so it is compared by identity here; every
    // caller passes either a string or a stable reference from its own state.
  }, [keyStage, gradeName]);
}
