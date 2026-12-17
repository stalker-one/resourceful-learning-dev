/**
 * The two tokens a session is made of (ADR-0004).
 *
 * The **access token** is a short-lived signed JWT: every request reads it, nothing looks it up.
 * The **refresh token** is opaque — 32 random bytes the server never stores, only a keyed hash of
 * it. A stolen database therefore cannot be replayed as a session, and a stolen refresh token can
 * be spotted when it is used twice (`sessions.ts`).
 */

import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import type { Role } from '../../types/index.js';

export type AccessClaims = {
  /** User id. */
  sub: string;
  role: Role;
  schoolId: string;
  /** Session family: everything descended from one login, so a reuse can revoke the lot. */
  fam: string;
  email?: string;
};

export type RefreshToken = {
  /** Sent to the browser; never stored. */
  token: string;
  /** What the server keeps, so the database alone cannot mint a session. */
  hash: string;
};

export function signAccessToken(claims: AccessClaims, secret: string, ttl: string): string {
  return jwt.sign(claims, secret, { expiresIn: ttl as jwt.SignOptions['expiresIn'] });
}

export function verifyAccessToken(token: string, secret: string): AccessClaims | null {
  try {
    const decoded = jwt.verify(token, secret);
    if (typeof decoded === 'string' || !decoded.sub) return null;
    return decoded as AccessClaims;
  } catch {
    return null;
  }
}

export function newRefreshToken(pepper: string): RefreshToken {
  const token = crypto.randomBytes(32).toString('base64url');
  return { token, hash: hashRefreshToken(token, pepper) };
}

/** Keyed hash, so the stored value is useless without the server's secret. */
export function hashRefreshToken(token: string, pepper: string): string {
  return crypto.createHmac('sha256', pepper).update(token).digest('hex');
}

/** A session family id: unique per login, shared by every rotation that follows it. */
export function newFamilyId(): string {
  return crypto.randomUUID();
}

/** `30d`, `15m`, `900` → milliseconds. Cookie lifetimes have to agree with the token's. */
export function ttlToMs(ttl: string): number {
  const match = /^(\d+)\s*([smhd]?)$/.exec(ttl.trim());
  if (!match) return 0;
  const value = Number(match[1]);
  switch (match[2]) {
    case 'd': return value * 24 * 60 * 60 * 1000;
    case 'h': return value * 60 * 60 * 1000;
    case 'm': return value * 60 * 1000;
    case 's': return value * 1000;
    default: return value * 1000;
  }
}
