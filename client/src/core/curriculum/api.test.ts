import { describe, expect, it } from 'vitest';
import { withKeyStageDisplayNames } from './api';

describe('key stage display names (#939)', () => {
  it('shows KS4 as GCSE and KS5 as A Level, keeping the ids the server expects', () => {
    const stages = withKeyStageDisplayNames([
      { id: 'KS1', name: 'KS1' },
      { id: 'KS2', name: 'KS2' },
      { id: 'KS3', name: 'KS3' },
      { id: 'KS4', name: 'KS4' },
      { id: 'KS5', name: 'KS5' },
    ]);

    expect(stages.map((stage) => stage.name)).toEqual(['KS1', 'KS2', 'KS3', 'GCSE', 'A Level']);
    expect(stages.map((stage) => stage.id)).toEqual(['KS1', 'KS2', 'KS3', 'KS4', 'KS5']);
  });
});
