import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequireAuth, SessionProvider, announceAuthChange, canAccessLearnerBoards, isSafeNext, landingFor, loginPathFor, resolveNext, useSession } from './index';

const api = vi.hoisted(() => ({ authMe: vi.fn(), authLogout: vi.fn() }));
vi.mock('../../utils/api.js', () => api);

function Probe() {
  const { status, user } = useSession();
  return <p>{status}{user?.name ? `:${user.name}` : ''}</p>;
}

describe('session routing helpers', () => {
  it('lands each role on its home', () => {
    localStorage.clear();
    expect(landingFor('student')).toBe('/skill-quest#skill-quest');
    expect(landingFor('parent')).toBe('/parent');
    expect(landingFor('teacher')).toBe('/teacher');
    expect(landingFor('school_admin')).toBe('/school');
    expect(landingFor('admin')).toBe('/admin/dashboard');
    expect(landingFor('platform_admin')).toBe('/admin/dashboard');
    expect(landingFor(undefined)).toBe('/');
  });

  it('lets students and platform admins open learner boards from the account menu', () => {
    expect(canAccessLearnerBoards('student')).toBe(true);
    expect(canAccessLearnerBoards('platform_admin')).toBe(true);
    expect(canAccessLearnerBoards('admin')).toBe(true);
    expect(canAccessLearnerBoards('parent')).toBe(false);
    expect(canAccessLearnerBoards('teacher')).toBe(false);
    expect(canAccessLearnerBoards('school_admin')).toBe(false);
  });

  it('only honours in-app next targets', () => {
    expect(isSafeNext('/skill-quest?grade=1')).toBe(true);
    expect(isSafeNext('//evil.example')).toBe(false);
    expect(isSafeNext('https://evil.example')).toBe(false);
    expect(isSafeNext(null)).toBe(false);
    expect(resolveNext('?next=%2Fpacks%2F1', 'parent')).toBe('/packs/1');
    expect(resolveNext('?next=https%3A%2F%2Fevil.example', 'parent')).toBe('/parent');
    expect(resolveNext('', 'teacher')).toBe('/teacher');
    expect(loginPathFor('/profile', '?tab=plans')).toBe('/login?next=%2Fprofile%3Ftab%3Dplans');
  });
});

describe('SessionProvider', () => {
  beforeEach(() => {
    api.authMe.mockReset();
    api.authLogout.mockReset();
  });

  it('resolves to authenticated with the user from /api/auth/me', async () => {
    api.authMe.mockResolvedValue({ loggedIn: true, user: { name: 'Amaan', role: 'student' } });
    render(<SessionProvider><Probe /></SessionProvider>);
    expect(screen.getByText('loading')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('authenticated:Amaan')).toBeInTheDocument());
    expect(api.authMe).toHaveBeenCalledWith({ skipCache: true });
  });

  it('re-validates when a legacy page announces an auth change', async () => {
    api.authMe.mockResolvedValueOnce({ loggedIn: false }).mockResolvedValueOnce({ loggedIn: true, user: { name: 'Zara', role: 'parent' } });
    render(<SessionProvider><Probe /></SessionProvider>);
    await waitFor(() => expect(screen.getByText('anonymous')).toBeInTheDocument());
    await announceAuthChange();
    await waitFor(() => expect(screen.getByText('authenticated:Zara')).toBeInTheDocument());
  });

  it('treats a 401 as anonymous', async () => {
    api.authMe.mockRejectedValue(Object.assign(new Error('401'), { status: 401 }));
    render(<SessionProvider><Probe /></SessionProvider>);
    await waitFor(() => expect(screen.getByText('anonymous')).toBeInTheDocument());
  });

  it('keeps a signed-in account when a later check cannot get through', async () => {
    api.authMe.mockResolvedValueOnce({ loggedIn: true, user: { name: 'Amaan', role: 'student' } });
    render(<SessionProvider><Probe /></SessionProvider>);
    await waitFor(() => expect(screen.getByText('authenticated:Amaan')).toBeInTheDocument());
    api.authMe.mockRejectedValueOnce(Object.assign(new Error('offline'), { transient: true }));
    await announceAuthChange();
    expect(screen.getByText('authenticated:Amaan')).toBeInTheDocument();
  });
});

describe('RequireAuth', () => {
  beforeEach(() => api.authMe.mockReset());

  function renderGuarded(path: string) {
    return render(
      <SessionProvider>
        <MemoryRouter initialEntries={[path]}>
          <Routes>
            <Route path="/login" element={<p>Login page</p>} />
            <Route element={<RequireAuth fallback={<p>Checking…</p>} />}>
              <Route path="/profile" element={<p>Profile page</p>} />
            </Route>
          </Routes>
        </MemoryRouter>
      </SessionProvider>,
    );
  }

  it('bounces anonymous visitors to /login with next', async () => {
    api.authMe.mockResolvedValue({ loggedIn: false });
    renderGuarded('/profile?tab=plans');
    expect(screen.getByText('Checking…')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Login page')).toBeInTheDocument());
  });

  it('renders the page for signed-in users', async () => {
    api.authMe.mockResolvedValue({ loggedIn: true, user: { name: 'Amaan' } });
    renderGuarded('/profile');
    await waitFor(() => expect(screen.getByText('Profile page')).toBeInTheDocument());
  });
});
