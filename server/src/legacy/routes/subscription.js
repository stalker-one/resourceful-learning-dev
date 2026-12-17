import express from 'express';
import User from '../models/User.js';
import Subscription from '../models/Subscription.js';
import { studentAuth } from '../middleware/studentAuth.js';
import {
  billingFor,
  billingNotConfigured,
  checkoutModeFor,
  clientUrl,
  ensureCustomer,
  getStripe,
  isOneTimePlan,
  ONE_TIME_PLANS,
  priceIdFor,
  stripeFailure,
} from '../utils/stripeClient.js';
import { log } from '../../core/logger/index.js';
import { resolveSubscriptionAccess } from '../utils/complimentaryAccess.js';
import { INSIDER_PLAN, isInsiderEmail } from '../utils/insiderAccess.js';
import {
  defaultTrialDays,
  hasClaimedFreeTrial,
} from '../../modules/billing/trial.js';

const router = express.Router();

const PLANS = ['one-subject', 'full-access', 'family-access', INSIDER_PLAN, ...ONE_TIME_PLANS];
const BILLING = ['monthly', 'yearly'];

/** Log a Stripe failure and answer with the mapping from `stripeFailure`. */
function answerStripeFailure(res, err, what) {
  const failure = stripeFailure(err);
  // Configuration problems carry detail the customer must not see but we need in the log.
  log.error(`${what}: ${err?.type || 'error'} — ${err?.message || err}`);
  const body = { message: failure.message };
  if (failure.code) body.code = failure.code;
  return res.status(failure.status).json(body);
}

router.get('/status', studentAuth, async (req, res) => {
  try {
    const user = await User.findById(req.student.id).lean();
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    const access = await resolveSubscriptionAccess(user, { User });

    if (access.isOwner || user.role === 'admin' || access.complimentary || access.inheritedFromFamily) {
      return res.json({
        hasActiveSubscription: access.hasActiveSubscription,
        plan: access.plan,
        subject: access.subject,
        expiresAt: access.expiresAt,
        isOwner: !!access.isOwner,
        complimentary: Boolean(access.complimentary),
        subscription: access.complimentary || access.inheritedFromFamily
          ? {
              plan: access.plan,
              billing: 'monthly',
              status: 'active',
              currentPeriodEnd: null,
              cancelAtPeriodEnd: false,
            }
          : null,
      });
    }

    const subscription = await Subscription.findOne({
      userId: user._id,
      status: { $in: ['active', 'trialing'] },
    }).lean();

    res.json({
      hasActiveSubscription: access.hasActiveSubscription,
      plan: access.plan,
      subject: access.subject,
      expiresAt: access.expiresAt,
      trialStatus: user.trialStatus || 'none',
      trialEndsAt: user.trialEndsAt || null,
      freeTrialClaimed: user.freeTrialClaimed === true,
      subscription: subscription
        ? {
            id: subscription._id,
            plan: subscription.plan,
            billing: subscription.billing,
            status: subscription.status,
            currentPeriodEnd: subscription.currentPeriodEnd,
            cancelAtPeriodEnd: subscription.cancelAtPeriodEnd,
          }
        : null,
    });
  } catch (err) {
    log.error('Subscription status error:', err);
    res.status(500).json({ message: 'Failed to get subscription status' });
  }
});

/**
 * Whether *this* account may buy the insider plan (#696).
 *
 * Answers a boolean and nothing else. The pricing page needs to know whether to draw the card;
 * it does not need the list, and the list is not something to ship to a browser.
 */
router.get('/insider', studentAuth, async (req, res) => {
  try {
    const user = await User.findById(req.student.id).select('email').lean();
    const { id } = priceIdFor(INSIDER_PLAN, 'monthly');
    // Eligible *and* buyable: offering a card whose price is unset would send them to a 503.
    res.json({ eligible: Boolean(user && isInsiderEmail(user.email) && id) });
  } catch (err) {
    log.error('Insider eligibility error:', err);
    res.json({ eligible: false });
  }
});

router.post('/create-checkout-session', studentAuth, async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) return billingNotConfigured(res);

    const { plan, billing = 'monthly', subject } = req.body;

    if (!plan || !PLANS.includes(plan)) {
      return res.status(400).json({ message: 'Invalid plan selected' });
    }

    // A licence is bought once, so whichever interval the page had toggled is not part of it.
    const interval = billingFor(plan, billing);

    if (!isOneTimePlan(plan) && !BILLING.includes(billing)) {
      return res.status(400).json({ message: 'Choose monthly or yearly billing' });
    }

    if (plan === 'one-subject' && !['maths', 'science'].includes(subject)) {
      return res.status(400).json({ message: 'Please select a subject for one-subject plan' });
    }

    // Checked before a Stripe customer is created, so a misconfigured plan does not leave a
    // half-finished customer behind and the answer names what is actually wrong.
    const price = priceIdFor(plan, interval);
    if (!price.id) {
      log.error(`checkout refused: ${price.name} is not set, so the ${plan} ${interval} plan has no price`);
      return res.status(503).json({
        message: 'That plan is not available for purchase yet. Please contact support.',
      });
    }

    const user = await User.findById(req.student.id);
    if (!user) {
      return res.status(404).json({ message: 'User not found' });
    }

    // The insider plan is £1 for everything, so this refusal is the control that matters (#696).
    // The pricing page hides the card, but a hidden card is presentation — without this, any
    // customer who read the network tab could have full access for a pound. Answered as an
    // unknown plan rather than "you are not allowed", because the plan's existence is not a
    // thing a stranger needs confirmed.
    if (plan === INSIDER_PLAN && !isInsiderEmail(user.email)) {
      log.warn(`checkout refused: ${user._id} is not on the insider list`);
      return res.status(400).json({ message: 'Invalid plan selected' });
    }

    // Checked rather than trusted: an id written under a different key is not ours any more, and
    // reusing it fails the session create for good (#730).
    const { id: customerId, replaced } = await ensureCustomer(stripe, user, (id) =>
      User.findByIdAndUpdate(user._id, { stripeCustomerId: id }),
    );
    if (replaced) {
      log.warn(`stripe customer for ${user._id} was gone; a new one was created`);
    }

    const metadata = {
      userId: user._id.toString(),
      plan,
      billing: interval,
      subject: subject || '',
    };
    const mode = checkoutModeFor(plan);

    // One free trial per email (#899). Licences are payment-mode and cannot carry a trial.
    const trialDays =
      mode === 'subscription' && !hasClaimedFreeTrial(user) ? defaultTrialDays() : 0;
    if (trialDays > 0) metadata.trialDays = String(trialDays);

    const session = await stripe.checkout.sessions.create({
      customer: customerId,
      payment_method_types: ['card'],
      line_items: [{ price: price.id, quantity: 1 }],
      mode,
      // Our plans are priced in pounds for a UK curriculum. Adaptive Pricing is on by default
      // from the dashboard and would convert them to the viewer's local currency, so Checkout
      // would quote a different number from the pricing page they just read. Pinned here rather
      // than left to a dashboard toggle anyone can flip back.
      adaptive_pricing: { enabled: false },
      // The customer may type a campaign code here, and Stripe validates it (#704). Nothing is
      // applied automatically: the pricing page quotes list prices, and whether a code works —
      // which coupon, what percentage, expiry, redemption limits — is decided in the Stripe
      // dashboard rather than in this repository, so ending a campaign needs no deploy.
      //
      // Note this is mutually exclusive with `discounts`: Stripe refuses a session that both
      // pre-applies a discount and invites a code.
      allow_promotion_codes: true,
      success_url: clientUrl('subscription/success?session_id={CHECKOUT_SESSION_ID}'),
      cancel_url: clientUrl('pricing?cancelled=true'),
      metadata,
      // Stripe refuses `subscription_data` on a payment-mode session, and a licence has no
      // subscription to hang metadata on anyway — the session's own metadata is what the webhook
      // reads for those. Free trial uses Stripe's built-in `trial_period_days` (#899).
      ...(mode === 'subscription'
        ? {
            subscription_data: {
              metadata,
              ...(trialDays > 0 ? { trial_period_days: trialDays } : {}),
            },
          }
        : {}),
    });

    if (!session.url) {
      // Nothing to redirect to is a dead end for the customer, so say so rather than hand the
      // page an undefined url to follow.
      log.error(`checkout session ${session.id} came back with no url`);
      return res.status(502).json({ message: 'Could not start the payment page. Please try again.' });
    }

    res.json({ sessionId: session.id, url: session.url });
  } catch (err) {
    return answerStripeFailure(res, err, 'create checkout session');
  }
});

router.post('/create-portal-session', studentAuth, async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) return billingNotConfigured(res);

    const user = await User.findById(req.student.id);
    if (!user || !user.stripeCustomerId) {
      return res.status(400).json({ message: 'No subscription found' });
    }

    // The portal manages an existing customer, so unlike checkout there is nothing to re-create:
    // an id from another mode has no subscriptions behind it to manage. Say that plainly instead
    // of letting Stripe's `resource_missing` surface as "billing is misconfigured" (#730).
    try {
      await stripe.customers.retrieve(user.stripeCustomerId);
    } catch (err) {
      if (err?.code === 'resource_missing') {
        log.warn(`portal refused: stripe customer ${user.stripeCustomerId} no longer exists`);
        return res.status(400).json({ message: 'No subscription found' });
      }
      throw err;
    }

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: user.stripeCustomerId,
      return_url: clientUrl('profile'),
    });

    res.json({ url: portalSession.url });
  } catch (err) {
    return answerStripeFailure(res, err, 'create portal session');
  }
});

router.get('/verify-session', studentAuth, async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) return billingNotConfigured(res);

    const { session_id } = req.query;
    if (!session_id) {
      return res.status(400).json({ message: 'Session ID required' });
    }

    let session;
    try {
      session = await stripe.checkout.sessions.retrieve(session_id);
    } catch (err) {
      // A session id that Stripe does not know is a bad link, not a server fault — most often
      // someone revisiting an old success page.
      if (err?.type === 'StripeInvalidRequestError') {
        log.warn(`verify-session: no such session ${String(session_id).slice(0, 40)}`);
        return res.status(404).json({ message: 'That payment could not be found' });
      }
      throw err;
    }

    // Only the person who paid may read it back.
    if (session.metadata?.userId && session.metadata.userId !== String(req.student.id)) {
      log.warn(`verify-session: ${req.student.id} asked about someone else’s session`);
      return res.status(404).json({ message: 'That payment could not be found' });
    }

    if (session.payment_status === 'paid') {
      const user = await User.findById(req.student.id);
      res.json({
        success: true,
        plan: session.metadata?.plan,
        subject: session.metadata?.subject,
        user: {
          hasActiveSubscription: user?.hasActiveSubscription,
          subscriptionPlan: user?.subscriptionPlan,
        },
      });
    } else {
      res.json({ success: false, status: session.payment_status });
    }
  } catch (err) {
    return answerStripeFailure(res, err, 'verify session');
  }
});

router.post('/cancel', studentAuth, async (req, res) => {
  try {
    const stripe = getStripe();
    if (!stripe) return billingNotConfigured(res);

    const subscription = await Subscription.findOne({
      userId: req.student.id,
      status: { $in: ['active', 'trialing'] },
    });

    if (!subscription || !subscription.stripeSubscriptionId) {
      return res.status(404).json({ message: 'No active subscription found' });
    }

    await stripe.subscriptions.update(subscription.stripeSubscriptionId, {
      cancel_at_period_end: true,
    });

    subscription.cancelAtPeriodEnd = true;
    await subscription.save();

    res.json({ message: 'Subscription will cancel at end of billing period' });
  } catch (err) {
    return answerStripeFailure(res, err, 'cancel subscription');
  }
});

export default router;
