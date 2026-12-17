// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import DashboardPage from './DashboardPage';

const { getAdminMetrics } = vi.hoisted(() => ({
  getAdminMetrics: vi.fn(async () => ({
    users: 47,
    uploads: 5595,
    storageBytes: 0,
    popular: [
      {
        _id: 'r1',
        title: 'Macbeth overview worksheet',
        type: 'worksheet',
        subject: 'english',
        createdAt: '2026-03-01T00:00:00.000Z',
      },
    ],
  })),
}));

vi.mock('../../../utils/api.js', () => ({
  adminMe: vi.fn(async () => ({ loggedIn: true })),
  getAdminMetrics,
}));

afterEach(() => {
  cleanup();
  getAdminMetrics.mockClear();
});

describe('DashboardPage', () => {
  it('redirects legacy ?tab=Users to /admin/users', () => {
    render(
      <MemoryRouter initialEntries={['/admin/dashboard?tab=Users']}>
        <Routes>
          <Route path="/admin/dashboard" element={<DashboardPage />} />
          <Route path="/admin/users" element={<div>Users page</div>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText('Users page')).toBeInTheDocument();
  });

  it('renders overview metrics, recent resources, and shortcuts', async () => {
    render(
      <MemoryRouter initialEntries={['/admin/dashboard']}>
        <Routes>
          <Route path="/admin/dashboard" element={<DashboardPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Dashboard' })).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'At a glance' })).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('47')).toBeInTheDocument();
    });
    expect(screen.getByText('5,595')).toBeInTheDocument();
    expect(screen.getByText('Macbeth overview worksheet')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Users & roles/i })).toHaveAttribute('href', '/admin/users');
    expect(screen.getByRole('link', { name: /Open Resources/i })).toHaveAttribute('href', '/admin/resources');
  });
});
