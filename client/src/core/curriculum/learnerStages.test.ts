import { describe, expect, it } from 'vitest';
import { ensureEyfsKeyStage, EYFS_YEAR_FALLBACKS, yearsForKeyStage } from './learnerStages';

describe('ensureEyfsKeyStage', () => {
  it('prepends EYFS when the hub list starts at KS1', () => {
    expect(ensureEyfsKeyStage([{ id: 'KS1', name: 'KS1' }, { id: 'KS2', name: 'KS2' }])).toEqual([
      { id: 'EYFS', name: 'EYFS' },
      { id: 'KS1', name: 'KS1' },
      { id: 'KS2', name: 'KS2' },
    ]);
  });

  it('does not duplicate an existing Early Years stage', () => {
    const withEyfs = [{ id: 'EYFS', name: 'Early Years' }, { id: 'KS1', name: 'KS1' }];
    expect(ensureEyfsKeyStage(withEyfs)).toEqual(withEyfs);
  });
});

describe('yearsForKeyStage', () => {
  it('falls back to Nursery and Reception for EYFS when the hub has none', () => {
    expect(yearsForKeyStage('EYFS', [])).toEqual(EYFS_YEAR_FALLBACKS);
  });

  it('keeps hub years when they exist', () => {
    const years = [{ id: 'Reception', name: 'Reception' }];
    expect(yearsForKeyStage('EYFS', years)).toEqual(years);
  });

  it('does not invent years for other stages', () => {
    expect(yearsForKeyStage('KS1', [])).toEqual([]);
  });
});
