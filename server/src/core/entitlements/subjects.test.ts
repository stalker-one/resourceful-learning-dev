import { describe, expect, it } from 'vitest';
import { subjectVerdict } from './subjects.js';

describe('subjectVerdict', () => {
  it('has no opinion about plans that cover everything', () => {
    for (const plan of ['full-access', 'family-access', 'school-pro-teacher', undefined]) {
      expect(subjectVerdict(plan, 'maths', 'Science')).toBe('ok');
    }
  });

  it('lets a one-subject learner into the subject they bought', () => {
    expect(subjectVerdict('one-subject', 'maths', 'Maths')).toBe('ok');
    expect(subjectVerdict('one-subject', 'maths', 'Mathematics')).toBe('ok');
    expect(subjectVerdict('one-subject', 'science', 'Science')).toBe('ok');
  });

  it('keeps them out of one they did not', () => {
    expect(subjectVerdict('one-subject', 'maths', 'Science')).toBe('wrong-subject');
    expect(subjectVerdict('one-subject', 'science', 'Maths')).toBe('wrong-subject');
  });

  it('counts Physics, Chemistry and Biology as Science', () => {
    // The upper key stages split Science into its three, and a Science plan is sold as covering
    // the subject, not one of its branches. A learner who bought Science and is refused Chemistry
    // in Year 10 has been mis-sold.
    for (const branch of ['Physics', 'Chemistry', 'Biology', 'Combined Science', 'Triple Science']) {
      expect(subjectVerdict('one-subject', 'science', branch)).toBe('ok');
    }
    // …and the same branches are still out of reach on a Maths plan.
    for (const branch of ['Physics', 'Chemistry', 'Biology']) {
      expect(subjectVerdict('one-subject', 'maths', branch)).toBe('wrong-subject');
    }
  });

  it('treats the maths variants as maths', () => {
    for (const name of ['Maths', 'Mathematics', 'Further Maths']) {
      expect(subjectVerdict('one-subject', 'maths', name)).toBe('ok');
    }
  });

  it('says so rather than guessing when a subject cannot be identified', () => {
    // The caller fails open on this: refusing a paying customer because a lookup was briefly
    // unavailable is worse than letting a request through that the tool will reject anyway.
    expect(subjectVerdict('one-subject', 'maths', undefined)).toBe('unknown');
    expect(subjectVerdict('one-subject', 'maths', '')).toBe('unknown');
    expect(subjectVerdict('one-subject', undefined, 'Maths')).toBe('unknown');
  });
});
