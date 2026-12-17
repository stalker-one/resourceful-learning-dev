/**
 * The helper picture under a question (#144).
 *
 * The rule this file exists to hold: **declining is the right answer most of the time.** A visual
 * that shows the wrong thing is worse than none, because a child will trust it and count the
 * wrong things — so every test for a picture is matched by one for refusing to draw it.
 */

import { describe, expect, it } from 'vitest';
import { questionVisual, visualLabel } from '../../../core/visuals';

describe('counters', () => {
  it('draws two groups for a small addition', () => {
    expect(questionVisual('What is 3 + 4?')).toEqual({
      kind: 'counters',
      left: 3,
      right: 4,
      operator: '+',
    });
  });

  it('reads the words a question for a six-year-old actually uses', () => {
    expect(questionVisual('What is 5 add 2?')).toMatchObject({ kind: 'counters', left: 5, right: 2 });
    expect(questionVisual('6 plus 3 equals?')).toMatchObject({ kind: 'counters', left: 6, right: 3 });
  });

  it('stops counting dots once there are too many to count', () => {
    // Eleven and twelve are a wall of dots, not a picture. The line takes over.
    expect(questionVisual('What is 11 + 2?')).toMatchObject({ kind: 'numberLine' });
  });
});

describe('the number line', () => {
  it('counts back for a subtraction', () => {
    expect(questionVisual('What is 12 - 5?')).toMatchObject({
      kind: 'numberLine',
      start: 12,
      step: 5,
      operator: '-',
    });
  });

  it('declines a subtraction that would go below zero', () => {
    // Not a primary question — far more likely that something was misread than that the
    // question really wants negative numbers drawn on a counting line.
    expect(questionVisual('What is 3 - 8?')).toBeNull();
  });

  it('declines numbers too big for a line anybody can read', () => {
    expect(questionVisual('What is 64 + 37?')).toBeNull();
  });
});

describe('fraction bars', () => {
  it('draws the bar for words and for digits', () => {
    expect(questionVisual('What is a quarter of 8?')).toEqual({
      kind: 'fractionBar',
      parts: 4,
      shaded: 1,
      of: 8,
    });
    expect(questionVisual('Work out 3/4 of 12')).toEqual({
      kind: 'fractionBar',
      parts: 4,
      shaded: 3,
      of: 12,
    });
    expect(questionVisual('Shade two thirds')).toEqual({ kind: 'fractionBar', parts: 3, shaded: 2 });
  });

  it('beats the counters when a question contains both', () => {
    // "a half of 8" has two numbers in it and would otherwise be drawn as an addition, which
    // answers a completely different question.
    expect(questionVisual('What is a half of 8?')).toMatchObject({ kind: 'fractionBar', parts: 2 });
  });

  it('declines a fraction that makes no sense', () => {
    expect(questionVisual('What is 5/4 of 12?')).toBeNull();
    expect(questionVisual('What is 7/1 of 3?')).toBeNull();
  });
});

describe('knowing when not to draw', () => {
  it('says nothing for a question it cannot draw honestly', () => {
    for (const text of [
      'Which word is a noun?',
      'Name the capital of France',
      'Explain why plants need light',
      'Differentiate y = 3x^2 with respect to x',
      '',
    ]) {
      expect(questionVisual(text)).toBeNull();
    }
  });
});

describe('what a screen reader hears', () => {
  it('describes what the picture shows, not what it means', () => {
    // They have already read the question; reciting it back helps nobody.
    expect(visualLabel({ kind: 'counters', left: 3, right: 4, operator: '+' })).toBe(
      '3 counters and 4 more counters',
    );
    expect(
      visualLabel({ kind: 'numberLine', from: 0, to: 20, start: 12, step: 5, operator: '-' }),
    ).toContain('counting back 5');
    expect(visualLabel({ kind: 'fractionBar', parts: 4, shaded: 1, of: 8 })).toContain('of 8');
  });
});
