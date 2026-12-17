/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { delay, http, HttpResponse } from 'msw';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readStudyGoal } from '../../../core/studyGoal';
import { SessionProvider } from '../../../core/session';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import { ToastProvider } from '../../../ui';
import { ParentReturnListener } from '../components/ParentReturnListener';
import { browser } from '../hooks';
import { requestParentReturn } from '../parentReturn';
import ChildProgressPage from '../pages/ChildProgressPage';
import ParentDashboardPage from '../pages/ParentDashboardPage';
import ParentSubscriptionPage from '../pages/ParentSubscriptionPage';
import { familyHandlers, sampleFamily } from './family';

function signInAs(role: string) {
  server.use(
    http.get(api('/api/auth/me'), () =>
      HttpResponse.json({ loggedIn: true, user: { id: 'usr_parent', name: 'Sara Khan', role, email: 'sara@hub.test' } }),
    ),
  );
}

function renderAt(path: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <SessionProvider>
        <ToastProvider>
          <MemoryRouter initialEntries={[path]}>
            <Routes>
              <Route path="/parent" element={<ParentDashboardPage />} />
              <Route path="/parent/subscription" element={<ParentSubscriptionPage />} />
              <Route path="/parent/children/:childId" element={<ChildProgressPage />} />
              <Route path="/login" element={<p>Sign in page</p>} />
            </Routes>
          </MemoryRouter>
        </ToastProvider>
      </SessionProvider>
    </QueryClientProvider>,
  );
  return { ...view, client };
}

const card = (name: string) => screen.getByRole('article', { name });

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  server.use(
    ...familyHandlers(),
    http.get(api('/api/subscription/status'), () =>
      HttpResponse.json({
        hasActiveSubscription: true,
        plan: 'family-access',
        expiresAt: '2026-11-15T00:00:00.000Z',
        subscription: { billing: 'monthly', currentPeriodEnd: '2026-11-15T00:00:00.000Z', status: 'active' },
      }),
    ),
  );
  signInAs('parent');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Parent dashboard', () => {
  it('shows every child with the family summary', async () => {
    renderAt('/parent');
    expect(await screen.findByRole('heading', { name: 'Welcome back, Sara!' })).toBeInTheDocument();
    expect(await screen.findByRole('article', { name: 'Mia Khan' })).toBeInTheDocument();
    expect(card('Leo Khan')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Who’s learning today?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add a child' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /FAQs/ })).toBeInTheDocument();
    expect(screen.getByText('2 of 3')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Your membership' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Manage membership' })).toHaveAttribute('href', '/parent/subscription');
    expect(readStudyGoal('child_mia')).toEqual({ minutes: 60, source: 'parent' });
  });

  it('starts a supervised child’s session in their own account', async () => {
    const assign = vi.spyOn(browser, 'assign').mockImplementation(() => {});
    renderAt('/parent');
    await userEvent.click(await within(await screen.findByRole('article', { name: 'Mia Khan' })).findByRole('button', { name: "Open Mia's account" }));
    const unlock = await screen.findByRole('dialog', { name: "Open Mia's account" });
    const password = within(unlock).getByLabelText('Password');
    expect(password).toHaveFocus();
    await userEvent.type(password, 'secret');
    expect(password).toHaveFocus();
    expect(within(unlock).getByRole('button', { name: 'Close' })).not.toHaveFocus();
    await userEvent.click(within(unlock).getByRole('button', { name: 'Show password' }));
    expect(password).toHaveAttribute('type', 'text');
    await userEvent.click(within(unlock).getByRole('button', { name: 'Continue' }));
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith(
      '/skill-quest?keyStage=691e900f1657731ee66dc91b&year=Year+2#skill-quest',
    ));
    expect(JSON.parse(sessionStorage.getItem('rl.parent-return') || '{}')).toMatchObject({
      email: 'sara@hub.test',
      name: 'Sara Khan',
    });
  });

  it('opens an independent child’s Skill Quest year after the password', async () => {
    const assign = vi.spyOn(browser, 'assign').mockImplementation(() => {});
    renderAt('/parent');
    await userEvent.click(await within(await screen.findByRole('article', { name: 'Leo Khan' })).findByRole('button', { name: "Open Leo's account" }));
    const unlock = await screen.findByRole('dialog', { name: "Open Leo's account" });
    await userEvent.type(within(unlock).getByLabelText('Password'), 'secret');
    await userEvent.click(within(unlock).getByRole('button', { name: 'Continue' }));
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith(
      '/skill-quest?keyStage=6a718b092dd87bfe2edca1bd&year=Year+10#skill-quest',
    ));
  });

  it('offers progress first for an independent child', async () => {
    renderAt('/parent');
    const leo = await screen.findByRole('article', { name: 'Leo Khan' });
    expect(within(leo).getByRole('link', { name: 'View Progress' })).toHaveAttribute('href', '/parent/children/child_leo');
    expect(within(leo).getByRole('button', { name: "Open Leo's account" })).toBeInTheDocument();
  });

  it('adds a child', async () => {
    renderAt('/parent');
    const addButtons = await screen.findAllByRole('button', { name: 'Add a child' });
    await userEvent.click(addButtons[0]!);
    const dialog = await screen.findByRole('dialog', { name: 'Add a child' });

    await userEvent.click(within(dialog).getByRole('button', { name: 'Add child' }));
    expect(within(dialog).getByText('Enter a name.')).toBeInTheDocument();

    await userEvent.type(within(dialog).getByLabelText('Name'), 'Zara Khan');
    await userEvent.type(within(dialog).getByLabelText('Password', { selector: 'input' }), 'flower');
    await userEvent.type(within(dialog).getByLabelText('Confirm password'), 'flower');
    const year = within(dialog).getByLabelText('Year group');
    await vi.waitFor(() => expect(year).not.toBeDisabled());
    await userEvent.selectOptions(year, 'Year 7');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add child' }));

    expect(await screen.findByRole('article', { name: 'Zara Khan' })).toBeInTheDocument();
    const credentials = await screen.findByRole('dialog', { name: "Zara's account is ready" });
    expect(within(credentials).getByText('flower')).toBeInTheDocument();
    expect(within(credentials).getByText(/do not need an email/i)).toBeInTheDocument();
    await userEvent.click(within(credentials).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('deletes a child from manage', async () => {
    renderAt('/parent');
    await userEvent.click(await screen.findByRole('button', { name: 'Manage Leo Khan' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit profile' }));
    const drawer = await screen.findByRole('dialog', { name: 'Manage Leo' });
    await userEvent.click(within(drawer).getByRole('button', { name: 'Delete child' }));
    const confirm = await screen.findByRole('dialog', { name: 'Delete Leo?' });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Delete permanently' }));
    await vi.waitFor(() => expect(screen.queryByRole('article', { name: 'Leo Khan' })).not.toBeInTheDocument());
  });

  it('lets a parent turn off friend requests', async () => {
    renderAt('/parent');
    await userEvent.click(await screen.findByRole('button', { name: 'Manage Leo Khan' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit profile' }));
    const drawer = await screen.findByRole('dialog', { name: 'Manage Leo' });
    const checkbox = within(drawer).getByRole('checkbox', { name: /Allow friend requests/i });
    expect(checkbox).toBeChecked();
    await userEvent.click(checkbox);
    expect(checkbox).not.toBeChecked();
    await userEvent.click(within(drawer).getByRole('button', { name: 'Save settings' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Manage Leo Khan' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit profile' }));
    const again = await screen.findByRole('dialog', { name: 'Manage Leo' });
    expect(within(again).getByRole('checkbox', { name: /Allow friend requests/i })).not.toBeChecked();
  });

  it('switches a child to independent from the manage drawer', async () => {
    renderAt('/parent');
    await userEvent.click(await screen.findByRole('button', { name: 'Manage Mia Khan' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit profile' }));
    const drawer = await screen.findByRole('dialog', { name: 'Manage Mia' });
    await userEvent.click(within(drawer).getByRole('radio', { name: /Independent/ }));
    await userEvent.click(within(drawer).getByRole('button', { name: 'Save settings' }));

    await vi.waitFor(() => expect(screen.queryByRole('dialog', { name: 'Manage Mia' })).not.toBeInTheDocument());
    expect(within(card('Mia Khan')).getByRole('button', { name: "Open Mia's account" })).toBeInTheDocument();
  });

  it('lets a parent reset a forgotten child password', async () => {
    renderAt('/parent');
    await userEvent.click(await screen.findByRole('button', { name: 'Manage Leo Khan' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Edit profile' }));
    const drawer = await screen.findByRole('dialog', { name: 'Manage Leo' });
    await userEvent.click(within(drawer).getByRole('tab', { name: /Account & Login/ }));
    expect(within(drawer).getByDisplayValue('leo.khan')).toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole('button', { name: 'Reset Password' }));

    const confirm = await screen.findByRole('dialog', { name: "Reset Leo's password?" });
    await userEvent.click(within(confirm).getByRole('button', { name: 'Reset password' }));

    const reveal = await screen.findByRole('dialog', { name: 'New password for Leo' });
    expect(within(reveal).getByText('ResetPass456')).toBeInTheDocument();
    await userEvent.click(within(reveal).getByRole('button', { name: 'Done' }));
  });

  it('keeps a full-access parent to the one child they already have', async () => {
    server.use(
      ...familyHandlers(sampleFamily().slice(0, 1)),
      http.get(api('/api/subscription/status'), () =>
        HttpResponse.json({
          hasActiveSubscription: true,
          plan: 'full-access',
          expiresAt: '2026-11-15T00:00:00.000Z',
          subscription: { billing: 'monthly', currentPeriodEnd: '2026-11-15T00:00:00.000Z', status: 'active' },
        }),
      ),
    );
    renderAt('/parent');
    expect(await screen.findByRole('article', { name: 'Mia Khan' })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Add another child' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add a child' })).not.toBeInTheDocument();
    expect(screen.getByText(/Full Access includes one child/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Upgrade to Family Access' })).toHaveAttribute('href', '/parent/subscription');
    const membership = screen.getByRole('region', { name: 'Your membership' });
    expect(within(membership).getByText('Full Access')).toBeInTheDocument();
    expect(within(membership).getByText('£10.99 / month')).toBeInTheDocument();
    expect(within(membership).getByText('1 of 1')).toBeInTheDocument();
  });

  it('invites a parent with no children to add one and unlock premium', async () => {
    server.use(
      ...familyHandlers([]),
      http.get(api('/api/subscription/status'), () =>
        HttpResponse.json({ hasActiveSubscription: false, plan: null, subscription: null }),
      ),
    );
    renderAt('/parent');
    expect(await screen.findByText('Add your first child')).toBeInTheDocument();
    const unlockLinks = await screen.findAllByRole('link', { name: 'Unlock Premium' });
    expect(unlockLinks.length).toBeGreaterThanOrEqual(2);
    unlockLinks.forEach((link) => expect(link).toHaveAttribute('href', '/parent/subscription'));
    expect(screen.getByRole('region', { name: 'Your membership' })).toBeInTheDocument();
  });

  it('lets a parent add a child when the parent API is missing', async () => {
    const missing = { code: 'NOT_FOUND', message: 'API route not found' };
    server.use(
      http.get(api('/api/parent/children'), () => HttpResponse.json(missing, { status: 404 })),
      http.post(api('/api/parent/children'), () => HttpResponse.json(missing, { status: 404 })),
      http.get(api('/api/parent/children/:id'), () => HttpResponse.json(missing, { status: 404 })),
      http.patch(api('/api/parent/children/:id'), () => HttpResponse.json(missing, { status: 404 })),
    );
    renderAt('/parent');
    expect(await screen.findByText('Add your first child')).toBeInTheDocument();
    expect(screen.queryByText(/couldn't load your children/i)).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Add a child' }));
    const dialog = await screen.findByRole('dialog', { name: 'Add a child' });
    await userEvent.type(within(dialog).getByLabelText('Name'), 'Zara Khan');
    await userEvent.type(within(dialog).getByLabelText('Password', { selector: 'input' }), 'flower');
    await userEvent.type(within(dialog).getByLabelText('Confirm password'), 'flower');
    const year = within(dialog).getByLabelText('Year group');
    await vi.waitFor(() => expect(year).not.toBeDisabled());
    await userEvent.selectOptions(year, 'Year 7');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Add child' }));

    expect(await screen.findByRole('article', { name: 'Zara Khan' })).toBeInTheDocument();
    expect(screen.queryByText(/API route not found/i)).not.toBeInTheDocument();
    const credentials = await screen.findByRole('dialog', { name: "Zara's account is ready" });
    expect(within(credentials).getByText('flower')).toBeInTheDocument();
    await userEvent.click(within(credentials).getByRole('button', { name: 'Done' }));
  });

  it('turns away accounts that are not parents', async () => {
    signInAs('student');
    renderAt('/parent');
    expect(await screen.findByText('This page is for parent accounts')).toBeInTheDocument();
  });

  it('sends a signed-out visitor to sign in', async () => {
    server.use(http.get(api('/api/auth/me'), () => HttpResponse.json({ loggedIn: false }, { status: 401 })));
    renderAt('/parent');
    expect(await screen.findByText('Sign in page')).toBeInTheDocument();
  });

  it('keeps the family visible when a later refresh fails', async () => {
    const { client } = renderAt('/parent');
    expect(await screen.findByRole('article', { name: 'Mia Khan' })).toBeInTheDocument();

    server.use(
      http.get(api('/api/parent/children'), () =>
        HttpResponse.json({ message: 'Failed to load children' }, { status: 500 }),
      ),
    );
    await client.invalidateQueries({ queryKey: ['parent-hub', 'children'] });

    expect(await screen.findByRole('status')).toHaveTextContent(/last loaded family/i);
    expect(screen.queryByRole('heading', { name: "We couldn't load your children" })).not.toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Mia Khan' })).toBeInTheDocument();
    expect(screen.getByRole('article', { name: 'Leo Khan' })).toBeInTheDocument();
  });

  it('manages a child’s login access from the card menu', async () => {
    renderAt('/parent');
    await userEvent.click(await screen.findByRole('button', { name: 'Manage Leo Khan' }));
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Manage login access' }));
    const dialog = await screen.findByRole('dialog', { name: 'Manage Login Access' });
    expect(within(dialog).getByText('Always On')).toBeInTheDocument();
    const direct = within(dialog).getByRole('switch', { name: /Allow Leo to log in/ });
    if (direct.getAttribute('aria-checked') !== 'true') await userEvent.click(direct);
    const email = within(dialog).getByLabelText('Student email');
    await userEvent.clear(email);
    await userEvent.click(within(dialog).getByRole('button', { name: /Save Changes/ }));
    expect(await within(dialog).findByText('Enter the email they will sign in with.')).toBeInTheDocument();
  });

  it('shows the load error only when there is no family to keep', async () => {
    server.use(
      http.get(api('/api/parent/children'), () =>
        HttpResponse.json({ message: 'Failed to load children' }, { status: 500 }),
      ),
    );
    renderAt('/parent');
    expect(await screen.findByRole('heading', { name: "We couldn't load your children" })).toBeInTheDocument();
    expect(screen.queryByRole('article', { name: 'Mia Khan' })).not.toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Family summary' })).not.toBeInTheDocument();
  });
});

describe('Parent subscription', () => {
  it('shows checkout when the parent has no active subscription', async () => {
    server.use(
      http.get(api('/api/subscription/status'), () =>
        HttpResponse.json({ hasActiveSubscription: false, plan: null, subscription: null }),
      ),
    );
    renderAt('/parent/subscription');
    expect(await screen.findByRole('heading', { name: /Give your children/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Continue to payment/i })).toBeInTheDocument();
    // The period is chosen first and then every plan is priced by it, so all three of the
    // pricing page's plans are on screen at once rather than behind a tab each (#780).
    expect(screen.getByRole('radio', { name: 'Monthly' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Yearly/ })).toBeInTheDocument();
    for (const name of ['One Subject', 'Full Access', 'Family Access']) {
      expect(screen.getByRole('radio', { name })).toBeInTheDocument();
    }
  });

  it('asks which subject before sending One Subject to checkout', async () => {
    const user = userEvent.setup();
    server.use(
      http.get(api('/api/subscription/status'), () =>
        HttpResponse.json({ hasActiveSubscription: false, plan: null, subscription: null }),
      ),
    );
    renderAt('/parent/subscription');

    await user.click(await screen.findByRole('radio', { name: 'One Subject' }));
    // The server refuses One Subject without a subject, so the card asks here rather than
    // letting checkout fail.
    expect(screen.getByRole('button', { name: 'Maths' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Science' })).toBeInTheDocument();
  });

  it('shows the page’s shape while the status loads, not an empty band', async () => {
    server.use(
      http.get(api('/api/subscription/status'), async () => {
        await delay(80);
        return HttpResponse.json({ hasActiveSubscription: false, plan: null, subscription: null });
      }),
    );
    renderAt('/parent/subscription');

    // It used to render nothing at all here — a header, a footer and white in between (#780).
    expect(await screen.findByRole('status', { name: /Loading the plans/i })).toBeInTheDocument();
    expect(await screen.findByRole('radio', { name: 'Family Access' })).toBeInTheDocument();
  });

  it('swaps the plan on the existing subscription instead of buying a second one', async () => {
    const assign = vi.spyOn(browser, 'assign').mockImplementation(() => {});
    const calls: unknown[] = [];
    server.use(
      http.post(api('/api/billing/plan'), async ({ request }) => {
        calls.push(await request.json());
        return HttpResponse.json({ plan: 'full-access', billing: 'monthly' });
      }),
    );
    const user = userEvent.setup();
    renderAt('/parent/subscription');

    await user.click(await screen.findByRole('radio', { name: 'Full Access' }));
    await user.click(screen.getByRole('radio', { name: 'Monthly' }));
    await user.click(screen.getByRole('button', { name: /Switch to Full Access/ }));

    await vi.waitFor(() =>
      expect(calls).toEqual([{ plan: 'full-access', billing: 'monthly', subject: null }]),
    );
    // Never a Stripe redirect: a second checkout would be a second subscription.
    expect(assign).not.toHaveBeenCalled();
    expect(await screen.findByText(/You are now on Full Access/)).toBeInTheDocument();
  });

  it('falls back to checkout when the membership has no live payment profile', async () => {
    const assign = vi.spyOn(browser, 'assign').mockImplementation(() => {});
    server.use(
      http.post(api('/api/billing/plan'), () =>
        HttpResponse.json({ code: 'NEEDS_CHECKOUT', message: 'no live profile' }, { status: 409 }),
      ),
      http.post(api('/api/subscription/create-checkout-session'), () =>
        HttpResponse.json({ url: 'https://checkout.stripe.test/session' }),
      ),
    );
    const user = userEvent.setup();
    renderAt('/parent/subscription');

    await user.click(await screen.findByRole('radio', { name: 'Full Access' }));
    await user.click(screen.getByRole('button', { name: /Switch to Full Access/ }));

    // The detached case from #780: nothing to swap, so buying afresh is the right path.
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('https://checkout.stripe.test/session'));
  });

  it('marks the plan they are already on and will not sell it back to them', async () => {
    renderAt('/parent/subscription');

    const user = userEvent.setup();
    const current = await screen.findByRole('radio', { name: 'Family Access' });
    expect(within(current).getByText('Current plan')).toBeInTheDocument();

    // The fixture is Family Access billed monthly, and the page opens on yearly — so it only
    // counts as "your plan" once the period matches too.
    await user.click(current);
    await user.click(screen.getByRole('radio', { name: 'Monthly' }));
    expect(screen.getByRole('button', { name: 'This is your plan' })).toBeDisabled();
  });

  it('still offers the plans to a member who already has one, and points managing at /billing', async () => {
    renderAt('/parent/subscription');

    // The current plan is summarised…
    expect(await screen.findByRole('region', { name: 'Current subscription' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Manage billing and invoices/ })).toHaveAttribute(
      'href',
      '/billing',
    );
    // …and the cards are still on screen, because "Change plan" is the link that lands here and
    // upgrading from Full Access to Family Access needs them as much as a newcomer does (#780).
    expect(screen.getByRole('radio', { name: 'Family Access' })).toBeInTheDocument();
    // The call to action is a swap, not a purchase — they already pay us (#788).
    expect(screen.getByRole('button', { name: /Switch to/ })).toBeInTheDocument();
  });
});

describe('Child progress', () => {
  it('shows subjects, the week and recent activity', async () => {
    renderAt('/parent/children/child_leo');
    expect(await screen.findByRole('heading', { name: 'Leo Khan', level: 1 })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Mathematics' })).toHaveAttribute('value', '64');
    expect(screen.getByText('18 of 28 topics')).toBeInTheDocument();
    expect(screen.getByText('Slipping')).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Days with learning this week' })).getAllByRole('listitem')).toHaveLength(7);
    expect(screen.getByText('40%')).toBeInTheDocument();
    expect(screen.getByText('Ionic bonding')).toBeInTheDocument();
    // The child's own Revision Planner for the week (#1130).
    const plan = screen.getByRole('list', { name: "Leo's revision plan this week" });
    expect(within(plan).getByText('Mathematics – Algebra')).toBeInTheDocument();
    expect(within(plan).getByText(/Past paper · 60 min/)).toBeInTheDocument();
    expect(screen.getByText('1 of 2 done')).toBeInTheDocument();
  });

  it('explains when the child cannot be found', async () => {
    renderAt('/parent/children/nobody');
    expect(await screen.findByText("We couldn't load this child's progress")).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to your children' })).toHaveAttribute('href', '/parent');
  });
});

describe('Back to parent', () => {
  it('returns to the hub from the account-menu action without a password', async () => {
    sessionStorage.setItem('rl.parent-return', JSON.stringify({ email: 'sara@hub.test', name: 'Sara Khan' }));
    const assign = vi.spyOn(browser, 'assign').mockImplementation(() => {});
    server.use(
      http.post(api('/api/parent/session/return'), () =>
        HttpResponse.json({ redirectTo: '/parent' }),
      ),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <SessionProvider>
          <ToastProvider>
            <ParentReturnListener />
          </ToastProvider>
        </SessionProvider>
      </QueryClientProvider>,
    );

    expect(screen.queryByRole('region', { name: 'Parent session' })).not.toBeInTheDocument();
    requestParentReturn();
    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith('/parent'));
    expect(sessionStorage.getItem('rl.parent-return')).toBeNull();
  });
});
