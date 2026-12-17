import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { resetFeaturesCache } from '../../../core/features';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import RewardsCentrePage from '../pages/RewardsCentrePage';

function renderPage() {
  return render(
    <MemoryRouter>
      <RewardsCentrePage />
    </MemoryRouter>,
  );
}

describe('Rewards Centre', () => {
  beforeEach(() => {
    resetFeaturesCache();
  });

  it('shows total XP and the featured Smart Tuition reward', async () => {
    renderPage();

    expect(await screen.findByRole('heading', { name: 'Your rewards' })).toBeInTheDocument();
    expect(screen.getByText('1,240')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '30% off Smart Tuition' })).toBeInTheDocument();
    expect(screen.getByText(/760 XP to unlock/)).toBeInTheDocument();
  });

  it('does not show a missing-route error when GET /api/rewards 404s', async () => {
    server.use(
      http.get(api('/api/rewards'), () =>
        HttpResponse.json({ code: 'NOT_FOUND', message: 'API route not found' }, { status: 404 }),
      ),
    );
    renderPage();

    expect(await screen.findByRole('heading', { name: '30% off Smart Tuition' })).toBeInTheDocument();
    expect(screen.getByText('1,240')).toBeInTheDocument();
    expect(screen.queryByText(/API route not found/i)).not.toBeInTheDocument();
  });

  it('does not call GET /api/rewards when the server catalogue omits the flag', async () => {
    server.use(
      http.get(api('/api/features'), () => HttpResponse.json({ features: { 'tools-hub': { enabled: true } } })),
      http.get(api('/api/rewards'), () =>
        HttpResponse.json(
          { code: 'SHOULD_NOT_CALL', message: 'GET /api/rewards should not run when rewards-centre is omitted' },
          { status: 500 },
        ),
      ),
    );
    renderPage();

    expect(await screen.findByRole('heading', { name: '30% off Smart Tuition' })).toBeInTheDocument();
    expect(screen.getByText('1,240')).toBeInTheDocument();
    expect(screen.queryByText(/API route not found/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/should not run/i)).not.toBeInTheDocument();
  });
});
