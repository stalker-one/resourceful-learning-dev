// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TrialBanner } from './TrialBanner';
import { resetTrialDays } from './trial';

const api = vi.hoisted(() => ({
  me: { loggedIn: true, user: { role: 'student', name: 'Ada' } } as Record<string, unknown>,
  status: null as Record<string, unknown> | null,
}));

vi.mock('../../utils/api.js', () => ({
  authMe: async () => api.me,
  getSubscriptionStatus: async () => api.status,
}));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  resetTrialDays();
});

function show() {
  return render(
    <MemoryRouter>
      <TrialBanner />
    </MemoryRouter>,
  );
}

// The free trial banner (30 days from #1305) under the home hero (#1075).
describe('TrialBanner', () => {
  it('offers the trial to a learner with no plan', async () => {
    api.me = { loggedIn: true, user: { role: 'student', name: 'Ada' } };
    api.status = { hasActiveSubscription: false, freeTrialClaimed: false };
    show();
    expect(await screen.findByRole('heading', { name: 'Try Premium Free for 30 Days' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Start 30-Day Free Trial/ })).toHaveAttribute(
      'href',
      '/pricing?plan=full-access',
    );
    expect(screen.getByText('Learn with games')).toBeInTheDocument();
  });

  it("uses the server's trial length, so the banner and Stripe agree (#1305)", async () => {
    api.me = { loggedIn: false };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ days: 14 }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    show();
    expect(await screen.findByRole('heading', { name: 'Try Premium Free for 14 Days' })).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith('/api/billing/trial', { credentials: 'include' });
  });

  it('offers it to a signed-out visitor', async () => {
    api.me = { loggedIn: false };
    show();
    expect(await screen.findByRole('heading', { name: 'Try Premium Free for 30 Days' })).toBeInTheDocument();
  });

  it('stays hidden for a subscriber and for an account that used its trial', async () => {
    api.me = { loggedIn: true, user: { role: 'student', name: 'Ada' } };
    api.status = { hasActiveSubscription: true, plan: 'full-access' };
    const { container, unmount } = show();
    await waitFor(() => expect(container).toBeEmptyDOMElement());
    unmount();

    api.status = { hasActiveSubscription: false, freeTrialClaimed: true };
    const second = show();
    await new Promise((resolve) => setTimeout(resolve, 0));
    await waitFor(() => expect(second.container).toBeEmptyDOMElement());
    expect(screen.queryByText(/Try Premium Free/)).toBeNull();
  });
});
