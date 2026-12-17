import express from 'express';
import User from '../models/User.js';
import Subscription from '../models/Subscription.js';
import { claimEvent, releaseEvent } from '../../modules/billing/events.js';
import {
  expireActiveTrial,
  sendTrialReminderEmail,
  trialConvertedFields,
  trialStartFields,
} from '../../modules/billing/trial.js';
import {
  billingNotConfigured,
  currentPeriod,
  getStripe,
  invoiceSubscriptionId,
  isOneTimePlan,
  webhookPolicy,
} from '../utils/stripeClient.js';
import { log } from '../../core/logger/index.js';

const router = express.Router();

/** Stripe's subscription statuses, in our vocabulary. */
const STATUS = {
  active: 'active',
  past_due: 'past_due',
  canceled: 'cancelled',
  unpaid: 'past_due',
  trialing: 'trialing',
  incomplete: 'incomplete',
  incomplete_expired: 'expired',
};

function grantsAccess(status) {
  return status === 'active' || status === 'trialing';
}

/**
 * Mirror the subscription onto the user, which is what the guards and the engine read.
 *
 * An expiry we do not know is left alone rather than written: `new Date(null * 1000)` is 1970,
 * and a 1970 expiry quietly revokes a subscription the customer has paid for.
 */
async function updateUserSubscription(userId, { status, plan, subject, currentPeriodEnd, trialExtra }) {
  const update = {
    hasActiveSubscription: grantsAccess(status),
    subscriptionPlan: plan,
    subscriptionSubject: subject || null,
    ...(trialExtra || {}),
  };
  if (currentPeriodEnd) update.subscriptionExpiresAt = currentPeriodEnd;
  await User.findByIdAndUpdate(userId, update);
}

/**
 * A licence is paid for once: no subscription, no renewal, no period end.
 *
 * The expiry is explicitly cleared rather than left alone, because a stale date from an earlier
 * subscription would otherwise sit in the past and revoke the licence the moment it was bought.
 * And no date is invented for it — inventing one is exactly what #488 was.
 */
async function grantLicence(session, { userId, plan, subject }) {
  await Subscription.findOneAndUpdate(
    { stripeCheckoutSessionId: session.id },
    {
      userId,
      plan,
      billing: 'one-time',
      subject: subject || null,
      status: 'active',
      stripeCustomerId: session.customer,
      stripeCheckoutSessionId: session.id,
      amount: session.amount_total,
      currency: session.currency,
    },
    { upsert: true, new: true },
  );

  await User.findByIdAndUpdate(userId, {
    hasActiveSubscription: true,
    subscriptionPlan: plan,
    subscriptionSubject: subject || null,
    subscriptionExpiresAt: null,
  });
}

async function handleCheckoutComplete(session) {
  const { userId, plan, billing, subject, trialDays: trialDaysMeta } = session.metadata || {};
  if (!userId) return;

  const subscriptionId = session.subscription;
  if (!subscriptionId) {
    // Payment mode: the teacher and school licences. Returning early here — as this did before
    // licences existed — would take the money and grant nothing.
    if (isOneTimePlan(plan)) {
      await grantLicence(session, { userId, plan, subject });
    }
    return;
  }

  const stripeClient = getStripe();
  if (!stripeClient) return;

  const stripeSubscription = await stripeClient.subscriptions.retrieve(subscriptionId);
  const period = currentPeriod(stripeSubscription);

  const existingSub = await Subscription.findOne({ userId, status: { $in: ['active', 'trialing'] } });
  if (existingSub && existingSub.stripeSubscriptionId !== subscriptionId) {
    existingSub.status = 'cancelled';
    await existingSub.save();
  }

  const mappedStatus = STATUS[stripeSubscription.status] || stripeSubscription.status;

  const subData = {
    userId,
    stripeCustomerId: session.customer,
    stripeSubscriptionId: subscriptionId,
    plan,
    billing,
    subject: subject || null,
    status: mappedStatus,
    priceId: stripeSubscription.items.data[0]?.price?.id,
    amount: stripeSubscription.items.data[0]?.price?.unit_amount,
    currency: stripeSubscription.currency,
  };
  if (period.start) subData.currentPeriodStart = period.start;
  if (period.end) subData.currentPeriodEnd = period.end;

  await Subscription.findOneAndUpdate({ stripeSubscriptionId: subscriptionId }, subData, {
    upsert: true,
    new: true,
  });

  // Stripe trial (#899): record trial metadata and claim the one-trial-per-email flag.
  let trialExtra = {};
  if (mappedStatus === 'trialing') {
    const days = Number.parseInt(trialDaysMeta || '', 10)
      || (stripeSubscription.trial_end && stripeSubscription.trial_start
        ? Math.max(1, Math.round((stripeSubscription.trial_end - stripeSubscription.trial_start) / 86_400))
        : 7);
    const startedAt = stripeSubscription.trial_start
      ? new Date(stripeSubscription.trial_start * 1000)
      : new Date();
    const endsAt = stripeSubscription.trial_end
      ? new Date(stripeSubscription.trial_end * 1000)
      : period.end || new Date(startedAt.getTime() + days * 86_400_000);
    trialExtra = trialStartFields({
      plan,
      days,
      source: 'stripe',
      startedAt,
      endsAt,
    });
  }

  await updateUserSubscription(userId, {
    ...subData,
    currentPeriodEnd: period.end,
    trialExtra,
  });
}

async function handleSubscriptionUpdated(subscription) {
  const sub = await Subscription.findOne({ stripeSubscriptionId: subscription.id });
  if (!sub) return;

  const previousStatus = sub.status;
  const period = currentPeriod(subscription);
  const mappedStatus = STATUS[subscription.status] || subscription.status;
  sub.status = mappedStatus;
  if (period.start) sub.currentPeriodStart = period.start;
  if (period.end) sub.currentPeriodEnd = period.end;
  sub.cancelAtPeriodEnd = subscription.cancel_at_period_end;
  await sub.save();

  let trialExtra = {};
  if (previousStatus === 'trialing' && mappedStatus === 'active') {
    trialExtra = trialConvertedFields();
  } else if (
    previousStatus === 'trialing'
    && !grantsAccess(mappedStatus)
  ) {
    await expireActiveTrial(String(sub.userId), { revokeAccess: true });
    return;
  }

  await updateUserSubscription(sub.userId, {
    status: sub.status,
    plan: sub.plan,
    subject: sub.subject,
    currentPeriodEnd: sub.currentPeriodEnd,
    trialExtra,
  });
}

async function handleSubscriptionDeleted(subscription) {
  const sub = await Subscription.findOne({ stripeSubscriptionId: subscription.id });
  if (!sub) return;

  const wasTrialing = sub.status === 'trialing';
  sub.status = 'cancelled';
  await sub.save();

  await User.findByIdAndUpdate(sub.userId, {
    hasActiveSubscription: false,
    subscriptionExpiresAt: sub.currentPeriodEnd,
  });

  if (wasTrialing) {
    await expireActiveTrial(String(sub.userId), { revokeAccess: true });
  }
}

async function handleInvoicePaid(invoice) {
  const subscriptionId = invoiceSubscriptionId(invoice);
  if (!subscriptionId) return;

  const sub = await Subscription.findOne({ stripeSubscriptionId: subscriptionId });
  if (!sub) return;

  const stripeClient = getStripe();
  if (!stripeClient) return;

  const stripeSubscription = await stripeClient.subscriptions.retrieve(subscriptionId);
  const period = currentPeriod(stripeSubscription);
  if (period.end) sub.currentPeriodEnd = period.end;
  const wasTrialing = sub.status === 'trialing';
  sub.status = 'active';
  await sub.save();

  await updateUserSubscription(sub.userId, {
    status: 'active',
    plan: sub.plan,
    subject: sub.subject,
    currentPeriodEnd: sub.currentPeriodEnd,
    trialExtra: wasTrialing ? trialConvertedFields() : {},
  });
}

async function handleInvoicePaymentFailed(invoice) {
  const subscriptionId = invoiceSubscriptionId(invoice);
  if (!subscriptionId) return;

  const sub = await Subscription.findOne({ stripeSubscriptionId: subscriptionId });
  if (!sub) return;

  const wasTrialing = sub.status === 'trialing';
  sub.status = 'past_due';
  await sub.save();

  await User.findByIdAndUpdate(sub.userId, { hasActiveSubscription: false });
  if (wasTrialing) {
    await expireActiveTrial(String(sub.userId), { revokeAccess: true });
  }
}

/**
 * Stripe fires this ~3 days before a trial ends (dashboard-configurable). We also remind from
 * the in-process sweeper for admin trials; this covers Checkout trials promptly (#899).
 */
async function handleTrialWillEnd(subscription) {
  const sub = await Subscription.findOne({ stripeSubscriptionId: subscription.id });
  if (!sub) return;

  const user = await User.findById(sub.userId);
  if (!user || user.trialStatus !== 'active' || user.trialReminderSentAt) return;

  const sent = await sendTrialReminderEmail(user);
  if (sent) {
    user.trialReminderSentAt = new Date();
    await user.save();
  }
}

const HANDLERS = {
  'checkout.session.completed': handleCheckoutComplete,
  'customer.subscription.updated': handleSubscriptionUpdated,
  'customer.subscription.deleted': handleSubscriptionDeleted,
  'customer.subscription.trial_will_end': handleTrialWillEnd,
  'invoice.paid': handleInvoicePaid,
  'invoice.payment_failed': handleInvoicePaymentFailed,
};

/**
 * Read the event off the request, or answer for it.
 *
 * Returns the event when the request can be trusted, and `null` when it has already answered —
 * the caller stops either way.
 */
function readEvent(req, res, stripeClient) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  const policy = webhookPolicy({ secret, env: process.env.NODE_ENV });

  if (policy === 'refuse') {
    log.error('STRIPE_WEBHOOK_SECRET is unset: refusing an unverifiable billing webhook');
    res.status(503).json({ message: 'Billing webhook is not configured' });
    return null;
  }

  if (policy === 'unsigned-dev') {
    log.warn('STRIPE_WEBHOOK_SECRET is unset: accepting an UNVERIFIED webhook (development only)');
    try {
      return JSON.parse(req.body.toString());
    } catch {
      res.status(400).send('Webhook Error: body is not JSON');
      return null;
    }
  }

  try {
    // Verified over the raw body, before anything parses it: re-serialising changes the bytes
    // and the signature stops matching.
    return stripeClient.webhooks.constructEvent(req.body, req.headers['stripe-signature'], secret);
  } catch (err) {
    log.error('Webhook signature verification failed:', err.message);
    res.status(400).send(`Webhook Error: ${err.message}`);
    return null;
  }
}

router.post('/', express.raw({ type: 'application/json' }), async (req, res) => {
  const stripeClient = getStripe();
  if (!stripeClient) return billingNotConfigured(res);

  const event = readEvent(req, res, stripeClient);
  if (!event) return undefined;

  const handler = HANDLERS[event.type];
  if (!handler) {
    log.log(`Unhandled event type: ${event.type}`);
    return res.json({ received: true });
  }

  // At-least-once delivery: a repeat of an event we have already acted on must change nothing.
  if (event.id && !(await claimEvent(event.id, event.type))) {
    log.log(`Duplicate Stripe event ignored: ${event.id}`);
    return res.json({ received: true, duplicate: true });
  }

  try {
    await handler(event.data.object);
    return res.json({ received: true });
  } catch (err) {
    // Hand the claim back so Stripe's retry can try again; a swallowed payment event is worse
    // than a repeated one.
    if (event.id) await releaseEvent(event.id).catch(() => undefined);
    log.error('Webhook handler error:', err);
    return res.status(500).json({ error: 'Webhook handler failed' });
  }
});

export default router;
