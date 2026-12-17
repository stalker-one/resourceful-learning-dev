/**
 * Which band a year belongs to (#129).
 *
 * The case worth protecting above all others is Year 10 vs Year 1: a regex without `\b` matches
 * "year 1" inside "Year 10" and hands every GCSE student the primary-school treatment. The same
 * trap has already cost this codebase a fix once, in the English coming-soon gate.
 */

import { describe, expect, it } from 'vitest';
import { bandAnimates, bandAttribute, isEarlyYears, keyStageBand } from './band';

describe('key stage bands', () => {
  it('gives the younger years the playful treatment', () => {
    for (const hint of [
      { keyStage: 'Early Years', gradeName: 'Reception' },
      { keyStage: 'KS 1', gradeName: 'Year 1' },
      { keyStage: 'KS 1', gradeName: 'Year 2' },
      { keyStage: 'KS 2', gradeName: 'Year 4' },
      { keyStage: 'KS 3', gradeName: 'Year 9' },
    ]) {
      expect(keyStageBand(hint)).toBe('playful');
    }
  });

  it('gives the exam years the focused one', () => {
    for (const hint of [
      { keyStage: 'KS 4', gradeName: 'Year 10' },
      { keyStage: 'GCSE', gradeName: 'Year 11' },
      { keyStage: 'A Levels', gradeName: 'Year 12' },
      { keyStage: 'A Levels', gradeName: 'Year 13' },
      { keyStage: 'Key Stage 5', gradeName: '' },
    ]) {
      expect(keyStageBand(hint)).toBe('focused');
    }
  });

  it('does not read Year 10 as Year 1', () => {
    // The whole reason the year patterns carry `\b`.
    expect(keyStageBand({ gradeName: 'Year 10' })).toBe('focused');
    expect(keyStageBand({ gradeName: 'Year 1' })).toBe('playful');
    expect(keyStageBand({ gradeName: 'Y13' })).toBe('focused');
    expect(keyStageBand({ gradeName: 'Y1' })).toBe('playful');
  });

  it('reads the key stage from an object as well as a string', () => {
    expect(keyStageBand({ keyStage: { name: 'GCSE' } })).toBe('focused');
    expect(keyStageBand({ keyStage: { key: 'ks4' } })).toBe('focused');
    expect(keyStageBand({ keyStage: { name: 'KS 2' } })).toBe('playful');
  });

  it('falls back to playful when it has nothing to go on', () => {
    // Readable by everybody. The dense treatment is genuinely harder for a child, and a missing
    // year is far more likely to be an incomplete primary profile than a sixth-former.
    expect(keyStageBand({})).toBe('playful');
    expect(keyStageBand({ keyStage: null, gradeName: null })).toBe('playful');
    expect(keyStageBand({ gradeName: 'something nobody expected' })).toBe('playful');
  });

  it('says which band may animate, and hands the page an attribute to branch on', () => {
    expect(bandAnimates('playful')).toBe(true);
    expect(bandAnimates('focused')).toBe(false);
    expect(bandAttribute('focused')).toEqual({ 'data-band': 'focused' });
  });

  it('knows the early years: Reception to Year 7 (#968, #982)', () => {
    for (const hint of [
      { keyStage: 'Early Years', gradeName: 'Reception' },
      { keyStage: 'KS 1', gradeName: 'Year 1' },
      { keyStage: 'KS2', gradeName: '' },
      { keyStage: '', gradeName: 'Year 6' },
    ]) {
      expect(isEarlyYears(hint)).toBe(true);
    }
    for (const hint of [
      { keyStage: 'GCSE', gradeName: 'Year 10' },
      { keyStage: '', gradeName: 'Year 10' },
      { keyStage: 'A Levels', gradeName: 'Year 12' },
      {},
    ]) {
      expect(isEarlyYears(hint)).toBe(false);
    }
  });

  it('keeps Year 7 with the young ones and lets Year 8 grow out of it (#982)', () => {
    // Eleven in September and in Year 6 in July: cutting the colour at the school gate treats a
    // change of building as a change of child. The year beats the key stage, which is why this
    // works when the profile says both.
    expect(isEarlyYears({ keyStage: 'KS 3', gradeName: 'Year 7' })).toBe(true);
    expect(isEarlyYears({ keyStage: '', gradeName: 'Y7' })).toBe(true);

    expect(isEarlyYears({ keyStage: 'KS 3', gradeName: 'Year 8' })).toBe(false);
    expect(isEarlyYears({ keyStage: 'KS 3', gradeName: 'Year 9' })).toBe(false);
    // A key stage with no year is not early: the extras are opted into, not assumed.
    expect(isEarlyYears({ keyStage: 'KS 3', gradeName: '' })).toBe(false);

    // Still the playful band throughout KS3 — this only decides the extras on top of it.
    expect(keyStageBand({ keyStage: 'KS 3', gradeName: 'Year 8' })).toBe('playful');
  });
});
