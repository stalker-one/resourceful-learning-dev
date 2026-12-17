/**
 * What an account's billing actually is, and the few things it may be told to do (#780).
 *
 * Billing is scattered by nature: Stripe holds the subscription, Mongo holds our mirror of it,
 * and three kinds of access never touch Stripe at all — a complimentary tester, a plan an admin
 * granted by hand (#598), and a child reading their parent's Family Access. A page that only
 * understood the paid case would show the other three a broken version of somebody else's
 * subscription, so `overview` answers which of the five an account is and shapes the rest around
 * it.
 *
 * **Stripe is read live** where there is a subscription to read. The mirror is written by the
 * webhook and is right nearly always; "nearly" is not good enough for a page whose whole promise
 * is that you can trust what it says about your own money. Where Stripe cannot be reached the
 * mirror is served instead and `stale` says so, because a billing page that fails closed tells
 * the customer nothing.
 *
 * Nothing here grants access. Entitlement is the webhook's to write (`docs/tools/billing.md`);
 * this module reads, and the three writes it allows are all asked of Stripe rather than applied
 * locally.
 */

import User from '../../legacy/models/User.js';
import Subscription from '../../legacy/models/Subscription.js';
import { currentPeriod, isOneTimePlan, priceIdFor } from '../../legacy/utils/stripeClient.js';
import { resolveSubscriptionAccess } from '../../legacy/utils/complimentaryAccess.js';
import { logger } from '../../core/logger/index.js';
import { AppError } from '../../core/errors/index.js';

/**
 * How an account came to have a plan. The page renders a different shape for each.
 *
 * `detached` is the one that is not obvious: the account holds a `stripeSubscriptionId`, but
 * Stripe has never heard of it. That is what a mode or account switch leaves behind — every id
 * written under the old key is meaningless to the new one (#730 fixed the customer half of this
 * on checkout; nothing repaired the subscription half, and the billing page is where it shows).
 * They still have access, there is simply nothing in Stripe to renew, charge or cancel, so the
 * page says exactly that instead of offering buttons that can only fail.
 */
export type BillingSource = 'stripe' | 'complimentary' | 'granted' | 'family' | 'detached' | 'none';

export type Money = { amount: number | null; currency: string };

export type BillingDiscount = {
  /** Percent off, when that is how the coupon is written. */
  percentOff: number | null;
  /** A fixed amount off in the smallest currency unit, for coupons written that way. */
  amountOff: number | null;
  name: string;
  /** When it stops applying, or null for "no expiry" — which is what a forever coupon is. */
  validUntil: string | null;
};

export type BillingCard = {
  brand: string;
  last4: string;
  expMonth: number | null;
  expYear: number | null;
};

export type BillingOverview = {
  source: BillingSource;
  hasPlan: boolean;
  plan: string | null;
  planLabel: string;
  subject: string | null;
  status: string;
  interval: 'monthly' | 'yearly' | 'one-time' | null;
  /** Whether it renews itself. False while `cancelAtPeriodEnd` is set. */
  autoRenew: boolean;
  /** Whether this account may change any of it here — only a Stripe subscription it owns. */
  manageable: boolean;
  startedAt: string | null;
  currentPeriodEnd: string | null;
  /** When access actually stops: the period end for a cancelling plan, the expiry otherwise. */
  endsAt: string | null;
  cancelAtPeriodEnd: boolean;
  /** The list price of the plan, before any discount. */
  listPrice: Money;
  /** What they will actually be charged next time. Equal to `listPrice` with no discount. */
  nextPayment: Money;
  discount: BillingDiscount | null;
  card: BillingCard | null;
  /** Whether a retention discount can still be offered if they try to cancel. */
  offerAvailable: boolean;
  offerPercentOff: number | null;
  /** The other interval this plan is sold on, when switching to it is possible. */
  altInterval: 'monthly' | 'yearly' | null;
  altPrice: Money | null;
  /** What switching would save over a year, as a percentage. Null when it saves nothing. */
  altSavingPct: number | null;
  /** True when Stripe could not be reached and this came from our mirror. */
  stale: boolean;
  /** One sentence for the accounts that have no subscription to manage. */
  notice: string;
  /**
   * Free trial (#899 / #901). When `trialStatus` is `active`, the billing page and admin console
   * must say so — never the orphaned-Stripe "Not billed" copy.
   */
  trialStatus: 'none' | 'active' | 'expired' | 'converted' | null;
  trialDays: number | null;
  trialEndsAt: string | null;
  trialSource: 'admin' | 'stripe' | null;
};

export type BillingInvoice = {
  id: string;
  number: string;
  date: string | null;
  description: string;
  amount: number;
  currency: string;
  status: string;
  paid: boolean;
  hostedUrl: string | null;
  pdfUrl: string | null;
};

export const PLAN_LABELS: Record<string, string> = {
  'one-subject': 'One Subject',
  'full-access': 'Full Access',
  'family-access': 'Family Access',
  insider: 'Insider',
  'teacher-individual': 'Teacher licence',
  'school-pro-teacher': 'School licence',
};

/** Child profiles a plan pays for. Family Access is sold as three; everything else is one. */
export const CHILD_SLOTS: Record<string, number> = { 'family-access': 3 };

export function planLabel(plan?: string | null): string {
  if (!plan) return 'No plan';
  return (
    PLAN_LABELS[plan] ??
    plan.replace(/-/g, ' ').replace(/\b\w/g, (letter) => letter.toUpperCase())
  );
}

/** The coupon a cancelling customer is offered, or null when none is configured. */
export function retentionCoupon(env: NodeJS.ProcessEnv = process.env): string | null {
  const id = String(env.STRIPE_RETENTION_COUPON || '').trim();
  return id || null;
}

const iso = (value: unknown): string | null => {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(String(value));
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
};

const fromUnix = (seconds: unknown): string | null =>
  typeof seconds === 'number' && Number.isFinite(seconds)
    ? new Date(seconds * 1000).toISOString()
    : null;

/**
 * Stripe's shapes, as far as this module reads them.
 *
 * Written out rather than taken from the SDK because these fields have moved between API
 * versions once already (`docs/tools/billing.md`) and every read below is defensive about it.
 * A missing field must leave a `null` on the page, never a date made from nothing.
 */
type StripePrice = { unit_amount?: number | null; currency?: string | null };
type StripeItem = { price?: StripePrice | null; quantity?: number | null };
type StripeDiscount = {
  coupon?: {
    percent_off?: number | null;
    amount_off?: number | null;
    name?: string | null;
    id?: string | null;
    duration?: string | null;
  } | null;
  end?: number | null;
};
type StripeCard = { brand?: string | null; last4?: string | null; exp_month?: number | null; exp_year?: number | null };
type StripeSubscription = {
  id: string;
  status?: string | null;
  cancel_at_period_end?: boolean | null;
  start_date?: number | null;
  items?: { data?: StripeItem[] } | null;
  discounts?: Array<StripeDiscount | string> | null;
  discount?: StripeDiscount | null;
  default_payment_method?: { card?: StripeCard | null } | string | null;
};

/**
 * Written as methods rather than arrow properties on purpose: method parameters are checked
 * bivariantly, which is what lets the real `Stripe` client — whose parameter types are far
 * narrower and move between SDK versions — satisfy this shape, and lets a test pass a stub.
 */
type StripeLike = {
  subscriptions: {
    retrieve(id: string, params?: unknown): Promise<unknown>;
    update(id: string, params: unknown): Promise<unknown>;
  };
  invoices: { list(params: unknown): Promise<unknown> };
  coupons: { retrieve(id: string): Promise<unknown> };
  prices: { retrieve(id: string): Promise<unknown> };
};

/**
 * How much the retention coupon takes off, read from Stripe once.
 *
 * The percentage belongs to the coupon, so a second env var holding it would be a copy that can
 * disagree with the real thing — exactly the trap #704 removed. Cached for the life of the
 * process because a coupon's percentage does not change; a changed campaign is a new coupon id.
 */
let offerPercentCache: { id: string; percent: number | null } | null = null;

async function retentionPercent(stripe: StripeLike | null, coupon: string): Promise<number | null> {
  if (offerPercentCache?.id === coupon) return offerPercentCache.percent;
  if (!stripe) return null;
  try {
    const found = (await stripe.coupons.retrieve(coupon)) as { percent_off?: number | null };
    const percent = typeof found.percent_off === 'number' ? found.percent_off : null;
    offerPercentCache = { id: coupon, percent };
    return percent;
  } catch (err) {
    logger.warn(
      { reason: err instanceof Error ? err.message : String(err) },
      'retention coupon could not be read from stripe',
    );
    return null;
  }
}

/** Tests only: forget the cached coupon percentage and price amounts. */
export function resetOfferCache(): void {
  offerPercentCache = null;
  priceAmountCache.clear();
}

/**
 * What a configured price costs, read from Stripe once.
 *
 * Used to tell somebody what switching to the other interval would cost them. Cached because a
 * price is immutable in all the ways that matter here — a changed price is a new price id, and
 * the id comes from the environment, so a restart is already the way to pick one up.
 */
const priceAmountCache = new Map<string, Money | null>();

async function priceAmount(stripe: StripeLike | null, id: string): Promise<Money | null> {
  if (priceAmountCache.has(id)) return priceAmountCache.get(id) ?? null;
  if (!stripe) return null;
  try {
    const price = (await stripe.prices.retrieve(id)) as StripePrice;
    const value =
      typeof price.unit_amount === 'number'
        ? { amount: price.unit_amount, currency: String(price.currency || 'gbp') }
        : null;
    priceAmountCache.set(id, value);
    return value;
  } catch (err) {
    logger.warn(
      { reason: err instanceof Error ? err.message : String(err) },
      'billing could not read the alternate price from stripe',
    );
    return null;
  }
}

/**
 * The other interval this plan is sold on, and what it would cost.
 *
 * Only offered where the swap is real: a plan with both prices configured, bought on one of them.
 * `insider` is monthly-only and a licence has no interval at all, so neither gets the option —
 * `priceIdFor` answers null for those and this answers nothing.
 */
async function alternateInterval(
  plan: string | null,
  interval: BillingOverview['interval'],
  list: Money,
  stripe: StripeLike | null,
): Promise<Pick<BillingOverview, 'altInterval' | 'altPrice' | 'altSavingPct'>> {
  const none = { altInterval: null, altPrice: null, altSavingPct: null };
  if (!plan || (interval !== 'monthly' && interval !== 'yearly')) return none;
  const other: 'monthly' | 'yearly' = interval === 'monthly' ? 'yearly' : 'monthly';
  const price = priceIdFor(plan, other) as { id: string | null };
  if (!price.id) return none;

  const amount = await priceAmount(stripe, price.id);
  if (!amount) return none;

  // What a year costs each way, so "save 33%" means the thing a customer thinks it means — and
  // not a month compared against a year, which is the way that comparison is usually got wrong.
  let saving: number | null = null;
  if (list.amount !== null && list.amount > 0 && amount.amount !== null) {
    const yearNow = interval === 'monthly' ? list.amount * 12 : list.amount;
    const yearThen = other === 'monthly' ? amount.amount * 12 : amount.amount;
    if (yearThen < yearNow) saving = Math.round(((yearNow - yearThen) / yearNow) * 100);
  }
  return { altInterval: other, altPrice: amount, altSavingPct: saving };
}

/** The discount on a subscription, across both the single-`discount` and `discounts` shapes. */
function discountOf(subscription: StripeSubscription): BillingDiscount | null {
  const raw = (subscription.discounts ?? []).find((entry) => entry && typeof entry !== 'string') as
    | StripeDiscount
    | undefined;
  const discount = raw ?? subscription.discount ?? null;
  const coupon = discount?.coupon;
  if (!coupon) return null;
  return {
    percentOff: typeof coupon.percent_off === 'number' ? coupon.percent_off : null,
    amountOff: typeof coupon.amount_off === 'number' ? coupon.amount_off : null,
    name: String(coupon.name || coupon.id || 'Discount'),
    // A `forever` coupon has no end, and "no expiry" is a thing the customer should be told
    // plainly rather than left to infer from a blank.
    validUntil: fromUnix(coupon.duration === 'forever' ? null : discount?.end),
  };
}

function cardOf(subscription: StripeSubscription): BillingCard | null {
  const method = subscription.default_payment_method;
  const card = method && typeof method !== 'string' ? method.card : null;
  if (!card?.last4) return null;
  return {
    brand: String(card.brand || 'card'),
    last4: String(card.last4),
    expMonth: typeof card.exp_month === 'number' ? card.exp_month : null,
    expYear: typeof card.exp_year === 'number' ? card.exp_year : null,
  };
}

/** The list price of everything on the subscription, in the smallest currency unit. */
function listPriceOf(subscription: StripeSubscription): Money {
  const items = subscription.items?.data ?? [];
  let total = 0;
  let currency = 'gbp';
  let seen = false;
  for (const item of items) {
    const unit = item?.price?.unit_amount;
    if (typeof unit !== 'number') continue;
    total += unit * (typeof item.quantity === 'number' ? item.quantity : 1);
    currency = String(item.price?.currency || currency);
    seen = true;
  }
  return { amount: seen ? total : null, currency };
}

/** What the discount leaves to pay. Rounded like Stripe rounds: to the whole unit. */
export function applyDiscount(list: Money, discount: BillingDiscount | null): Money {
  if (list.amount === null || !discount) return list;
  if (discount.percentOff !== null) {
    const remaining = Math.round(list.amount * (1 - discount.percentOff / 100));
    return { amount: Math.max(0, remaining), currency: list.currency };
  }
  if (discount.amountOff !== null) {
    return { amount: Math.max(0, list.amount - discount.amountOff), currency: list.currency };
  }
  return list;
}

const empty = (notice: string, source: BillingSource = 'none'): BillingOverview => ({
  source,
  hasPlan: false,
  plan: null,
  planLabel: planLabel(null),
  subject: null,
  status: 'none',
  interval: null,
  autoRenew: false,
  manageable: false,
  startedAt: null,
  currentPeriodEnd: null,
  endsAt: null,
  cancelAtPeriodEnd: false,
  listPrice: { amount: null, currency: 'gbp' },
  nextPayment: { amount: null, currency: 'gbp' },
  discount: null,
  card: null,
  offerAvailable: false,
  offerPercentOff: null,
  altInterval: null,
  altPrice: null,
  altSavingPct: null,
  stale: false,
  notice,
  trialStatus: 'none',
  trialDays: null,
  trialEndsAt: null,
  trialSource: null,
});

/** Pull trial fields off the user document for the overview payload (#901). */
function trialFields(user: Record<string, unknown>): Pick<
  BillingOverview,
  'trialStatus' | 'trialDays' | 'trialEndsAt' | 'trialSource'
> {
  const status = user.trialStatus;
  return {
    trialStatus:
      status === 'active' || status === 'expired' || status === 'converted' || status === 'none'
        ? status
        : 'none',
    trialDays: typeof user.trialDays === 'number' ? user.trialDays : null,
    trialEndsAt: iso(user.trialEndsAt as Date | string | null | undefined),
    trialSource: user.trialSource === 'admin' || user.trialSource === 'stripe' ? user.trialSource : null,
  };
}

/**
 * Plain-English free-trial notice for the billing lead (#901).
 *
 * Says when the card is charged, not just that nothing has been (#899). "Nothing is charged
 * during the trial" is true and still leaves somebody expecting the trial to lapse quietly —
 * it does not: Stripe charges on the day it ends unless they cancel first. A trial that
 * surprises people is worse for us than no trial at all.
 */
export function freeTrialNotice(
  days: number | null,
  endsAt: string | null,
  { chargesAfter = true }: { chargesAfter?: boolean } = {},
): string {
  const length =
    days === 7 ? '7-day' : days === 14 ? '14-day' : days && days > 0 ? `${days}-day` : '';
  const label = length ? `${length} free trial` : 'free trial';
  if (endsAt) {
    const when = new Date(endsAt).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    return chargesAfter
      ? `You are on a ${label}. Full premium access lasts until ${when}, and your card is charged that day unless you cancel before then.`
      : `You are on a ${label}. Full premium access lasts until ${when}, and nothing is charged — there is no card on this account.`;
  }
  return chargesAfter
    ? `You are on a ${label}. Full premium access is unlocked for the trial, and your card is charged when it ends unless you cancel first.`
    : `You are on a ${label}. Full premium access is unlocked for the trial, and nothing is charged — there is no card on this account.`;
}

/** Apply active-trial wording on top of whatever source the account already is. */
function withActiveTrial(
  view: BillingOverview,
  user: Record<string, unknown>,
): BillingOverview {
  const trial = trialFields(user);
  const next = { ...view, ...trial };
  if (trial.trialStatus !== 'active') return next;
  next.status = 'trialing';
  // An admin-granted trial has no card behind it, so promising a charge would be a lie; a Stripe
  // trial does, and not saying so is the surprise we are trying to avoid (#899).
  next.notice = freeTrialNotice(trial.trialDays, trial.trialEndsAt, {
    chargesAfter: trial.trialSource !== 'admin',
  });
  if (!next.endsAt && trial.trialEndsAt) next.endsAt = trial.trialEndsAt;
  if (!next.currentPeriodEnd && trial.trialEndsAt) next.currentPeriodEnd = trial.trialEndsAt;
  // During a trial there is nothing to charge yet — do not invent a next payment.
  next.nextPayment = { amount: 0, currency: next.listPrice.currency || 'gbp' };
  return next;
}

export type OverviewDeps = {
  stripe: StripeLike | null;
  env?: NodeJS.ProcessEnv;
};

/**
 * Everything the billing page shows, for whichever kind of account is asking.
 *
 * The order of the checks is the order of authority: a Stripe subscription the user owns beats
 * everything, because it is the one that takes money. Complimentary and inherited access are
 * decided by `resolveSubscriptionAccess`, the same function the paywall uses, so the page and
 * the gate cannot disagree about who has what.
 */
export async function overview(userId: string, deps: OverviewDeps): Promise<BillingOverview> {
  const user = await User.findById(userId).lean();
  if (!user) throw AppError.notFound('User not found');
  const userDoc = user as Record<string, unknown>;

  const access = await resolveSubscriptionAccess(user, { User });
  const row = await Subscription.findOne({
    userId: user._id,
    status: { $in: ['active', 'trialing', 'past_due', 'cancelled'] },
  })
    .sort({ updatedAt: -1 })
    .lean();

  // A child on a parent's plan has nothing of their own to manage, and offering them a cancel
  // button for somebody else's subscription would be worse than showing them nothing.
  if (access.inheritedFromFamily) {
    const view = empty('Your learning is included in your family’s plan.', 'family');
    view.hasPlan = Boolean(access.hasActiveSubscription);
    view.plan = access.plan ?? null;
    view.planLabel = planLabel(access.plan);
    view.status = access.hasActiveSubscription ? 'active' : 'none';
    view.endsAt = iso(access.expiresAt);
    return withActiveTrial(view, userDoc);
  }

  if (access.complimentary) {
    const view = empty(
      'Your membership is free, so there is nothing to pay and no payment method to keep.',
      'complimentary',
    );
    view.hasPlan = true;
    view.plan = access.plan ?? 'family-access';
    view.planLabel = planLabel(view.plan);
    view.status = 'active';
    view.listPrice = { amount: null, currency: 'gbp' };
    view.nextPayment = { amount: 0, currency: 'gbp' };
    view.discount = { percentOff: 100, amountOff: null, name: '100% off', validUntil: null };
    return withActiveTrial(view, userDoc);
  }

  if (!row?.stripeSubscriptionId) {
    // No Stripe subscription, but the account still holds a plan: an admin gave it (#598), or a
    // licence was bought once and there is nothing recurring behind it.
    if (access.hasActiveSubscription || row) {
      const plan = row?.plan ?? access.plan ?? null;
      const oneTime = row?.billing === 'one-time' || isOneTimePlan(plan);
      const onTrial = userDoc.trialStatus === 'active';
      const view = empty(
        onTrial
          ? freeTrialNotice(
              typeof userDoc.trialDays === 'number' ? userDoc.trialDays : null,
              iso(userDoc.trialEndsAt as Date | string | null | undefined),
            )
          : oneTime
            ? 'This licence was bought once. It does not renew and there is nothing to cancel.'
            : 'This plan is managed for you by Resourceful Learning. Contact us to change it.',
        'granted',
      );
      view.hasPlan = Boolean(access.hasActiveSubscription);
      view.plan = plan;
      view.planLabel = planLabel(plan);
      view.subject = (row?.subject ?? access.subject) || null;
      view.status = onTrial
        ? 'trialing'
        : access.hasActiveSubscription
          ? 'active'
          : String(row?.status || 'expired');
      view.interval = oneTime ? 'one-time' : null;
      view.startedAt = iso(row?.currentPeriodStart ?? row?.createdAt);
      view.endsAt = iso(access.expiresAt ?? row?.currentPeriodEnd);
      if (typeof row?.amount === 'number') {
        view.listPrice = { amount: row.amount, currency: String(row.currency || 'gbp') };
      }
      return withActiveTrial(view, userDoc);
    }
    return withActiveTrial(empty('You do not have a plan yet.'), userDoc);
  }

  // From here it is a real Stripe subscription. The mirror is the fallback, not the answer.
  const mirror: BillingOverview = {
    ...empty(''),
    source: 'stripe',
    hasPlan: Boolean(access.hasActiveSubscription),
    plan: row.plan ?? null,
    planLabel: planLabel(row.plan),
    subject: row.subject ?? null,
    status: String(row.status || 'active'),
    interval: (row.billing as BillingOverview['interval']) ?? 'monthly',
    autoRenew: !row.cancelAtPeriodEnd,
    manageable: true,
    startedAt: iso(row.currentPeriodStart),
    currentPeriodEnd: iso(row.currentPeriodEnd),
    endsAt: iso(row.currentPeriodEnd),
    cancelAtPeriodEnd: Boolean(row.cancelAtPeriodEnd),
    listPrice: {
      amount: typeof row.amount === 'number' ? row.amount : null,
      currency: String(row.currency || 'gbp'),
    },
    nextPayment: {
      amount: typeof row.amount === 'number' ? row.amount : null,
      currency: String(row.currency || 'gbp'),
    },
  };

  if (!deps.stripe) return { ...mirror, stale: true };

  let live: StripeSubscription;
  try {
    live = (await deps.stripe.subscriptions.retrieve(row.stripeSubscriptionId, {
      expand: ['default_payment_method', 'discounts.coupon'],
    })) as StripeSubscription;
  } catch (err) {
    // Two very different failures, and conflating them is how a page lies to somebody.
    //
    // `resource_missing` is Stripe answering clearly: this subscription does not exist here. The
    // usual cause is a key that moved account or mode, which orphans every id written under the
    // old one. Saying "we could not reach our payment provider" would be false — we reached it,
    // and it told us the thing is gone — and leaving Cancel and auto-renew on screen offers
    // buttons that can only answer 400.
    if ((err as { code?: string })?.code === 'resource_missing') {
      logger.warn(
        { subscriptionId: row.stripeSubscriptionId },
        'billing: the stored stripe subscription no longer exists',
      );
      const onTrial = userDoc.trialStatus === 'active';
      return withActiveTrial(
        {
          ...mirror,
          source: 'detached',
          manageable: false,
          autoRenew: false,
          offerAvailable: false,
          nextPayment: { amount: null, currency: mirror.listPrice.currency },
          currentPeriodEnd: onTrial
            ? iso(userDoc.trialEndsAt as Date | string | null | undefined)
            : null,
          // An active free trial is not an orphaned payment profile — say the trial (#901).
          notice: onTrial
            ? freeTrialNotice(
                typeof userDoc.trialDays === 'number' ? userDoc.trialDays : null,
                iso(userDoc.trialEndsAt as Date | string | null | undefined),
              )
            : 'This membership is not linked to a live payment profile, so nothing will be charged ' +
              'and it will not renew. Your access continues as it is. Choose a plan to set billing ' +
              'up again.',
        },
        userDoc,
      );
    }
    // Anything else really is "we could not reach them". The mirror is a day old at worst, and a
    // billing page that errors outright tells the customer nothing.
    logger.warn(
      { reason: err instanceof Error ? err.message : String(err) },
      'billing overview fell back to the local mirror',
    );
    return withActiveTrial({ ...mirror, stale: true }, userDoc);
  }

  const period = currentPeriod(live) as { start: Date | null; end: Date | null };
  const discount = discountOf(live);
  const list = listPriceOf(live);
  const status = String(live.status || mirror.status);
  const cancelling = Boolean(live.cancel_at_period_end);
  const coupon = retentionCoupon(deps.env);
  const offerAvailable =
    Boolean(coupon) && !discount && (status === 'active' || status === 'trialing');
  const alternate = await alternateInterval(
    row.plan ?? null,
    mirror.interval,
    list.amount === null ? mirror.listPrice : list,
    deps.stripe,
  );

  return withActiveTrial(
    {
      ...mirror,
      ...alternate,
      status,
      autoRenew: !cancelling,
      cancelAtPeriodEnd: cancelling,
      startedAt: fromUnix(live.start_date) ?? mirror.startedAt,
      currentPeriodEnd: iso(period.end) ?? mirror.currentPeriodEnd,
      endsAt: iso(period.end) ?? mirror.endsAt,
      listPrice: list.amount === null ? mirror.listPrice : list,
      nextPayment: cancelling
        ? { amount: 0, currency: list.currency }
        : applyDiscount(list.amount === null ? mirror.listPrice : list, discount),
      discount,
      card: cardOf(live),
      // Offered once: somebody already on a discount is not talked round with the same one again.
      offerAvailable,
      offerPercentOff: offerAvailable && coupon ? await retentionPercent(deps.stripe, coupon) : null,
      stale: false,
      notice: '',
    },
    userDoc,
  );
}

/** The Stripe customer this user owns, or null. Never taken from the request. */
async function customerOf(userId: string): Promise<string | null> {
  const user = await User.findById(userId).select('stripeCustomerId').lean();
  const id = String(user?.stripeCustomerId || '').trim();
  return id || null;
}

/** The subscription this user owns, or null. The id is looked up, never accepted from a caller. */
export async function subscriptionOf(userId: string): Promise<string | null> {
  const row = await Subscription.findOne({
    userId,
    status: { $in: ['active', 'trialing', 'past_due'] },
    stripeSubscriptionId: { $ne: null },
  })
    .sort({ updatedAt: -1 })
    .lean();
  const id = String(row?.stripeSubscriptionId || '').trim();
  return id || null;
}

/**
 * Invoices this customer has been sent, newest first.
 *
 * Only ever their own: the customer id comes from their `User` row, so there is no id a caller
 * could substitute for somebody else's. The amounts are Stripe's own, and the links are Stripe's
 * hosted invoice and PDF — we neither store nor render a card number anywhere in this flow.
 */
export async function invoices(
  userId: string,
  deps: OverviewDeps & { limit?: number },
): Promise<BillingInvoice[]> {
  if (!deps.stripe) return [];
  const customerId = await customerOf(userId);
  if (!customerId) return [];

  const limit = Math.min(Math.max(Number(deps.limit) || 12, 1), 50);
  let page: { data?: unknown[] };
  try {
    page = (await deps.stripe.invoices.list({ customer: customerId, limit })) as { data?: unknown[] };
  } catch (err) {
    logger.warn(
      { reason: err instanceof Error ? err.message : String(err) },
      'billing invoices could not be read from stripe',
    );
    return [];
  }

  type RawInvoice = {
    id?: string;
    number?: string | null;
    created?: number | null;
    status_transitions?: { paid_at?: number | null } | null;
    lines?: { data?: Array<{ description?: string | null }> } | null;
    amount_paid?: number | null;
    amount_due?: number | null;
    currency?: string | null;
    status?: string | null;
    paid?: boolean | null;
    hosted_invoice_url?: string | null;
    invoice_pdf?: string | null;
  };

  return (page.data ?? []).map((entry) => {
    const invoice = entry as RawInvoice;
    const line = invoice.lines?.data?.[0]?.description;
    const amount =
      typeof invoice.amount_paid === 'number' && invoice.amount_paid > 0
        ? invoice.amount_paid
        : Number(invoice.amount_due ?? 0);
    return {
      id: String(invoice.id || ''),
      number: String(invoice.number || ''),
      date: fromUnix(invoice.status_transitions?.paid_at ?? invoice.created),
      description: String(line || 'Subscription'),
      amount,
      currency: String(invoice.currency || 'gbp'),
      status: String(invoice.status || 'open'),
      paid: Boolean(invoice.paid),
      hostedUrl: invoice.hosted_invoice_url ? String(invoice.hosted_invoice_url) : null,
      pdfUrl: invoice.invoice_pdf ? String(invoice.invoice_pdf) : null,
    };
  });
}

const noSubscription = () =>
  new AppError('NO_SUBSCRIPTION', 400, 'There is no subscription on this account to change.');

/**
 * Turn renewal on or off.
 *
 * Off is `cancel_at_period_end`, not a deletion: they paid for this period and they keep it. On
 * is the same field cleared, which is how a cancellation is undone right up to the last day — and
 * it is the honest implementation of a "Renew now" button for a plan that is still running.
 */
export async function setAutoRenew(
  userId: string,
  enabled: boolean,
  deps: OverviewDeps,
): Promise<{ autoRenew: boolean }> {
  if (!deps.stripe) throw noSubscription();
  const subscriptionId = await subscriptionOf(userId);
  if (!subscriptionId) throw noSubscription();

  await deps.stripe.subscriptions.update(subscriptionId, { cancel_at_period_end: !enabled });
  // Mirrored so the page is right even before the webhook lands. The webhook remains the source
  // of truth for entitlement; this field only decides what the billing page says.
  await Subscription.updateOne(
    { userId, stripeSubscriptionId: subscriptionId },
    { $set: { cancelAtPeriodEnd: !enabled } },
  );
  return { autoRenew: enabled };
}

/**
 * Move a subscription between monthly and yearly billing.
 *
 * The target price comes from the environment via `priceIdFor`, never from the request — a price
 * a caller could name is a price a caller could choose, and £0.01 a year is a price. The plan is
 * read from our own row, so the swap can only ever be the other interval of the plan they already
 * have; it is not a way to change plan.
 *
 * `proration_behavior: 'create_prorations'` is Stripe's fair arithmetic: switching mid-period
 * credits what they have not used and bills the difference, rather than charging a fresh year on
 * day three of a month they already paid for.
 */
export async function changeInterval(
  userId: string,
  interval: 'monthly' | 'yearly',
  deps: OverviewDeps,
): Promise<{ interval: 'monthly' | 'yearly' }> {
  const row = await currentRow(userId);
  if (row?.billing === interval) {
    throw new AppError('ALREADY_ON_INTERVAL', 400, `This membership is already billed ${interval}.`);
  }
  await swapPrice(
    userId,
    { plan: String(row?.plan ?? ''), billing: interval, subject: (row?.subject as string) ?? null },
    deps,
  );
  return { interval };
}

/** Plans that are a subscription. A one-time licence has nothing to swap. */
export const SWAPPABLE_PLANS = ['one-subject', 'full-access', 'family-access', 'insider'] as const;
export type SwappablePlan = (typeof SWAPPABLE_PLANS)[number];

/**
 * Move an existing subscription onto a different plan (#788).
 *
 * Sending somebody through Checkout again would create a **second** subscription and bill them
 * twice for the same thing, which is why the picker used to refuse an active member outright —
 * and why "Change plan" went nowhere. Swapping the price on the subscription they already have
 * is the same operation as the monthly ↔ yearly switch, with the plan moving too.
 *
 * Entitlement follows without any help from here: `handleSubscriptionUpdated` in the webhook
 * copies **our** `Subscription.plan` onto the `User`, so writing the new plan on the row is what
 * turns an upgrade into Family Access actually granting Family Access.
 */
export async function changePlan(
  userId: string,
  choice: { plan: SwappablePlan; billing: 'monthly' | 'yearly'; subject?: string | null },
  deps: OverviewDeps,
): Promise<{ plan: string; billing: string }> {
  const row = await currentRow(userId);
  if (row?.plan === choice.plan && row?.billing === choice.billing) {
    throw new AppError('ALREADY_ON_PLAN', 400, 'You are already on this plan.');
  }
  if (choice.plan === 'one-subject' && !choice.subject) {
    throw new AppError('SUBJECT_REQUIRED', 400, 'One Subject is bought for a subject, so choose one.');
  }
  await swapPrice(userId, { ...choice, subject: choice.subject ?? null }, deps);
  return { plan: choice.plan, billing: choice.billing };
}

/** The subscription this account is actually paying on, or a refusal. */
async function currentRow(userId: string) {
  const row = await Subscription.findOne({
    userId,
    status: { $in: ['active', 'trialing', 'past_due'] },
    stripeSubscriptionId: { $ne: null },
  })
    .sort({ updatedAt: -1 })
    .lean();
  if (!String(row?.stripeSubscriptionId || '').trim()) throw noSubscription();
  return row;
}

/**
 * The one write both plan and interval changes are made of.
 *
 * The price id is resolved from the environment by `priceIdFor` — never read from the request,
 * because a price a caller could name is a price a caller could invent, and £0.01 a year is a
 * price. The plan is validated against the subscription plans for the same reason.
 */
async function swapPrice(
  userId: string,
  choice: { plan: string; billing: 'monthly' | 'yearly'; subject: string | null },
  deps: OverviewDeps,
): Promise<void> {
  if (!deps.stripe) throw noSubscription();
  if (!SWAPPABLE_PLANS.includes(choice.plan as SwappablePlan)) {
    throw new AppError('PLAN_UNAVAILABLE', 400, 'That plan cannot be changed to from here.');
  }

  const row = await currentRow(userId);
  const subscriptionId = String(row?.stripeSubscriptionId);
  const price = priceIdFor(choice.plan, choice.billing) as { id: string | null };
  if (!price.id) {
    throw new AppError(
      'PLAN_UNAVAILABLE',
      400,
      'That plan is not available on this billing period yet.',
    );
  }

  let live: StripeSubscription & { items?: { data?: Array<{ id?: string }> } };
  try {
    live = (await deps.stripe.subscriptions.retrieve(subscriptionId)) as StripeSubscription & {
      items?: { data?: Array<{ id?: string }> };
    };
  } catch (err) {
    // The detached case from #780: the id is ours, the subscription is not in this Stripe account.
    // There is nothing to swap, so the caller is told to start a fresh Checkout instead of being
    // shown an error for something they did not do.
    if ((err as { code?: string })?.code === 'resource_missing') {
      throw new AppError(
        'NEEDS_CHECKOUT',
        409,
        'This membership has no live payment profile, so it has to be set up again.',
      );
    }
    throw err;
  }

  const itemId = live.items?.data?.[0]?.id;
  if (!itemId) throw noSubscription();

  await deps.stripe.subscriptions.update(subscriptionId, {
    items: [{ id: itemId, price: price.id }],
    proration_behavior: 'create_prorations',
  });
  // Written before the webhook arrives so the page is right immediately; the webhook then copies
  // this plan onto the `User`, which is what the paywall reads.
  await Subscription.updateOne(
    { userId, stripeSubscriptionId: subscriptionId },
    {
      $set: {
        plan: choice.plan,
        billing: choice.billing,
        subject: choice.plan === 'one-subject' ? choice.subject : null,
      },
    },
  );
}

/**
 * Apply the retention discount instead of cancelling.
 *
 * The coupon is configuration (`STRIPE_RETENTION_COUPON`), never a value from the browser — a
 * discount a caller could name is a discount a caller could invent. Accepting it also clears a
 * pending cancellation, because somebody who takes the offer is staying.
 */
export async function acceptOffer(
  userId: string,
  deps: OverviewDeps,
): Promise<{ applied: boolean }> {
  const coupon = retentionCoupon(deps.env);
  if (!coupon) throw new AppError('NO_OFFER', 404, 'There is no offer available on this account.');
  if (!deps.stripe) throw noSubscription();
  const subscriptionId = await subscriptionOf(userId);
  if (!subscriptionId) throw noSubscription();

  await deps.stripe.subscriptions.update(subscriptionId, {
    discounts: [{ coupon }],
    cancel_at_period_end: false,
  });
  await Subscription.updateOne(
    { userId, stripeSubscriptionId: subscriptionId },
    { $set: { cancelAtPeriodEnd: false } },
  );
  return { applied: true };
}
