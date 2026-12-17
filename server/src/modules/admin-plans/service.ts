import User from '../../legacy/models/User.js';
import { logger } from '../../core/logger/index.js';
import {
  isAllowedTrialDays,
  trialDayOptions,
  trialClearFields,
  trialStartFields,
  trialWindow,
} from '../billing/trial.js';
import { PlanGrant } from './model.js';

/** The plans an admin may hand out. The same ids the pricing page and the feature catalogue use. */
export const GRANTABLE_PLANS = [
  'one-subject',
  'full-access',
  'family-access',
  // The £1 team plan (#696). Grantable so the team can be put on it without paying — the
  // `INSIDER_ACCESS_EMAILS` allowlist only gates *buying* it, and an admin grant is not a purchase.
  'insider',
  'teacher-individual',
  'school-pro-teacher',
] as const;

export type GrantablePlan = (typeof GRANTABLE_PLANS)[number];

/** One Subject is bought for a subject, so a grant of it has to name one. */
export const GRANTABLE_SUBJECTS = ['maths', 'science'] as const;

export type GrantInput = {
  plan: GrantablePlan;
  subject?: string | null;
  expiresAt?: string | null;
  reason?: string;
  /** One of `TRIAL_DAYS_OPTIONS` (7, 14 or 30 by default). Omit or 0 for no trial. */
  trialDays?: number | null;
};

export type Actor = { id?: string; email?: string };

export type PlanView = {
  userId: string;
  email: string;
  name: string;
  role: string;
  plan: string | null;
  subject: string | null;
  expiresAt: string | null;
  active: boolean;
  /** True when Stripe is paying for this, so the UI can refuse to quietly overwrite it. */
  stripe: boolean;
  trialStatus: string | null;
  trialEndsAt: string | null;
  trialDays: number | null;
  freeTrialClaimed: boolean;
};

function view(user: Record<string, unknown>): PlanView {
  const expires = user.subscriptionExpiresAt as Date | null | undefined;
  const trialEnds = user.trialEndsAt as Date | null | undefined;
  return {
    userId: String(user._id),
    email: String(user.email ?? ''),
    name: String(user.name ?? ''),
    role: String(user.role ?? 'student'),
    plan: (user.subscriptionPlan as string | null) ?? null,
    subject: (user.subscriptionSubject as string | null) ?? null,
    expiresAt: expires ? new Date(expires).toISOString() : null,
    active: user.hasActiveSubscription === true,
    stripe: Boolean(user.stripeCustomerId),
    trialStatus: (user.trialStatus as string | null) ?? null,
    trialEndsAt: trialEnds ? new Date(trialEnds).toISOString() : null,
    trialDays: typeof user.trialDays === 'number' ? user.trialDays : null,
    freeTrialClaimed: user.freeTrialClaimed === true,
  };
}

/**
 * Put a user on a plan.
 *
 * Writes exactly the fields a Stripe purchase writes, because those are the fields every gate
 * reads — `requireSubscription`, `requireFeature` and the subject check all go through
 * `resolveSubscriptionAccess`, which reads the user document. Nothing is sent to Stripe: an
 * admin grant is not a subscription, has no invoice and nothing to renew.
 *
 * Optional `trialDays` (7 or 14) starts a free trial: premium is unlocked until that window ends,
 * and the same email cannot claim another trial later (#899).
 */
export async function grantPlan(userId: string, input: GrantInput, actor: Actor): Promise<PlanView> {
  const subject = input.plan === 'one-subject' ? (input.subject ?? null) : null;
  const trialDays = input.trialDays && input.trialDays > 0 ? input.trialDays : null;

  if (trialDays != null && !isAllowedTrialDays(trialDays)) {
    throw new Error(`trial length must be one of: ${trialDayOptionsLabel()}`);
  }

  let expiresAt = input.expiresAt ? new Date(input.expiresAt) : null;
  const trialFields = trialDays
    ? (() => {
        const window = trialWindow(trialDays);
        expiresAt = window.endsAt;
        return trialStartFields({
          plan: input.plan,
          days: trialDays,
          source: 'admin',
          startedAt: window.startedAt,
          endsAt: window.endsAt,
        });
      })()
    : trialClearFields();

  const user = await User.findByIdAndUpdate(
    userId,
    {
      hasActiveSubscription: true,
      subscriptionPlan: input.plan,
      subscriptionSubject: subject,
      subscriptionExpiresAt: expiresAt,
      ...trialFields,
      // A non-trial grant must not wipe a previously claimed trial flag — that would let them
      // take Stripe's free trial again.
      ...(trialDays ? { freeTrialClaimed: true } : {}),
    },
    { new: true },
  ).lean();
  if (!user) throw new Error('user not found');

  await PlanGrant.create({
    userId,
    userEmail: (user as { email?: string }).email ?? '',
    action: 'granted',
    plan: input.plan,
    subject,
    expiresAt,
    trialDays: trialDays ?? null,
    reason: input.reason ?? '',
    grantedBy: actor.id ?? null,
    grantedByEmail: actor.email ?? '',
  });

  logger.info(
    { userId, plan: input.plan, subject, expiresAt, trialDays, by: actor.email },
    'admin granted a plan',
  );
  return view(user as Record<string, unknown>);
}

function trialDayOptionsLabel(): string {
  return trialDayOptions().join(',');
}

/** Take the plan away. The history row stays — that is what it is for. */
export async function revokePlan(userId: string, reason: string, actor: Actor): Promise<PlanView> {
  const user = await User.findByIdAndUpdate(
    userId,
    {
      hasActiveSubscription: false,
      subscriptionPlan: null,
      subscriptionSubject: null,
      subscriptionExpiresAt: null,
      ...trialClearFields(),
      // Keep freeTrialClaimed so a revoked trial cannot be claimed again via Checkout.
    },
    { new: true },
  ).lean();
  if (!user) throw new Error('user not found');

  await PlanGrant.create({
    userId,
    userEmail: (user as { email?: string }).email ?? '',
    action: 'revoked',
    reason,
    grantedBy: actor.id ?? null,
    grantedByEmail: actor.email ?? '',
  });

  logger.info({ userId, by: actor.email }, 'admin revoked a plan');
  return view(user as Record<string, unknown>);
}

/** What an admin needs to see next to a name: the plan, and whether Stripe owns it. */
export async function planFor(userId: string): Promise<PlanView | null> {
  const user = await User.findById(userId).lean();
  return user ? view(user as Record<string, unknown>) : null;
}

/** The last grants, newest first, for the audit panel. */
export async function recentGrants(limit = 50): Promise<Record<string, unknown>[]> {
  return PlanGrant.find({}).sort({ createdAt: -1 }).limit(Math.min(limit, 200)).lean();
}
