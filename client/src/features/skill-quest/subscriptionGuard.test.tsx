// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import SkillQuestPage from './pages/SkillQuestPage';

vi.mock('../../components/SubscriptionGuard.jsx', () => ({
  default: function SubscriptionGuard({ children }: { children: ReactNode }) {
    return (
      <div data-testid="subscription-guard">
        <h1>Unlock Premium Content</h1>
        {false ? children : null}
      </div>
    );
  },
}));

afterEach(() => cleanup());

describe('Skill Quest subscription guard', () => {
  it('keeps Skill Quest wrapped so locked learners see the paywall', async () => {
    render(
      <MemoryRouter>
        <SkillQuestPage />
      </MemoryRouter>,
    );
    await waitFor(() => {
      expect(screen.getByTestId('subscription-guard')).toBeInTheDocument();
    });
    expect(screen.getByText('Unlock Premium Content')).toBeInTheDocument();
    expect(screen.queryByText('Choose Subject')).not.toBeInTheDocument();
  });
});
