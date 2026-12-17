/** @vitest-environment jsdom */
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import Pricing from '../Pricing';

vi.mock('../../utils/api.js', () => ({
  authMe: vi.fn(async () => ({ loggedIn: false })),
  createCheckoutSession: vi.fn(),
  getSubscriptionStatus: vi.fn(),
}));

describe('Pricing page', () => {
  it('shows teacher and school licences under the family plans', async () => {
    render(
      <MemoryRouter>
        <Pricing />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'For teachers and schools' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Teacher' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'School' })).toBeInTheDocument();
    expect(screen.getByText('£120.00')).toBeInTheDocument();
    expect(screen.getByText('£349.00')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose Teacher' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Get a school licence' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Choose Full Access' })).toBeInTheDocument();
  });
});

describe('the free-trial banner (#899)', () => {
  /** The card a heading belongs to: walk up until the node holds that plan's price. */
  function cardFor(name: string, price: string): HTMLElement {
    let node: HTMLElement | null = screen.getByRole('heading', { name }).parentElement;
    while (node && !node.textContent?.includes(price)) node = node.parentElement;
    if (!node) throw new Error(`no card found for ${name}`);
    return node;
  }

  it('appears on a subscription plan and never on a one-time licence', async () => {
    render(
      <MemoryRouter>
        <Pricing />
      </MemoryRouter>,
    );
    await screen.findByRole('heading', { name: 'Teacher' });

    // The family plans are subscriptions, so they carry the trial.
    expect(screen.getAllByText('30 Days Free Trial').length).toBeGreaterThanOrEqual(3);

    // A £120 one-time teacher licence has nothing to trial and nothing to cancel: a banner there
    // promises a free week of something that is bought once (#909).
    const teacher = cardFor('Teacher', '£120.00');
    expect(teacher.textContent).toContain('one-time');
    expect(teacher.textContent).not.toContain('30 Days Free Trial');
    expect(teacher.textContent).not.toContain('charged on day 30');

    const school = cardFor('School', '£349.00');
    expect(school.textContent).not.toContain('30 Days Free Trial');
    expect(school.textContent).not.toContain('charged on day 30');
  });
});
