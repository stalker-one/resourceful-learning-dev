/**
 * `/api/billing` — the subscription as its owner sees and controls it (#780).
 *
 * Stripe is stubbed rather than called. What these cases are really protecting is the shape of
 * the answer for the five kinds of account: a page that renders a paid subscription's controls
 * for a child on their parent's plan, or offers "Cancel" to somebody on a complimentary
 * membership, is wrong in a way the customer feels.
 */

import jwt from 'jsonwebtoken';
import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import Subscription from '../../legacy/models/Subscription.js';
import User from '../../legacy/models/User.js';
import { billingModule } from './index.js';
import { applyDiscount, planLabel, resetOfferCache, retentionCoupon } from './service.js';

const app = createApp({
  config: loadConfig({ ...process.env }),
  modules: [billingModule],
  engine: null,
  cache: createMemoryCache(),
});

type Stub = {
  subscriptions: { retrieve: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
  invoices: { list: ReturnType<typeof vi.fn> };
  coupons: { retrieve: ReturnType<typeof vi.fn> };
  prices: { retrieve: ReturnType<typeof vi.fn> };
};

let stripe: Stub | null = null;

vi.mock('../../legacy/utils/stripeClient.js', async () => {
  const actual = await vi.importActual<Record<string, unknown>>('../../legacy/utils/stripeClient.js');
  return { ...actual, getStripe: () => stripe };
});

const DAY = 24 * 60 * 60 * 1000;
const periodEnd = Math.floor((Date.now() + 20 * DAY) / 1000);

/** A Stripe subscription in the shape the current API version returns. */
function liveSubscription(over: Record<string, unknown> = {}) {
  return {
    id: 'sub_live',
    status: 'active',
    cancel_at_period_end: false,
    start_date: Math.floor((Date.now() - 40 * DAY) / 1000),
    items: {
      data: [
        {
          quantity: 1,
          price: { unit_amount: 1599, currency: 'gbp' },
          current_period_start: Math.floor((Date.now() - 10 * DAY) / 1000),
          current_period_end: periodEnd,
        },
      ],
    },
    discounts: [],
    default_payment_method: { card: { brand: 'visa', last4: '4242', exp_month: 4, exp_year: 2030 } },
    ...over,
  };
}

function stubStripe(subscription: Record<string, unknown> = liveSubscription()): Stub {
  return {
    subscriptions: {
      retrieve: vi.fn().mockResolvedValue(subscription),
      update: vi.fn().mockResolvedValue({ ...subscription }),
    },
    invoices: { list: vi.fn().mockResolvedValue({ data: [] }) },
    coupons: { retrieve: vi.fn().mockResolvedValue({ percent_off: 50 }) },
    prices: { retrieve: vi.fn().mockResolvedValue({ unit_amount: 15999, currency: 'gbp' }) },
  };
}

/** Stripe's own "that object does not exist here", which is not the same as being unreachable. */
function missing(message: string): Error & { code: string } {
  return Object.assign(new Error(message), { code: 'resource_missing' });
}

async function account(
  email: string,
  over: Record<string, unknown> = {},
): Promise<{ id: string; cookie: string }> {
  const user = await User.create({ email, password_hash: 'x', name: email, role: 'parent', ...over });
  const id = user._id.toString();
  return { id, cookie: `student_token=${jwt.sign({ id, email }, process.env.JWT_SECRET as string)}` };
}

async function paidAccount(email: string) {
  const user = await account(email, {
    hasActiveSubscription: true,
    subscriptionPlan: 'family-access',
    stripeCustomerId: 'cus_live',
  });
  await Subscription.create({
    userId: user.id,
    stripeCustomerId: 'cus_live',
    stripeSubscriptionId: 'sub_live',
    plan: 'family-access',
    billing: 'monthly',
    status: 'active',
    amount: 1599,
    currency: 'gbp',
    currentPeriodEnd: new Date(periodEnd * 1000),
  });
  return user;
}

beforeEach(async () => {
  await Subscription.deleteMany({});
  resetOfferCache();
  stripe = stubStripe();
  delete process.env.STRIPE_RETENTION_COUPON;
});

afterEach(() => {
  delete process.env.STRIPE_RETENTION_COUPON;
});

describe('billing overview', () => {
  it('reads the live subscription, not only our mirror', async () => {
    const user = await paidAccount('paid@test.local');
    // The mirror says £15.99 monthly; Stripe says the same plan is cancelling. Stripe wins.
    stripe = stubStripe(liveSubscription({ cancel_at_period_end: true }));

    const res = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);

    expect(res.status).toBe(200);
    expect(res.body.source).toBe('stripe');
    expect(res.body.plan).toBe('family-access');
    expect(res.body.planLabel).toBe('Family Access');
    expect(res.body.interval).toBe('monthly');
    expect(res.body.manageable).toBe(true);
    expect(res.body.autoRenew).toBe(false);
    expect(res.body.cancelAtPeriodEnd).toBe(true);
    expect(res.body.listPrice).toEqual({ amount: 1599, currency: 'gbp' });
    expect(res.body.card).toEqual({ brand: 'visa', last4: '4242', expMonth: 4, expYear: 2030 });
    expect(new Date(res.body.currentPeriodEnd).getTime()).toBe(periodEnd * 1000);
    expect(res.body.stale).toBe(false);
  });

  it('does not call a subscription Stripe has never heard of a connection problem', async () => {
    const user = await paidAccount('detached@test.local');
    stripe = stubStripe();
    // What a key that moved account or mode leaves behind: the id is ours, the object is gone.
    stripe.subscriptions.retrieve.mockRejectedValue(missing("No such subscription: 'sub_live'"));

    const res = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);

    expect(res.body.source).toBe('detached');
    // Emphatically not `stale`: we reached Stripe, and it answered.
    expect(res.body.stale).toBe(false);
    // Offering Cancel or auto-renew here would be offering buttons that can only answer 400.
    expect(res.body.manageable).toBe(false);
    expect(res.body.offerAvailable).toBe(false);
    expect(res.body.nextPayment.amount).toBeNull();
    expect(res.body.currentPeriodEnd).toBeNull();
    expect(res.body.notice).toMatch(/will not renew/);
    // Their access is untouched — this is about billing, not entitlement.
    expect(res.body.hasPlan).toBe(true);
    expect(res.body.planLabel).toBe('Family Access');
  });

  it('falls back to the mirror when Stripe cannot be reached, and says so', async () => {
    const user = await paidAccount('offline@test.local');
    stripe = stubStripe();
    stripe.subscriptions.retrieve.mockRejectedValue(new Error('network down'));

    const res = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);

    // A billing page that errors tells the customer nothing, so it serves what it has.
    expect(res.status).toBe(200);
    expect(res.body.stale).toBe(true);
    expect(res.body.plan).toBe('family-access');
    expect(res.body.listPrice.amount).toBe(1599);
  });

  it('shows what a discount leaves to pay, not the list price', async () => {
    const user = await paidAccount('discounted@test.local');
    stripe = stubStripe(
      liveSubscription({
        discounts: [{ coupon: { percent_off: 50, name: 'Launch 50', duration: 'repeating' }, end: periodEnd }],
      }),
    );

    const res = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);

    expect(res.body.discount.percentOff).toBe(50);
    expect(res.body.discount.name).toBe('Launch 50');
    expect(res.body.listPrice.amount).toBe(1599);
    expect(res.body.nextPayment.amount).toBe(800);
    // Already discounted, so the same offer is not dangled a second time.
    expect(res.body.offerAvailable).toBe(false);
  });

  it('calls a forever discount what it is: no expiry', async () => {
    const user = await paidAccount('forever@test.local');
    stripe = stubStripe(
      liveSubscription({ discounts: [{ coupon: { percent_off: 100, duration: 'forever' }, end: periodEnd }] }),
    );

    const res = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);

    expect(res.body.discount.validUntil).toBeNull();
    expect(res.body.nextPayment.amount).toBe(0);
  });

  it('offers the retention discount only while one is configured', async () => {
    const user = await paidAccount('offer@test.local');

    const without = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);
    expect(without.body.offerAvailable).toBe(false);
    expect(without.body.offerPercentOff).toBeNull();

    process.env.STRIPE_RETENTION_COUPON = 'coupon_stay';
    const with_ = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);
    expect(with_.body.offerAvailable).toBe(true);
    // The percentage is read off the coupon in Stripe, never from a second env var that could
    // disagree with it.
    expect(with_.body.offerPercentOff).toBe(50);
  });

  it('tells a complimentary member their membership is free, with nothing to cancel', async () => {
    process.env.COMPLIMENTARY_ACCESS_EMAILS = 'free@test.local';
    const user = await account('free@test.local');

    const res = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);

    expect(res.body.source).toBe('complimentary');
    expect(res.body.hasPlan).toBe(true);
    expect(res.body.manageable).toBe(false);
    expect(res.body.nextPayment).toEqual({ amount: 0, currency: 'gbp' });
    expect(res.body.discount.percentOff).toBe(100);
    expect(res.body.discount.validUntil).toBeNull();
    expect(res.body.card).toBeNull();
    delete process.env.COMPLIMENTARY_ACCESS_EMAILS;
  });

  it('tells a child on a family plan that it is not theirs to manage', async () => {
    const parent = await account('family-owner@test.local', {
      hasActiveSubscription: true,
      subscriptionPlan: 'family-access',
    });
    const child = await account('child@test.local', { role: 'student', familyOwnerId: parent.id });

    const res = await request(app).get('/api/billing/overview').set('Cookie', child.cookie);

    expect(res.body.source).toBe('family');
    expect(res.body.hasPlan).toBe(true);
    expect(res.body.manageable).toBe(false);
    expect(res.body.notice).toContain('family');
  });

  it('shows an admin-granted plan as managed for them, with no Stripe controls', async () => {
    const user = await account('granted@test.local', {
      hasActiveSubscription: true,
      subscriptionPlan: 'full-access',
      subscriptionExpiresAt: new Date(Date.now() + 90 * DAY),
    });

    const res = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);

    expect(res.body.source).toBe('granted');
    expect(res.body.hasPlan).toBe(true);
    expect(res.body.manageable).toBe(false);
    expect(res.body.planLabel).toBe('Full Access');
    expect(res.body.endsAt).not.toBeNull();
  });

  it('names an admin free trial instead of generic granted copy (#901)', async () => {
    const ends = new Date(Date.now() + 7 * DAY);
    const user = await account('admin-trial@test.local', {
      hasActiveSubscription: true,
      subscriptionPlan: 'family-access',
      subscriptionExpiresAt: ends,
      freeTrialClaimed: true,
      trialStatus: 'active',
      trialDays: 7,
      trialEndsAt: ends,
      trialPlan: 'family-access',
      trialSource: 'admin',
    });

    const res = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);

    expect(res.body.source).toBe('granted');
    expect(res.body.status).toBe('trialing');
    expect(res.body.trialStatus).toBe('active');
    expect(res.body.trialDays).toBe(7);
    expect(res.body.notice).toMatch(/7-day free trial/i);
    expect(res.body.notice).not.toMatch(/live payment profile/i);
  });

  it('prefers free-trial wording when a detached Stripe id coincides with an active trial (#901)', async () => {
    const ends = new Date(Date.now() + 14 * DAY);
    const user = await paidAccount('detached-trial@test.local');
    await User.findByIdAndUpdate(user.id, {
      freeTrialClaimed: true,
      trialStatus: 'active',
      trialDays: 14,
      trialEndsAt: ends,
      trialPlan: 'family-access',
      trialSource: 'admin',
      subscriptionExpiresAt: ends,
    });
    stripe = stubStripe();
    stripe.subscriptions.retrieve.mockRejectedValue(missing("No such subscription: 'sub_live'"));

    const res = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);

    expect(res.body.source).toBe('detached');
    expect(res.body.trialStatus).toBe('active');
    expect(res.body.trialDays).toBe(14);
    expect(res.body.notice).toMatch(/14-day free trial/i);
    expect(res.body.notice).not.toMatch(/live payment profile/i);
  });

  it('says plainly when there is no plan at all', async () => {
    const user = await account('nothing@test.local');

    const res = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);

    expect(res.body.source).toBe('none');
    expect(res.body.hasPlan).toBe(false);
    expect(res.body.manageable).toBe(false);
  });

  it('refuses anyone who is not signed in', async () => {
    const res = await request(app).get('/api/billing/overview');
    expect(res.status).toBe(401);
  });
});

describe('switching between monthly and yearly', () => {
  it('offers the other interval with a saving worked out over a year', async () => {
    // There is no alternative interval to offer without a configured price for it, so name it
    // here instead of relying on whatever the machine has in .env (#836).
    process.env.STRIPE_PRICE_FAMILY_ACCESS_YEARLY = 'price_family_yearly';
    const user = await paidAccount('switcher@test.local');

    const res = await request(app).get('/api/billing/overview').set('Cookie', user.cookie);

    expect(res.body.altInterval).toBe('yearly');
    expect(res.body.altPrice).toEqual({ amount: 15999, currency: 'gbp' });
    // £15.99 × 12 = £191.88 a year against £159.99 — 17%, not the 90% a month-vs-year sum gives.
    expect(res.body.altSavingPct).toBe(17);
  });

  it('swaps the subscription item onto the configured price, prorated', async () => {
    process.env.STRIPE_PRICE_FAMILY_ACCESS_YEARLY = 'price_family_yearly';
    const user = await paidAccount('to-yearly@test.local');
    stripe = stubStripe(liveSubscription({ items: { data: [{ id: 'si_1', price: { unit_amount: 1599, currency: 'gbp' } }] } }));

    const res = await request(app)
      .post('/api/billing/interval')
      .set('Cookie', user.cookie)
      .send({ interval: 'yearly' });

    expect(res.status).toBe(200);
    expect(res.body.interval).toBe('yearly');
    expect(stripe.subscriptions.update).toHaveBeenCalledWith('sub_live', {
      items: [{ id: 'si_1', price: 'price_family_yearly' }],
      proration_behavior: 'create_prorations',
    });
    const stored = await Subscription.findOne({ userId: user.id }).lean();
    expect(stored?.billing).toBe('yearly');
    delete process.env.STRIPE_PRICE_FAMILY_ACCESS_YEARLY;
  });

  it('refuses an interval the plan has no configured price for', async () => {
    delete process.env.STRIPE_PRICE_FAMILY_ACCESS_YEARLY;
    const user = await paidAccount('no-yearly-price@test.local');

    const res = await request(app)
      .post('/api/billing/interval')
      .set('Cookie', user.cookie)
      .send({ interval: 'yearly' });

    expect(res.status).toBe(400);
    expect(stripe?.subscriptions.update).not.toHaveBeenCalled();
  });

  it('will not take a price id from the caller', async () => {
    process.env.STRIPE_PRICE_FAMILY_ACCESS_YEARLY = 'price_family_yearly';
    const user = await paidAccount('price-injection@test.local');
    stripe = stubStripe(liveSubscription({ items: { data: [{ id: 'si_1', price: { unit_amount: 1599, currency: 'gbp' } }] } }));

    await request(app)
      .post('/api/billing/interval')
      .set('Cookie', user.cookie)
      .send({ interval: 'yearly', price: 'price_one_penny', plan: 'insider' });

    // A price a caller could name is a price a caller could invent, so only the configured one
    // is ever sent — and the plan comes from our own row, not the body.
    expect(stripe.subscriptions.update).toHaveBeenCalledWith('sub_live', {
      items: [{ id: 'si_1', price: 'price_family_yearly' }],
      proration_behavior: 'create_prorations',
    });
    delete process.env.STRIPE_PRICE_FAMILY_ACCESS_YEARLY;
  });

  it('refuses when the account has no subscription at all', async () => {
    const user = await account('no-sub-interval@test.local');
    const res = await request(app)
      .post('/api/billing/interval')
      .set('Cookie', user.cookie)
      .send({ interval: 'yearly' });
    expect(res.status).toBe(400);
  });
});

describe('changing plan', () => {
  const withItem = () =>
    liveSubscription({ items: { data: [{ id: 'si_1', price: { unit_amount: 1599, currency: 'gbp' } }] } });

  it('swaps the price on the subscription they already have, prorated', async () => {
    process.env.STRIPE_PRICE_FULL_ACCESS_MONTHLY = 'price_full_monthly';
    const user = await paidAccount('upgrader@test.local');
    stripe = stubStripe(withItem());

    const res = await request(app)
      .post('/api/billing/plan')
      .set('Cookie', user.cookie)
      .send({ plan: 'full-access', billing: 'monthly' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ plan: 'full-access', billing: 'monthly' });
    // Not a second Checkout: that would create a second subscription and bill them twice.
    expect(stripe.subscriptions.update).toHaveBeenCalledWith('sub_live', {
      items: [{ id: 'si_1', price: 'price_full_monthly' }],
      proration_behavior: 'create_prorations',
    });
    // The webhook copies *our* plan onto the User, so this row write is what grants the new plan.
    const stored = await Subscription.findOne({ userId: user.id }).lean();
    expect(stored?.plan).toBe('full-access');
    delete process.env.STRIPE_PRICE_FULL_ACCESS_MONTHLY;
  });

  it('tells the client to start a fresh checkout when Stripe has no such subscription', async () => {
    process.env.STRIPE_PRICE_FULL_ACCESS_MONTHLY = 'price_full_monthly';
    const user = await paidAccount('detached-swap@test.local');
    stripe = stubStripe();
    stripe.subscriptions.retrieve.mockRejectedValue(missing("No such subscription: 'sub_live'"));

    const res = await request(app)
      .post('/api/billing/plan')
      .set('Cookie', user.cookie)
      .send({ plan: 'full-access', billing: 'monthly' });

    expect(res.status).toBe(409);
    expect(res.body.code).toBe('NEEDS_CHECKOUT');
    expect(stripe.subscriptions.update).not.toHaveBeenCalled();
    delete process.env.STRIPE_PRICE_FULL_ACCESS_MONTHLY;
  });

  it('insists One Subject names a subject, and keeps it on the row', async () => {
    process.env.STRIPE_PRICE_ONE_SUBJECT_MONTHLY = 'price_one_subject_monthly';
    const user = await paidAccount('downgrader@test.local');
    stripe = stubStripe(withItem());

    const refused = await request(app)
      .post('/api/billing/plan')
      .set('Cookie', user.cookie)
      .send({ plan: 'one-subject', billing: 'monthly' });
    expect(refused.status).toBe(400);

    const ok = await request(app)
      .post('/api/billing/plan')
      .set('Cookie', user.cookie)
      .send({ plan: 'one-subject', billing: 'monthly', subject: 'science' });
    expect(ok.status).toBe(200);

    const stored = await Subscription.findOne({ userId: user.id }).lean();
    expect(stored?.subject).toBe('science');
    delete process.env.STRIPE_PRICE_ONE_SUBJECT_MONTHLY;
  });

  it('refuses a plan that is not sold as a subscription', async () => {
    const user = await paidAccount('licence-swap@test.local');

    const res = await request(app)
      .post('/api/billing/plan')
      .set('Cookie', user.cookie)
      .send({ plan: 'school-pro-teacher', billing: 'monthly' });

    expect(res.status).toBe(400);
    expect(stripe?.subscriptions.update).not.toHaveBeenCalled();
  });

  it('will not take a price id from the caller', async () => {
    process.env.STRIPE_PRICE_FULL_ACCESS_MONTHLY = 'price_full_monthly';
    const user = await paidAccount('plan-injection@test.local');
    stripe = stubStripe(withItem());

    await request(app)
      .post('/api/billing/plan')
      .set('Cookie', user.cookie)
      .send({ plan: 'full-access', billing: 'monthly', price: 'price_one_penny' });

    expect(stripe.subscriptions.update).toHaveBeenCalledWith('sub_live', {
      items: [{ id: 'si_1', price: 'price_full_monthly' }],
      proration_behavior: 'create_prorations',
    });
    delete process.env.STRIPE_PRICE_FULL_ACCESS_MONTHLY;
  });

  it('says so when they are already on that plan', async () => {
    const user = await paidAccount('already@test.local');
    const res = await request(app)
      .post('/api/billing/plan')
      .set('Cookie', user.cookie)
      .send({ plan: 'family-access', billing: 'monthly' });
    expect(res.status).toBe(400);
  });

  it('refuses an account with no subscription to move', async () => {
    const user = await account('no-sub-plan@test.local');
    const res = await request(app)
      .post('/api/billing/plan')
      .set('Cookie', user.cookie)
      .send({ plan: 'full-access', billing: 'monthly' });
    expect(res.status).toBe(400);
  });
});

describe('billing invoices', () => {
  it('lists the caller’s own invoices with their Stripe links', async () => {
    const user = await paidAccount('invoiced@test.local');
    stripe = stubStripe();
    stripe.invoices.list.mockResolvedValue({
      data: [
        {
          id: 'in_1',
          number: 'RL-0001',
          created: Math.floor(Date.now() / 1000),
          status_transitions: { paid_at: Math.floor(Date.now() / 1000) },
          lines: { data: [{ description: 'Family Access' }] },
          amount_paid: 1599,
          currency: 'gbp',
          status: 'paid',
          paid: true,
          hosted_invoice_url: 'https://invoice.stripe.com/i/one',
          invoice_pdf: 'https://invoice.stripe.com/i/one/pdf',
        },
      ],
    });

    const res = await request(app).get('/api/billing/invoices').set('Cookie', user.cookie);

    expect(res.status).toBe(200);
    expect(res.body.invoices).toHaveLength(1);
    expect(res.body.invoices[0]).toMatchObject({
      number: 'RL-0001',
      description: 'Family Access',
      amount: 1599,
      paid: true,
      pdfUrl: 'https://invoice.stripe.com/i/one/pdf',
    });
    // The customer id is ours, from their user row — never anything the caller could send.
    expect(stripe.invoices.list).toHaveBeenCalledWith(expect.objectContaining({ customer: 'cus_live' }));
  });

  it('answers an empty list rather than failing when Stripe is unhappy', async () => {
    const user = await paidAccount('invoice-fail@test.local');
    stripe = stubStripe();
    stripe.invoices.list.mockRejectedValue(new Error('nope'));

    const res = await request(app).get('/api/billing/invoices').set('Cookie', user.cookie);

    expect(res.status).toBe(200);
    expect(res.body.invoices).toEqual([]);
  });

  it('has no invoices to show an account with no Stripe customer', async () => {
    const user = await account('never-paid@test.local');
    const res = await request(app).get('/api/billing/invoices').set('Cookie', user.cookie);
    expect(res.body.invoices).toEqual([]);
  });
});

describe('renewal and cancellation', () => {
  it('turns auto-renew off by cancelling at the period end, never immediately', async () => {
    const user = await paidAccount('renew-off@test.local');

    const res = await request(app)
      .post('/api/billing/auto-renew')
      .set('Cookie', user.cookie)
      .send({ enabled: false });

    expect(res.status).toBe(200);
    expect(res.body.autoRenew).toBe(false);
    // They paid for this period and they keep it: the subscription is not deleted.
    expect(stripe?.subscriptions.update).toHaveBeenCalledWith('sub_live', {
      cancel_at_period_end: true,
    });
    const stored = await Subscription.findOne({ userId: user.id }).lean();
    expect(stored?.cancelAtPeriodEnd).toBe(true);
  });

  it('turns it back on again, which is how a cancellation is undone', async () => {
    const user = await paidAccount('renew-on@test.local');
    await Subscription.updateOne({ userId: user.id }, { $set: { cancelAtPeriodEnd: true } });

    const res = await request(app)
      .post('/api/billing/auto-renew')
      .set('Cookie', user.cookie)
      .send({ enabled: true });

    expect(res.body.autoRenew).toBe(true);
    expect(stripe?.subscriptions.update).toHaveBeenCalledWith('sub_live', {
      cancel_at_period_end: false,
    });
    const stored = await Subscription.findOne({ userId: user.id }).lean();
    expect(stored?.cancelAtPeriodEnd).toBe(false);
  });

  it('cancels at the period end', async () => {
    const user = await paidAccount('cancel@test.local');

    const res = await request(app).post('/api/billing/cancel').set('Cookie', user.cookie);

    expect(res.status).toBe(200);
    expect(res.body.cancelled).toBe(true);
    expect(stripe?.subscriptions.update).toHaveBeenCalledWith('sub_live', {
      cancel_at_period_end: true,
    });
  });

  it('applies the configured coupon when the offer is accepted, and stops the cancellation', async () => {
    process.env.STRIPE_RETENTION_COUPON = 'coupon_stay';
    const user = await paidAccount('stayed@test.local');
    await Subscription.updateOne({ userId: user.id }, { $set: { cancelAtPeriodEnd: true } });

    const res = await request(app).post('/api/billing/offer/accept').set('Cookie', user.cookie);

    expect(res.status).toBe(200);
    expect(res.body.applied).toBe(true);
    // The coupon is configuration. A discount the browser could name is one it could invent.
    expect(stripe?.subscriptions.update).toHaveBeenCalledWith('sub_live', {
      discounts: [{ coupon: 'coupon_stay' }],
      cancel_at_period_end: false,
    });
    const stored = await Subscription.findOne({ userId: user.id }).lean();
    expect(stored?.cancelAtPeriodEnd).toBe(false);
  });

  it('has no offer to accept when none is configured', async () => {
    const user = await paidAccount('no-offer@test.local');
    const res = await request(app).post('/api/billing/offer/accept').set('Cookie', user.cookie);
    expect(res.status).toBe(404);
    expect(stripe?.subscriptions.update).not.toHaveBeenCalled();
  });

  it('refuses to change anything on an account with no subscription', async () => {
    const user = await account('nothing-to-cancel@test.local');

    const res = await request(app)
      .post('/api/billing/auto-renew')
      .set('Cookie', user.cookie)
      .send({ enabled: false });

    expect(res.status).toBe(400);
    expect(stripe?.subscriptions.update).not.toHaveBeenCalled();
  });

  it('never acts on another account’s subscription', async () => {
    const owner = await paidAccount('owner@test.local');
    const stranger = await account('stranger@test.local');

    const res = await request(app)
      .post('/api/billing/cancel')
      .set('Cookie', stranger.cookie)
      .send({ subscriptionId: 'sub_live' });

    // The id is looked up from the caller's own row, so a body field changes nothing.
    expect(res.status).toBe(400);
    expect(stripe?.subscriptions.update).not.toHaveBeenCalled();
    const untouched = await Subscription.findOne({ userId: owner.id }).lean();
    expect(untouched?.cancelAtPeriodEnd).toBeFalsy();
  });
});

describe('pure helpers', () => {
  it('names a plan the way the pricing page does', () => {
    expect(planLabel('family-access')).toBe('Family Access');
    expect(planLabel('insider')).toBe('Insider');
    expect(planLabel(null)).toBe('No plan');
    // An unknown plan is title-cased rather than shown as a slug.
    expect(planLabel('something-new')).toBe('Something New');
  });

  it('rounds a percentage discount to whole pence and never below zero', () => {
    expect(applyDiscount({ amount: 999, currency: 'gbp' }, null).amount).toBe(999);
    expect(
      applyDiscount({ amount: 999, currency: 'gbp' }, {
        percentOff: 50,
        amountOff: null,
        name: 'x',
        validUntil: null,
      }).amount,
    ).toBe(500);
    expect(
      applyDiscount({ amount: 500, currency: 'gbp' }, {
        percentOff: null,
        amountOff: 900,
        name: 'x',
        validUntil: null,
      }).amount,
    ).toBe(0);
  });

  it('treats a blank retention coupon as no coupon', () => {
    expect(retentionCoupon({ STRIPE_RETENTION_COUPON: '  ' } as NodeJS.ProcessEnv)).toBeNull();
    expect(retentionCoupon({} as NodeJS.ProcessEnv)).toBeNull();
    expect(retentionCoupon({ STRIPE_RETENTION_COUPON: ' c_1 ' } as NodeJS.ProcessEnv)).toBe('c_1');
  });
});

describe('GET /api/billing/trial (#1305)', () => {
  it('tells anyone, signed in or not, how long the free trial is', async () => {
    const before = process.env.TRIAL_DAYS_DEFAULT;
    delete process.env.TRIAL_DAYS_DEFAULT;
    try {
      const res = await request(app).get('/api/billing/trial');
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ days: 30 });
      process.env.TRIAL_DAYS_DEFAULT = '14';
      expect((await request(app).get('/api/billing/trial')).body).toEqual({ days: 14 });
    } finally {
      if (before === undefined) delete process.env.TRIAL_DAYS_DEFAULT;
      else process.env.TRIAL_DAYS_DEFAULT = before;
    }
  });
});
