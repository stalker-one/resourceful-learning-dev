import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { NotificationsButton } from './NotificationsButton';
import { StreakPill, XpPill } from './Pills';
import { SearchBar } from './SearchBar';
import { UserMenu } from './UserMenu';

describe('SearchBar', () => {
  it('submits the trimmed term and ignores empty input', async () => {
    const onSearch = vi.fn();
    render(<SearchBar onSearch={onSearch} />);
    const input = screen.getByRole('searchbox', { name: 'Search' });
    await userEvent.type(input, '{Enter}');
    expect(onSearch).not.toHaveBeenCalled();
    await userEvent.type(input, '  fractions {Enter}');
    expect(onSearch).toHaveBeenCalledWith('fractions');
    expect(screen.getByRole('search')).toBeInTheDocument();
  });
});

describe('NotificationsButton', () => {
  it('announces the unread count and opens an empty-state popover', async () => {
    render(<NotificationsButton />);
    const bell = screen.getByRole('button', { name: 'Notifications' });
    await userEvent.click(bell);
    expect(screen.getByRole('dialog', { name: 'Notifications' })).toHaveTextContent('No notifications yet');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bell).toHaveFocus();
  });

  it('lists items when there are some', async () => {
    render(<NotificationsButton items={[{ id: '1', title: 'Quiz marked', meta: '2h ago' }, { id: '2', title: 'New pack' }]} />);
    await userEvent.click(screen.getByRole('button', { name: 'Notifications, 2 unread' }));
    const dialog = screen.getByRole('dialog', { name: 'Notifications' });
    expect(within(dialog).getAllByRole('listitem')).toHaveLength(2);
    expect(dialog).toHaveTextContent('2h ago');
  });
});

describe('pills', () => {
  it('read as streak days and formatted XP', () => {
    render(<><StreakPill count={7} /><XpPill points={1240} /></>);
    expect(screen.getByRole('img', { name: 'Day streak: 7' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '1,240 XP' })).toBeInTheDocument();
  });

  it('never goes negative', () => {
    render(<><StreakPill count={-3} /><XpPill points={-10} /></>);
    expect(screen.getByRole('img', { name: 'Day streak: 0' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: '0 XP' })).toBeInTheDocument();
  });
});

describe('UserMenu', () => {
  const items = [
    { id: 'profile', label: 'My profile', to: '/profile' },
    { id: 'switch', label: 'Switch child', disabled: true, badge: 'Soon' },
    { id: 'help', label: 'Help', onSelect: vi.fn() },
  ];

  function setup(onSignOut = vi.fn()) {
    render(
      <MemoryRouter>
        <UserMenu name="Amaan Khan" caption="Student" items={items} onSignOut={onSignOut} />
      </MemoryRouter>,
    );
    return onSignOut;
  }

  it('shows how far through the level the account is, when it is given one', async () => {
    // #330: the design puts a bar under the name. The menu is told a percentage and a sentence —
    // it does not know what a level is, and should not have to.
    render(
      <MemoryRouter>
        <UserMenu
          name="Amaan Khan"
          caption="Student · Level 2"
          progress={{ percent: 50, label: '50 / 100 XP to Level 3' }}
          items={items}
        />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Account menu for Amaan Khan' }));
    expect(screen.getByText('Student · Level 2')).toBeInTheDocument();
    expect(screen.getByText('50 / 100 XP to Level 3')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '50');
  });

  it('opens a menu with the account header, moves focus with arrows and signs out', async () => {
    const onSignOut = setup();
    const trigger = screen.getByRole('button', { name: 'Account menu for Amaan Khan' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    await userEvent.click(trigger);
    const menu = screen.getByRole('menu', { name: 'Account' });
    expect(menu).toHaveTextContent('Amaan Khan');
    expect(menu).toHaveTextContent('Student');
    expect(within(menu).getByRole('menuitem', { name: 'My profile' })).toHaveFocus();
    expect(within(menu).getByRole('menuitem', { name: /Switch child/ })).toHaveAttribute('aria-disabled', 'true');
    await userEvent.keyboard('{ArrowDown}');
    expect(within(menu).getByRole('menuitem', { name: 'Help' })).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(within(menu).getByRole('menuitem', { name: 'Log out' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onSignOut).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes on Escape and returns focus to the trigger', async () => {
    setup();
    const trigger = screen.getByRole('button', { name: 'Account menu for Amaan Khan' });
    await userEvent.click(trigger);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it('runs an action item and closes', async () => {
    setup();
    await userEvent.click(screen.getByRole('button', { name: 'Account menu for Amaan Khan' }));
    await userEvent.click(screen.getByRole('menuitem', { name: 'Help' }));
    expect(items[2].onSelect).toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('renders Rewards Centre as a route link and closes after choosing it', async () => {
    render(
      <MemoryRouter>
        <UserMenu
          name="Amaan Khan"
          caption="Student"
          items={[{ id: 'rewards', label: 'Rewards Centre', to: '/rewards' }]}
        />
      </MemoryRouter>,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Account menu for Amaan Khan' }));
    const item = screen.getByRole('menuitem', { name: 'Rewards Centre' });
    expect(item).toHaveAttribute('href', '/rewards');
    await userEvent.click(item);
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
