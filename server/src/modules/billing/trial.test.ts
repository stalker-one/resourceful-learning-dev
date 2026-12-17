import { beforeEach, describe, expect, it } from 'vitest';
import User from '../../legacy/models/User.js';
import {
  defaultTrialDays,
  hasClaimedFreeTrial,
  isAllowedTrialDays,
  processTrialSweep,
  sendTrialExpiredEmail,
  sendTrialReminderEmail,
  setTrialMailer,
  trialDayOptions,
  trialStartFields,
  trialWindow,
} from './trial.js';

describe('trial config', () => {
  it('defaults to 30 days and options 7,14,30 (#1305)', () => {
    expect(defaultTrialDays({})).toBe(30);
    expect(trialDayOptions({})).toEqual([7, 14, 30]);
    expect(isAllowedTrialDays(7, {})).toBe(true);
    expect(isAllowedTrialDays(30, {})).toBe(true);
    expect(isAllowedTrialDays(60, {})).toBe(false);
  });

  it('reads overrides from the env', () => {
    expect(defaultTrialDays({ TRIAL_DAYS_DEFAULT: '10' })).toBe(10);
    expect(trialDayOptions({ TRIAL_DAYS_OPTIONS: '5,10,5' })).toEqual([5, 10]);
  });

  it('builds a window and start fields', () => {
    const from = new Date('2026-01-01T00:00:00.000Z');
    const { startedAt, endsAt } = trialWindow(7, from);
    expect(startedAt.toISOString()).toBe(from.toISOString());
    expect(endsAt.toISOString()).toBe('2026-01-08T00:00:00.000Z');

    const fields = trialStartFields({ plan: 'full-access', days: 7, source: 'admin', startedAt, endsAt });
    expect(fields.freeTrialClaimed).toBe(true);
    expect(fields.trialStatus).toBe('active');
    expect(fields.trialPlan).toBe('full-access');
    expect(fields.trialSource).toBe('admin');
  });

  it('treats freeTrialClaimed as one trial per email', () => {
    expect(hasClaimedFreeTrial(null)).toBe(false);
    expect(hasClaimedFreeTrial({ freeTrialClaimed: false })).toBe(false);
    expect(hasClaimedFreeTrial({ freeTrialClaimed: true })).toBe(true);
  });
});

describe('trial sweep', () => {
  beforeEach(() => {
    setTrialMailer(undefined);
  });

  it('sends a reminder and expires a past-due admin trial', async () => {
    const sent: { subject: string; to: string }[] = [];
    setTrialMailer({
      enabled: true,
      send: async (mail) => {
        sent.push({ subject: mail.subject, to: mail.to });
        return true;
      },
    });

    const soon = new Date(Date.now() + 1 * 86_400_000);
    const past = new Date(Date.now() - 60_000);

    const reminderUser = await User.create({
      email: `trial-remind-${Date.now()}@test.local`,
      password_hash: 'x',
      name: 'Remindee',
      role: 'parent',
      hasActiveSubscription: true,
      subscriptionPlan: 'full-access',
      subscriptionExpiresAt: soon,
      freeTrialClaimed: true,
      trialStatus: 'active',
      trialStartedAt: new Date(Date.now() - 5 * 86_400_000),
      trialEndsAt: soon,
      trialDays: 7,
      trialPlan: 'full-access',
      trialSource: 'admin',
    });

    const expiredUser = await User.create({
      email: `trial-expire-${Date.now()}@test.local`,
      password_hash: 'x',
      name: 'Expired',
      role: 'parent',
      hasActiveSubscription: true,
      subscriptionPlan: 'full-access',
      subscriptionExpiresAt: past,
      freeTrialClaimed: true,
      trialStatus: 'active',
      trialStartedAt: new Date(Date.now() - 8 * 86_400_000),
      trialEndsAt: past,
      trialDays: 7,
      trialPlan: 'full-access',
      trialSource: 'admin',
    });

    const result = await processTrialSweep(new Date());
    expect(result.reminded).toBeGreaterThanOrEqual(1);
    expect(result.expired).toBeGreaterThanOrEqual(1);

    const reminded = await User.findById(reminderUser._id).lean();
    expect(reminded?.trialReminderSentAt).toBeTruthy();
    expect(sent.some((m) => m.subject === 'Your free trial is ending')).toBe(true);

    const expired = await User.findById(expiredUser._id).lean();
    expect(expired?.trialStatus).toBe('expired');
    expect(expired?.hasActiveSubscription).toBe(false);
    expect(sent.some((m) => m.subject === 'Your free trial has ended')).toBe(true);
  });
});

describe('what the trial emails actually contain', () => {
  it('escapes a name instead of letting it break the message', async () => {
    const sent: { html?: string; text: string }[] = [];
    setTrialMailer({
      enabled: true,
      send: async (mail) => {
        sent.push({ html: mail.html, text: mail.text });
        return true;
      },
    });

    await sendTrialExpiredEmail({
      email: 'quote@test.local',
      // The name people actually type. Interpolated raw, the apostrophe closed an attribute and
      // the angle brackets ended the message early.
      name: "Sam O'Brien <b>",
      trialPlan: 'full-access',
    });

    expect(sent).toHaveLength(1);
    expect(sent[0].html).toContain('Sam O&#39;Brien &lt;b&gt;');
    expect(sent[0].html).not.toContain('<b>');
  });

  it('names the plan in words, and carries the same thing in plain text', async () => {
    const sent: { html?: string; text: string }[] = [];
    setTrialMailer({
      enabled: true,
      send: async (mail) => {
        sent.push({ html: mail.html, text: mail.text });
        return true;
      },
    });

    await sendTrialReminderEmail({
      email: 'plan@test.local',
      name: 'Ada',
      trialPlan: 'family-access',
      trialEndsAt: new Date('2026-12-01T00:00:00Z'),
    });

    for (const body of [sent[0].html ?? '', sent[0].text]) {
      // 'family-access' reads like a database row; this is what a customer should see.
      expect(body).toContain('Family Access');
      expect(body).toContain('1 December 2026');
    }
    // Plain text is plain, so a text-only client shows words rather than markup.
    expect(sent[0].text).not.toMatch(/<[a-z!/]/i);
  });
});
