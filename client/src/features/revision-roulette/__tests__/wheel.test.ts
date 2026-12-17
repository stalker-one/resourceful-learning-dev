import { describe, expect, it } from 'vitest';
import {
  fitWheelLabel,
  landingRotation,
  segmentIndexForSubject,
  sliceDegrees,
  SPIN_TURNS,
} from '../wheel';

describe('wheel math', () => {
  it('splits the circle evenly', () => {
    expect(sliceDegrees(0)).toBe(360);
    expect(sliceDegrees(1)).toBe(360);
    expect(sliceDegrees(4)).toBe(90);
  });

  it('fits long topic names into fewer shorter lines on busy wheels', () => {
    const busy = fitWheelLabel("Earth's carbon cycle and resources climate change", 5);
    expect(busy.lines.length).toBeLessThanOrEqual(2);
    expect(busy.lines.join(' ').length).toBeLessThan("Earth's carbon cycle and resources climate change".length);
    expect(busy.fontSize).toBeLessThan(fitWheelLabel('Algebra', 3).fontSize);

    const roomy = fitWheelLabel('Forces and motion', 3);
    expect(roomy.lines.join(' ')).toContain('Forces');
    expect(roomy.lines.every((line) => line.length <= 16)).toBe(true);
  });

  it('lands the requested segment under the top pointer', () => {
    expect(landingRotation(0, 1)).toBe(SPIN_TURNS * 360 - 180);
    expect(landingRotation(0, 4)).toBe(SPIN_TURNS * 360 - 45);
    expect(landingRotation(1, 4)).toBe(SPIN_TURNS * 360 - 135);
  });

  it('keeps turning forwards on every spin of the sitting', () => {
    expect(landingRotation(1, 4, 2)).toBe(2 * SPIN_TURNS * 360 - 135);
    expect(landingRotation(1, 4, 3)).toBeGreaterThan(landingRotation(1, 4, 2));
  });

  it('maps a subject id to its segment, defaulting to the first slice', () => {
    expect(segmentIndexForSubject([12, 5, 9], 5)).toBe(1);
    expect(segmentIndexForSubject([12, 5], 99)).toBe(0);
  });
});
