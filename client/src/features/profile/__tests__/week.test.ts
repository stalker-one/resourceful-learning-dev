import { describe, expect, it } from 'vitest';
import { compactMins, dateKey, dateKeyLondon, dayLabel, startOfWeek, weekDaysFrom, weekRangeLabel } from '../utils';

describe('planner week (UK)', () => {
  it('starts Monday 12 Oct 2026 and does not mark Tuesday as today on Thursday', () => {
    const thursday = new Date('2026-10-15T12:00:00Z');
    const start = startOfWeek(thursday);
    const days = weekDaysFrom(start);

    expect(dayLabel(days[0])).toBe('Mon');
    expect(days[0].getDate()).toBe(12);
    expect(dayLabel(days[1])).toBe('Tue');
    expect(days[1].getDate()).toBe(13);
    expect(dateKeyLondon(thursday)).toBe('2026-10-15');
    expect(dateKey(days[1])).not.toBe(dateKeyLondon(thursday));
    expect(dateKey(days[3])).toBe('2026-10-15');
    expect(weekRangeLabel(days)).toBe('12–18 Oct 2026');
  });

  it('keeps three-letter day names', () => {
    const tuesday = new Date('2026-10-13T12:00:00Z');
    expect(dayLabel(tuesday)).toBe('Tue');
  });

  it('prints compact study-time totals', () => {
    expect(compactMins(45)).toBe('45m');
    expect(compactMins(120)).toBe('2h');
  });
});
