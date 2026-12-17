import { describe, expect, it } from 'vitest';
import {
  childStatusBadge,
  encourage,
  goalPct,
  lastActiveLabel,
  minutesLabel,
  needsAttention,
  progressTip,
  weekGoalPair,
} from '../format';
import type { ChildSummary } from '../types';

// A Thursday, so "late in the week" applies.
const now = new Date('2026-10-15T18:00:00Z');
const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 3_600_000).toISOString();

const child = (overrides: Partial<ChildSummary> = {}): ChildSummary => ({
  id: 'c1',
  name: 'Leo',
  yearGroup: 'Year 10',
  keyStage: 'KS4',
  mode: 'independent',
  username: 'leo',
  email: null,
  lastActiveAt: hoursAgo(2),
  streakDays: 3,
  xp: 100,
  weekMinutes: 120,
  weeklyGoalMinutes: 180,
  overallProgressPct: 50,
  focusAreas: [],
  ...overrides,
});

describe('parent hub formatting', () => {
  it('describes when a child was last active', () => {
    expect(lastActiveLabel(null, now)).toBe('Not started yet');
    expect(lastActiveLabel(hoursAgo(0.02), now)).toBe('Active now');
    expect(lastActiveLabel(hoursAgo(0.5), now)).toBe('Active 30 min ago');
    expect(lastActiveLabel(hoursAgo(5), now)).toBe('Active 5 h ago');
    expect(lastActiveLabel(hoursAgo(30), now)).toBe('Active yesterday');
    expect(lastActiveLabel(hoursAgo(80), now)).toBe('Active 3 days ago');
  });

  it('formats minutes and caps goal progress', () => {
    expect(minutesLabel(45)).toBe('45 min');
    expect(minutesLabel(60)).toBe('1 h');
    expect(minutesLabel(135)).toBe('2 h 15 min');
    expect(goalPct({ weekMinutes: 90, weeklyGoalMinutes: 60 })).toBe(100);
    expect(goalPct({ weekMinutes: 10, weeklyGoalMinutes: 0 })).toBe(0);
  });

  it('flags quiet or far-behind independent children only', () => {
    expect(needsAttention(child(), now)).toBe(false);
    expect(needsAttention(child({ lastActiveAt: hoursAgo(80) }), now)).toBe(true);
    expect(needsAttention(child({ lastActiveAt: null }), now)).toBe(true);
    expect(needsAttention(child({ weekMinutes: 20 }), now)).toBe(true);
    expect(needsAttention(child({ mode: 'supervised', lastActiveAt: null }), now)).toBe(false);
  });

  it('formats week/goal pairs and status badges for the child card', () => {
    expect(weekGoalPair(child({ weekMinutes: 0, weeklyGoalMinutes: 180 }))).toEqual({
      done: '0 min',
      goal: '3 hours',
    });
    expect(childStatusBadge(child({ lastActiveAt: null, weekMinutes: 0, xp: 0 }), now)).toEqual({
      label: 'Getting started',
      tone: 'success',
    });
    expect(childStatusBadge(child({ lastActiveAt: hoursAgo(80) }), now).label).toBe('Needs a check-in');
    expect(childStatusBadge(child({ weekMinutes: 20, weeklyGoalMinutes: 180 }), now).label).toBe('Needs a check-in');
    expect(childStatusBadge(child({ mode: 'supervised', weekMinutes: 20, weeklyGoalMinutes: 180 }), now).label).toBe(
      'A little behind',
    );
    expect(encourage(child({ weekMinutes: 160, weeklyGoalMinutes: 180 }), now).title).toBe('Almost there!');
    expect(
      progressTip({
        name: 'Leo Khan',
        focusAreas: ['Ionic bonding'],
        subjects: [
          { subject: 'Mathematics', progressPct: 64 },
          { subject: 'Biology', progressPct: 52 },
        ],
      }),
    ).toMatch(/Mathematics/);
  });
});
