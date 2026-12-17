import { describe, expect, it } from 'vitest';
import { keyStageSlug, stageAttribute } from '../stage';

/**
 * Which key stage a learner is in (#1021).
 *
 * This drives two visible things — which painted scene loads and how large the question is set —
 * so getting it wrong is a six-year-old reading GCSE-sized type, or a sixteen-year-old revising
 * behind a cartoon child.
 */
describe('reading a key stage', () => {
  it('reads the stage when the profile names one', () => {
    expect(keyStageSlug({ keyStage: 'KS1' })).toBe('ks1');
    expect(keyStageSlug({ keyStage: 'KS2' })).toBe('ks2');
    expect(keyStageSlug({ keyStage: 'KS3' })).toBe('ks3');
    expect(keyStageSlug({ keyStage: 'KS4' })).toBe('gcse');
    expect(keyStageSlug({ keyStage: 'Key Stage 2' })).toBe('ks2');
  });

  it('puts reception and nursery with the youngest, where they belong', () => {
    expect(keyStageSlug({ keyStage: 'Reception' })).toBe('ks1');
    expect(keyStageSlug({ keyStage: 'EYFS' })).toBe('ks1');
    expect(keyStageSlug({ gradeName: 'Nursery' })).toBe('ks1');
  });

  it('falls back to the year when no stage is named', () => {
    expect(keyStageSlug({ gradeName: 'Year 1' })).toBe('ks1');
    expect(keyStageSlug({ gradeName: 'Year 4' })).toBe('ks2');
    expect(keyStageSlug({ gradeName: 'Year 8' })).toBe('ks3');
    expect(keyStageSlug({ gradeName: 'Year 11' })).toBe('gcse');
  });

  it('does not read Year 10 as Year 1', () => {
    // The bug this file exists to avoid repeating: a word boundary, not a prefix match.
    expect(keyStageSlug({ gradeName: 'Year 10' })).toBe('gcse');
    expect(keyStageSlug({ gradeName: 'Year 12' })).toBe('gcse');
    expect(keyStageSlug({ gradeName: 'Y10' })).toBe('gcse');
  });

  it('lets the named stage win over an oddly labelled year', () => {
    expect(keyStageSlug({ keyStage: 'KS4', gradeName: 'Year 1' })).toBe('gcse');
  });

  it('treats A Level as the oldest, not as unknown', () => {
    expect(keyStageSlug({ keyStage: 'A Level' })).toBe('gcse');
    expect(keyStageSlug({ keyStage: 'KS5' })).toBe('gcse');
  });

  it('guesses the middle when it knows nothing', () => {
    // KS2 is the least wrong default: never a cartoon for a teenager, never tiny type for a six
    // year old.
    expect(keyStageSlug({})).toBe('ks2');
    expect(keyStageSlug({ keyStage: 'Foundation Tier' })).toBe('ks2');
  });

  it('spreads onto a page root as one attribute', () => {
    expect(stageAttribute({ keyStage: 'KS1' })).toEqual({ 'data-stage': 'ks1' });
  });
});
