import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { MemoryRouter } from 'react-router-dom';
import { resetFeaturesCache } from '../../../core/features';
import { api } from '../../../mock/apiPath';
import { server } from '../../../test/msw/server';
import AdminRewardsPage from '../pages/AdminRewardsPage';

function renderPage() {
  return render(
    <MemoryRouter>
      <AdminRewardsPage />
    </MemoryRouter>,
  );
}

describe('Admin Rewards', () => {
  beforeEach(() => {
    resetFeaturesCache();
  });

  it('shows the default catalogue when the server omits rewards-centre', async () => {
    let adminRewardsHits = 0;
    server.use(
      http.get(api('/api/features'), () => HttpResponse.json({ features: { 'tools-hub': { enabled: true } } })),
      http.get(api('/api/admin/rewards'), () => {
        adminRewardsHits += 1;
        return HttpResponse.json(
          { code: 'SHOULD_NOT_CALL', message: 'GET /api/admin/rewards should not run' },
          { status: 500 },
        );
      }),
    );

    renderPage();

    expect(await screen.findByRole('heading', { name: 'Rewards management' })).toBeInTheDocument();
    expect(await screen.findByText(/Rewards API is not live yet/i)).toBeInTheDocument();
    expect(screen.getByText('30% off Smart Tuition')).toBeInTheDocument();
    await waitFor(() => expect(adminRewardsHits).toBe(0));
  });

  it('does not surface a missing-route error when GET /api/admin/rewards 404s', async () => {
    server.use(
      http.get(api('/api/features'), () =>
        HttpResponse.json({ features: { 'rewards-centre': { enabled: true } } }),
      ),
      http.get(api('/api/admin/rewards'), () =>
        HttpResponse.json({ code: 'NOT_FOUND', message: 'API route not found' }, { status: 404 }),
      ),
    );

    renderPage();

    expect(await screen.findByText(/Rewards API is not live yet/i)).toBeInTheDocument();
    expect(screen.getByText('New Explorer')).toBeInTheDocument();
    expect(screen.queryByText(/API route not found/i)).not.toBeInTheDocument();
  });

  it('loads live admin rewards without the offline banner when the API is up', async () => {
    server.use(
      http.get(api('/api/features'), () =>
        HttpResponse.json({ features: { 'rewards-centre': { enabled: true } } }),
      ),
    );

    renderPage();

    expect(await screen.findByText('New Explorer')).toBeInTheDocument();
    expect(screen.queryByText(/Rewards API is not live yet/i)).not.toBeInTheDocument();
  });
});
