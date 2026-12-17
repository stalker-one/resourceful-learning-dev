/** @vitest-environment jsdom */
/**
 * Subscription & Billing (#780).
 *
 * The cases worth protecting are the ones a customer would notice and complain about: a price
 * that is not what they will be charged, a cancel button on a membership that is not theirs, a
 * retention offer shown to somebody who never asked to leave, and "No thank you" not cancelling.
 */

import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';
import { SessionProvider } from '../../../core/session';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { ToastProvider } from '../../../ui';
import { BillingHistory } from '../components/BillingHistory';
import BillingPage from '../pages/BillingPage';
import {
  discountHeadline,
  formatMoney,
  nextDateLabel,
  showsListPrice,
  statusChip,
} from '../presentation';
import type { BillingOverview } from '../types';

const DAY = 24 * 60 * 60 * 1000;
const periodEnd = new Date(Date.now() + 18 * DAY).toISOString();

const baseOverview: BillingOverview = {
  source: 'stripe',
  hasPlan: true,
  plan: 'family-access',
  planLabel: 'Family Access',
  subject: null,
  status: 'active',
  interval: 'monthly',
  autoRenew: true,
  manageable: true,
  startedAt: new Date(Date.now() - 60 * DAY).toISOString(),
  currentPeriodEnd: periodEnd,
  endsAt: periodEnd,
  cancelAtPeriodEnd: false,
  listPrice: { amount: 1599, currency: 'gbp' },
  nextPayment: { amount: 1599, currency: 'gbp' },
  discount: null,
  card: { brand: 'visa', last4: '4242', expMonth: 4, expYear: 2030 },
  offerAvailable: true,
  offerPercentOff: 50,
  altInterval: 'yearly',
  altPrice: { amount: 15999, currency: 'gbp' },
  altSavingPct: 17,
  stale: false,
  notice: '',
};

let calls: Array<{ path: string; body: unknown }> = [];

function signInAs(role: string) {
  server.use(
    http.get(api('/api/auth/me'), () =>
      HttpResponse.json({ loggedIn: true, user: { id: 'usr_1', name: 'Sara', role, email: 's@test.local' } }),
    ),
  );
}

function billing(over: Partial<BillingOverview> = {}, invoices: unknown[] = []) {
  const view = { ...baseOverview, ...over };
  server.use(
    http.get(api('/api/billing/overview'), () => HttpResponse.json(view)),
    http.get(api('/api/billing/invoices'), () => HttpResponse.json({ invoices })),
    http.post(api('/api/billing/auto-renew'), async ({ request }) => {
      calls.push({ path: 'auto-renew', body: await request.json() });
      return HttpResponse.json({ autoRenew: true });
    }),
    http.post(api('/api/billing/cancel'), () => {
      calls.push({ path: 'cancel', body: null });
      return HttpResponse.json({ cancelled: true });
    }),
    http.post(api('/api/billing/offer/accept'), () => {
      calls.push({ path: 'offer', body: null });
      return HttpResponse.json({ applied: true });
    }),
  );
}

function renderPage() {
  return render(
    <SessionProvider>
      <ToastProvider>
        <MemoryRouter initialEntries={['/billing']}>
          <Routes>
            <Route path="/billing" element={<BillingPage />} />
            <Route path="/pricing" element={<p>Pricing page</p>} />
            <Route path="/parent/subscription" element={<p>Parent plan picker</p>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </SessionProvider>,
  );
}

beforeEach(() => {
  calls = [];
  localStorage.clear();
  signInAs('parent');
});

describe('the billing page', () => {
  it('shows the plan, the dates and what they will actually pay', async () => {
    billing();
    renderPage();

    expect(await screen.findByRole('heading', { name: /Family Access/ })).toBeInTheDocument();
    const plan = screen.getByRole('region', { name: 'Your plan' });
    expect(within(plan).getByText('Active')).toBeInTheDocument();
    expect(within(plan).getByText('Next payment')).toBeInTheDocument();
    expect(within(plan).getAllByText('£15.99/month').length).toBeGreaterThan(0);
    // No card panel: entering or storing card details is Stripe's job, not this page's.
    expect(screen.queryByRole('region', { name: 'Payment method' })).not.toBeInTheDocument();
  });

  it('shows the discounted price, with the regular one struck through', async () => {
    billing({
      nextPayment: { amount: 0, currency: 'gbp' },
      discount: { percentOff: 100, amountOff: null, name: '100% off', validUntil: null },
    });
    renderPage();

    expect(await screen.findByText(/Your 100% discount is active/)).toBeInTheDocument();
    const discount = screen.getByRole('region', { name: 'Your membership discount' });
    expect(within(discount).getByText('100%')).toBeInTheDocument();
    // A coupon that never ends says so, rather than leaving a blank to interpret.
    expect(within(discount).getByText('No expiry')).toBeInTheDocument();
    expect(within(discount).getByText('£0.00/month')).toBeInTheDocument();
  });

  it('tells a member whose plan is ending when it ends, and offers to undo it', async () => {
    billing({ cancelAtPeriodEnd: true, autoRenew: false });
    renderPage();

    expect(await screen.findByText('Ending soon')).toBeInTheDocument();
    expect(screen.getByText(/Your membership ends on/)).toBeInTheDocument();
    // Cancelling is undoable right up to the last day, so the way back is on the page.
    expect(screen.getByRole('button', { name: 'Renew now' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancel membership/ })).not.toBeInTheDocument();
  });

  it('lists invoices with a link to the real document', async () => {
    billing({}, [
      {
        id: 'in_1',
        number: 'RL-0001',
        date: new Date().toISOString(),
        description: 'Family Access',
        amount: 1599,
        currency: 'gbp',
        status: 'paid',
        paid: true,
        hostedUrl: 'https://invoice.stripe.com/i/one',
        pdfUrl: 'https://invoice.stripe.com/i/one/pdf',
      },
    ]);
    renderPage();

    const history = await screen.findByRole('region', { name: 'Billing history' });
    expect(within(history).getByText(/Family Access · RL-0001/)).toBeInTheDocument();
    expect(within(history).getByText('£15.99')).toBeInTheDocument();
    expect(within(history).getByRole('link', { name: /PDF/ })).toHaveAttribute(
      'href',
      'https://invoice.stripe.com/i/one/pdf',
    );
  });
});

describe('while it loads', () => {
  it('holds the page’s shape instead of a line of text in an empty screen', async () => {
    server.use(
      http.get(api('/api/billing/overview'), async () => {
        await delay(60);
        return HttpResponse.json(baseOverview);
      }),
      http.get(api('/api/billing/invoices'), () => HttpResponse.json({ invoices: [] })),
    );
    renderPage();

    expect(await screen.findByRole('status', { name: /Loading your billing details/i })).toBeInTheDocument();
    // …and it is replaced by the real thing rather than sitting there.
    expect(await screen.findByRole('heading', { name: /Family Access/ })).toBeInTheDocument();
    expect(screen.queryByRole('status', { name: /Loading your billing details/i })).not.toBeInTheDocument();
  });

  it('shows placeholder rows while only the invoices are still coming', () => {
    // Rendered directly rather than raced against a delayed request: a timing-dependent
    // assertion about a loading state is a flake waiting to happen in a full suite run.
    render(<BillingHistory invoices={[]} loading emptyNote="nothing yet" />);

    expect(screen.getByRole('status', { name: /Loading your invoices/i })).toBeInTheDocument();
    expect(screen.queryByText('nothing yet')).not.toBeInTheDocument();
  });
});

describe('turning renewal off and on', () => {
  it('sends the toggle straight through', async () => {
    billing();
    renderPage();
    const user = userEvent.setup();

    await screen.findByRole('switch', { name: /Automatic renewal/ });
    await user.click(screen.getByRole('switch', { name: /Automatic renewal/ }));

    await waitFor(() => expect(calls).toEqual([{ path: 'auto-renew', body: { enabled: false } }]));
  });
});

describe('cancelling', () => {
  it('asks to confirm before anything happens', async () => {
    billing();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Cancel membership/ }));

    expect(await screen.findByRole('dialog', { name: 'Are you sure?' })).toBeInTheDocument();
    // Opening the dialog is not cancelling.
    expect(calls).toEqual([]);
  });

  it('offers the discount only after they confirm, and keeps them when they take it', async () => {
    billing();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Cancel membership/ }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }));

    const offer = await screen.findByRole('dialog', { name: /stay for less/i });
    expect(within(offer).getByText('50%')).toBeInTheDocument();
    // Still nothing cancelled: the offer comes first.
    expect(calls).toEqual([]);

    await user.click(within(offer).getByRole('button', { name: 'Apply my discount' }));
    await waitFor(() => expect(calls.map((call) => call.path)).toEqual(['offer']));
  });

  it('cancels when they say no thank you, and never loops back to another offer', async () => {
    billing();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Cancel membership/ }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }));
    const offer = await screen.findByRole('dialog', { name: /stay for less/i });
    await user.click(within(offer).getByRole('button', { name: /No thank you/ }));

    await waitFor(() => expect(calls.map((call) => call.path)).toEqual(['cancel']));
  });

  it('cancels straight away when there is no offer configured', async () => {
    billing({ offerAvailable: false, offerPercentOff: null });
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Cancel membership/ }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel' }));

    await waitFor(() => expect(calls.map((call) => call.path)).toEqual(['cancel']));
    expect(screen.queryByRole('dialog', { name: /stay for less/i })).not.toBeInTheDocument();
  });

  it('keeps the membership when they back out', async () => {
    billing();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Cancel membership/ }));
    await user.click(screen.getByRole('button', { name: 'Keep my membership' }));

    expect(calls).toEqual([]);
  });
});

describe('accounts with nothing of their own to manage', () => {
  it('gives a child on a family plan no controls at all', async () => {
    signInAs('student');
    billing({
      source: 'family',
      manageable: false,
      interval: null,
      listPrice: { amount: null, currency: 'gbp' },
      nextPayment: { amount: null, currency: 'gbp' },
      card: null,
      offerAvailable: false,
      notice: 'Your learning is included in your family’s plan.',
    });
    renderPage();

    expect(await screen.findByText(/included in your family/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancel membership/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /Automatic renewal/ })).not.toBeInTheDocument();
  });

  it('tells a complimentary member their membership is free and charges nothing', async () => {
    billing({
      source: 'complimentary',
      manageable: false,
      interval: null,
      listPrice: { amount: null, currency: 'gbp' },
      nextPayment: { amount: 0, currency: 'gbp' },
      discount: { percentOff: 100, amountOff: null, name: '100% off', validUntil: null },
      card: null,
      offerAvailable: false,
      notice: 'Your membership is free, so there is nothing to pay and no payment method to keep.',
    });
    renderPage();

    expect(await screen.findByText(/membership is free/i)).toBeInTheDocument();
    // Twice over: once as the plan's expiry, once as the discount's. Both are right.
    expect(screen.getAllByText('No expiry').length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: /Cancel membership/ })).not.toBeInTheDocument();
  });

  it('offers a plan to somebody who has none', async () => {
    billing({
      source: 'none',
      hasPlan: false,
      plan: null,
      planLabel: 'No plan',
      manageable: false,
      status: 'none',
      interval: null,
      listPrice: { amount: null, currency: 'gbp' },
      nextPayment: { amount: null, currency: 'gbp' },
      card: null,
      offerAvailable: false,
      notice: 'You do not have a plan yet.',
    });
    renderPage();

    expect(await screen.findAllByRole('link', { name: 'Choose a plan' })).not.toHaveLength(0);
    expect(screen.queryByRole('button', { name: /Cancel membership/ })).not.toBeInTheDocument();
  });

  it('warns when the figures came from our mirror rather than Stripe', async () => {
    billing({ stale: true });
    renderPage();
    expect(await screen.findByText(/may be a little behind/i)).toBeInTheDocument();
  });

  it('tells a detached membership the truth and hides controls that would only fail', async () => {
    billing({
      source: 'detached',
      manageable: false,
      autoRenew: false,
      offerAvailable: false,
      currentPeriodEnd: null,
      nextPayment: { amount: null, currency: 'gbp' },
      notice:
        'This membership is not linked to a live payment profile, so nothing will be charged.',
    });
    renderPage();

    expect(await screen.findByText('Not billed')).toBeInTheDocument();
    expect(screen.getByText(/will not renew/i)).toBeInTheDocument();
    expect(screen.getByText('None scheduled')).toBeInTheDocument();
    // The misleading one must not appear — we reached Stripe, it answered.
    expect(screen.queryByText(/could not reach our payment provider/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Cancel membership/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('switch', { name: /Automatic renewal/ })).not.toBeInTheDocument();
  });

  it('shows a free trial instead of the detached payment warning (#901)', async () => {
    const trialEnd = new Date(Date.now() + 7 * DAY).toISOString();
    billing({
      source: 'detached',
      manageable: false,
      autoRenew: false,
      offerAvailable: false,
      status: 'trialing',
      trialStatus: 'active',
      trialDays: 7,
      trialEndsAt: trialEnd,
      currentPeriodEnd: trialEnd,
      endsAt: trialEnd,
      nextPayment: { amount: 0, currency: 'gbp' },
      notice:
        'You are on a 7-day free trial. Full premium access lasts until the end of the trial. Nothing is charged during the trial.',
    });
    renderPage();

    expect(await screen.findByText(/This account is on a/i)).toBeInTheDocument();
    expect(screen.getAllByText('7-day free trial').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Not billed')).not.toBeInTheDocument();
    expect(screen.queryByText(/no longer linked to a live payment/i)).not.toBeInTheDocument();
    expect(screen.getByText('Trial ends')).toBeInTheDocument();
  });
});

describe('switching billing period', () => {
  it('offers the other interval with its price and saving', async () => {
    billing();
    renderPage();

    const panel = await screen.findByRole('region', { name: 'Billing period' });
    expect(within(panel).getByText(/Switch to yearly billing at £159.99\/year and save 17%/)).toBeInTheDocument();
  });

  it('sends the switch and nothing else', async () => {
    server.use(
      http.post(api('/api/billing/interval'), async ({ request }) => {
        calls.push({ path: 'interval', body: await request.json() });
        return HttpResponse.json({ interval: 'yearly' });
      }),
    );
    billing();
    renderPage();
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: /Switch to yearly/ }));

    await waitFor(() => expect(calls).toEqual([{ path: 'interval', body: { interval: 'yearly' } }]));
  });

  it('does not offer a switch on a plan that has no other interval', async () => {
    billing({ altInterval: null, altPrice: null, altSavingPct: null });
    renderPage();

    await screen.findByRole('heading', { name: /Family Access/ });
    expect(screen.queryByRole('region', { name: 'Billing period' })).not.toBeInTheDocument();
  });
});

describe('what the plan includes', () => {
  it('lists the benefits so the price has something beside it', async () => {
    billing();
    renderPage();

    const panel = await screen.findByRole('region', { name: 'What your plan includes' });
    expect(within(panel).getByText(/up to 3 children/i)).toBeInTheDocument();
  });

  it('offers the other things a member might want to change', async () => {
    billing();
    renderPage();

    const panel = await screen.findByRole('region', { name: 'More options' });
    expect(within(panel).getByRole('link', { name: /Manage child profiles/ })).toHaveAttribute('href', '/parent');
    expect(within(panel).getByRole('link', { name: /reminders/i })).toHaveAttribute(
      'href',
      '/settings/notifications',
    );
  });
});

describe('the wording', () => {
  it('formats money the way a customer writes it', () => {
    expect(formatMoney({ amount: 1599, currency: 'gbp' })).toBe('£15.99');
    expect(formatMoney({ amount: 0, currency: 'gbp' })).toBe('£0.00');
    // Unknown is not zero, and saying "£0.00" where we do not know would be a lie.
    expect(formatMoney({ amount: null, currency: 'gbp' })).toBe('—');
    expect(formatMoney(null)).toBe('—');
  });

  it('does not call a cancelling subscription "Active"', () => {
    expect(statusChip({ ...baseOverview }).label).toBe('Active');
    expect(statusChip({ ...baseOverview, cancelAtPeriodEnd: true }).label).toBe('Ending soon');
    expect(statusChip({ ...baseOverview, status: 'past_due' }).tone).toBe('bad');
  });

  it('labels the date by what it means', () => {
    expect(nextDateLabel(baseOverview)).toBe('Next payment');
    expect(nextDateLabel({ ...baseOverview, cancelAtPeriodEnd: true })).toBe('Access until');
    expect(nextDateLabel({ ...baseOverview, source: 'complimentary' })).toBe('Expires');
  });

  it('only strikes the list price through when it differs from what they pay', () => {
    expect(showsListPrice(baseOverview)).toBe(false);
    expect(showsListPrice({ ...baseOverview, nextPayment: { amount: 0, currency: 'gbp' } })).toBe(true);
  });

  it('writes the discount as one readable line', () => {
    expect(
      discountHeadline({ percentOff: 50, amountOff: null, name: 'x', validUntil: null }, 'Full Access'),
    ).toBe('50% off Full Access');
    expect(discountHeadline(null, 'Full Access')).toBe('');
  });
});

describe('cancelling during a free trial (#899)', () => {
  it('says no payment is taken, and never dangles the discount', async () => {
    // A live trial with a retention coupon configured — the combination that used to tell
    // somebody who has paid nothing that they would keep "the period you have already paid for",
    // and then offer them money off a thing they had not bought.
    const trialEnd = new Date(Date.now() + 7 * DAY).toISOString();
    billing({
      manageable: true,
      autoRenew: true,
      cancelAtPeriodEnd: false,
      offerAvailable: true,
      offerPercentOff: 50,
      status: 'trialing',
      trialStatus: 'active',
      trialDays: 7,
      trialEndsAt: trialEnd,
      currentPeriodEnd: trialEnd,
      endsAt: trialEnd,
    });
    renderPage();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /cancel membership/i }));

    expect(await screen.findByText(/cancel your free trial\?/i)).toBeInTheDocument();
    expect(screen.getByText(/you have not been charged, and you will not be/i)).toBeInTheDocument();
    expect(screen.getByText(/no payment is taken/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /keep my trial/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /yes, end my trial/i }));

    // Straight to cancelled: the offer step is skipped entirely for a trial.
    await waitFor(() => expect(calls.some((c) => c.path === 'cancel')).toBe(true));
    expect(screen.queryByText(/stay for less/i)).not.toBeInTheDocument();
    expect(calls.some((c) => c.path === 'offer')).toBe(false);
  });

  it('still offers the discount to somebody who is actually paying', async () => {
    billing({ manageable: true, autoRenew: true, cancelAtPeriodEnd: false, offerAvailable: true, offerPercentOff: 50 });
    renderPage();

    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: /cancel membership/i }));
    expect(await screen.findByText(/are you sure\?/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /yes, cancel/i }));

    expect(await screen.findByText(/stay for less/i)).toBeInTheDocument();
  });
});
