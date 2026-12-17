// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { useEffect } from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useSubjectClaim } from '../core/features';
import SubscriptionGuard from './SubscriptionGuard.jsx';

/** The subscription the mocked API answers with; each test sets it. */
const api = vi.hoisted(() => ({
  status: { hasActiveSubscription: true, plan: 'one-subject', subject: 'maths' } as Record<string, unknown> | null,
}));

vi.mock('../utils/api.js', () => ({
  authMe: async () => ({ loggedIn: true, user: { role: 'student', name: 'Ada' } }),
  getSubscriptionStatus: async () => api.status,
}));

afterEach(() => cleanup());
beforeEach(() => {
  api.status = { hasActiveSubscription: true, plan: 'one-subject', subject: 'maths' };
});

function show(ui: React.ReactNode) {
  render(<MemoryRouter>{ui}</MemoryRouter>);
}

/** A page that only learns its subject after it has loaded something. */
function LatePage({ subject }: { subject: string }) {
  const claim = useSubjectClaim();
  useEffect(() => claim(subject), [claim, subject]);
  return <p>Lesson content</p>;
}

describe('SubscriptionGuard and the subject of a page', () => {
  it('lets a One Subject plan into the subject it bought', async () => {
    show(
      <SubscriptionGuard subject="maths">
        <p>Lesson content</p>
      </SubscriptionGuard>,
    );
    expect(await screen.findByText('Lesson content')).toBeInTheDocument();
  });

  it('refuses the same plan another subject, although the subscription is active', async () => {
    // The regression this guards: the upgrade state sat inside `if (!hasAccess)`, and a One
    // Subject plan *has* access — so every Science page opened for a Maths subscriber (#562).
    show(
      <SubscriptionGuard subject="Physics">
        <p>Lesson content</p>
      </SubscriptionGuard>,
    );
    expect(await screen.findByText('Upgrade your plan')).toBeInTheDocument();
    expect(screen.getByText(/only includes Maths/)).toBeInTheDocument();
    expect(screen.queryByText('Lesson content')).not.toBeInTheDocument();
  });

  it('takes the subject from the page when the page is the one who finds out', async () => {
    show(
      <SubscriptionGuard>
        <LatePage subject="science" />
      </SubscriptionGuard>,
    );
    expect(await screen.findByText('Upgrade your plan')).toBeInTheDocument();
    expect(screen.queryByText('Lesson content')).not.toBeInTheDocument();
  });

  it('keeps a page a claimed subject does cover', async () => {
    show(
      <SubscriptionGuard>
        <LatePage subject="Mathematics" />
      </SubscriptionGuard>,
    );
    expect(await screen.findByText('Lesson content')).toBeInTheDocument();
  });

  it('still asks everyone with no plan at all to subscribe', async () => {
    api.status = { hasActiveSubscription: false, plan: null, subject: null };
    show(
      <SubscriptionGuard subject="maths">
        <p>Lesson content</p>
      </SubscriptionGuard>,
    );
    expect(
      await screen.findByRole('heading', { name: 'Unlock the Full Learning Experience', level: 1 }),
    ).toBeInTheDocument();
    // A trial is still on offer, so the way in is the trial (#1075).
    expect(screen.getByRole('link', { name: /Start Free Trial/ })).toHaveAttribute('href', '/pricing?plan=full-access');
    expect(screen.getByText('Try it free for 30 days')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'View Plans & Pricing' })).toHaveAttribute('href', '/pricing');
  });

  it('does not offer a trial to an account that has used it', async () => {
    api.status = { hasActiveSubscription: false, plan: null, subject: null, freeTrialClaimed: true };
    show(
      <SubscriptionGuard>
        <p>Lesson content</p>
      </SubscriptionGuard>,
    );
    expect(await screen.findByRole('link', { name: /Choose your plan/ })).toBeTruthy();
    expect(screen.queryByText(/Start Free Trial/)).toBeNull();
    expect(screen.queryByText('Try it free for 30 days')).toBeNull();
  });

  it('leaves a plan that covers everything alone', async () => {
    api.status = { hasActiveSubscription: true, plan: 'full-access', subject: null };
    show(
      <SubscriptionGuard subject="Chemistry">
        <p>Lesson content</p>
      </SubscriptionGuard>,
    );
    expect(await screen.findByText('Lesson content')).toBeInTheDocument();
  });
});
