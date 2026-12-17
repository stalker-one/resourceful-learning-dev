import { apiRequest } from '../../core/api';

export type PublicPeer = {
  displayName: string;
  avatarUrl: string | null;
};

export type FriendRow = PublicPeer & {
  id: string;
  xp?: number;
  createdAt?: string;
};

export type FriendsGraph = {
  me: {
    displayName: string;
    friendCode: string;
    friendRequestsEnabled: boolean;
  };
  friends: FriendRow[];
  incoming: FriendRow[];
  outgoing: FriendRow[];
};

export function loadFriends() {
  return apiRequest<FriendsGraph>('/api/friends');
}

export function lookupFriend(query: string) {
  return apiRequest<PublicPeer>(`/api/friends/lookup?q=${encodeURIComponent(query)}`);
}

export function sendFriendRequest(query: string) {
  return apiRequest<{ status: 'sent' | 'pending' | 'accepted'; peer: PublicPeer }>('/api/friends/requests', {
    method: 'POST',
    body: JSON.stringify({ query }),
  });
}

export function acceptFriendRequest(id: string) {
  return apiRequest<{ status: 'accepted'; peer: PublicPeer }>(`/api/friends/requests/${encodeURIComponent(id)}/accept`, {
    method: 'POST',
  });
}

export function declineFriendRequest(id: string) {
  return apiRequest<{ status: 'declined' }>(`/api/friends/requests/${encodeURIComponent(id)}/decline`, {
    method: 'POST',
  });
}

export function removeFriendship(id: string) {
  return apiRequest<{ status: 'removed' }>(`/api/friends/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export function blockFriendship(id: string) {
  return apiRequest<{ status: 'blocked' }>(`/api/friends/${encodeURIComponent(id)}/block`, { method: 'POST' });
}

export function regenerateFriendCode() {
  return apiRequest<{ friendCode: string }>('/api/friends/code/regenerate', { method: 'POST' });
}

export function updateDisplayName(displayName: string) {
  return apiRequest<{ displayName: string }>('/api/friends/profile', {
    method: 'PATCH',
    body: JSON.stringify({ displayName }),
  });
}

export async function copyText(text: string): Promise<boolean> {
  const value = String(text || '');
  if (!value) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* fall through */
  }
  return false;
}

export async function shareFriendCode(code: string): Promise<'shared' | 'copied' | 'failed' | 'cancelled'> {
  if (navigator.share) {
    try {
      await navigator.share({ title: 'Add me on Resourceful Learning', text: `Add me with my friend code ${code}` });
      return 'shared';
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return 'cancelled';
    }
  }
  return (await copyText(code)) ? 'copied' : 'failed';
}
