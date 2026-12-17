/** @vitest-environment jsdom */
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  loadFriends: vi.fn(),
  sendFriendRequest: vi.fn(),
  acceptFriendRequest: vi.fn(),
  declineFriendRequest: vi.fn(),
  removeFriendship: vi.fn(),
  blockFriendship: vi.fn(),
  regenerateFriendCode: vi.fn(),
  copyText: vi.fn().mockResolvedValue(true),
  shareFriendCode: vi.fn().mockResolvedValue('copied'),
}));

vi.mock('../friendsApi', () => api);

import { FriendsPanel } from '../components/FriendsPanel';

const graph = {
  me: { displayName: 'MathsMaster24', friendCode: 'RL-K7M42P', friendRequestsEnabled: true },
  friends: [] as Array<{ id: string; displayName: string; avatarUrl: string | null; xp?: number }>,
  incoming: [] as Array<{ id: string; displayName: string; avatarUrl: string | null }>,
  outgoing: [] as Array<{ id: string; displayName: string; avatarUrl: string | null }>,
};

beforeEach(() => {
  api.loadFriends.mockResolvedValue({ ...graph, friends: [], incoming: [], outgoing: [] });
  api.sendFriendRequest.mockResolvedValue({ status: 'sent', peer: { displayName: 'ScienceNinja', avatarUrl: null } });
  api.acceptFriendRequest.mockResolvedValue({ status: 'accepted', peer: { displayName: 'QuizQueen', avatarUrl: null } });
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

describe('FriendsPanel', () => {
  it('shows a private friend code and has no classmate directory', async () => {
    render(<FriendsPanel />);
    expect(await screen.findByText('RL-K7M42P')).toBeVisible();
    expect(screen.queryByPlaceholderText('Search classmates…')).toBeNull();
    expect(screen.queryByText('Noah')).toBeNull();
    expect(screen.getByText(/No friends yet/)).toBeVisible();
  });

  it('sends a request for an exact username', async () => {
    const user = userEvent.setup();
    render(<FriendsPanel />);
    await screen.findByText('RL-K7M42P');
    await user.click(screen.getByRole('tab', { name: 'Add Friend' }));
    await user.type(screen.getByLabelText('Username or friend code'), 'ScienceNinja');
    await user.click(screen.getByRole('button', { name: 'Send Request' }));
    await waitFor(() => expect(api.sendFriendRequest).toHaveBeenCalledWith('ScienceNinja'));
    expect(await screen.findByRole('status')).toHaveTextContent(/Friend request sent/);
  });

  it('accepts a pending request', async () => {
    const user = userEvent.setup();
    api.loadFriends
      .mockResolvedValueOnce({
        ...graph,
        incoming: [{ id: 'req-1', displayName: 'QuizQueen', avatarUrl: null }],
      })
      .mockResolvedValue({
        ...graph,
        friends: [{ id: 'bond-1', displayName: 'QuizQueen', avatarUrl: null, xp: 1250 }],
        incoming: [],
      });
    render(<FriendsPanel />);
    expect(await screen.findByText('QuizQueen')).toBeVisible();
    await user.click(screen.getAllByRole('button', { name: 'Accept' })[0]);
    await waitFor(() => expect(api.acceptFriendRequest).toHaveBeenCalledWith('req-1'));
  });

  it('hides add-friend when requests are disabled', async () => {
    api.loadFriends.mockResolvedValue({
      ...graph,
      me: { ...graph.me, friendRequestsEnabled: false },
    });
    render(<FriendsPanel />);
    await screen.findByText('RL-K7M42P');
    await userEvent.setup().click(screen.getByRole('tab', { name: 'Add Friend' }));
    expect(screen.getByText(/turned off friend requests/i)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Send Request' })).toBeDisabled();
  });
});
