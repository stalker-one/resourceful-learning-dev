import { describe, expect, it } from 'vitest';
import {
  bandForYearGroup,
  clampCustomMinutes,
  formatDailyHint,
  formatDurationParts,
  formatSuggestedRoutine,
  formatWeeklyHours,
  matchPreset,
  presetsForYearGroup,
  recommendedMinutes,
  yearNumberFromGroup,
} from '../weeklyGoals';

describe('weeklyGoals', () => {
  it('parses year numbers from hub labels', () => {
    expect(yearNumberFromGroup('Year 9')).toBe(9);
    expect(yearNumberFromGroup('Y10')).toBe(10);
    expect(yearNumberFromGroup('Reception')).toBeNull();
  });

  it('matches the Year 9 chart band (2 / 3 / 5 hours)', () => {
    const presets = presetsForYearGroup('Year 9');
    expect(presets.map((p) => p.minutes)).toEqual([120, 180, 300]);
    expect(recommendedMinutes('Year 9')).toBe(180);
    expect(formatWeeklyHours(180)).toBe('3 hours a week');
    expect(formatDailyHint(180)).toBe('~30 mins a day (6 days)');
    expect(formatDailyHint(120)).toBe('~20 mins a day (6 days)');
    expect(formatDailyHint(300)).toBe('~50 mins a day (6 days)');
  });

  it('follows the recommended weekly goals chart by year band', () => {
    expect(presetsForYearGroup('Year 1').map((p) => p.minutes)).toEqual([30, 60, 90]);
    expect(formatWeeklyHours(30)).toBe('30 minutes a week');
    expect(formatDailyHint(30)).toBe('~5 mins a day (6 days)');
    expect(presetsForYearGroup('Year 4').map((p) => p.minutes)).toEqual([60, 90, 150]);
    expect(formatWeeklyHours(90)).toBe('1.5 hours a week');
    expect(presetsForYearGroup('Year 6').map((p) => p.minutes)).toEqual([90, 120, 180]);
    expect(presetsForYearGroup('Year 8').map((p) => p.minutes)).toEqual([90, 150, 240]);
    expect(presetsForYearGroup('Year 11').map((p) => p.minutes)).toEqual([180, 300, 480]);
    expect(bandForYearGroup('Year 12').consistentHours).toBe(5);
  });

  it('marks unknown minute totals as custom', () => {
    expect(matchPreset('Year 9', 180)).toBe('consistent');
    expect(matchPreset('Year 9', 75)).toBe('custom');
  });

  it('clamps custom goals to 30-minute steps between 30 minutes and 20 hours', () => {
    expect(clampCustomMinutes(0)).toBe(30);
    expect(clampCustomMinutes(44)).toBe(30);
    expect(clampCustomMinutes(45)).toBe(60);
    expect(clampCustomMinutes(270)).toBe(270);
    expect(clampCustomMinutes(9999)).toBe(1200);
    expect(formatDurationParts(270)).toBe('4 hours 30 minutes');
    expect(formatSuggestedRoutine(270)).toBe('Around 45 minutes a day, 6 days a week.');
  });
});
