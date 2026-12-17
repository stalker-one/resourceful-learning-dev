import { afterEach, describe, expect, it } from 'vitest';
import { saveLearnerCurriculum } from '../../../utils/learnerCurriculum';
import {
  formatElapsed,
  quizIntroCopy,
  quizTone,
  quizXpAward,
  resultHeadline,
  scoreBarTone,
} from '../presentation';

describe('quizTone', () => {
  afterEach(() => {
    localStorage.clear();
  });

  it('maps year groups onto the age bands', () => {
    expect(quizTone({ gradeName: 'Year 1' })).toBe('y12');
    expect(quizTone({ gradeName: 'Year 2' })).toBe('y12');
    expect(quizTone({ gradeName: 'Year 3' })).toBe('y34');
    expect(quizTone({ gradeName: 'Year 4' })).toBe('y34');
    expect(quizTone({ gradeName: 'Year 5' })).toBe('y56');
    expect(quizTone({ gradeName: 'Year 6' })).toBe('y56');
    expect(quizTone({ gradeName: 'Year 7' })).toBe('y79');
    expect(quizTone({ gradeName: 'Year 9' })).toBe('y79');
    expect(quizTone({ gradeName: 'Year 10' })).toBe('gcse');
    expect(quizTone({ gradeName: 'Year 11' })).toBe('gcse');
  });

  it('falls back to key stage, then the saved learner year', () => {
    expect(quizTone({ keyStage: 'KS1' })).toBe('y12');
    expect(quizTone({ keyStage: 'GCSE' })).toBe('gcse');
    saveLearnerCurriculum({ yearGroupName: 'Year 5', keyStage: 'KS2', markOnboardingComplete: true });
    expect(quizTone({})).toBe('y56');
  });
});

describe('quizIntroCopy', () => {
  it('uses playful wording for younger years and a tip for secondary', () => {
    expect(quizIntroCopy('y12', 10).headline).toMatch(/knowledge/i);
    expect(quizIntroCopy('y12', 10).facts[0]).toBe('10 questions');
    expect(quizIntroCopy('y79', 10).tip).toMatch(/last few questions/i);
    expect(quizIntroCopy('gcse', 10).startLabel).toBe('Start paper');
  });
});

describe('formatElapsed', () => {
  it('pads minutes and seconds', () => {
    expect(formatElapsed(0)).toBe('00:00');
    expect(formatElapsed(72)).toBe('01:12');
  });
});

describe('quizXpAward', () => {
  it('prefers the API value and otherwise awards 10 per correct', () => {
    expect(quizXpAward({ xp: 40, correct: 8 })).toBe(40);
    expect(quizXpAward({ correct: 8 })).toBe(80);
    expect(quizXpAward({ correct: 0 })).toBe(0);
  });
});

describe('result copy', () => {
  it('switches headline and bar tone with the score', () => {
    expect(resultHeadline(true)).toBe('Well done!');
    expect(resultHeadline(false)).toBe('Keep going');
    expect(resultHeadline(true, 'gcse')).toBe('Strong paper');
    expect(scoreBarTone(80)).toBe('success');
    expect(scoreBarTone(50)).toBe('warn');
    expect(scoreBarTone(20)).toBe('danger');
  });
});
