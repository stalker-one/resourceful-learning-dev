import type { Request, Response } from 'express';
import { afterEach, describe, expect, it } from 'vitest';
import type { FeatureUser } from '../../types/index.js';
import { featureVerdict, getFeatures, isFeatureEnabled, parseEnabledKeys, plansFor } from './index.js';
import { requireFeature } from './middleware.js';

const original = process.env.FEATURES_ENABLED;

afterEach(() => {
  if (original === undefined) {
    delete process.env.FEATURES_ENABLED;
  } else {
    process.env.FEATURES_ENABLED = original;
  }
});

/** Drive `requireFeature` without a server: it only ever touches `user`, `status` and `json`. */
function guard(key: string, user: FeatureUser | null) {
  const req = { user, requestId: 'req-test' } as unknown as Request;
  const sent: { status?: number; body?: Record<string, unknown> } = {};
  const res = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    json(payload: Record<string, unknown>) {
      sent.body = payload;
      return this;
    },
  } as unknown as Response;
  let passed = false;
  requireFeature(key)(req, res, () => {
    passed = true;
  });
  return { ...sent, passed };
}

describe('parseEnabledKeys', () => {
  it('returns null when env is empty so defaults apply', () => {
    expect(parseEnabledKeys(undefined)).toBeNull();
    expect(parseEnabledKeys('')).toBeNull();
    expect(parseEnabledKeys('  ')).toBeNull();
  });

  it('splits a comma-separated allowlist', () => {
    expect(parseEnabledKeys('tools-hub, worksheet-builder')).toEqual([
      'tools-hub',
      'worksheet-builder',
    ]);
  });
});

describe('getFeatures', () => {
  it('returns catalogue defaults when env is empty', () => {
    const features = getFeatures('');
    expect(features['tools-hub']?.enabled).toBe(true);
    expect(features['worksheet-builder']?.enabled).toBe(true);
    expect(features['worksheet-builder']?.roles).toContain('teacher');
  });

  it('treats a set env value as an allowlist', () => {
    const features = getFeatures('worksheet-builder');
    expect(features['tools-hub']?.enabled).toBe(false);
    expect(features['worksheet-builder']?.enabled).toBe(true);
  });

  it('keeps shipped pages on when the allowlist omits them', () => {
    const features = getFeatures('worksheet-builder,test-me');
    expect(features['parent-hub']?.enabled).toBe(true);
    expect(features['teacher-hub']?.enabled).toBe(true);
    expect(features['english-hub']?.enabled).toBe(true);
    expect(features['rewards-centre']?.enabled).toBe(true);
    expect(features['billing-centre']?.enabled).toBe(true);
    // Production's allowlist names tools, and left the affiliate programme on Coming Soon for
    // every signed-in account until it joined this set (#843).
    expect(features['affiliates']?.enabled).toBe(true);
    expect(features['tools-hub']?.enabled).toBe(false);
  });

  it('has the affiliate programme on with no allowlist at all', () => {
    expect(getFeatures('')['affiliates']?.enabled).toBe(true);
    expect(getFeatures(undefined)['affiliates']?.enabled).toBe(true);
  });

  it('gives the school licence every tool, and the teacher licence only its own', () => {
    const features = getFeatures('');
    // "All tools only for schools": the School licence joins the Full Access set…
    expect(features['test-me']?.plans).toContain('school-pro-teacher');
    expect(features['revision-roulette']?.plans).toContain('school-pro-teacher');
    // …and the Teacher licence does not, because its card does not sell the AI revision tools.
    expect(features['test-me']?.plans).not.toContain('teacher-individual');
  });

  it('publishes a tool’s plans, so the client can show what unlocks it', () => {
    const features = getFeatures('');
    expect(features['test-me']?.plans).toEqual(['full-access', 'family-access', 'school-pro-teacher', 'insider']);
    // The Worksheet Builder is tiered by its free allowance rather than paywalled, and the hub
    // only lists tools, so neither carries plans.
    expect(features['worksheet-builder']?.plans).toBeUndefined();
    expect(features['tools-hub']?.plans).toBeUndefined();
  });
});

describe('isFeatureEnabled', () => {
  it('is true for default-on tools-hub with no user', () => {
    delete process.env.FEATURES_ENABLED;
    expect(isFeatureEnabled('tools-hub')).toBe(true);
  });

  it('is false for an unknown key', () => {
    expect(isFeatureEnabled('not-a-feature')).toBe(false);
  });

  it('checks roles when the flag lists them', () => {
    process.env.FEATURES_ENABLED = 'worksheet-builder';
    expect(isFeatureEnabled('worksheet-builder')).toBe(false);
    expect(isFeatureEnabled('worksheet-builder', { role: 'student' })).toBe(true);
    expect(isFeatureEnabled('worksheet-builder', { role: 'teacher' })).toBe(true);
    expect(isFeatureEnabled('worksheet-builder', { role: 'parent' })).toBe(true);
  });
});

describe('featureVerdict', () => {
  it('says which rule refused, because the answers differ', () => {
    process.env.FEATURES_ENABLED = 'worksheet-builder';
    expect(featureVerdict('test-me', { role: 'student', plan: 'full-access' })).toBe('off');
    expect(featureVerdict('worksheet-builder', { role: 'nobody', plan: 'full-access' })).toBe('role');
    expect(featureVerdict('worksheet-builder', { role: 'student', plan: 'one-subject' })).toBe('ok');
  });

  it('refuses a plan that does not include the tool, and a free account with none', () => {
    process.env.FEATURES_ENABLED = 'test-me,worksheet-builder';
    // Test Me is sold under Full Access: "revision tools & AI quizzes".
    expect(featureVerdict('test-me', { role: 'student', plan: 'one-subject' })).toBe('plan');
    expect(featureVerdict('test-me', { role: 'student' })).toBe('plan');
    expect(featureVerdict('test-me', { role: 'student', plan: 'full-access' })).toBe('ok');
    expect(featureVerdict('test-me', { role: 'student', plan: 'family-access' })).toBe('ok');
    // The Worksheet Builder has a free allowance rather than a paywall, so no plan still passes
    // the gate and the quota does the tiering.
    expect(featureVerdict('worksheet-builder', { role: 'student' })).toBe('ok');
  });
});

describe('plansFor', () => {
  it('names the plans that unlock a tool, and nothing for an ungated one', () => {
    expect(plansFor('test-me', '')).toEqual(['full-access', 'family-access', 'school-pro-teacher', 'insider']);
    expect(plansFor('tools-hub', '')).toEqual([]);
    expect(plansFor('not-a-feature', '')).toEqual([]);
  });
});

describe('requireFeature', () => {
  it('passes a user whose plan includes the tool', () => {
    process.env.FEATURES_ENABLED = 'test-me';
    const res = guard('test-me', { role: 'student', plan: 'full-access' });
    expect(res.passed).toBe(true);
    expect(res.status).toBeUndefined();
  });

  it('answers 402 with the unlocking plans when the plan is wrong', () => {
    process.env.FEATURES_ENABLED = 'test-me';
    const res = guard('test-me', { role: 'student', plan: 'one-subject' });
    expect(res.passed).toBe(false);
    expect(res.status).toBe(402);
    expect(res.body?.code).toBe('PLAN_REQUIRED');
    expect(res.body?.details).toEqual({ feature: 'test-me', plans: ['full-access', 'family-access', 'school-pro-teacher', 'insider'] });
  });

  it('answers 402 for a signed-in account with no plan at all', () => {
    process.env.FEATURES_ENABLED = 'test-me';
    const res = guard('test-me', { role: 'student' });
    expect(res.status).toBe(402);
    expect(res.body?.code).toBe('PLAN_REQUIRED');
  });

  it('still answers 404 for a flag that is off, so we do not leak it', () => {
    process.env.FEATURES_ENABLED = 'worksheet-builder';
    const res = guard('test-me', { role: 'student', plan: 'full-access' });
    expect(res.passed).toBe(false);
    expect(res.status).toBe(404);
    expect(res.body?.code).toBe('NOT_FOUND');
  });

  it('still answers 404 for a role that may never use the tool', () => {
    process.env.FEATURES_ENABLED = 'parent-hub';
    const res = guard('parent-hub', { role: 'student', plan: 'full-access' });
    expect(res.status).toBe(404);
    expect(res.body?.code).toBe('NOT_FOUND');
  });
});
