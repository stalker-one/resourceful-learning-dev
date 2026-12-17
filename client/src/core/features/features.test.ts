import { describe, expect, it } from 'vitest';
import { mergeKnownFeatures } from './index';
import { planLabel, unlockedByLabel } from './plans';
import { canonicalRole } from '../session';

describe('mergeKnownFeatures', () => {
  it('keeps parent-hub on when the server catalogue omits it', () => {
    expect(mergeKnownFeatures({ 'tools-hub': { enabled: true } })['parent-hub']?.enabled).toBe(true);
  });

  it('keeps teacher-hub on when the server catalogue omits it', () => {
    expect(mergeKnownFeatures({ 'tools-hub': { enabled: true } })['teacher-hub']?.enabled).toBe(true);
  });

  it('keeps school-hub on when the server catalogue omits it', () => {
    expect(mergeKnownFeatures({ 'tools-hub': { enabled: true } })['school-hub']?.enabled).toBe(true);
  });

  it('keeps rewards-centre on when the server catalogue omits it', () => {
    expect(mergeKnownFeatures({ 'tools-hub': { enabled: true } })['rewards-centre']?.enabled).toBe(true);
  });

  it('keeps shipped pages on when a production allowlist wrongly turns them off', () => {
    expect(mergeKnownFeatures({ 'parent-hub': { enabled: false } })['parent-hub']?.enabled).toBe(true);
    expect(mergeKnownFeatures({ 'teacher-hub': { enabled: false } })['teacher-hub']?.enabled).toBe(true);
    expect(mergeKnownFeatures({ 'school-hub': { enabled: false } })['school-hub']?.enabled).toBe(true);
    expect(mergeKnownFeatures({ 'english-hub': { enabled: false } })['english-hub']?.enabled).toBe(true);
    expect(mergeKnownFeatures({ 'rewards-centre': { enabled: false } })['rewards-centre']?.enabled).toBe(true);
    expect(mergeKnownFeatures({ leaderboard: { enabled: false } }).leaderboard?.enabled).toBe(true);
  });
});

describe('canonicalRole', () => {
  it('maps the legacy admin cookie to platform_admin', () => {
    expect(canonicalRole('admin')).toBe('platform_admin');
  });

  it('passes the RBAC names through untouched', () => {
    expect(canonicalRole('student')).toBe('student');
    expect(canonicalRole('teacher')).toBe('teacher');
    expect(canonicalRole('school_admin')).toBe('school_admin');
    expect(canonicalRole('platform_admin')).toBe('platform_admin');
  });

  it('returns undefined when there is no session role', () => {
    expect(canonicalRole(undefined)).toBeUndefined();
    expect(canonicalRole(null)).toBeUndefined();
    expect(canonicalRole('')).toBeUndefined();
  });
});

describe('plan names', () => {
  it('reads a plan id the way the pricing page writes it', () => {
    expect(planLabel('full-access')).toBe('Full Access');
    expect(planLabel('one-subject')).toBe('One Subject');
    expect(planLabel('school-pro-teacher')).toBe('School');
  });

  it('falls back to the id, so a plan we have not named still reads as something', () => {
    expect(planLabel('future-plan')).toBe('future-plan');
  });

  it('joins the plans that unlock a tool into one phrase', () => {
    expect(unlockedByLabel(['full-access'])).toBe('Full Access');
    expect(unlockedByLabel(['full-access', 'family-access'])).toBe('Full Access or Family Access');
    expect(unlockedByLabel(['full-access', 'family-access', 'school-pro-teacher'])).toBe(
      'Full Access, Family Access or School',
    );
    // Nothing gates it, so there is nothing to say.
    expect(unlockedByLabel([])).toBe('');
  });
});
