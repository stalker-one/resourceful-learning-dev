// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RequirePlan } from './RequirePlan';

/** What `useViewerPlan` answers; each test sets it. */
const viewer = vi.hoisted(() => ({
  value: { plan: undefined as string | undefined, planKnown: true },
}));

vi.mock('./viewerPlan', () => ({ useViewerPlan: () => viewer.value }));

afterEach(() => cleanup());
beforeEach(() => {
  viewer.value = { plan: undefined, planKnown: true };
});

function show(plans: string[]) {
  render(
    <MemoryRouter>
      <RequirePlan plans={plans}>
        <p>The tool</p>
      </RequirePlan>
    </MemoryRouter>,
  );
}

describe('RequirePlan', () => {
  it('offers the plan instead of the tool, and says which one', () => {
    show(['full-access', 'family-access']);
    expect(screen.getByText('Included in Full Access or Family Access')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'See the plans' })).toHaveAttribute(
      'href',
      '/pricing?plan=full-access',
    );
    expect(screen.queryByText('The tool')).not.toBeInTheDocument();
  });

  it('opens the tool for a plan that includes it', () => {
    viewer.value = { plan: 'family-access', planKnown: true };
    show(['full-access', 'family-access']);
    expect(screen.getByText('The tool')).toBeInTheDocument();
  });

  it('leaves a tool no plan gates alone, signed in or not', () => {
    show([]);
    expect(screen.getByText('The tool')).toBeInTheDocument();
  });

  it('refuses nothing until the plan is known', () => {
    // Showing a paying customer a paywall for 200ms is worse than a moment of loading.
    viewer.value = { plan: undefined, planKnown: false };
    show(['full-access']);
    expect(screen.queryByText('Included in Full Access')).not.toBeInTheDocument();
    expect(screen.queryByText('The tool')).not.toBeInTheDocument();
  });
});
