import { describe, expect, it } from 'vitest';
import { canonicalSubjectKey, subjectAllowed } from './subjects';

describe('canonicalSubjectKey', () => {
  it('reduces a curriculum name to what a subscription is sold against', () => {
    expect(canonicalSubjectKey('Mathematics')).toBe('maths');
    expect(canonicalSubjectKey('Maths')).toBe('maths');
    expect(canonicalSubjectKey('English Language')).toBe('english');
  });

  it('counts every branch of Science as Science', () => {
    // The upper key stages split Science into three, and the plan is sold as the subject.
    for (const name of ['Science', 'Biology', 'Chemistry', 'Physics', 'Combined Science', 'science-chemistry']) {
      expect(canonicalSubjectKey(name)).toBe('science');
    }
  });

  it('leaves a subject it does not know alone, and nothing as nothing', () => {
    expect(canonicalSubjectKey('History')).toBe('history');
    expect(canonicalSubjectKey('')).toBe('');
    expect(canonicalSubjectKey()).toBe('');
  });
});

describe('subjectAllowed', () => {
  it('has no opinion about the plans that cover everything', () => {
    for (const plan of ['full-access', 'family-access', 'school-pro-teacher', undefined]) {
      expect(subjectAllowed(plan, 'maths', 'Science')).toBe(true);
    }
  });

  it('holds a one-subject plan to the subject it was bought for', () => {
    expect(subjectAllowed('one-subject', 'maths', 'Maths')).toBe(true);
    expect(subjectAllowed('one-subject', 'maths', 'Science')).toBe(false);
    expect(subjectAllowed('one-subject', 'science', 'Chemistry')).toBe(true);
    expect(subjectAllowed('one-subject', 'maths', 'Physics')).toBe(false);
  });

  it('fails open when either subject cannot be identified, as the server does', () => {
    // A lock we are not sure about is worse than a request the server will refuse anyway.
    expect(subjectAllowed('one-subject', 'maths', '')).toBe(true);
    expect(subjectAllowed('one-subject', undefined, 'Science')).toBe(true);
  });
});
