/**
 * Student public identity: unique display name + private friend code (#538).
 *
 * Real names stay on `User.name`. Internal relationships always use `User._id`.
 * Display names and friend codes are for discovery only — never login secrets.
 */

import { randomInt } from 'node:crypto';
import User from '../../legacy/models/User.js';

export const DISPLAY_NAME_PATTERN = /^[A-Za-z][A-Za-z0-9_]{2,19}$/;
export const FRIEND_CODE_PATTERN = /^RL-[A-HJ-NP-Z2-9]{6}$/;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const RESERVED = new Set([
  'admin',
  'administrator',
  'api',
  'help',
  'moderator',
  'official',
  'parent',
  'resourceful',
  'root',
  'staff',
  'student',
  'support',
  'system',
  'teacher',
  'test',
  'www',
]);

export function normalizeDisplayName(raw: string): string {
  return String(raw || '').trim();
}

export function displayNameKey(raw: string): string {
  return normalizeDisplayName(raw).toLowerCase();
}

export function isReservedDisplayName(raw: string): boolean {
  return RESERVED.has(displayNameKey(raw));
}

export function assertDisplayName(raw: string): string {
  const value = normalizeDisplayName(raw);
  if (!DISPLAY_NAME_PATTERN.test(value)) {
    throw Object.assign(new Error('Enter a username of 3–20 letters, numbers or underscores, starting with a letter.'), {
      code: 'DISPLAY_NAME_INVALID',
    });
  }
  if (isReservedDisplayName(value)) {
    throw Object.assign(new Error('That username is reserved.'), { code: 'DISPLAY_NAME_RESERVED' });
  }
  return value;
}

export function normalizeFriendCode(raw: string): string {
  return String(raw || '').trim().toUpperCase();
}

export function isFriendCode(raw: string): boolean {
  return FRIEND_CODE_PATTERN.test(normalizeFriendCode(raw));
}

export function mintFriendCode(): string {
  let body = '';
  for (let i = 0; i < 6; i += 1) {
    body += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
  }
  return `RL-${body}`;
}

/** Build a valid username from a real name or email local-part. */
export function suggestDisplayName(source: string): string {
  const letters = String(source || '')
    .replace(/@.*$/, '')
    .replace(/[^A-Za-z0-9_]/g, '');
  let base = letters.slice(0, 20);
  if (!/^[A-Za-z]/.test(base)) base = `Learner${base}`.slice(0, 20);
  if (base.length < 3) base = `${base}123`.slice(0, 20);
  if (!DISPLAY_NAME_PATTERN.test(base) || isReservedDisplayName(base)) {
    base = `Learner${String(randomInt(1000, 9999))}`;
  }
  return base;
}

export async function displayNameTaken(value: string, exceptUserId?: string): Promise<boolean> {
  const key = displayNameKey(value);
  if (!key) return false;
  const query: Record<string, unknown> = { displayNameKey: key };
  if (exceptUserId) query._id = { $ne: exceptUserId };
  const found = await User.findOne(query).select('_id').lean();
  return Boolean(found);
}

export async function allocateDisplayName(preferred: string, exceptUserId?: string): Promise<string> {
  const seed = DISPLAY_NAME_PATTERN.test(normalizeDisplayName(preferred))
    ? normalizeDisplayName(preferred)
    : suggestDisplayName(preferred);
  for (let i = 0; i < 12; i += 1) {
    const candidate = i === 0 ? seed : `${seed.slice(0, 16)}${randomInt(10, 99)}${i}`.slice(0, 20);
    if (!DISPLAY_NAME_PATTERN.test(candidate) || isReservedDisplayName(candidate)) continue;
    if (!(await displayNameTaken(candidate, exceptUserId))) return candidate;
  }
  return `Learner${randomInt(100000, 999999)}`;
}

export async function allocateFriendCode(): Promise<string> {
  for (let i = 0; i < 8; i += 1) {
    const code = mintFriendCode();
    const found = await User.findOne({ friendCode: code }).select('_id').lean();
    if (!found) return code;
  }
  throw Object.assign(new Error('Could not allocate a friend code.'), { code: 'FRIEND_CODE_COLLISION' });
}

export type IdentityFields = {
  displayName: string;
  displayNameKey: string;
  friendCode: string;
  friendRequestsEnabled: boolean;
};

/** Fill missing public identity on a student document and persist it. */
export async function ensureStudentIdentity(user: {
  _id: { toString: () => string };
  role?: string | null;
  name?: string | null;
  email?: string | null;
  displayName?: string | null;
  displayNameKey?: string | null;
  friendCode?: string | null;
  friendRequestsEnabled?: boolean | null;
  set?: (fields: Record<string, unknown>) => void;
  save?: () => Promise<unknown>;
}): Promise<IdentityFields | null> {
  if (user.role && user.role !== 'student') return null;
  const patch: Partial<IdentityFields> = {};
  if (!user.displayName || !DISPLAY_NAME_PATTERN.test(user.displayName)) {
    const next = await allocateDisplayName(user.displayName || user.name || user.email || 'Learner', user._id.toString());
    patch.displayName = next;
    patch.displayNameKey = displayNameKey(next);
  } else if (!user.displayNameKey) {
    patch.displayNameKey = displayNameKey(user.displayName);
  }
  if (!user.friendCode || !isFriendCode(user.friendCode)) {
    patch.friendCode = await allocateFriendCode();
  }
  if (user.friendRequestsEnabled == null && patch.friendRequestsEnabled == null) {
    patch.friendRequestsEnabled = true;
  }
  if (Object.keys(patch).length) {
    if (typeof user.set === 'function' && typeof user.save === 'function') {
      user.set(patch);
      await user.save();
    } else {
      await User.updateOne({ _id: user._id }, { $set: patch });
    }
  }
  return {
    displayName: patch.displayName || String(user.displayName),
    displayNameKey: patch.displayNameKey || displayNameKey(String(user.displayName || patch.displayName)),
    friendCode: patch.friendCode || String(user.friendCode),
    friendRequestsEnabled: patch.friendRequestsEnabled ?? user.friendRequestsEnabled !== false,
  };
}
