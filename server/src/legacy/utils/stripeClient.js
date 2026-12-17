import Stripe from 'stripe';

/**
 * The Stripe API version this code is written against.
 *
 * `new Stripe(key)` with no version follows whatever the installed SDK pins, and that moves with
 * every major upgrade. It moved under us once already: Stripe's 2025 "basil" releases took two
 * fields off the objects this file's callers read — a subscription's current period, and an
 * invoice's subscription — and the webhook went on reading them, wrote `Invalid Date`, and threw.
 * Pinning the version here means the next SDK bump is a visible decision rather than a silent
 * change in the shape of live webhook payloads.
 */
export const STRIPE_API_VERSION = '2026-08-26.dahlia';

export function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return null;
  return new Stripe(key, { apiVersion: STRIPE_API_VERSION });
}

export function billingNotConfigured(res) {
  return res.status(503).json({ message: 'Billing is not configured yet' });
}

function seconds(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * A subscription's current billing period, as dates.
 *
 * Stripe moved `current_period_start` / `current_period_end` off the subscription and onto each
 * of its items. Both shapes are read here, so this works whichever API version an environment's
 * key happens to be pinned to and we are not relying on every deployment agreeing.
 *
 * Where a subscription has several items, access should last as long as anything on it is paid
 * for, so the period runs from the earliest start to the latest end. With the single item every
 * one of our plans creates, that is just that item's own dates.
 *
 * Returns `null` for a value Stripe did not give us, which the caller must treat as "leave it
 * alone" rather than writing it — `new Date(null * 1000)` is 1970, and a 1970 expiry silently
 * revokes a subscription the customer has paid for.
 */
export function currentPeriod(subscription) {
  const starts = [];
  const ends = [];
  for (const item of subscription?.items?.data ?? []) {
    const start = seconds(item?.current_period_start);
    const end = seconds(item?.current_period_end);
    if (start !== null) starts.push(start);
    if (end !== null) ends.push(end);
  }
  // Older API versions carried the pair on the subscription itself.
  const legacyStart = seconds(subscription?.current_period_start);
  const legacyEnd = seconds(subscription?.current_period_end);
  if (legacyStart !== null) starts.push(legacyStart);
  if (legacyEnd !== null) ends.push(legacyEnd);

  return {
    start: starts.length > 0 ? new Date(Math.min(...starts) * 1000) : null,
    end: ends.length > 0 ? new Date(Math.max(...ends) * 1000) : null,
  };
}

/**
 * The id of the subscription an invoice belongs to, or `null` for a one-off invoice.
 *
 * `invoice.subscription` was removed in the same release; it now lives under
 * `invoice.parent.subscription_details`. Either may be a bare id or an expanded object.
 */
export function invoiceSubscriptionId(invoice) {
  const value = invoice?.parent?.subscription_details?.subscription ?? invoice?.subscription;
  if (typeof value === 'string') return value || null;
  return typeof value?.id === 'string' ? value.id : null;
}

/**
 * Turn a Stripe failure into an answer the caller can act on.
 *
 * The distinction worth keeping is whose fault it is. A bad price id or a rejected key is our
 * misconfiguration and no amount of retrying helps, so it is a 503 and the detail goes to the log
 * rather than to the customer. A network blip is worth trying again. A card problem is the
 * customer's to fix and is the one case where Stripe's own wording is the most useful thing we
 * can show — and it is safe to show, because Stripe writes it for cardholders.
 */
export function stripeFailure(error) {
  const type = error?.type;
  if (type === 'StripeCardError') {
    return { status: 402, message: error.message || 'Your card was declined', code: error.decline_code || error.code };
  }
  if (type === 'StripeInvalidRequestError' || type === 'StripeAuthenticationError' || type === 'StripePermissionError') {
    return { status: 503, message: 'Billing is not set up correctly. Please contact support.', internal: true };
  }
  if (type === 'StripeConnectionError' || type === 'StripeAPIError' || type === 'StripeRateLimitError') {
    return { status: 502, message: 'Could not reach the payment provider. Please try again in a moment.' };
  }
  return { status: 500, message: 'Something went wrong starting your payment. Please try again.' };
}

/**
 * The configured Stripe price for a plan and interval, or `null` when it is not configured.
 *
 * Read on every call rather than once at import, so a restart with a corrected `.env` takes
 * effect. Deliberately no placeholder fallback: a made-up `price_full_access_monthly` reaches
 * Stripe, comes back "No such price", and surfaces to the customer as a generic failure — which
 * is how a missing variable turns into an afternoon of debugging instead of a clear message.
 */
export function priceIdFor(plan, billing) {
  const names = {
    'one-subject': { monthly: 'STRIPE_PRICE_ONE_SUBJECT_MONTHLY', yearly: 'STRIPE_PRICE_ONE_SUBJECT_YEARLY' },
    'full-access': { monthly: 'STRIPE_PRICE_FULL_ACCESS_MONTHLY', yearly: 'STRIPE_PRICE_FULL_ACCESS_YEARLY' },
    'family-access': { monthly: 'STRIPE_PRICE_FAMILY_ACCESS_MONTHLY', yearly: 'STRIPE_PRICE_FAMILY_ACCESS_YEARLY' },
    // The £1 team plan (#696). Monthly only — a yearly £12 insider plan answers no question the
    // monthly one does not, and an unset price leaves it unbuyable rather than half-working.
    insider: { monthly: 'STRIPE_PRICE_INSIDER_MONTHLY' },
    // Licences are bought once, so the billing interval is not part of their identity.
    'teacher-individual': { 'one-time': 'STRIPE_PRICE_TEACHER_INDIVIDUAL' },
    'school-pro-teacher': { 'one-time': 'STRIPE_PRICE_SCHOOL_PRO_TEACHER' },
  };
  const name = names[plan]?.[billingFor(plan, billing)];
  if (!name) return { id: null, name: null };
  const id = process.env[name];
  return { id: id && id.trim() ? id.trim() : null, name };
}

/**
 * The Stripe customer for this user, made again if the stored one has gone (#730).
 *
 * A customer belongs to **one mode**, exactly like a price or a webhook secret. Every
 * `stripeCustomerId` written while the key was `sk_test_…` is meaningless to an `sk_live_…` key,
 * so trusting a stored id across a mode switch fails the session create — and keeps failing,
 * because the id is still in Mongo and nothing ever replaces it. The customer reads "Billing is
 * not set up correctly. Please contact support." and has no way out of it. Deleting a customer
 * while tidying test data does the same thing.
 *
 * So the id is checked before it is used, and a missing one is replaced rather than reported.
 * That is one extra API call per checkout, which is not a hot path, against a dead end that a
 * user cannot escape.
 *
 * `persist` stores the new id. Only `resource_missing` means "make another one": a network
 * blip, a bad key or a rate limit must surface as the failure it is rather than quietly
 * multiplying customers.
 */
export async function ensureCustomer(stripe, user, persist) {
  const stored = String(user.stripeCustomerId || '').trim();

  if (stored) {
    try {
      const existing = await stripe.customers.retrieve(stored);
      // A deleted customer comes back as an object rather than an error, and cannot be used.
      if (!existing?.deleted) return { id: stored, replaced: false };
    } catch (err) {
      if (err?.code !== 'resource_missing') throw err;
    }
  }

  const customer = await stripe.customers.create({
    email: user.email,
    name: user.name,
    metadata: { userId: String(user._id) },
  });
  await persist(customer.id);
  return { id: customer.id, replaced: Boolean(stored) };
}

/** Plans paid for once rather than subscribed to. */
export const ONE_TIME_PLANS = ['teacher-individual', 'school-pro-teacher'];

export function isOneTimePlan(plan) {
  return ONE_TIME_PLANS.includes(plan);
}

/**
 * The billing interval a plan is actually sold on.
 *
 * A licence has no interval, so whichever of monthly/yearly the page happened to have toggled
 * is ignored rather than allowed to pick a price that does not exist.
 */
export function billingFor(plan, billing) {
  if (isOneTimePlan(plan)) return 'one-time';
  // Sold monthly only, so whichever way the page's toggle was left is ignored rather than
  // allowed to ask for a yearly price that does not exist and answer 503 (#696).
  if (MONTHLY_ONLY_PLANS.includes(plan)) return 'monthly';
  return billing;
}

/** Plans with a monthly price and no yearly one. */
export const MONTHLY_ONLY_PLANS = ['insider'];

/** Checkout mode for a plan: a licence is a payment, everything else a subscription. */
export function checkoutModeFor(plan) {
  return isOneTimePlan(plan) ? 'payment' : 'subscription';
}

/**
 * A url on the client, built from `CLIENT_URI` and a path.
 *
 * Joining them with a bare template string gives
 * `https://learning.resourcefullearning.co.uk//subscription/success` whenever `CLIENT_URI` ends
 * in a slash, which is what the VPS has. Browsers tolerate it, but it is a url the customer sees
 * at the end of paying, and anything matching the path exactly would miss it. Normalising here
 * means the environment can end in a slash or not and neither caller has to care.
 */
export function clientUrl(path = '') {
  const origin = (process.env.CLIENT_URI || 'http://localhost:5173').replace(/\/+$/, '');
  if (!path) return origin;
  return `${origin}/${String(path).replace(/^\/+/, '')}`;
}

/**
 * What to do with an incoming webhook.
 *
 * Without the signing secret we cannot tell Stripe from anybody else, and a forged
 * `checkout.session.completed` carrying a `userId` in its metadata would hand out a paid plan for
 * free. So a missing secret is tolerated only on a developer's machine, where the Stripe CLI
 * forwards events and there is nothing to steal; anywhere else it is a refusal, because trusting
 * an unsigned payment event is worse than dropping it.
 */
export function webhookPolicy({ secret, env } = {}) {
  if (secret) return 'verify';
  return env === 'development' || env === 'test' ? 'unsigned-dev' : 'refuse';
}
