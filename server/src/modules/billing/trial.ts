/**
 * Free trials on top of the existing subscription gates (#899).
 *
 * Access still flows through `hasActiveSubscription` + `subscriptionExpiresAt` (and Stripe's
 * `trialing` status). This module only records trial metadata, enforces one trial per email,
 * sends reminder/expiry mail, and sweeps admin-granted trials that Stripe never hears about.
 */

import { createMailer, type Mailer } from '../../core/mailer/index.js';
import { renderEmail } from '../../core/mailer/template.js';
import { logger } from '../../core/logger/index.js';
import { clientUrl } from '../../legacy/utils/stripeClient.js';
import User from '../../legacy/models/User.js';

export const TRIAL_STATUSES = ['none', 'active', 'expired', 'converted'] as const;
export type TrialStatus = (typeof TRIAL_STATUSES)[number];

export const TRIAL_SOURCES = ['admin', 'stripe'] as const;
export type TrialSource = (typeof TRIAL_SOURCES)[number];

const MS_PER_DAY = 86_400_000;

/** The free trial everyone gets: 30 days from #1305 (7 before). */
export const TRIAL_DAYS = 30;

/** Default checkout trial length. Override with `TRIAL_DAYS_DEFAULT`. */
export function defaultTrialDays(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number.parseInt(env.TRIAL_DAYS_DEFAULT ?? String(TRIAL_DAYS), 10);
  return Number.isFinite(n) && n > 0 ? n : TRIAL_DAYS;
}

/** Admin-selectable lengths. Override with `TRIAL_DAYS_OPTIONS` (comma-separated). */
export function trialDayOptions(env: NodeJS.ProcessEnv = process.env): number[] {
  const raw = env.TRIAL_DAYS_OPTIONS ?? `7,14,${TRIAL_DAYS}`;
  const parsed = raw
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  return parsed.length ? [...new Set(parsed)] : [7, 14, TRIAL_DAYS];
}

/** How many days before `trialEndsAt` to send the reminder. Override with `TRIAL_REMINDER_DAYS_BEFORE`. */
export function trialReminderDaysBefore(env: NodeJS.ProcessEnv = process.env): number {
  const n = Number.parseInt(env.TRIAL_REMINDER_DAYS_BEFORE ?? '2', 10);
  return Number.isFinite(n) && n >= 0 ? n : 2;
}

export function isAllowedTrialDays(days: number, env: NodeJS.ProcessEnv = process.env): boolean {
  return trialDayOptions(env).includes(days);
}

/** True when this account (email) has already claimed a free trial. */
export function hasClaimedFreeTrial(user: { freeTrialClaimed?: boolean } | null | undefined): boolean {
  return user?.freeTrialClaimed === true;
}

export function trialWindow(days: number, from = new Date()): { startedAt: Date; endsAt: Date } {
  const startedAt = new Date(from);
  const endsAt = new Date(startedAt.getTime() + days * MS_PER_DAY);
  return { startedAt, endsAt };
}

/** Fields written onto the user when a trial starts (admin grant or Stripe). */
export function trialStartFields(input: {
  plan: string;
  days: number;
  source: TrialSource;
  startedAt?: Date;
  endsAt?: Date;
}): Record<string, unknown> {
  const window = input.startedAt && input.endsAt
    ? { startedAt: input.startedAt, endsAt: input.endsAt }
    : trialWindow(input.days);
  return {
    freeTrialClaimed: true,
    trialStatus: 'active' satisfies TrialStatus,
    trialStartedAt: window.startedAt,
    trialEndsAt: window.endsAt,
    trialDays: input.days,
    trialPlan: input.plan,
    trialSource: input.source,
    trialReminderSentAt: null,
    trialExpiryEmailSentAt: null,
  };
}

/** Clear trial metadata when an admin revokes, or after conversion leave converted state. */
export function trialClearFields(): Record<string, unknown> {
  return {
    trialStatus: 'none',
    trialStartedAt: null,
    trialEndsAt: null,
    trialDays: null,
    trialPlan: null,
    trialSource: null,
    trialReminderSentAt: null,
    trialExpiryEmailSentAt: null,
  };
}

export function trialConvertedFields(): Record<string, unknown> {
  return {
    trialStatus: 'converted' satisfies TrialStatus,
    // Keep start/end/plan for support; stop reminder/expiry mail.
  };
}

export function trialExpiredFields(): Record<string, unknown> {
  return {
    trialStatus: 'expired' satisfies TrialStatus,
  };
}

function buildMailer(): Mailer {
  return createMailer({
    enabled: process.env.EMAIL_ENABLED === 'true',
    host: process.env.SMTP_HOST ?? '',
    port: Number.parseInt(process.env.SMTP_PORT ?? '587', 10) || 587,
    user: process.env.SMTP_USER ?? '',
    password: process.env.SMTP_PASSWORD ?? '',
    from: process.env.EMAIL_FROM ?? '',
  });
}

let mailerSingleton: Mailer | undefined;

/** Test hook: swap the mailer the trial emails use. */
export function setTrialMailer(mailer: Mailer | undefined): void {
  mailerSingleton = mailer;
}

function mailer(): Mailer {
  if (!mailerSingleton) mailerSingleton = buildMailer();
  return mailerSingleton;
}

/**
 * Both trial emails, through the one layout every other message uses (#871).
 *
 * They were hand-built HTML before, with `user.name` and the plan interpolated straight into the
 * markup: an apostrophe in a name broke the message, and a `<` broke it for everybody. `renderEmail`
 * escapes what people typed and hands back the plain text to match, so the two cannot drift.
 */
/** 'full-access' reads like a database row; 'Full Access' reads like a product. */
export function planLabel(plan?: string | null): string {
  const id = String(plan ?? '').trim();
  if (!id) return 'your plan';
  return id
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

function trialSite(): string {
  return clientUrl('').replace(/\/+$/, '');
}

function endsOn(trialEndsAt?: Date | null): string {
  if (!trialEndsAt) return 'soon';
  return new Date(trialEndsAt).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export async function sendTrialReminderEmail(user: {
  email?: string | null;
  name?: string | null;
  trialEndsAt?: Date | null;
  trialPlan?: string | null;
}): Promise<boolean> {
  if (!user.email) return false;
  const body = renderEmail({
    baseUrl: trialSite(),
    heading: 'Your free trial is ending',
    greeting: user.name ? `Hello ${user.name},` : 'Hello,',
    preheader: `Your trial ends on ${endsOn(user.trialEndsAt)}.`,
    paragraphs: [
      `Your free trial of ${planLabel(user.trialPlan)} ends on ${endsOn(user.trialEndsAt)}.`,
      'Choose a plan before then and nothing changes — your lessons, worksheets and progress stay exactly where they are.',
    ],
    action: { label: 'Choose a plan', url: clientUrl('pricing') },
    footnote: 'If you would rather not continue, do nothing: the trial simply ends and you are never charged.',
  });
  return mailer().send({
    to: user.email,
    subject: 'Your free trial is ending',
    text: body.text,
    html: body.html,
  });
}

export async function sendTrialExpiredEmail(user: {
  email?: string | null;
  name?: string | null;
  trialPlan?: string | null;
}): Promise<boolean> {
  if (!user.email) return false;
  const body = renderEmail({
    baseUrl: trialSite(),
    heading: 'Your free trial has ended',
    greeting: user.name ? `Hello ${user.name},` : 'Hello,',
    preheader: 'Pick up where you left off whenever you are ready.',
    paragraphs: [
      `Your free trial of ${planLabel(user.trialPlan)} has ended, so the premium tools and lessons are locked again.`,
      'Nothing has been lost. Your account, your progress and anything you made are all still here — choosing a plan brings them straight back.',
    ],
    action: { label: 'See the plans', url: clientUrl('pricing') },
    footnote: 'You were not charged for the trial, and you will not be charged unless you choose a plan.',
  });
  return mailer().send({
    to: user.email,
    subject: 'Your free trial has ended',
    text: body.text,
    html: body.html,
  });
}

/**
 * Expire an active trial on the user document and (optionally) revoke access when Stripe is not
 * already paying. Returns true when the user was expired.
 */
export async function expireActiveTrial(
  userId: string,
  { revokeAccess = true }: { revokeAccess?: boolean } = {},
): Promise<boolean> {
  const user = await User.findById(userId);
  if (!user || user.trialStatus !== 'active') return false;

  user.trialStatus = 'expired';
  if (revokeAccess) {
    user.hasActiveSubscription = false;
  }
  // The status flips whether or not the mail goes out — access must not depend on a mail server.
  // `trialExpiryEmailSentAt` stays null on a failure so the next sweep picks it up again; without
  // that retry the one message telling somebody their trial ended would simply be lost.
  if (!user.trialExpiryEmailSentAt) {
    const sent = await sendTrialExpiredEmail(user);
    if (sent) user.trialExpiryEmailSentAt = new Date();
  }
  await user.save();
  logger.info({ userId, plan: user.trialPlan }, 'free trial expired');
  return true;
}

/**
 * Hourly sweep: remind trials nearing their end, expire admin (and stranded) trials past end.
 * Stripe trials are primarily driven by webhooks; this covers admin grants and missed events.
 */
export async function processTrialSweep(
  now = new Date(),
): Promise<{ reminded: number; expired: number; retried: number }> {
  const reminderLead = trialReminderDaysBefore() * MS_PER_DAY;
  const remindBefore = new Date(now.getTime() + reminderLead);

  const dueReminder = await User.find({
    trialStatus: 'active',
    trialEndsAt: { $gt: now, $lte: remindBefore },
    trialReminderSentAt: null,
  }).limit(100);

  let reminded = 0;
  for (const user of dueReminder) {
    const sent = await sendTrialReminderEmail(user);
    if (sent) {
      user.trialReminderSentAt = new Date();
      await user.save();
      reminded += 1;
    }
  }

  const dueExpiry = await User.find({
    trialStatus: 'active',
    trialEndsAt: { $lte: now },
  }).limit(100);

  let expired = 0;
  for (const user of dueExpiry) {
    // Converted Stripe trials flip `trialStatus` to `converted` in the webhook, so they never
    // land here. Anything still `active` past `trialEndsAt` has not paid — revoke access.
    const did = await expireActiveTrial(String(user._id), { revokeAccess: true });
    if (did) expired += 1;
  }

  // Already expired, but the mail never left — a mailer that was down when the sweep ran, or a
  // trial expired by the Stripe webhook while email was off. Retried here rather than written off.
  const owedExpiryMail = await User.find({
    trialStatus: 'expired',
    trialExpiryEmailSentAt: null,
    trialEndsAt: { $ne: null },
  }).limit(100);

  let retried = 0;
  for (const user of owedExpiryMail) {
    const sent = await sendTrialExpiredEmail(user);
    if (sent) {
      user.trialExpiryEmailSentAt = new Date();
      await user.save();
      retried += 1;
    }
  }

  return { reminded, expired, retried };
}

const SWEEP_MS = 60 * 60 * 1000;

/** Start the in-process trial sweeper. Safe to call once from `main.ts`. */
export function startTrialSweeper(): NodeJS.Timeout {
  const tick = () => {
    processTrialSweep().catch((err) => {
      logger.error({ err }, 'trial sweep failed');
    });
  };
  // Delay the first pass so boot is not blocked on mail/DB.
  const handle = setInterval(tick, SWEEP_MS);
  handle.unref?.();
  setTimeout(tick, 15_000).unref?.();
  logger.info('trial sweeper started');
  return handle;
}
