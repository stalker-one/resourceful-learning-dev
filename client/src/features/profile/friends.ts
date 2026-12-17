import {
  acceptRequest,
  allowFriendRequests,
  blockUser,
  declineRequest,
  getBlockedIds,
  getFriendCode,
  getFriendIds,
  getFriendMeta,
  getIncomingRequests,
  getOutgoingRequests,
  regenerateFriendCode,
  removeFriend,
  sendFriendRequest,
} from '../../utils/friends.js';

export type FriendPerson = {
  id: string;
  name: string;
  username?: string;
  yearGroup?: string;
  avatar?: string;
  xp?: number;
};

function displayName(row: { name?: string; username?: string }): string {
  return String(row.name || row.username || 'Friend');
}

export function currentFriends(): FriendPerson[] {
  const meta = getFriendMeta() as Record<string, { name?: string; username?: string; avatar?: string; xp?: number }>;
  return getFriendIds().map((id: string) => ({
    id,
    name: displayName(meta[id] || {}),
    username: meta[id]?.username,
    avatar: meta[id]?.avatar,
    xp: Number(meta[id]?.xp || 0),
  }));
}

export function incomingRequests(): FriendPerson[] {
  const blocked = new Set(getBlockedIds().map(String));
  return getIncomingRequests()
    .filter((row: FriendPerson) => !blocked.has(String(row.id)))
    .map((row: FriendPerson) => ({
      id: String(row.id),
      name: displayName(row),
      username: row.username,
      avatar: row.avatar,
      xp: Number(row.xp || 0),
    }));
}

export function outgoingRequests(): FriendPerson[] {
  return getOutgoingRequests().map((row: FriendPerson) => ({
    id: String(row.id),
    name: displayName(row),
    username: row.username,
  }));
}

export function blockedIds(): string[] {
  return getBlockedIds();
}

export function myFriendCode(): string {
  return getFriendCode();
}

export function rotateFriendCode(): string {
  return regenerateFriendCode();
}

export function requestsAllowed(): boolean {
  return allowFriendRequests();
}

export function requestFriend(query: string, me: { id?: string; name?: string }) {
  return sendFriendRequest(query, me);
}

export function acceptIncoming(id: string) {
  return acceptRequest(id);
}

export function declineIncoming(id: string) {
  return declineRequest(id);
}

export function dropFriend(id: string) {
  return removeFriend(id);
}

export function blockFriend(person: FriendPerson) {
  return blockUser(person);
}
