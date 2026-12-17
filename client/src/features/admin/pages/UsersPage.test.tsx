// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import UsersPage from './UsersPage';

const { getUsers, updateUserRole, adminMe } = vi.hoisted(() => {
  const users = [
    {
      id: 'aaaaaaaaaaaaaaaaaaaaaaaa',
      name: 'Hasan',
      email: 'child.hasan@family.local',
      role: 'student',
      createdAt: '2026-03-01T00:00:00.000Z',
      plan: null,
      planActive: false,
    },
    {
      id: 'bbbbbbbbbbbbbbbbbbbbbbbb',
      name: 'Abbas Khan',
      email: 'abbas@example.com',
      role: 'teacher',
      createdAt: '2026-02-15T00:00:00.000Z',
      plan: null,
      planActive: false,
    },
  ];
  return {
    getUsers: vi.fn(async () => users.map((row) => ({ ...row }))),
    updateUserRole: vi.fn(async (id: string, role: string) => ({ id, role })),
    adminMe: vi.fn(async () => ({ loggedIn: true })),
  };
});

vi.mock('../../../utils/api.js', () => ({
  adminMe,
  getUsers,
  updateUserRole,
  createUser: vi.fn(),
  deleteUser: vi.fn(),
  updateUser: vi.fn(),
}));

afterEach(() => {
  cleanup();
  getUsers.mockClear();
  updateUserRole.mockClear();
});

describe('UsersPage', () => {
  it('shows id/date columns, filters users, and persists role changes', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );

    await waitFor(() => {
      expect(screen.getByText('Hasan')).toBeInTheDocument();
    });

    expect(screen.getByRole('columnheader', { name: 'ID' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Date' })).toBeInTheDocument();
    expect(screen.getByTitle('aaaaaaaaaaaaaaaaaaaaaaaa')).toBeInTheDocument();
    expect(screen.getByLabelText(/Change role for Hasan/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Edit Hasan/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Progress for Hasan/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Progress overview/i)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText('Search'), 'abbas');
    expect(screen.queryByText('Hasan')).not.toBeInTheDocument();
    expect(screen.getByText('Abbas Khan')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Search'));
    await user.selectOptions(screen.getByLabelText(/Change role for Hasan/i), 'parent');

    await waitFor(() => {
      expect(updateUserRole).toHaveBeenCalledWith('aaaaaaaaaaaaaaaaaaaaaaaa', 'parent');
    });
    expect(screen.getByLabelText(/Change role for Hasan/i)).toHaveValue('parent');
  });

  it('exports what the table shows as CSV, and changes rows per page (#1136)', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <UsersPage />
      </MemoryRouter>,
    );
    await screen.findByText('Abbas Khan');
    const link = screen.getByRole('link', { name: /Export CSV/ });
    expect(link).toHaveAttribute('href', '/api/admin/users/export.csv?q=&role=all');
    await user.selectOptions(screen.getByLabelText('Role', { selector: 'select#users-role-filter' }), 'teacher');
    await user.type(screen.getByLabelText('Search'), 'abbas');
    expect(link).toHaveAttribute('href', '/api/admin/users/export.csv?q=abbas&role=teacher');

    const sizes = screen.getByLabelText('Rows per page');
    expect([...(sizes as HTMLSelectElement).options].map((o) => o.value)).toEqual(['15', '50', '100', '150', '200']);
    await user.selectOptions(sizes, '50');
    expect(sizes).toHaveValue('50');
  });
});

