import { describe, expect, it } from 'vitest';
import { addDaysYmd, weekDates, weekdayMon0 } from './week.js';

describe('parent-hub week helpers', () => {
  it('builds a Monday-first London week', () => {
    const days = weekDates(new Date('2026-10-31T12:00:00Z'));
    expect(days).toHaveLength(7);
    expect(weekdayMon0(days[0])).toBe(0);
    expect(days[6]).toBe(addDaysYmd(days[0], 6));
  });
});
