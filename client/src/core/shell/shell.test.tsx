import { render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SessionProvider } from '../session';
import { AdminShell, FocusedLayout, ProductLayout, buildAdminNav, buildLearnerNav, userMenuItemsFor } from './index';

const api = vi.hoisted(() => ({
  authMe: vi.fn(),
  authLogout: vi.fn().mockResolvedValue({}),
  adminMe: vi.fn(),
  adminLogout: vi.fn().mockResolvedValue({}),
  getSkillQuestSummary: vi.fn().mockResolvedValue({ totalPoints: 1240 }),
  resolveAssetUrl: (url: string) => url,
}));
vi.mock('../../utils/api.js', () => api);
// The legacy marketing chrome needs ResizeObserver and network; stubs are enough to prove which frame renders.
vi.mock('../../components/Navbar.jsx', () => ({ default: () => <div>Marketing navbar</div> }));
vi.mock('../../components/Footer.jsx', () => ({ default: () => <div>Marketing footer</div> }));

describe('nav builders', () => {
  it('learner nav is the five core destinations, with the tools gathered under the last', () => {
    const items = buildLearnerNav([
      { label: 'Worksheet Builder', path: '/tools/worksheets', featureKey: 'worksheet-builder', enabled: false },
      { label: 'Test Me in 5', path: '/tools/test-me', featureKey: 'test-me', enabled: true },
    ]);
    expect(items.map((item) => item.label)).toEqual([
      'Home', 'Skills Quest', 'Resources', 'Past Papers', 'Tools & Games',
    ]);
    // A tool whose flag is off keeps its place in the menu and says so.
    const tools = items[4].children ?? [];
    expect(tools.map((item) => item.label)).toEqual(['View all tools', 'Worksheet Builder', 'Test Me in 5']);
    expect(tools[1]).toMatchObject({ to: '/tools/worksheets', comingSoon: true });
    expect(tools[2]).toMatchObject({ to: '/tools/test-me', comingSoon: false });
  });

  it('points the Tools entry at the hub the registry gives it', () => {
    const items = buildLearnerNav([
      { label: 'Tools & Games', path: '/tools', featureKey: 'tools-hub', enabled: true },
      { label: 'Worksheets', path: '/worksheets', featureKey: 'worksheet-builder', enabled: true },
    ]);
    const entry = items.find((item) => item.label === 'Tools & Games');
    expect(entry).toMatchObject({ to: '/tools' });
    // The hub is the "View all" link, not a second row in its own menu.
    expect((entry?.children ?? []).map((item) => item.to)).toEqual(['/tools', '/worksheets']);
  });

  it('admin nav points at the split admin pages and appends registry tools', () => {
    const items = buildAdminNav([{ label: 'Tools Hub', path: '/admin/tools-hub', featureKey: 'tools-hub', enabled: true }]);
    expect(items.find((item) => item.label === 'Metrics')).toMatchObject({ to: '/admin/dashboard', end: true });
    expect(items.find((item) => item.label === 'Users & roles')).toMatchObject({ to: '/admin/users' });
    expect(items.find((item) => item.label === 'Schools')).toMatchObject({ comingSoon: true });
    expect(items.at(-1)).toMatchObject({ label: 'Tools Hub', to: '/admin/tools-hub' });
  });

  it('parents and teachers use their hubs from the account menu, not learner boards', () => {
    expect(userMenuItemsFor('student').some((item) => item.id === 'profile')).toBe(true);
    expect(userMenuItemsFor('parent').map((item) => item.id)).toEqual(
      expect.arrayContaining(['family', 'settings', 'help']),
    );
    expect(userMenuItemsFor('parent').some((item) => item.id === 'leaderboard')).toBe(true);
    expect(userMenuItemsFor('parent').some((item) => item.id === 'profile')).toBe(false);
  });

  it('offers billing or the upsell, never both', () => {
    // The screen that prompted this: a parent on Family Access was shown "Unlock Premium"
    // alongside "Subscription & Billing" — one invites them to buy what they already have.
    const paying = userMenuItemsFor('parent', true, true).map((item) => item.id);
    expect(paying).toContain('billing');
    expect(paying).not.toContain('unlock-premium');

    const free = userMenuItemsFor('parent', true, false);
    expect(free.map((item) => item.id)).toContain('unlock-premium');
    expect(free.map((item) => item.id)).not.toContain('billing');
    // Parents pick a plan on their own hub's picker, which knows about child profiles.
    expect(free.find((item) => item.id === 'unlock-premium')).toMatchObject({
      label: 'Unlock Premium',
      to: '/parent/subscription',
    });
    expect(userMenuItemsFor('student', true, false).find((item) => item.id === 'unlock-premium')).toMatchObject({
      to: '/pricing',
    });

    // Unknown is treated as "on a plan": the answer arrives a moment later, and flashing the
    // upsell at a paying customer on every page load is the worse guess.
    expect(userMenuItemsFor('teacher').map((item) => item.id)).toContain('billing');
    expect(userMenuItemsFor('teacher').some((item) => item.id === 'leaderboard')).toBe(true);
    expect(userMenuItemsFor('teacher').find((item) => item.id === 'teacher-home')).toMatchObject({
      label: 'Teacher home',
      to: '/teacher',
    });
    expect(userMenuItemsFor('teacher').some((item) => item.id === 'admin')).toBe(false);
    expect(userMenuItemsFor('teacher').some((item) => item.id === 'profile')).toBe(false);
    expect(userMenuItemsFor('school_admin').map((item) => item.id)).toEqual(
      expect.arrayContaining(['school-home', 'settings', 'help']),
    );
    expect(userMenuItemsFor('school_admin').some((item) => item.id === 'leaderboard')).toBe(false);
    expect(userMenuItemsFor('school_admin').some((item) => item.id === 'admin')).toBe(false);
    expect(userMenuItemsFor('platform_admin').some((item) => item.id === 'admin')).toBe(true);
    expect(userMenuItemsFor('platform_admin').find((item) => item.id === 'profile')).toMatchObject({ to: '/profile' });
    expect(userMenuItemsFor('platform_admin').find((item) => item.id === 'rewards')).toMatchObject({ to: '/rewards' });
    expect(userMenuItemsFor('platform_admin').find((item) => item.id === 'leaderboard')).toMatchObject({ to: '/leaderboard' });
  });
});

function renderApp(path: string, state?: Record<string, unknown>) {
  return render(
    <SessionProvider>
      <MemoryRouter initialEntries={[{ pathname: path, state }]}>
        <Routes>
          <Route path="/" element={<p>Home page</p>} />
          <Route path="/login" element={<p>Login page</p>} />
          <Route element={<ProductLayout />}>
            <Route path="/skill-quest" element={<p>Skill Quest page</p>} />
          </Route>
          <Route element={<FocusedLayout title="Quiz" exitTo="/skill-quest" />}>
            <Route path="/quiz/:id" element={<p>Quiz page</p>} />
          </Route>
          <Route path="/admin/login" element={<p>Admin login</p>} />
          <Route element={<AdminShell />}>
            <Route path="/admin/dashboard" element={<p>Dashboard page</p>} />
          </Route>
        </Routes>
      </MemoryRouter>
    </SessionProvider>,
  );
}

describe('ProductLayout', () => {
  beforeEach(() => {
    api.authMe.mockReset();
    api.authLogout.mockClear();
  });

  it('keeps the marketing frame for logged-out visitors', async () => {
    api.authMe.mockResolvedValue({ loggedIn: false });
    renderApp('/skill-quest');
    await waitFor(() => expect(screen.getByText('Marketing navbar')).toBeInTheDocument());
    expect(screen.getByText('Skill Quest page')).toBeInTheDocument();
    expect(screen.getByText('Marketing footer')).toBeInTheDocument();
    expect(screen.queryByRole('banner')).not.toBeInTheDocument();
  });

  it('keeps one navbar whether or not the visitor is signed in', async () => {
    // #226: the learner used to cross a seam between "the site" and "the app" at sign-in. Now the
    // brand bar carries the tools dropdown, the streak and the XP, and it is the only bar there is.
    api.authMe.mockResolvedValue({ loggedIn: true, user: { name: 'Amaan Khan', role: 'student' } });
    renderApp('/skill-quest');
    await waitFor(() => expect(screen.getByText('Skill Quest page')).toBeInTheDocument());
    expect(screen.getByText('Marketing navbar')).toBeInTheDocument();
    // The app shell's own bar is gone, so there is no second banner to tab through.
    expect(screen.queryByRole('navigation', { name: 'Primary' })).not.toBeInTheDocument();
  });
});

describe('FocusedLayout', () => {
  beforeEach(() => api.authMe.mockReset());

  it('wraps runners in the focused shell with a way back', async () => {
    api.authMe.mockResolvedValue({ loggedIn: true, user: { name: 'Amaan' } });
    renderApp('/quiz/7', {
      returnTo: '/packs?view=skillquest&grade=g1&subject=s1#skill-quest',
      title: 'Fractions quiz',
    });
    await waitFor(() => expect(screen.getByRole('banner')).toBeInTheDocument());
    expect(screen.getByText('Fractions quiz')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Exit' })).toHaveAttribute(
      'href',
      '/packs?view=skillquest&grade=g1&subject=s1#skill-quest',
    );
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.getByText('Quiz page')).toBeInTheDocument();
  });
});

describe('AdminShell', () => {
  beforeEach(() => {
    api.authMe.mockResolvedValue({ loggedIn: false });
    api.adminMe.mockReset();
  });

  it('redirects to the admin login when there is no admin session', async () => {
    api.adminMe.mockRejectedValue(new Error('401'));
    renderApp('/admin/dashboard');
    await waitFor(() => expect(screen.getByText('Admin login')).toBeInTheDocument());
  });

  it('renders the sidebar console with the admin nav once authenticated', async () => {
    api.adminMe.mockResolvedValue({ loggedIn: true, userId: 'u1' });
    renderApp('/admin/dashboard');
    await waitFor(() => expect(screen.getByText('Dashboard page')).toBeInTheDocument());
    const rail = screen.getByRole('navigation', { name: 'Admin' });
    expect(within(rail).getByRole('link', { name: 'Metrics' })).toHaveAttribute('aria-current', 'page');
    expect(within(rail).getByRole('link', { name: 'Content Manager' })).toHaveAttribute('href', '/admin/content');
    expect(within(rail).getByRole('link', { name: /Tools Hub/ })).toHaveTextContent('Coming soon');
    expect(screen.getByRole('link', { name: /View site/ })).toHaveAttribute('href', '/');
  });
});
