import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  getPastPaperResults,
  getProfile,
  savePastPaperResult,
  setProfileOwner,
  updateProfile,
} from '../profile.js';

// Two learners on one computer must never see each other's marks or plans (#1073).
describe('learner profile per account', () => {
  beforeEach(() => {
    setProfileOwner(null);
    localStorage.clear();
  });

  afterEach(() => {
    setProfileOwner(null);
    localStorage.clear();
  });

  it('keeps each account’s past paper marks apart', () => {
    localStorage.setItem('studentProfile.migrated', '1');
    setProfileOwner('user_a');
    savePastPaperResult('paper_1', { score: 67, total: 100 });
    expect(getPastPaperResults().paper_1).toMatchObject({ completed: true, percentage: 67 });

    setProfileOwner('user_b');
    expect(getPastPaperResults()).toEqual({});
    updateProfile({ yearGroupName: 'Year 9' });

    setProfileOwner('user_a');
    expect(getPastPaperResults().paper_1).toMatchObject({ score: 67, total: 100 });
    expect(getProfile().yearGroupName).toBeUndefined();
  });

  it('signs out to an empty guest profile', () => {
    localStorage.setItem('studentProfile.migrated', '1');
    setProfileOwner('user_a');
    savePastPaperResult('paper_1');
    setProfileOwner(null);
    expect(getPastPaperResults()).toEqual({});
    expect(localStorage.getItem('studentProfile.owner')).toBeNull();
  });

  it('moves the old shared profile to the first account once, then never again', () => {
    localStorage.setItem(
      'studentProfile',
      JSON.stringify({ pastPaperResults: { paper_1: { completed: true, score: 67, total: 100, percentage: 67 } } }),
    );
    setProfileOwner('first_user');
    expect(getPastPaperResults().paper_1).toMatchObject({ percentage: 67 });
    expect(localStorage.getItem('studentProfile')).toBeNull();

    setProfileOwner(null);
    setProfileOwner('new_user');
    expect(getPastPaperResults()).toEqual({});
  });
});
