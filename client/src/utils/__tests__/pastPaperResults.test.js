import { afterEach, describe, expect, it } from 'vitest';
import {
  clearPastPaperResult,
  getPastPaperResult,
  paperPercentage,
  savePastPaperResult,
} from '../profile.js';

afterEach(() => {
  localStorage.clear();
});

describe('paperPercentage', () => {
  it('rounds marks to a percent, and skips empty scores', () => {
    expect(paperPercentage(48, 80)).toBe(60);
    expect(paperPercentage(0, 80)).toBe(0);
    expect(paperPercentage('', 80)).toBeNull();
    expect(paperPercentage(10, 0)).toBeNull();
  });
});

describe('past paper results', () => {
  it('saves a completed paper with an optional score', () => {
    savePastPaperResult('paper-1', { score: 48, total: 80 });
    expect(getPastPaperResult('paper-1')).toMatchObject({
      completed: true,
      score: 48,
      total: 80,
      percentage: 60,
    });
  });

  it('lets the learner skip the score and still mark the paper done', () => {
    savePastPaperResult('paper-2');
    expect(getPastPaperResult('paper-2')).toMatchObject({ completed: true });
    expect(getPastPaperResult('paper-2').percentage).toBeUndefined();
  });

  it('clears a result so the paper can be marked incomplete', () => {
    savePastPaperResult('paper-3', { score: 10, total: 20 });
    clearPastPaperResult('paper-3');
    expect(getPastPaperResult('paper-3')).toBeNull();
  });
});
