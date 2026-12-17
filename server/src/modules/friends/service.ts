import { isValidObjectId, Types } from 'mongoose';
import type { Cache } from '../../core/cache/index.js';
import { AppError } from '../../core/errors/index.js';
import {
  allocateFriendCode,
  assertDisplayName,
  displayNameKey,
  displayNameTaken,
  ensureStudentIdentity,
  isFriendCode,
  normalizeFriendCode,
} from '../../core/identity/index.js';
import User from '../../legacy/models/User.js';
import { FriendBlock, FriendRequest, Friendship, orderedPair } from './model.js';

const LOOKUP_LIMIT = 30;
const REQUEST_LIMIT = 10;
const WINDOW_SEC = 60;

type LeanStudent = {
  _id: Types.ObjectId;
  name?: string | null;
  email?: string | null;
  role?: string | null;
  displayName?: string | null;
  displayNameKey?: string | null;
  friendCode?: string | null;
  friendRequestsEnabled?: boolean | null;
  avatarIcon?: string | null;
};

export type PublicPeer = {
  displayName: string;
  avatarUrl: string | null;
};

function publicPeer(user: { displayName?: string | null; avatarIcon?: string | null }): PublicPeer {
  return {
    displayName: String(user.displayName || 'Student'),
    avatarUrl: user.avatarIcon || null,
  };
}

function genericUnavailable(): AppError {
  return new AppError('FRIENDS_UNAVAILABLE', 404, 'No student matches that username or friend code.');
}

function genericRefuse(): AppError {
  return new AppError('FRIENDS_REFUSED', 409, 'Could not send that request.');
}

export async function hitRateLimit(cache: Cache, userId: string, action: 'lookup' | 'request'): Promise<void> {
  const key = `friends:rl:${action}:${userId}`;
  const count = (await cache.get<number>(key)) ?? 0;
  const cap = action === 'lookup' ? LOOKUP_LIMIT : REQUEST_LIMIT;
  if (count >= cap) {
    throw new AppError('FRIENDS_RATE_LIMIT', 429, 'Too many friend actions. Try again in a minute.');
  }
  await cache.set(key, count + 1, WINDOW_SEC);
}

async function loadStudent(id: string): Promise<LeanStudent | null> {
  if (!isValidObjectId(id)) return null;
  const user = (await User.findById(id).lean()) as LeanStudent | null;
  if (!user || (user.role && user.role !== 'student')) return null;
  return user;
}

export async function identityFor(userId: string) {
  const user = await User.findById(userId);
  if (!user || user.role !== 'student') {
    throw new AppError('FRIENDS_STUDENT_ONLY', 403, 'Friend codes are for student accounts.');
  }
  const identity = await ensureStudentIdentity(user);
  return {
    displayName: identity?.displayName || String(user.displayName),
    friendCode: identity?.friendCode || String(user.friendCode),
    friendRequestsEnabled: user.friendRequestsEnabled !== false,
  };
}

async function findByQuery(raw: string): Promise<LeanStudent | null> {
  const query = String(raw || '').trim();
  if (isFriendCode(query)) {
    return (await User.findOne({ friendCode: normalizeFriendCode(query), role: 'student' }).lean()) as LeanStudent | null;
  }
  const key = displayNameKey(query);
  if (!key) return null;
  return (await User.findOne({ displayNameKey: key, role: 'student' }).lean()) as LeanStudent | null;
}

async function isBlockedEither(a: string, b: string): Promise<boolean> {
  const row = await FriendBlock.findOne({
    $or: [
      { blockerId: a, blockedId: b },
      { blockerId: b, blockedId: a },
    ],
  })
    .select('_id')
    .lean();
  return Boolean(row);
}

async function areFriends(a: string, b: string): Promise<boolean> {
  const pair = orderedPair(a, b);
  const row = await Friendship.findOne(pair).select('_id').lean();
  return Boolean(row);
}

export async function lookupPeer(actorId: string, raw: string): Promise<PublicPeer> {
  const target = await findByQuery(raw);
  if (!target) throw genericUnavailable();
  const id = String(target._id);
  if (id === actorId) throw new AppError('FRIENDS_SELF', 400, 'That is your own account.');
  if (await isBlockedEither(actorId, id)) throw genericUnavailable();
  const identity = await ensureStudentIdentity(target);
  return publicPeer({ displayName: identity?.displayName || target.displayName, avatarIcon: target.avatarIcon });
}

export async function sendRequest(actorId: string, raw: string) {
  const me = await loadStudent(actorId);
  if (!me) throw new AppError('FRIENDS_STUDENT_ONLY', 403, 'Friend requests are for student accounts.');
  const target = await findByQuery(raw);
  if (!target) throw genericRefuse();
  const otherId = String(target._id);
  if (otherId === actorId) throw new AppError('FRIENDS_SELF', 400, 'That is your own account.');
  if (await isBlockedEither(actorId, otherId)) throw genericRefuse();
  if (target.friendRequestsEnabled === false) throw genericRefuse();
  if (await areFriends(actorId, otherId)) throw genericRefuse();

  const incoming = await FriendRequest.findOne({
    senderId: otherId,
    recipientId: actorId,
    status: 'pending',
  });
  if (incoming) {
    return acceptRequest(actorId, String(incoming._id));
  }

  const existing = await FriendRequest.findOne({
    senderId: actorId,
    recipientId: otherId,
    status: 'pending',
  });
  if (existing) {
    const identity = await ensureStudentIdentity(target);
    return { status: 'pending' as const, peer: publicPeer({ displayName: identity?.displayName || target.displayName, avatarIcon: target.avatarIcon }) };
  }

  await FriendRequest.create({ senderId: actorId, recipientId: otherId, status: 'pending' });
  const identity = await ensureStudentIdentity(target);
  return { status: 'sent' as const, peer: publicPeer({ displayName: identity?.displayName || target.displayName, avatarIcon: target.avatarIcon }) };
}

async function loadOwnedPending(actorId: string, requestId: string, as: 'recipient' | 'sender') {
  if (!isValidObjectId(requestId)) throw AppError.notFound('Request not found.');
  const row = await FriendRequest.findById(requestId);
  if (!row || row.status !== 'pending') throw AppError.notFound('Request not found.');
  const owner = as === 'recipient' ? String(row.recipientId) : String(row.senderId);
  if (owner !== actorId) throw AppError.notFound('Request not found.');
  return row;
}

export async function acceptRequest(actorId: string, requestId: string) {
  const row = await loadOwnedPending(actorId, requestId, 'recipient');
  const senderId = String(row.senderId);
  if (await isBlockedEither(actorId, senderId)) {
    row.status = 'declined';
    await row.save();
    throw genericRefuse();
  }
  const pair = orderedPair(actorId, senderId);
  await Friendship.findOneAndUpdate(pair, { $setOnInsert: pair }, { upsert: true, new: true });
  row.status = 'accepted';
  await row.save();
  await FriendRequest.updateMany(
    {
      status: 'pending',
      $or: [
        { senderId: actorId, recipientId: senderId },
        { senderId: senderId, recipientId: actorId },
      ],
    },
    { $set: { status: 'accepted' } },
  );
  const peer = await loadStudent(senderId);
  const identity = peer ? await ensureStudentIdentity(peer) : null;
  return { status: 'accepted' as const, peer: publicPeer({ displayName: identity?.displayName || peer?.displayName, avatarIcon: peer?.avatarIcon }) };
}

export async function declineRequest(actorId: string, requestId: string) {
  const row = await loadOwnedPending(actorId, requestId, 'recipient');
  row.status = 'declined';
  await row.save();
  return { status: 'declined' as const };
}

export async function removeFriend(actorId: string, friendshipId: string) {
  if (!isValidObjectId(friendshipId)) throw AppError.notFound('Friend not found.');
  const row = await Friendship.findById(friendshipId);
  if (!row) throw AppError.notFound('Friend not found.');
  const low = String(row.userLowId);
  const high = String(row.userHighId);
  if (low !== actorId && high !== actorId) throw AppError.notFound('Friend not found.');
  await Friendship.deleteOne({ _id: row._id });
  return { status: 'removed' as const };
}

export async function blockFriend(actorId: string, friendshipOrUserQuery: string) {
  let otherId = '';
  if (isValidObjectId(friendshipOrUserQuery)) {
    const bond = await Friendship.findById(friendshipOrUserQuery);
    if (bond) {
      const low = String(bond.userLowId);
      const high = String(bond.userHighId);
      if (low !== actorId && high !== actorId) throw AppError.notFound('Friend not found.');
      otherId = low === actorId ? high : low;
      await Friendship.deleteOne({ _id: bond._id });
    }
  }
  if (!otherId) {
    const target = await findByQuery(friendshipOrUserQuery);
    if (!target) throw genericUnavailable();
    otherId = String(target._id);
  }
  if (otherId === actorId) throw new AppError('FRIENDS_SELF', 400, 'That is your own account.');
  const pair = orderedPair(actorId, otherId);
  await Friendship.deleteOne(pair);
  await FriendRequest.deleteMany({
    $or: [
      { senderId: actorId, recipientId: otherId },
      { senderId: otherId, recipientId: actorId },
    ],
  });
  await FriendBlock.updateOne(
    { blockerId: actorId, blockedId: otherId },
    { $setOnInsert: { blockerId: actorId, blockedId: otherId } },
    { upsert: true },
  );
  return { status: 'blocked' as const };
}

export async function regenerateCode(actorId: string) {
  const user = await User.findById(actorId);
  if (!user || user.role !== 'student') {
    throw new AppError('FRIENDS_STUDENT_ONLY', 403, 'Friend codes are for student accounts.');
  }
  const next = await allocateFriendCode();
  user.friendCode = next;
  await user.save();
  return { friendCode: next };
}

export async function setDisplayName(actorId: string, raw: string) {
  const value = assertDisplayName(raw);
  const user = await User.findById(actorId);
  if (!user || user.role !== 'student') {
    throw new AppError('FRIENDS_STUDENT_ONLY', 403, 'Usernames are for student accounts.');
  }
  if (await displayNameTaken(value, actorId)) {
    throw new AppError('DISPLAY_NAME_IN_USE', 409, 'That username is already taken.');
  }
  user.displayName = value;
  user.displayNameKey = displayNameKey(value);
  await user.save();
  return { displayName: value };
}

export async function setRequestEnabled(actorId: string, enabled: boolean) {
  const user = await User.findById(actorId);
  if (!user || user.role !== 'student') {
    throw new AppError('FRIENDS_STUDENT_ONLY', 403, 'Friend requests are for student accounts.');
  }
  user.friendRequestsEnabled = enabled;
  await user.save();
  return { friendRequestsEnabled: enabled };
}

export async function graphFor(actorId: string) {
  const me = await identityFor(actorId);
  const [bonds, incomingRows, outgoingRows] = await Promise.all([
    Friendship.find({ $or: [{ userLowId: actorId }, { userHighId: actorId }] }).lean(),
    FriendRequest.find({ recipientId: actorId, status: 'pending' }).sort({ createdAt: -1 }).lean(),
    FriendRequest.find({ senderId: actorId, status: 'pending' }).sort({ createdAt: -1 }).lean(),
  ]);
  const peerIds = [
    ...bonds.map((row) => (String(row.userLowId) === actorId ? String(row.userHighId) : String(row.userLowId))),
    ...incomingRows.map((row) => String(row.senderId)),
    ...outgoingRows.map((row) => String(row.recipientId)),
  ];
  const unique = [...new Set(peerIds.filter((id) => isValidObjectId(id)))];
  const users = unique.length
    ? ((await User.find({ _id: { $in: unique } }).select('displayName avatarIcon').lean()) as Array<{
        _id: Types.ObjectId;
        displayName?: string;
        avatarIcon?: string;
      }>)
    : [];
  const byId = new Map(users.map((user) => [String(user._id), user]));
  const peerOf = (id: string) => publicPeer(byId.get(id) || {});
  return {
    me,
    friends: bonds.map((row) => {
      const other = String(row.userLowId) === actorId ? String(row.userHighId) : String(row.userLowId);
      return { id: String(row._id), ...peerOf(other), xp: 0 };
    }),
    incoming: incomingRows.map((row) => ({
      id: String(row._id),
      ...peerOf(String(row.senderId)),
      createdAt: row.createdAt,
    })),
    outgoing: outgoingRows.map((row) => ({
      id: String(row._id),
      ...peerOf(String(row.recipientId)),
      createdAt: row.createdAt,
    })),
  };
}

export async function listChildFriendsForParent(parentId: string, childUserId: string) {
  const child = await User.findById(childUserId).select('familyOwnerId role displayName').lean();
  if (!child || child.role !== 'student' || String(child.familyOwnerId || '') !== parentId) {
    throw AppError.notFound('Child not found.');
  }
  const graph = await graphFor(childUserId);
  return {
    displayName: child.displayName || null,
    friends: graph.friends.map((row) => ({ displayName: row.displayName, avatarUrl: row.avatarUrl })),
  };
}
