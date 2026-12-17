import { getProfile, updateProfile } from './profile.js';

const PENDING_KEY = 'rl_pending_friend_invite';
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function toBase64Url(str) {
  return btoa(unescape(encodeURIComponent(str)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(code) {
  const padded = String(code || '').replace(/-/g, '+').replace(/_/g, '/');
  const pad = padded.length % 4 === 0 ? '' : '='.repeat(4 - (padded.length % 4));
  return decodeURIComponent(escape(atob(padded + pad)));
}

export function encodeInvitePayload({ id, name }) {
  const raw = JSON.stringify({
    i: String(id || ''),
    n: String(name || 'Friend').slice(0, 48),
    v: 1,
  });
  return toBase64Url(raw);
}

export function decodeInvitePayload(code) {
  try {
    const data = JSON.parse(fromBase64Url(code));
    if (!data?.i) return null;
    return { id: String(data.i), name: String(data.n || 'Friend') };
  } catch {
    return null;
  }
}

export function buildInviteLink({ id, name }, origin = (typeof window !== 'undefined' ? window.location.origin : '')) {
  const code = encodeInvitePayload({ id, name });
  return `${origin}/invite/${code}`;
}

export function getInviteShareText(inviterName, link) {
  const who = inviterName || 'Your friend';
  return `${who} invited you to Resourceful Learning! Join and compete on the friends leaderboard:\n${link}`;
}

function randomCodeBody(length = 6) {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    const idx = Math.floor(Math.random() * CODE_ALPHABET.length);
    out += CODE_ALPHABET[idx];
  }
  return out;
}

/** Unique-looking private code, e.g. RL-K7M42P. Regenerating issues a new one. */
export function mintFriendCode() {
  return `RL-${randomCodeBody(6)}`;
}

export function isFriendCode(raw) {
  return /^RL-[A-Z2-9]{6}$/i.test(String(raw || '').trim());
}

export function normalizeFriendCode(raw) {
  return String(raw || '').trim().toUpperCase();
}

export function getFriendCode() {
  const cur = getProfile() || {};
  if (cur.friendCode && isFriendCode(cur.friendCode)) return normalizeFriendCode(cur.friendCode);
  const next = mintFriendCode();
  updateProfile({ friendCode: next });
  return next;
}

export function regenerateFriendCode() {
  const next = mintFriendCode();
  updateProfile({ friendCode: next });
  return next;
}

/** Accepted friends only — never the seed classmate directory. */
export function getFriendIds() {
  const list = getProfile()?.friends;
  return Array.isArray(list) ? list.map(String).filter(Boolean) : [];
}

export function getFriendMeta() {
  const meta = getProfile()?.friendMeta;
  return meta && typeof meta === 'object' ? meta : {};
}

export function getIncomingRequests() {
  const list = getProfile()?.friendIncoming;
  return Array.isArray(list) ? list : [];
}

export function getOutgoingRequests() {
  const list = getProfile()?.friendOutgoing;
  return Array.isArray(list) ? list : [];
}

export function getBlockedIds() {
  const list = getProfile()?.friendBlocked;
  return Array.isArray(list) ? list.map(String) : [];
}

export function allowFriendRequests() {
  return getProfile()?.allowFriendRequests !== false;
}

export function setAllowFriendRequests(on) {
  return updateProfile({ allowFriendRequests: Boolean(on) });
}

function personRecord(person) {
  return {
    id: String(person.id || '').trim(),
    name: String(person.name || person.username || 'Friend').slice(0, 48),
    username: String(person.username || '').slice(0, 32),
    avatar: person.avatar || '',
    xp: Number(person.xp || 0),
  };
}

export function getCustomFriendCount() {
  return getFriendIds().length;
}

export function addFriend({ id, name, username, avatar, xp }) {
  const friendId = String(id || '').trim();
  if (!friendId) return null;
  const cur = getProfile() || {};
  const friends = [...new Set([...(Array.isArray(cur.friends) ? cur.friends.map(String) : []), friendId])];
  const friendMeta = {
    ...(cur.friendMeta || {}),
    [friendId]: {
      name: String(name || cur.friendMeta?.[friendId]?.name || 'Friend').slice(0, 48),
      username: String(username || cur.friendMeta?.[friendId]?.username || '').slice(0, 32),
      avatar: avatar || cur.friendMeta?.[friendId]?.avatar || '',
      xp: Number(xp ?? cur.friendMeta?.[friendId]?.xp ?? 0),
      addedAt: Date.now(),
    },
  };
  const incoming = (Array.isArray(cur.friendIncoming) ? cur.friendIncoming : [])
    .filter((row) => String(row.id) !== friendId);
  const outgoing = (Array.isArray(cur.friendOutgoing) ? cur.friendOutgoing : [])
    .filter((row) => String(row.id) !== friendId);
  return updateProfile({ friends, friendMeta, friendIncoming: incoming, friendOutgoing: outgoing });
}

export function removeFriend(id) {
  const friendId = String(id || '').trim();
  if (!friendId) return getProfile();
  const cur = getProfile() || {};
  const friends = (Array.isArray(cur.friends) ? cur.friends : []).map(String).filter((x) => x !== friendId);
  const friendMeta = { ...(cur.friendMeta || {}) };
  delete friendMeta[friendId];
  return updateProfile({ friends, friendMeta });
}

export function blockUser(person) {
  const id = String(person?.id || person || '').trim();
  if (!id) return getProfile();
  const cur = getProfile() || {};
  const blocked = [...new Set([...(Array.isArray(cur.friendBlocked) ? cur.friendBlocked.map(String) : []), id])];
  const friends = (Array.isArray(cur.friends) ? cur.friends : []).map(String).filter((x) => x !== id);
  const friendMeta = { ...(cur.friendMeta || {}) };
  delete friendMeta[id];
  const incoming = (Array.isArray(cur.friendIncoming) ? cur.friendIncoming : [])
    .filter((row) => String(row.id) !== id);
  const outgoing = (Array.isArray(cur.friendOutgoing) ? cur.friendOutgoing : [])
    .filter((row) => String(row.id) !== id);
  return updateProfile({
    friends,
    friendMeta,
    friendIncoming: incoming,
    friendOutgoing: outgoing,
    friendBlocked: blocked,
  });
}

export function isBlocked(id) {
  return getBlockedIds().includes(String(id || ''));
}

/**
 * Send a request for an exact username or friend code. Never returns a directory of matches.
 * @returns {{ ok: true, status: 'sent' | 'accepted' | 'already' } | { ok: false, message: string }}
 */
export function sendFriendRequest(raw, me = {}) {
  const query = String(raw || '').trim();
  if (!query) return { ok: false, message: 'Enter a username or friend code.' };

  const myId = String(me.id || '').trim();
  const myCode = getFriendCode();
  const myName = String(me.name || '').trim().toLowerCase();
  const needle = query.toLowerCase();
  const asCode = normalizeFriendCode(query);

  if (isFriendCode(query) && asCode === myCode) {
    return { ok: false, message: 'That is your own friend code.' };
  }
  if (myName && needle === myName) {
    return { ok: false, message: 'That is your own username.' };
  }

  const decoded = (() => {
    const match = query.match(/\/invite\/([^/?#]+)/i);
    const code = match ? decodeURIComponent(match[1]) : query;
    return decodeInvitePayload(code);
  })();

  const target = decoded
    ? personRecord({ id: decoded.id, name: decoded.name })
    : isFriendCode(query)
      ? personRecord({ id: `code:${asCode}`, name: asCode, username: asCode })
      : /^[a-z0-9._-]{2,32}$/i.test(query)
        ? personRecord({ id: `user:${needle}`, name: query, username: needle })
        : null;

  if (!target?.id) {
    return { ok: false, message: 'Enter an exact username or friend code (for example RL-K7M42P).' };
  }
  if (myId && target.id === myId) {
    return { ok: false, message: 'That is your own account.' };
  }
  if (isBlocked(target.id)) {
    return { ok: false, message: 'You have blocked this student. They cannot send you requests.' };
  }
  if (getFriendIds().includes(target.id)) {
    return { ok: false, status: 'already', message: 'You are already friends.' };
  }

  const incoming = getIncomingRequests();
  const alreadyIn = incoming.find((row) => String(row.id) === target.id);
  if (alreadyIn) {
    addFriend(alreadyIn);
    return { ok: true, status: 'accepted', name: alreadyIn.name };
  }

  const outgoing = getOutgoingRequests();
  if (outgoing.some((row) => String(row.id) === target.id)) {
    return { ok: true, status: 'sent', name: target.name };
  }

  updateProfile({
    friendOutgoing: [...outgoing, target],
  });
  return { ok: true, status: 'sent', name: target.name };
}

export function acceptRequest(id) {
  const row = getIncomingRequests().find((item) => String(item.id) === String(id));
  if (!row) return null;
  if (isBlocked(row.id)) return null;
  addFriend(row);
  return row;
}

export function declineRequest(id) {
  const friendId = String(id || '');
  const incoming = getIncomingRequests().filter((row) => String(row.id) !== friendId);
  return updateProfile({ friendIncoming: incoming });
}

export function savePendingInvite(invite) {
  try {
    if (!invite?.id) {
      sessionStorage.removeItem(PENDING_KEY);
      return;
    }
    sessionStorage.setItem(PENDING_KEY, JSON.stringify({
      id: String(invite.id),
      name: String(invite.name || 'Friend'),
    }));
  } catch {
    /* ignore */
  }
}

export function getPendingInvite() {
  try {
    const raw = sessionStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data?.id) return null;
    return { id: String(data.id), name: String(data.name || 'Friend') };
  } catch {
    return null;
  }
}

export function clearPendingInvite() {
  try {
    sessionStorage.removeItem(PENDING_KEY);
  } catch {
    /* ignore */
  }
}

export function acceptInvite(invite, myUserId) {
  if (!invite?.id) return null;
  if (myUserId && String(invite.id) === String(myUserId)) return null;
  if (isBlocked(invite.id)) return null;
  addFriend(invite);
  clearPendingInvite();
  return invite;
}

export function consumePendingInvite(myUserId) {
  const pending = getPendingInvite();
  if (!pending) return null;
  return acceptInvite(pending, myUserId);
}

export async function copyText(text) {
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
  try {
    const el = document.createElement('textarea');
    el.value = value;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.left = '-9999px';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

export function openWhatsAppShare(text) {
  const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function shareInvite({ title, text, url }) {
  if (navigator.share) {
    try {
      await navigator.share({ title, text, url });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled';
    }
  }
  const ok = await copyText(url || text);
  return ok ? 'copied' : 'failed';
}
