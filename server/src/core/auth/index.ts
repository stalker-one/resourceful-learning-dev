/**
 * One session for every role (ADR-0004): a short-lived access JWT plus an opaque, rotating
 * refresh token with reuse detection. `modules/auth` owns the endpoints; everything else takes
 * `requireAuth` from here.
 */

export { ACCESS_COOKIE, REFRESH_COOKIE, REFRESH_PATH, clearLegacyCookies, clearSessionCookies, setLegacyAdminCookie, setLegacyCookie, setSessionCookies } from './cookies.js';
export type { CookieOptions } from './cookies.js';
export {
  DEFAULT_SCHOOL_ID,
  LOGIN_FAILURES_PER_ADDRESS,
  authenticateCredentials,
  publicUser,
  roleOf,
  sessionEnded,
} from './credentials.js';
export type { CredentialCheckDeps, CredentialCheckOptions, UserRecord } from './credentials.js';
export { authOf, optionalAuth, requireAuth, requireRole } from './middleware.js';
export type { AuthContext, AuthDeps } from './middleware.js';
export { REVOKE_REASONS, Session } from './model.js';
export type { ClientType, RevokeReason, SessionAttrs, SessionDoc } from './model.js';
export { BCRYPT_COST, hashPassword, needsRehash, verifyPassword } from './passwords.js';
export { isFamilyRevoked, revokeAllForUser, revokeFamily, rotateSession, startSession } from './sessions.js';
export type {
  DeviceInfo,
  RotateSessionOptions,
  RotationResult,
  StartSessionOptions,
  StartedSession,
} from './sessions.js';
export { hashRefreshToken, newFamilyId, newRefreshToken, signAccessToken, ttlToMs, verifyAccessToken } from './tokens.js';
export type { AccessClaims, RefreshToken } from './tokens.js';
