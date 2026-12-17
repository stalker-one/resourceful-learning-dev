import type { Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import User from '../../legacy/models/User.js';
import { refuseWrongSubject } from './refuse.js';

/** A response that records what was sent instead of sending it. */
function recorder() {
  const sent: { status?: number; body?: Record<string, unknown> } = {};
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
  return { res, sent };
}

let made = 0;

/** A signed-in learner on `plan`, entitled to `subject`. */
async function learner(plan: string | null, subject: string | null): Promise<Request> {
  made += 1;
  const user = await User.create({
    email: `subject-refusal-${made}@test.local`,
    password_hash: 'x',
    name: 'Learner',
    hasActiveSubscription: plan !== null,
    subscriptionPlan: plan,
    subscriptionSubject: subject,
  });
  return { student: { id: user._id.toString() } } as unknown as Request;
}

describe('refuseWrongSubject', () => {
  it('refuses a subject the plan was not bought for, and names what would unlock it', async () => {
    const { res, sent } = recorder();
    const refused = await refuseWrongSubject(await learner('one-subject', 'maths'), res, 'science');

    expect(refused).toBe(true);
    expect(sent.status).toBe(402);
    expect(sent.body?.code).toBe('PLAN_REQUIRED');
    expect(sent.body?.details).toEqual({
      subject: 'science',
      allowed: 'maths',
      plans: ['full-access', 'family-access'],
    });
    // The message is the one the learner reads on the upgrade page.
    expect(String(sent.body?.message)).toContain('only includes maths');
  });

  it('counts Chemistry as the Science a Science plan bought', async () => {
    const { res, sent } = recorder();
    const req = await learner('one-subject', 'science');
    for (const key of ['science-chemistry', 'Physics', 'Biology', 'Combined Science']) {
      expect(await refuseWrongSubject(req, res, key)).toBe(false);
    }
    expect(sent.status).toBeUndefined();
  });

  it('… and still keeps those branches from a Maths plan', async () => {
    const { res } = recorder();
    const req = await learner('one-subject', 'maths');
    for (const key of ['science-chemistry', 'Physics', 'Biology']) {
      expect(await refuseWrongSubject(req, res, key)).toBe(true);
    }
  });

  it('has no opinion about a plan that covers everything', async () => {
    const { res } = recorder();
    for (const plan of ['full-access', 'family-access']) {
      expect(await refuseWrongSubject(await learner(plan, null), res, 'science')).toBe(false);
    }
  });

  it('lets an unknown subject through, and a request with nobody signed in', async () => {
    const { res } = recorder();
    // Nothing to hide behind a subject we cannot name; the route fails for its own reasons.
    expect(await refuseWrongSubject(await learner('one-subject', 'maths'), res, '')).toBe(false);
    expect(await refuseWrongSubject({} as Request, res, 'science')).toBe(false);
  });
});
