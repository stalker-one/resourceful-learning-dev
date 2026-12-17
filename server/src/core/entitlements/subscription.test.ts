import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import User from '../../legacy/models/User.js';
import { hasActiveSubscription, requireSubscription } from './subscription.js';

function recorder() {
  const sent: { status?: number; body?: Record<string, unknown>; nexted?: boolean } = {};
  const res = {
    status(code: number) {
      sent.status = code;
      return this;
    },
    json(body: Record<string, unknown>) {
      sent.body = body;
      return this;
    },
  } as unknown as Response;
  const next: NextFunction = () => {
    sent.nexted = true;
  };
  return { res, next, sent };
}

let made = 0;

async function signedIn(fields: Record<string, unknown>): Promise<Request> {
  made += 1;
  const user = await User.create({
    email: `paywall-${made}@test.local`,
    password_hash: 'x',
    name: 'Learner',
    ...fields,
  });
  return { student: { id: user._id.toString() } } as unknown as Request;
}

describe('requireSubscription', () => {
  it('lets a plan through, whichever plan it is', async () => {
    for (const plan of ['one-subject', 'full-access', 'family-access', 'school-pro-teacher']) {
      const req = await signedIn({ hasActiveSubscription: true, subscriptionPlan: plan });
      const { res, next, sent } = recorder();
      await requireSubscription()(req, res, next);
      expect(sent.nexted, plan).toBe(true);
      expect(sent.status).toBeUndefined();
    }
  });

  it('refuses an account with no plan, in the shape the client already reads', async () => {
    // The regression: these reads only asked whether someone was signed in, so a free account
    // that called the API directly was served the paid content (#588).
    const req = await signedIn({ hasActiveSubscription: false, subscriptionPlan: null });
    const { res, next, sent } = recorder();
    await requireSubscription()(req, res, next);

    expect(sent.nexted).toBeUndefined();
    expect(sent.status).toBe(402);
    expect(sent.body?.code).toBe('PLAN_REQUIRED');
    expect((sent.body?.details as { plans: string[] }).plans).toContain('full-access');
  });

  it('refuses a plan whose time is up', async () => {
    const req = await signedIn({
      hasActiveSubscription: true,
      subscriptionPlan: 'full-access',
      subscriptionExpiresAt: new Date(Date.now() - 86_400_000),
    });
    const { res, next, sent } = recorder();
    await requireSubscription()(req, res, next);
    expect(sent.status).toBe(402);
  });

  it('lets an admin and an owner in without a subscription of their own', async () => {
    for (const fields of [{ role: 'admin' }, { isOwner: true }]) {
      const req = await signedIn(fields);
      const { res, next, sent } = recorder();
      await requireSubscription()(req, res, next);
      expect(sent.nexted, JSON.stringify(fields)).toBe(true);
    }
  });

  it('treats nobody signed in as nobody paying', async () => {
    expect(await hasActiveSubscription({} as Request)).toBe(false);
    const { res, next, sent } = recorder();
    await requireSubscription()({} as Request, res, next);
    expect(sent.status).toBe(402);
  });
});
