/**
 * The past-papers custom subject list. It lives in localStorage, while the papers themselves
 * store a subject *key* — so the interesting cases are the ones where the two disagree.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import {
  deletePastPaperSubject,
  getCustomPastPaperSubjects,
  mergePastPaperSubjectOptions,
  normalizePastPaperSubjectKey,
  pastPaperSubjectLabel,
  rememberPastPaperSubject,
  updatePastPaperSubject,
} from '../pastPaperSubjects.js';

beforeEach(() => {
  localStorage.clear();
});

describe('keys and labels', () => {
  it('slugifies a name and prints it back', () => {
    expect(normalizePastPaperSubjectKey(' English Language ')).toBe('english-language');
    expect(normalizePastPaperSubjectKey('Maths!!')).toBe('maths');
    expect(normalizePastPaperSubjectKey('')).toBe('');
    expect(pastPaperSubjectLabel('english-language')).toBe('English Language');
    expect(pastPaperSubjectLabel('computer-science')).toBe('Computer Science');
    expect(pastPaperSubjectLabel('')).toBe('');
  });
});

describe('remember, rename, delete', () => {
  it('remembers a subject once, newest first', () => {
    rememberPastPaperSubject('History');
    rememberPastPaperSubject('Computer Science');
    rememberPastPaperSubject('history');
    const saved = getCustomPastPaperSubjects();
    expect(saved.map((s) => s.key)).toEqual(['history', 'computer-science']);
    expect(saved.every((s) => s.isCustom)).toBe(true);
  });

  it('renames in place and refuses a name already taken', () => {
    rememberPastPaperSubject('History');
    rememberPastPaperSubject('Geography');

    const renamed = updatePastPaperSubject('history', 'Ancient History');
    expect(renamed).toEqual({
      key: 'ancient-history',
      name: 'Ancient History',
      subjectId: '',
      isCustom: true,
    });
    expect(getCustomPastPaperSubjects().map((s) => s.key)).toEqual(['geography', 'ancient-history']);

    expect(updatePastPaperSubject('ancient-history', 'Geography')).toBeNull();
    expect(updatePastPaperSubject('not-saved', 'Anything')).toBeNull();
    expect(updatePastPaperSubject('ancient-history', '   ')).toBeNull();
  });

  it('deletes only what is there', () => {
    rememberPastPaperSubject('History');
    expect(deletePastPaperSubject('history')).toBe(true);
    expect(deletePastPaperSubject('history')).toBe(false);
    expect(getCustomPastPaperSubjects()).toEqual([]);
  });

  it('survives unreadable storage', () => {
    localStorage.setItem('rl_past_paper_custom_subjects', 'not json');
    expect(getCustomPastPaperSubjects()).toEqual([]);
    expect(rememberPastPaperSubject('History')?.key).toBe('history');
  });
});

describe('merging the picker options', () => {
  it('prefers a catalogue subject over the same key from a paper', () => {
    const options = mergePastPaperSubjectOptions(
      [{ key: 'maths', name: 'Maths', _id: 'abc123' }],
      [{ key: 'maths', name: 'maths' }]
    );
    expect(options).toHaveLength(1);
    expect(options[0].subjectId).toBe('abc123');
  });

  it('keeps a saved subject flagged custom even when papers already use it', () => {
    rememberPastPaperSubject('Computer Science');
    const options = mergePastPaperSubjectOptions([], [{ key: 'computer-science' }]);
    const entry = options.find((s) => s.key === 'computer-science');
    expect(entry?.isCustom).toBe(true);
    expect(entry?.name).toBe('Computer Science'); // the saved name, not the raw key
  });

  it('still lists a subject a paper uses after it is deleted from the saved list', () => {
    rememberPastPaperSubject('Latin');
    deletePastPaperSubject('latin');
    const options = mergePastPaperSubjectOptions([], [{ key: 'latin' }]);
    expect(options.map((s) => s.key)).toContain('latin');
    expect(options.find((s) => s.key === 'latin')?.isCustom).toBeFalsy();
  });
});
