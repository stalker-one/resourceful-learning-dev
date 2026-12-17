import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppShell } from './AppShell';
import { isShellItemActive, type ShellNavItem } from './navMatch';

const nav: ShellNavItem[] = [
  { label: 'Home', to: '/' },
  { label: 'Skills Quest', to: '/skill-quest' },
  { label: 'Worksheet Builder', to: '/tools/worksheets', comingSoon: true, secondary: true },
];

function renderAt(path: string, ui: React.ReactElement) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="*" element={ui} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AppShell', () => {
  it('top variant exposes skip link, banner, navigation and main landmarks', () => {
    renderAt('/skill-quest', <AppShell nav={nav} widgets={<span>widgets</span>}><p>Page</p></AppShell>);
    expect(screen.getByRole('link', { name: 'Skip to content' })).toHaveAttribute('href', '#main');
    expect(screen.getByRole('banner')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Primary' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveAttribute('id', 'main');
    expect(screen.getByText('Page')).toBeInTheDocument();
  });

  it('marks the current route and badges features that are not live yet', () => {
    renderAt('/skill-quest', <AppShell nav={nav}><p>Page</p></AppShell>);
    const primary = screen.getByRole('navigation', { name: 'Primary' });
    expect(within(primary).getByRole('link', { name: 'Skills Quest' })).toHaveAttribute('aria-current', 'page');
    expect(within(primary).getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current');
    expect(within(primary).getByRole('link', { name: /Worksheet Builder/ })).toHaveTextContent('Coming soon');
    // Secondary items are flagged for the horizontal bar to hide (drawer/rail still list them).
    expect(within(primary).getByRole('link', { name: /Worksheet Builder/ }).closest('li')?.className).toContain('navSecondary');
    expect(within(primary).getByRole('link', { name: 'Home' }).closest('li')?.className).not.toContain('navSecondary');
  });

  it('opens the nav in a drawer from the menu button and closes it after choosing a link', async () => {
    renderAt('/', <AppShell nav={nav} drawerExtra={<input aria-label="Search" />}><p>Page</p></AppShell>);
    await userEvent.click(screen.getByRole('button', { name: 'Open menu' }));
    const drawer = screen.getByRole('dialog', { name: 'Menu' });
    expect(within(drawer).getByRole('textbox', { name: 'Search' })).toBeInTheDocument();
    await userEvent.click(within(drawer).getByRole('link', { name: 'Skills Quest' }));
    expect(screen.queryByRole('dialog', { name: 'Menu' })).not.toBeInTheDocument();
  });

  it('sidebar variant renders the rail nav, brand caption and rail footer', () => {
    renderAt('/admin/dashboard', (
      <AppShell variant="sidebar" nav={[{ label: 'Metrics', to: '/admin/dashboard' }]} navLabel="Admin" brandCaption="Admin" brandHref="/admin/dashboard" railFooter={<button>Log out</button>}>
        <p>Console</p>
      </AppShell>
    ));
    expect(screen.getByRole('complementary')).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Admin' })).toBeInTheDocument();
    // Brand renders in the rail and again in the mobile header; CSS shows one at a time.
    expect(screen.getAllByText('Admin').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Log out' })).toBeInTheDocument();
    expect(screen.getByRole('main')).toHaveTextContent('Console');
  });

  it('sidebar variant collapses the rail and restores it', async () => {
    window.localStorage.removeItem('adminShellRailCollapsed');
    renderAt('/admin/dashboard', (
      <AppShell variant="sidebar" nav={[{ label: 'Metrics', to: '/admin/dashboard' }]} navLabel="Admin" brandCaption="Admin" brandHref="/admin/dashboard" railFooter={<button>Log out</button>}>
        <p>Console</p>
      </AppShell>
    ));
    const shell = document.querySelector('[data-variant="sidebar"]');
    expect(shell).toHaveAttribute('data-rail-collapsed', 'false');
    await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }));
    expect(shell).toHaveAttribute('data-rail-collapsed', 'true');
    expect(window.localStorage.getItem('adminShellRailCollapsed')).toBe('1');
    expect(screen.getByRole('link', { name: 'Metrics' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Expand sidebar' }));
    expect(shell).toHaveAttribute('data-rail-collapsed', 'false');
  });

  it('focused variant shows the title and exit control and no navigation', () => {
    renderAt('/quiz/1', <AppShell variant="focused" nav={nav} title="Fractions quiz" exit={<a href="/skill-quest">Exit</a>}><p>Runner</p></AppShell>);
    expect(screen.getByText('Fractions quiz')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Exit' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Open menu' })).not.toBeInTheDocument();
  });
});

describe('isShellItemActive', () => {
  it('matches exact root, nested paths and custom tab matchers', () => {
    expect(isShellItemActive({ label: 'Home', to: '/' }, { pathname: '/', search: '' })).toBe(true);
    expect(isShellItemActive({ label: 'Home', to: '/' }, { pathname: '/packs', search: '' })).toBe(false);
    expect(isShellItemActive({ label: 'Resources', to: '/packs' }, { pathname: '/packs/42', search: '' })).toBe(true);
    expect(isShellItemActive({ label: 'Packs', to: '/admin/packs', end: true }, { pathname: '/admin/packs/42', search: '' })).toBe(false);
    const users = { label: 'Users', to: '/admin/dashboard?tab=Users', isActive: ({ search }: { search: string }) => search.includes('tab=Users') };
    expect(isShellItemActive(users, { pathname: '/admin/dashboard', search: '?tab=Users' })).toBe(true);
    expect(isShellItemActive(users, { pathname: '/admin/dashboard', search: '' })).toBe(false);
  });
});


describe('a nav entry with children (#226)', () => {
  const withMenu: ShellNavItem[] = [
    { label: 'Home', to: '/' },
    {
      label: 'Tools & Games',
      to: '/tools',
      children: [
        { label: 'View all tools', to: '/tools' },
        { label: 'Worksheet Builder', to: '/worksheets/new' },
        { label: 'Word Quest', to: '/tools/word-quest', comingSoon: true },
      ],
    },
  ];

  it('opens on click, lists the tools, and closes when one is chosen', async () => {
    const user = userEvent.setup();
    renderAt('/', <AppShell variant="top" nav={withMenu}>page</AppShell>);

    const trigger = screen.getByRole('button', { name: /Tools & Games/ });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    await user.click(trigger);
    expect(trigger).toHaveAttribute('aria-expanded', 'true');
    const menu = screen.getByRole('list', { name: 'Tools & Games' });
    expect(within(menu).getByRole('link', { name: 'View all tools' })).toBeInTheDocument();
    expect(within(menu).getByRole('link', { name: /Word Quest/ })).toHaveTextContent('Coming soon');

    await user.click(within(menu).getByRole('link', { name: 'Worksheet Builder' }));
    expect(screen.queryByRole('list', { name: 'Tools & Games' })).not.toBeInTheDocument();
  });

  it('closes on Escape and hands focus back to the trigger', async () => {
    const user = userEvent.setup();
    renderAt('/', <AppShell variant="top" nav={withMenu}>page</AppShell>);

    const trigger = screen.getByRole('button', { name: /Tools & Games/ });
    await user.click(trigger);
    await user.keyboard('{Escape}');

    expect(screen.queryByRole('list', { name: 'Tools & Games' })).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('marks the group current when the page inside it is open', () => {
    renderAt('/worksheets/new', <AppShell variant="top" nav={withMenu}>page</AppShell>);
    expect(screen.getByRole('button', { name: /Tools & Games/ })).toHaveAttribute('aria-current', 'page');
  });
});

