import { describe, expect, it } from 'vitest';
import { applyCascade, mergeLearnerDefaults, showsExamBoard } from './cascade';

describe('curriculum cascade', () => {
  it('clears downstream fields when a parent changes', () => {
    const current = {
      keyStage: 'KS4',
      yearGroup: 'Year 10',
      subjectId: 12,
      unitId: 88,
      topicId: 431,
      skill: 'Quadratic equations',
      examBoard: 'AQA',
    };
    expect(applyCascade(current, 'keyStage', 'KS3')).toEqual({
      keyStage: 'KS3',
      weakAreas: false,
    });
    expect(applyCascade(current, 'subjectId', 5)).toEqual({
      keyStage: 'KS4',
      yearGroup: 'Year 10',
      subjectId: 5,
      examBoard: 'AQA',
      weakAreas: false,
    });
  });

  it('infers key stage from year and hides exam board on KS3', () => {
    const next = applyCascade({ keyStage: 'KS4', examBoard: 'AQA' }, 'yearGroup', 'Year 8');
    expect(next.keyStage).toBe('KS3');
    expect(next.examBoard).toBeUndefined();
    expect(showsExamBoard(next.keyStage)).toBe(false);
  });

  it('fills empty fields from the learner profile', () => {
    expect(mergeLearnerDefaults({}, { yearGroup: 'Year 10', subjectId: 12 })).toEqual({
      keyStage: 'KS4',
      yearGroup: 'Year 10',
      subjectId: 12,
    });
  });
});
