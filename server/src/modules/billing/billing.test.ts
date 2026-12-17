import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../app.js';
import { createMemoryCache } from '../../core/cache/index.js';
import { loadConfig } from '../../core/config/index.js';
import {
  billingFor,
  checkoutModeFor,
  clientUrl,
  ensureCustomer,
  currentPeriod,
  invoiceSubscriptionId,
  isOneTimePlan,
  priceIdFor,
  stripeFailure,
  webhookPolicy,
} from '../../legacy/utils/stripeClient.js';
import { claimEvent, releaseEvent, StripeEvent } from './events.js';

/** 2026-06-01T00:00:00Z and 2026-07-01T00:00:00Z as Stripe sends them: whole seconds. */
const JUNE = 1_780_272_000;
const JULY = 1_782_864_000;

/**
 * Run `run()` with these variables set, then put the environment back.
 *
 * It has to await the result: supertest does not send the request until its Test is awaited, so
 * a synchronous `finally` would restore the environment before the request ever reached the
 * route, and the test would quietly assert against the wrong settings.
 */
async function withEnv<T>(
  overrides: Record<string, string | undefined>,
  run: () => Promise<T> | T,
): Promise<T> {
  const previous = new Map(Object.keys(overrides).map((key) => [key, process.env[key]]));
  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  try {
    return await run();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

beforeEach(async () => {
  await StripeEvent.deleteMany({});
});

describe('currentPeriod', () => {
  it('reads the period off the subscription items, where Stripe now keeps it', () => {
    const period = currentPeriod({
      items: { data: [{ current_period_start: JUNE, current_period_end: JULY }] },
    });
    expect(period.start?.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    expect(period.end?.toISOString()).toBe('2026-07-01T00:00:00.000Z');
  });

  it('still reads the older shape, where it sat on the subscription', () => {
    const period = currentPeriod({ current_period_start: JUNE, current_period_end: JULY });
    expect(period.start?.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    expect(period.end?.toISOString()).toBe('2026-07-01T00:00:00.000Z');
  });

  it('spans every item, so access lasts as long as anything on the subscription is paid for', () => {
    const period = currentPeriod({
      items: {
        data: [
          { current_period_start: JULY, current_period_end: JULY + 86_400 },
          { current_period_start: JUNE, current_period_end: JULY },
        ],
      },
    });
    expect(period.start?.toISOString()).toBe('2026-06-01T00:00:00.000Z');
    expect(period.end?.toISOString()).toBe('2026-07-02T00:00:00.000Z');
  });

  it('answers null rather than 1970 when Stripe sent nothing usable', () => {
    // The regression this guards: `new Date(undefined * 1000)` is Invalid Date and
    // `new Date(null * 1000)` is 1970 — one throws on save, the other silently revokes a
    // subscription the customer has paid for.
    for (const subscription of [{}, { items: { data: [] } }, { items: { data: [{}] } }, null]) {
      const period = currentPeriod(subscription);
      expect(period.start).toBeNull();
      expect(period.end).toBeNull();
    }
  });
});

describe('invoiceSubscriptionId', () => {
  it('reads the current nesting under parent.subscription_details', () => {
    expect(
      invoiceSubscriptionId({ parent: { subscription_details: { subscription: 'sub_123' } } }),
    ).toBe('sub_123');
  });

  it('still reads the older top-level field', () => {
    expect(invoiceSubscriptionId({ subscription: 'sub_456' })).toBe('sub_456');
  });

  it('accepts an expanded subscription object', () => {
    expect(
      invoiceSubscriptionId({ parent: { subscription_details: { subscription: { id: 'sub_789' } } } }),
    ).toBe('sub_789');
  });

  it('answers null for a one-off invoice', () => {
    expect(invoiceSubscriptionId({ parent: null })).toBeNull();
    expect(invoiceSubscriptionId({})).toBeNull();
  });
});

describe('webhookPolicy', () => {
  it('verifies whenever a signing secret is configured', () => {
    expect(webhookPolicy({ secret: 'whsec_x', env: 'production' })).toBe('verify');
    expect(webhookPolicy({ secret: 'whsec_x', env: 'development' })).toBe('verify');
  });

  it('allows an unsigned event only on a developer machine', () => {
    expect(webhookPolicy({ secret: undefined, env: 'development' })).toBe('unsigned-dev');
    expect(webhookPolicy({ secret: undefined, env: 'test' })).toBe('unsigned-dev');
  });

  it('refuses an unsigned event anywhere else', () => {
    // Trusting an unsigned payment event means anyone who can reach the endpoint can grant
    // themselves a paid plan.
    expect(webhookPolicy({ secret: undefined, env: 'production' })).toBe('refuse');
    expect(webhookPolicy({ secret: '', env: 'staging' })).toBe('refuse');
    expect(webhookPolicy()).toBe('refuse');
  });
});

describe('clientUrl', () => {
  it('joins cleanly whether or not CLIENT_URI ends in a slash', async () => {
    // The VPS has a trailing slash, which produced
    // `https://…co.uk//subscription/success` at the end of paying.
    for (const origin of ['https://x.test', 'https://x.test/', 'https://x.test///']) {
      await withEnv({ CLIENT_URI: origin }, () => {
        expect(clientUrl('subscription/success')).toBe('https://x.test/subscription/success');
        expect(clientUrl('/subscription/success')).toBe('https://x.test/subscription/success');
      });
    }
  });

  it('keeps the query string, and gives the bare origin for no path', async () => {
    await withEnv({ CLIENT_URI: 'https://x.test/' }, () => {
      expect(clientUrl('pricing?cancelled=true')).toBe('https://x.test/pricing?cancelled=true');
      expect(clientUrl()).toBe('https://x.test');
    });
  });

  it('falls back to the dev origin when CLIENT_URI is unset', async () => {
    await withEnv({ CLIENT_URI: undefined }, () => {
      expect(clientUrl('profile')).toBe('http://localhost:5173/profile');
    });
  });
});

describe('priceIdFor', () => {
  it('reads the configured price for a plan and interval', async () => {
    await withEnv({ STRIPE_PRICE_FULL_ACCESS_MONTHLY: 'price_abc' }, () => {
      const price = priceIdFor('full-access', 'monthly');
      expect(price.id).toBe('price_abc');
      expect(price.name).toBe('STRIPE_PRICE_FULL_ACCESS_MONTHLY');
    });
  });

  it('answers null when the variable is unset or blank, and names what is missing', async () => {
    // No placeholder fallback: a made-up price id reaches Stripe and comes back as a generic
    // failure, which is how a missing variable becomes an afternoon of debugging.
    await withEnv({ STRIPE_PRICE_ONE_SUBJECT_YEARLY: undefined }, () => {
      const price = priceIdFor('one-subject', 'yearly');
      expect(price.id).toBeNull();
      expect(price.name).toBe('STRIPE_PRICE_ONE_SUBJECT_YEARLY');
    });
    await withEnv({ STRIPE_PRICE_ONE_SUBJECT_YEARLY: '   ' }, () => {
      expect(priceIdFor('one-subject', 'yearly').id).toBeNull();
    });
  });

  it('answers nulls for a plan or interval we do not sell', () => {
    expect(priceIdFor('platinum', 'monthly')).toEqual({ id: null, name: null });
    expect(priceIdFor('full-access', 'weekly')).toEqual({ id: null, name: null });
  });
});

describe('one-time licences', () => {
  it('knows which plans are bought once', () => {
    expect(isOneTimePlan('teacher-individual')).toBe(true);
    expect(isOneTimePlan('school-pro-teacher')).toBe(true);
    for (const plan of ['one-subject', 'full-access', 'family-access', undefined]) {
      expect(isOneTimePlan(plan)).toBe(false);
    }
  });

  it('ignores the interval the page had toggled, because a licence has none', () => {
    expect(billingFor('teacher-individual', 'yearly')).toBe('one-time');
    expect(billingFor('school-pro-teacher', 'monthly')).toBe('one-time');
    // Subscriptions keep whatever was asked for.
    expect(billingFor('full-access', 'yearly')).toBe('yearly');
    expect(billingFor('one-subject', 'monthly')).toBe('monthly');
  });

  it('holds a monthly-only plan to monthly however the page asked (#696)', () => {
    // The insider plan has no yearly price. Honouring a stale page's `yearly` would look up a
    // price that does not exist and answer 503 to somebody who clicked a £1 button.
    expect(billingFor('insider', 'yearly')).toBe('monthly');
    expect(billingFor('insider', 'monthly')).toBe('monthly');
    // And because `priceIdFor` resolves the interval through `billingFor`, a request for yearly
    // lands on the monthly price rather than on nothing.
    expect(priceIdFor('insider', 'yearly').name).toBe('STRIPE_PRICE_INSIDER_MONTHLY');
    expect(priceIdFor('insider', 'monthly').name).toBe('STRIPE_PRICE_INSIDER_MONTHLY');
  });

  it('buys a licence as a payment and a plan as a subscription', () => {
    // Stripe refuses `subscription_data` in payment mode, and a payment-mode session carries no
    // subscription object — which is why the webhook needs its own branch for these.
    expect(checkoutModeFor('teacher-individual')).toBe('payment');
    expect(checkoutModeFor('school-pro-teacher')).toBe('payment');
    expect(checkoutModeFor('full-access')).toBe('subscription');
    expect(checkoutModeFor('one-subject')).toBe('subscription');
  });

  it('finds a licence price without an interval, and whatever interval is asked for', async () => {
    await withEnv({ STRIPE_PRICE_TEACHER_INDIVIDUAL: 'price_teach' }, () => {
      // Both of these resolve, because the interval is not part of a licence's identity.
      expect(priceIdFor('teacher-individual', 'one-time').id).toBe('price_teach');
      expect(priceIdFor('teacher-individual', 'monthly').id).toBe('price_teach');
      expect(priceIdFor('teacher-individual', 'yearly').id).toBe('price_teach');
    });
  });
});

describe('stripeFailure', () => {
  it('passes a card decline through, because Stripe writes it for cardholders', () => {
    const failure = stripeFailure({
      type: 'StripeCardError',
      message: 'Your card was declined.',
      decline_code: 'insufficient_funds',
    });
    expect(failure.status).toBe(402);
    expect(failure.message).toBe('Your card was declined.');
    expect(failure.code).toBe('insufficient_funds');
  });

  it('keeps our own misconfiguration out of the customer’s face', () => {
    for (const type of ['StripeInvalidRequestError', 'StripeAuthenticationError', 'StripePermissionError']) {
      const failure = stripeFailure({ type, message: 'No such price: price_bogus' });
      expect(failure.status).toBe(503);
      // The detail belongs in the log, not in the answer.
      expect(failure.message).not.toContain('price_bogus');
    }
  });

  it('invites a retry when the problem is the connection', () => {
    for (const type of ['StripeConnectionError', 'StripeAPIError', 'StripeRateLimitError']) {
      const failure = stripeFailure({ type, message: 'network' });
      expect(failure.status).toBe(502);
      expect(failure.message).toMatch(/try again/i);
    }
  });

  it('falls back to a 500 for anything it does not recognise', () => {
    expect(stripeFailure(new Error('boom')).status).toBe(500);
    expect(stripeFailure(undefined).status).toBe(500);
  });
});

describe('event claims', () => {
  it('lets the first delivery through and stops the second', async () => {
    expect(await claimEvent('evt_1', 'invoice.paid')).toBe(true);
    expect(await claimEvent('evt_1', 'invoice.paid')).toBe(false);
    expect(await StripeEvent.countDocuments({ eventId: 'evt_1' })).toBe(1);
  });

  it('releases the claim so a failed handler can be retried', async () => {
    expect(await claimEvent('evt_2', 'invoice.paid')).toBe(true);
    await releaseEvent('evt_2');
    expect(await claimEvent('evt_2', 'invoice.paid')).toBe(true);
  });
});

describe('POST /api/stripe/webhook', () => {
  const app = createApp({
    config: loadConfig({ ...process.env }),
    modules: [],
    engine: null,
    cache: createMemoryCache(),
  });

  const forged = {
    id: 'evt_forged',
    type: 'checkout.session.completed',
    data: { object: { metadata: { userId: '507f1f77bcf86cd799439011', plan: 'full-access' } } },
  };

  it('refuses an unsigned event when there is no signing secret outside development', async () => {
    const res = await withEnv(
      {
        NODE_ENV: 'production',
        STRIPE_SECRET_KEY: 'sk_test_not_a_real_key',
        STRIPE_WEBHOOK_SECRET: undefined,
      },
      () =>
        request(app)
          .post('/api/stripe/webhook')
          .set('Content-Type', 'application/json')
          .send(JSON.stringify(forged)),
    );
    expect(res.status).toBe(503);
    // No claim row means no handler ran, so nothing was granted.
    expect(await StripeEvent.countDocuments({ eventId: 'evt_forged' })).toBe(0);
  });

  it('answers an event type it does not handle without claiming it', async () => {
    // Both variables are pinned, not inherited: vitest loads the repository-root `.env`, so a
    // developer who has configured real Stripe keys would otherwise send this test down the
    // signature-verification path and get a 400 instead of the dev path under test.
    const res = await withEnv(
      { STRIPE_SECRET_KEY: 'sk_test_not_a_real_key', STRIPE_WEBHOOK_SECRET: undefined },
      () =>
        request(app)
          .post('/api/stripe/webhook')
          .set('Content-Type', 'application/json')
          .send(JSON.stringify({ id: 'evt_other', type: 'customer.created', data: { object: {} } })),
    );
    expect(res.status).toBe(200);
    expect(await StripeEvent.countDocuments({ eventId: 'evt_other' })).toBe(0);
  });

  it('says billing is not configured when there is no Stripe key at all', async () => {
    const res = await withEnv({ STRIPE_SECRET_KEY: undefined }, () =>
      request(app)
        .post('/api/stripe/webhook')
        .set('Content-Type', 'application/json')
        .send(JSON.stringify(forged)),
    );
    expect(res.status).toBe(503);
  });
});

/**
 * A Stripe customer belongs to one mode, so a `stripeCustomerId` written under a test key is
 * meaningless to a live one. Trusting it fails the session create — and keeps failing, because
 * nothing ever replaces it (#730). These cover the replacement and, just as importantly, the
 * cases where replacing would be wrong.
 */
describe('the Stripe customer behind a checkout', () => {
  const user = { _id: 'u1', email: 'parent@example.test', name: 'A Parent' };
  const missing = Object.assign(new Error('No such customer'), { code: 'resource_missing' });

  /** A stub Stripe that records what it was asked. */
  function fakeStripe({ retrieve }: { retrieve: () => unknown }) {
    const calls = { retrieved: [] as string[], created: 0 };
    return {
      calls,
      customers: {
        retrieve: async (id: string) => {
          calls.retrieved.push(id);
          return retrieve();
        },
        create: async () => {
          calls.created += 1;
          return { id: `cus_new${calls.created}` };
        },
      },
    };
  }

  it('keeps a customer that still exists, and writes nothing', async () => {
    const stripe = fakeStripe({ retrieve: () => ({ id: 'cus_live', deleted: false }) });
    const persisted: string[] = [];

    const result = await ensureCustomer(stripe, { ...user, stripeCustomerId: 'cus_live' }, async (id) => {
      persisted.push(id);
    });

    expect(result).toEqual({ id: 'cus_live', replaced: false });
    // No duplicate customer for somebody who already has a good one.
    expect(stripe.calls.created).toBe(0);
    expect(persisted).toEqual([]);
  });

  it('replaces an id that does not exist in this mode, and persists the new one', async () => {
    const stripe = fakeStripe({
      retrieve: () => {
        throw missing;
      },
    });
    const persisted: string[] = [];

    const result = await ensureCustomer(stripe, { ...user, stripeCustomerId: 'cus_fromTestMode' }, async (id) => {
      persisted.push(id);
    });

    expect(result).toEqual({ id: 'cus_new1', replaced: true });
    expect(persisted).toEqual(['cus_new1']);
  });

  it('replaces a deleted customer, which Stripe returns as an object rather than an error', async () => {
    const stripe = fakeStripe({ retrieve: () => ({ id: 'cus_gone', deleted: true }) });
    const result = await ensureCustomer(stripe, { ...user, stripeCustomerId: 'cus_gone' }, async () => {});
    expect(result).toEqual({ id: 'cus_new1', replaced: true });
  });

  it('creates one for a user who has never had a customer', async () => {
    const stripe = fakeStripe({ retrieve: () => ({ deleted: false }) });
    const result = await ensureCustomer(stripe, user, async () => {});

    expect(result).toEqual({ id: 'cus_new1', replaced: false });
    // Nothing to look up, so nothing was looked up.
    expect(stripe.calls.retrieved).toEqual([]);
  });

  it('does not turn a real Stripe failure into a second customer', async () => {
    // A rate limit or a bad key must surface. Swallowing it here would quietly create a new
    // customer on every attempt and leave the user's real one orphaned.
    const rateLimited = Object.assign(new Error('Too many requests'), { code: 'rate_limit' });
    const stripe = fakeStripe({
      retrieve: () => {
        throw rateLimited;
      },
    });

    await expect(
      ensureCustomer(stripe, { ...user, stripeCustomerId: 'cus_live' }, async () => {}),
    ).rejects.toThrow('Too many requests');
    expect(stripe.calls.created).toBe(0);
  });

  it('treats a blank stored id as no id at all', async () => {
    const stripe = fakeStripe({ retrieve: () => ({ deleted: false }) });
    const result = await ensureCustomer(stripe, { ...user, stripeCustomerId: '   ' }, async () => {});
    expect(result.id).toBe('cus_new1');
    expect(stripe.calls.retrieved).toEqual([]);
  });
});
