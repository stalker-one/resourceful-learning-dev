/**
 * The one credential check every login goes through — web and mobile alike (#mobile-token-auth).
 *
 * Rate limit, lockout, the constant-time dummy hash for an unknown address, `verifyPassword`,
 * the role check, and the opportunistic rehash all lived inside `POST /api/auth/login`'s handler
 * until this moved them here. A second copy of this in the mobile login handler is exactly the
 * kind of drift that lets one surface's bug fix miss the other.
 */

import type { Cache } from '../cache/index.js';
import type { Request, Response } from '../http.js';
import { AppError } from '../errors/index.js';
import { ensureStudentIdentity } from '../identity/index.js';
import { logger } from '../logger/index.js';
import { limitFailures } from '../http/rateLimit.js';
import type { Role, SessionUser } from '../../types/index.js';
import User from '../../legacy/models/User.js';
import { clearFailures, lockState, recordFailure } from './lockout.js';
import { hashPassword, needsRehash, verifyPassword } from './passwords.js';
import type { RevokeReason } from './model.js';

/** Legacy `User.role` values → the roles of ADR-0004. */
export function roleOf(record: { role?: string; isOwner?: boolean }): Role {
  if (record.isOwner || record.role === 'admin') return 'platform_admin';
  switch (record.role) {
    case 'teacher':
    case 'parent':
    case 'school_admin':
    case 'platform_admin':
      return record.role as Role;
    default:
      return 'student';
  }
}

/** Schools arrive in #30; until then every account belongs to the default school. */
export const DEFAULT_SCHOOL_ID = 'default';

/**
 * Both per caller address. Shared by web and mobile login so a spray that alternates between the
 * two endpoints is still counted as one spray, not two separate, smaller ones (#mobile-token-auth).
 */
export const LOGIN_FAILURES_PER_ADDRESS = 40;

export type UserRecord = {
  _id: { toString: () => string };
  email: string;
  emailVerified?: boolean;
  name?: string;
  displayName?: string;
  friendCode?: string;
  role?: string;
  isOwner?: boolean;
  password_hash: string;
};

export function publicUser(user: UserRecord): SessionUser {
  const session: SessionUser = {
    id: user._id.toString(),
    email: user.email,
    name: user.name ?? '',
    role: roleOf(user),
    schoolId: DEFAULT_SCHOOL_ID,
    emailVerified: user.emailVerified === true,
  };
  if (session.role === 'student') {
    if (user.displayName) session.displayName = user.displayName;
    if (user.friendCode) session.friendCode = user.friendCode;
  }
  return session;
}

export type CredentialCheckDeps = { cache: Cache };

export type CredentialCheckOptions = {
  /**
   * The role this sign-in must be. Web passes whatever the form sent (optional — the website
   * lets any role in); mobile always passes `'student'`, fixed on the server, never read from
   * the request body (#mobile-token-auth). A `platform_admin` account is exempt either way, the
   * same as today.
   */
  expectedRole?: Role;
};

/**
 * Check an email/password against the database, exactly as `POST /api/auth/login` always has.
 * Throws the same `AppError` the route already threw for every failure; returns the record and
 * its public shape on success. Callers decide what a successful check does next — the website
 * sets cookies, the app returns tokens in the body — login itself is one path either way.
 */
export async function authenticateCredentials(
  deps: CredentialCheckDeps,
  req: Request,
  res: Response,
  body: { email: string; password: string },
  options: CredentialCheckOptions = {},
): Promise<{ record: UserRecord; session: SessionUser }> {
  const loginFailures = limitFailures(deps, {
    name: 'login',
    limit: LOGIN_FAILURES_PER_ADDRESS,
    windowSeconds: 15 * 60,
    message: 'Too many failed sign-ins from here. Please wait a few minutes.',
  });
  await loginFailures.check(req, res);

  // Before bcrypt, and answered exactly like a wrong password: a locked account must not be a
  // way of discovering that the account exists, and a spray must not cost us a hash (#631).
  const locked = await lockState(deps.cache, body.email);
  if (locked.locked) {
    res.setHeader('Retry-After', String(locked.retryAfterSeconds));
    throw new AppError('INVALID_CREDENTIALS', 401, 'Email or password is incorrect');
  }

  const user = (await User.findOne({ email: body.email })) as unknown as UserRecord | null;
  // One message and one code path for "no such account" and "wrong password".
  const ok = user
    ? await verifyPassword(body.password, user.password_hash)
    : await verifyPassword(body.password, '');
  if (!user || !ok) {
    // An unknown address is counted too, so guessing one tells an attacker nothing.
    await Promise.all([recordFailure(deps.cache, body.email), loginFailures.record(req)]);
    throw new AppError('INVALID_CREDENTIALS', 401, 'Email or password is incorrect');
  }
  // The owner is back: forget the failures and the backoff ladder, for them and this address.
  await Promise.all([clearFailures(deps.cache, body.email), loginFailures.clear(req)]);

  if (!user.role || user.role === 'student') await ensureStudentIdentity(user);
  const session = publicUser(user);
  if (options.expectedRole && session.role !== options.expectedRole && session.role !== 'platform_admin') {
    throw new AppError(
      'WRONG_ROLE',
      403,
      `This account is registered as a ${session.role.replace('_', ' ')}`,
    );
  }

  if (needsRehash(user.password_hash)) {
    // Signing in is the only moment we hold the password: upgrade the hash while we can.
    User.updateOne({ _id: user._id }, { $set: { password_hash: await hashPassword(body.password) } }).catch(
      (error: unknown) => logger.warn({ reason: String(error) }, 'password rehash failed'),
    );
  }

  return { record: user, session };
}

/**
 * Why a session ended, in words the person can act on (shared by both refresh endpoints).
 *
 * Every one of these is a 401; the difference is only what we can honestly tell them. `unknown`
 * and the new `wrong_client_type` both fall through to the generic message — neither should say
 * more than "sign in again", the first because the token never existed and the second because a
 * token for the other surface is not this caller's business to be told about.
 */
const ENDED: Record<RevokeReason, { code: string; message: string }> = {
  'another-device': {
    code: 'SESSION_REPLACED',
    message: 'You have been signed out because this account was used on another device',
  },
  idle: { code: 'SESSION_IDLE', message: 'You have been signed out after a spell of inactivity' },
  'password-reset': {
    code: 'PASSWORD_RESET',
    message: 'You have been signed out because the password on this account was reset',
  },
  'max-lifetime': { code: 'SESSION_EXPIRED', message: 'Please sign in again to continue' },
  expired: { code: 'SESSION_EXPIRED', message: 'Please sign in again to continue' },
  reuse: {
    code: 'SESSION_REVOKED',
    message: 'Your session was ended for security reasons; please sign in again',
  },
  logout: { code: 'SESSION_ENDED', message: 'Your session has ended' },
  'logout-all': { code: 'SESSION_ENDED', message: 'Your session has ended' },
};

export function sessionEnded(reason?: RevokeReason): AppError {
  const ended = reason ? ENDED[reason] : undefined;
  if (!ended) return AppError.unauthorized();
  return new AppError(ended.code, 401, ended.message, { reason });
}
