import { nextForRole } from '../auth/redirect';
import { studentYearLandingPath } from '../../utils/learnerCurriculum';

/**
 * Where to send a student after they finish (or skip) onboarding.
 * Must be computed **after** `saveLearnerCurriculum` so the year reaches Skill Quest (#796).
 */
export function postOnboardingPath(next = ''): string {
  const safe = nextForRole('student', next);
  if (safe) {
    const pathOnly = safe.split('?')[0].split('#')[0];
    // Bare Skill Quest / packs should still open on the year they just picked.
    if (pathOnly === '/skill-quest' || pathOnly === '/packs') {
      return studentYearLandingPath();
    }
    return safe;
  }
  return studentYearLandingPath();
}
