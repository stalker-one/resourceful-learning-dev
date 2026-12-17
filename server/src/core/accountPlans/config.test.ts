import { describe, expect, it } from 'vitest';
import { schoolBundlePriceGbp } from './config.js';

describe('schoolProTeacher pricing', () => {
  it('charges bundle price for up to four licences', () => {
    expect(schoolBundlePriceGbp(4)).toBe(349);
    expect(schoolBundlePriceGbp(3)).toBe(349);
  });

  it('adds £80 per licence beyond the bundle of four', () => {
    expect(schoolBundlePriceGbp(5)).toBe(429);
    expect(schoolBundlePriceGbp(6)).toBe(509);
  });
});
