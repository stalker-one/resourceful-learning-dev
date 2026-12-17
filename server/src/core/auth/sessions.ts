/**
 * Session lifecycle: start, rotate, revoke — and what to do when a refresh token comes back twice.
 *
 * Rotation is the whole point. Each refresh hands out a new token and marks the old one rotated;
 * if that old token is ever presented again, either it was stolen or it was replayed, and in
 * neither case can the family be trusted — so every session descended from that login is revoked
 * and the family id goes on a denylist the access tokens are checked against.
 *
 * Three rules sit on top of that (#481): one live family per account, a refresh token that dies
 * after an idle window, and an absolute cap on how long a single login may keep rotating. The
 * first two reuse machinery that was already here. The cap needs the one new field on the row,
 * `familyStartedAt`, because every other date moves when the token rotates.
 */

import type { Cache } from '../cache/index.js';
import { logger } from '../logger/index.js';
import { Session, type ClientType, type RevokeReason, type SessionDoc } from './model.js';
import { hashRefreshToken, newFamilyId, newRefreshToken, ttlToMs, type RefreshToken } from './tokens.js';

/** A row with no `clientType` predates the field and is a web session (#mobile-token-auth). */
function typeOf(session: Pick<SessionDoc, 'clientType'>): ClientType {
  return session.clientType ?? 'web';
}

/** `{clientType: 'web'}` also matches a row with none, so eviction reaches old rows too. */
function typeFilter(clientType: ClientType): Record<string, unknown> {
  return clientType === 'web' ? { $or: [{ clientType: 'web' }, { clientType: { $exists: false } }] } : { clientType };
}

/** How long a revoked family stays on the denylist: long enough to outlive any access token. */
const DENYLIST_TTL_SECONDS = 60 * 60;

export type DeviceInfo = { ip?: string; userAgent?: string };

export type StartedSession = { familyId: string; refresh: RefreshToken };

export type StartSessionOptions = {
  pepper: string;
  refreshTtl: string;
  device?: DeviceInfo;
  /** Which surface this login is for (#mobile-token-auth): eviction below only ever looks within it. */
  clientType: ClientType;
  /** End every other live session of this same type for this account first. Needs `cache` to do it. */
  singleDevice?: boolean;
  cache?: Cache;
};

function denyKey(familyId: string): string {
  return `auth:revoked:${familyId}`;
}

export async function startSession(userId: string, options: StartSessionOptions): Promise<StartedSession> {
  // One device at a time, *within this client type* — a mobile login must not evict the website's
  // session, and the reverse (#mobile-token-auth). The old families of this type go before the
  // new one exists, so there is never a moment with two live families where a race could leave
  // the wrong one standing.
  if (options.singleDevice && options.cache) {
    const ended = await revokeAllForUser(userId, options.cache, 'another-device', options.clientType);
    if (ended > 0) logger.info({ userId, ended, clientType: options.clientType }, 'signing in here ended this account\'s other sessions of the same type');
  }
  const familyId = newFamilyId();
  const refresh = newRefreshToken(options.pepper);
  const now = new Date();
  await Session.create({
    userId,
    familyId,
    clientType: options.clientType,
    familyStartedAt: now,
    refreshHash: refresh.hash,
    expiresAt: new Date(now.getTime() + ttlToMs(options.refreshTtl)),
    ip: options.device?.ip,
    userAgent: options.device?.userAgent?.slice(0, 200),
  });
  return { familyId, refresh };
}

export type RotationResult =
  | { status: 'ok'; userId: string; familyId: string; refresh: RefreshToken }
  | { status: 'unknown' }
  /** The token is real, but belongs to the other surface's endpoint (#mobile-token-auth). Not a
   *  replay — nothing about the session is touched, so a client hitting the wrong endpoint by
   *  mistake does not cost it the whole family the way a genuine reuse does. */
  | { status: 'wrong_client_type' }
  | { status: 'revoked'; familyId: string; userId: string; reason: RevokeReason };

export type RotateSessionOptions = {
  pepper: string;
  refreshTtl: string;
  cache: Cache;
  /** Absolute cap measured from the login; omitted or `0` leaves the session uncapped. */
  maxLifetime?: string;
  device?: DeviceInfo;
  /** The endpoint this call belongs to; a token from the other surface is refused (#mobile-token-auth). */
  expectedClientType: ClientType;
};

/**
 * Has this login run past the absolute cap?
 *
 * Measured from `familyStartedAt`, because `createdAt` and `expiresAt` both move on every
 * rotation and so can never express "no longer than this since you signed in". Rows written
 * before that field existed fall back to `createdAt` — the last rotation rather than the login,
 * which is generous for those rows, and generous is the right way to fail on the one deploy that
 * introduces this rule.
 */
function pastMaxLifetime(session: SessionDoc, maxLifetime?: string): boolean {
  const limit = maxLifetime ? ttlToMs(maxLifetime) : 0;
  if (limit <= 0) return false;
  const start = session.familyStartedAt ?? session.createdAt;
  return start.getTime() + limit <= Date.now();
}

/**
 * Exchange a refresh token for the next one.
 *
 * `unknown` means the token was never issued (or its row has aged out); `revoked` carries the
 * reason, so the caller can tell the person why they are being asked to sign in again instead of
 * bouncing them to the login page in silence. The caller clears the cookies either way.
 */
export async function rotateSession(token: string, options: RotateSessionOptions): Promise<RotationResult> {
  const hash = hashRefreshToken(token, options.pepper);
  const current: SessionDoc | null = await Session.findOne({ refreshHash: hash });
  if (!current) return { status: 'unknown' };
  // The wrong surface's endpoint, not a replay: nothing about a token that has never been
  // rotated or revoked is touched here, so a client that calls the wrong URL by mistake does not
  // cost it the session (#mobile-token-auth). Checked before reuse/idle/cap below, so a *correct*
  // mobile token shown to the web endpoint is this, never treated as theft.
  if (typeOf(current) !== options.expectedClientType) return { status: 'wrong_client_type' };
  const ended = { status: 'revoked' as const, familyId: current.familyId, userId: current.userId };

  // A token that was *rotated* and has come back is a replay, and the family cannot be trusted.
  // A token that was *revoked* is a different thing: its family was ended on purpose, by a logout
  // or by another device signing in. Treating that as theft would cry wolf on every second login
  // and bury the warning that matters.
  if (current.rotatedAt) {
    logger.warn(
      { userId: current.userId, familyId: current.familyId },
      'refresh token reused: revoking the session family',
    );
    await revokeFamily(current.familyId, options.cache, 'reuse');
    return { ...ended, reason: 'reuse' };
  }
  if (current.revokedAt) {
    return { ...ended, reason: current.revokedReason ?? 'logout' };
  }
  // Idle: the token's own expiry, which every rotation pushes forward.
  if (current.expiresAt.getTime() <= Date.now()) {
    await revokeFamily(current.familyId, options.cache, 'idle');
    return { ...ended, reason: 'idle' };
  }
  if (pastMaxLifetime(current, options.maxLifetime)) {
    logger.info({ userId: current.userId, familyId: current.familyId }, 'session reached its absolute cap');
    await revokeFamily(current.familyId, options.cache, 'max-lifetime');
    return { ...ended, reason: 'max-lifetime' };
  }

  const next = newRefreshToken(options.pepper);
  current.rotatedAt = new Date();
  await current.save();
  await Session.create({
    userId: current.userId,
    familyId: current.familyId,
    // Carried forward, normalised: a pre-field row rotates into an explicit 'web' row from here on.
    clientType: typeOf(current),
    // Carried forward unchanged: the cap is measured from the login, not from this token.
    familyStartedAt: current.familyStartedAt ?? current.createdAt,
    refreshHash: next.hash,
    expiresAt: new Date(Date.now() + ttlToMs(options.refreshTtl)),
    ip: options.device?.ip ?? current.ip,
    userAgent: options.device?.userAgent?.slice(0, 200) ?? current.userAgent,
  });
  return { status: 'ok', userId: current.userId, familyId: current.familyId, refresh: next };
}

export async function revokeFamily(
  familyId: string,
  cache: Cache,
  reason: RevokeReason = 'logout',
): Promise<void> {
  await Session.updateMany(
    { familyId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date(), revokedReason: reason } },
  );
  // Access tokens already in the wild are checked against this.
  await cache.set(denyKey(familyId), true, DENYLIST_TTL_SECONDS).catch(() => undefined);
}

/**
 * `clientType` omitted revokes every live session regardless of surface — logout-all and a
 * password reset both need this, since a reset is "get the intruder out of every surface", not
 * just the one the request happened to arrive on (#mobile-token-auth). Single-device eviction on
 * login passes it, so a mobile sign-in only ever ends other *mobile* sessions.
 */
export async function revokeAllForUser(
  userId: string,
  cache: Cache,
  reason: RevokeReason = 'logout-all',
  clientType?: ClientType,
): Promise<number> {
  const live = await Session.find({
    userId,
    revokedAt: { $exists: false },
    ...(clientType ? typeFilter(clientType) : {}),
  })
    .select('familyId')
    .lean();
  const families = [...new Set(live.map((row) => row.familyId))];
  await Promise.all(families.map((familyId) => revokeFamily(familyId, cache, reason)));
  return families.length;
}

export async function isFamilyRevoked(familyId: string, cache: Cache): Promise<boolean> {
  const denied = await cache.get<boolean>(denyKey(familyId)).catch(() => undefined);
  if (denied) return true;
  // The denylist is a cache, not the record: a cold Redis must not resurrect a dead session.
  const live = await Session.exists({ familyId, revokedAt: { $exists: false } });
  return live === null;
}

export { Session } from './model.js';
