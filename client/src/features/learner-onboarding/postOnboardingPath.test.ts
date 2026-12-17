import { afterEach, describe, expect, it } from 'vitest';
import { KEY_STAGE_IDS } from '../../utils/keyStages.js';
import { resetLearnerCurriculum, saveLearnerCurriculum } from '../../utils/learnerCurriculum';
import { postOnboardingPath } from './postOnboardingPath';

describe('postOnboardingPath', () => {
  afterEach(() => {
    localStorage.clear();
    resetLearnerCurriculum();
  });

  it('opens Skill Quest on the year saved during onboarding (#796)', () => {
    saveLearnerCurriculum({
      keyStage: 'EYFS',
      yearGroupName: 'Nursery',
      learningFocus: 'maths',
      markOnboardingComplete: true,
    });
    expect(postOnboardingPath('')).toBe(
      `/skill-quest?keyStage=${KEY_STAGE_IDS.eyfs}&year=Nursery#skill-quest`,
    );
  });

  it('upgrades a bare Skill Quest next to the year landing', () => {
    saveLearnerCurriculum({
      keyStage: 'KS3',
      yearGroupName: 'Year 8',
      markOnboardingComplete: true,
    });
    expect(postOnboardingPath('/skill-quest')).toBe(
      `/skill-quest?keyStage=${KEY_STAGE_IDS.ks3}&year=Year+8#skill-quest`,
    );
  });

  it('keeps a non-board next such as profile', () => {
    saveLearnerCurriculum({
      keyStage: 'KS2',
      yearGroupName: 'Year 4',
      markOnboardingComplete: true,
    });
    expect(postOnboardingPath('/profile')).toBe('/profile');
  });
});
