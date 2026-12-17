import { afterEach, describe, expect, it } from 'vitest';
import { KEY_STAGE_IDS, inferKeyStageIdFromGradeName } from '../keyStages.js';
import {
  applyLinkedChildCurriculum,
  gradeMatchesYear,
  needsLearnerOnboarding,
  pickLearnerGradeId,
  readLearnerCurriculum,
  resetLearnerCurriculum,
  resolveGradeIdFromKeyStages,
  saveLearnerCurriculum,
  studentYearLandingPath,
} from '../learnerCurriculum';
import { saveProfile } from '../profile';

describe('learnerCurriculum', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('needs onboarding when year and key stage are missing', () => {
    saveProfile({});
    expect(needsLearnerOnboarding()).toBe(true);
  });

  it('stores hub codes on the local profile', () => {
    saveLearnerCurriculum({
      keyStage: 'KS3',
      yearGroupName: 'Year 8',
      learningFocus: 'maths',
      markOnboardingComplete: true,
    });
    expect(readLearnerCurriculum()).toMatchObject({
      keyStage: 'KS3',
      yearGroupName: 'Year 8',
      learningFocus: 'maths',
      onboardingComplete: true,
    });
    expect(needsLearnerOnboarding()).toBe(false);
  });

  it('resets curriculum so a new student needs onboarding again', () => {
    saveLearnerCurriculum({
      keyStage: 'KS3',
      yearGroupName: 'Year 8',
      learningFocus: 'maths',
      markOnboardingComplete: true,
    });
    resetLearnerCurriculum();
    expect(needsLearnerOnboarding()).toBe(true);
    expect(readLearnerCurriculum().onboardingComplete).toBe(false);
  });

  it('builds a Skill Quest landing path from the learner year', () => {
    saveLearnerCurriculum({
      keyStage: 'KS3',
      yearGroupName: 'Year 9',
      markOnboardingComplete: true,
    });
    expect(studentYearLandingPath()).toBe(
      '/skill-quest?keyStage=691d415566ef55875eb1e524&year=Year+9#skill-quest',
    );
  });

  it('opens Skill Quest even when no year is stored yet', () => {
    saveProfile({});
    expect(studentYearLandingPath()).toBe('/skill-quest#skill-quest');
  });

  it('picks the saved year instead of the Year 7 fallback', () => {
    const grades = [
      { id: 'y7', name: 'Year 7' },
      { id: 'y9', name: 'Year 9' },
      { id: 'y4', name: 'Year 4' },
    ];
    expect(pickLearnerGradeId(grades, { yearName: 'Year 9', preferredIds: ['y7'] })).toBe('y9');
    expect(pickLearnerGradeId(grades, { yearName: 'Y4', preferredIds: ['y7'] })).toBe('y4');
    expect(pickLearnerGradeId(grades, { preferredIds: ['missing'] })).toBe('y7');
  });

  it('keeps Nursery on EYFS and never falls back to Year 7', () => {
    const grades = [
      { id: 'y7', name: 'Year 7' },
      { id: 'nur', name: 'Nursery' },
      { id: 'rec', name: 'Reception' },
    ];
    expect(inferKeyStageIdFromGradeName('Nursery')).toBe(KEY_STAGE_IDS.eyfs);
    expect(inferKeyStageIdFromGradeName('Reception')).toBe(KEY_STAGE_IDS.eyfs);
    expect(gradeMatchesYear('Nursery', 'Nursery')).toBe(true);
    expect(gradeMatchesYear('EYFS Nursery', 'Nursery')).toBe(true);
    expect(gradeMatchesYear('Reception', 'Nursery')).toBe(false);
    expect(pickLearnerGradeId(grades, { yearName: 'Nursery', preferredIds: ['y7'] })).toBe('nur');
    expect(pickLearnerGradeId(
      [{ id: 'y7', name: 'Year 7' }, { id: 'y1', name: 'Year 1' }],
      { yearName: 'Nursery', preferredIds: ['y7'] },
    )).toBe('');

    saveLearnerCurriculum({ yearGroupName: 'Nursery', markOnboardingComplete: true });
    expect(readLearnerCurriculum()).toMatchObject({
      yearGroupName: 'Nursery',
      keyStage: 'EYFS',
    });
    expect(studentYearLandingPath()).toBe(
      `/skill-quest?keyStage=${KEY_STAGE_IDS.eyfs}&year=Nursery#skill-quest`,
    );
  });

  it('resolves year=Nursery to the CMS Nursery grade id (#798)', () => {
    const stages = [
      {
        id: KEY_STAGE_IDS.eyfs,
        name: 'Early Years',
        grades: [
          { id: 'nur-mongo', name: 'Nursery' },
          { id: 'rec-mongo', name: 'Reception' },
        ],
      },
      {
        id: KEY_STAGE_IDS.ks3,
        name: 'KS3',
        grades: [{ id: 'y7', name: 'Year 7' }],
      },
    ];
    expect(resolveGradeIdFromKeyStages(stages, 'Nursery', 'EYFS')).toBe('nur-mongo');
    expect(resolveGradeIdFromKeyStages(stages, 'Nursery', KEY_STAGE_IDS.eyfs)).toBe('nur-mongo');
    expect(pickLearnerGradeId(
      [
        { id: 'y7', name: 'Year 7', keyStage: 'KS3' },
        { id: 'nur-mongo', name: 'Nursery', keyStage: 'Early Years' },
      ],
      { yearName: 'Nursery' },
    )).toBe('nur-mongo');
  });

  it('uses a stored Mongo grade id when present', () => {
    saveProfile({ yearGroup: '507f1f77bcf86cd799439011' });
    expect(studentYearLandingPath()).toBe(
      '/skill-quest?grade=507f1f77bcf86cd799439011#skill-quest',
    );
  });

  it('applies a linked child year and drops leftover grade ids', () => {
    saveProfile({
      yearGroup: '507f1f77bcf86cd799439011',
      lastActivity: { gradeId: '507f1f77bcf86cd799439011' },
    });
    applyLinkedChildCurriculum('Year 4', 'KS2');
    expect(readLearnerCurriculum()).toMatchObject({
      yearGroupName: 'Year 4',
      keyStage: 'KS2',
      onboardingComplete: true,
    });
    expect(studentYearLandingPath()).toBe(
      '/skill-quest?keyStage=691e90251657731ee66dc91e&year=Year+4#skill-quest',
    );
  });
});
