import { questionMixOf } from '../api';
import { describe, expect, it } from 'vitest';
import { canContinueFromContent, canContinueFromOptions, estimateQuestions, resolvedMinutes } from '../estimate';
import { EMPTY_DRAFT } from '../types';

describe('worksheet estimate and validation', () => {
  it('estimates about 12 questions for 20 minutes mixed', () => {
    expect(estimateQuestions(20, 'mixed')).toBe(12);
    expect(estimateQuestions(10, 'foundation')).toBeGreaterThanOrEqual(4);
    expect(resolvedMinutes({ lengthMinutes: 'custom', customMinutes: 25 })).toBe(25);
  });

  /*
   * A unit is enough; a topic narrows it (#1109).
   *
   * #1106 relaxed this before the engine could serve it and the form failed at the last step;
   * #1108 put the topic back. The engine builds from a unit now, so the gate asks for what a
   * teacher actually means — picking one sixth of fractions to get a sheet on fractions was the
   * old rule.
   */
  it('requires a unit or a topic before leaving content', () => {
    expect(canContinueFromContent(EMPTY_DRAFT)).toBe(false);
    // A unit on its own: the sheet covers all of it.
    expect(canContinueFromContent({
      ...EMPTY_DRAFT,
      curriculum: { unitId: 88 },
    })).toBe(true);
    expect(canContinueFromContent({
      ...EMPTY_DRAFT,
      curriculum: { unitId: 88, topicId: 431 },
    })).toBe(true);
    /*
     * A topic with no unit is not a shape the picker produces, but a draft saved in
     * `sessionStorage` before #1106 has it, and coming back to a step you cannot leave is its
     * own bug.
     */
    expect(canContinueFromContent({
      ...EMPTY_DRAFT,
      curriculum: { topicId: 431 },
    })).toBe(true);
  });

  it('requires options before generate', () => {
    expect(canContinueFromOptions(EMPTY_DRAFT)).toBe(true);
    expect(canContinueFromOptions({ ...EMPTY_DRAFT, customMinutes: 0, lengthMinutes: 'custom' })).toBe(true);
  });
});


describe('questionMixOf', () => {
  const draft = (questionStyle: 'smart' | 'practice' | 'exam', mixTypes: boolean) =>
    ({ questionStyle, mixTypes });

  it('sends the blend the design calls Smart mix', () => {
    // Smart mix already blends, so the toggle does not change what it asks for.
    expect(questionMixOf(draft('smart', true))).toBe('rl_recommended');
    expect(questionMixOf(draft('smart', false))).toBe('rl_recommended');
  });

  it('keeps a focused style focused, and mixes the formats when asked', () => {
    expect(questionMixOf(draft('practice', false))).toBe('short');
    expect(questionMixOf(draft('exam', false))).toBe('exam_style');
    expect(questionMixOf(draft('practice', true))).toBe('mixed');
    expect(questionMixOf(draft('exam', true))).toBe('mixed');
  });
});

