import { afterEach, describe, expect, it } from 'vitest';
import { readStudyGoal, rememberStudyGoal } from './studyGoal';

afterEach(() => {
  localStorage.clear();
});

describe('studyGoal', () => {
  it('stores a parent goal that a student cannot overwrite', () => {
    expect(rememberStudyGoal('child_mia', 60, 'parent')).toEqual({ minutes: 60, source: 'parent' });
    expect(rememberStudyGoal('child_mia', 120, 'student')).toEqual({ minutes: 60, source: 'parent' });
    expect(readStudyGoal('child_mia')).toEqual({ minutes: 60, source: 'parent' });
  });

  it('lets a student set a goal when none has been set for them', () => {
    expect(rememberStudyGoal('child_leo', 90, 'student')).toEqual({ minutes: 90, source: 'student' });
    expect(readStudyGoal('child_leo')?.minutes).toBe(90);
  });
});
