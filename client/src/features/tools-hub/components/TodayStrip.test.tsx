import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '../../../core/session';
import TodayStrip from './TodayStrip';

const api = vi.hoisted(() => ({ authMe: vi.fn(), authLogout: vi.fn() }));
vi.mock('../../../utils/api.js', () => api);

function renderStrip() {
  return render(
    <SessionProvider>
      <MemoryRouter>
        <TodayStrip />
      </MemoryRouter>
    </SessionProvider>,
  );
}

describe('TodayStrip', () => {
  beforeEach(() => api.authMe.mockReset());

  it('renders nothing for logged-out visitors', async () => {
    api.authMe.mockResolvedValue({ loggedIn: false });
    const { container } = renderStrip();
    await waitFor(() => expect(api.authMe).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });

  it('shows today links once the session resolves, framed for parents', async () => {
    api.authMe.mockResolvedValue({ loggedIn: true, user: { name: 'Zara', role: 'parent' } });
    renderStrip();
    expect(await screen.findByRole('heading', { name: 'Today for your child' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Browse Tools & Games' })).toHaveAttribute('href', '/tools');
    // Flags are empty in this test, so the planner tools stay "Coming soon" without dead links.
    expect(screen.getByText('My Exam Planner · Coming soon')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open My Exam Planner' })).not.toBeInTheDocument();
  });
});
