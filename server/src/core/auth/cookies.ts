/**
 * The session cookies (ADR-0004).
 *
 * `rl_access` goes to every API call; `rl_refresh` is scoped to the refresh endpoint alone, so a
 * cross-site request can never carry it even if one slipped past SameSite. Both are httpOnly, and
 * Secure everywhere but local development, where there is no TLS to be had.
 */

import type { Response } from '../http.js';
import { ttlToMs } from './tokens.js';

export const ACCESS_COOKIE = 'rl_access';
export const REFRESH_COOKIE = 'rl_refresh';
export const REFRESH_PATH = '/api/auth/refresh';

/** Cookies the previous two-cookie scheme set; cleared whenever a session starts or ends. */
export const LEGACY_COOKIES = ['student_token', 'admin_token'] as const;

export type CookieOptions = {
  secure: boolean;
  accessTtl: string;
  refreshTtl: string;
};

export function setSessionCookies(
  res: Response,
  tokens: { access: string; refresh: string },
  options: CookieOptions,
): void {
  const base = { httpOnly: true, sameSite: 'lax' as const, secure: options.secure };
  res.cookie(ACCESS_COOKIE, tokens.access, { ...base, path: '/', maxAge: ttlToMs(options.accessTtl) });
  res.cookie(REFRESH_COOKIE, tokens.refresh, {
    ...base,
    path: REFRESH_PATH,
    maxAge: ttlToMs(options.refreshTtl),
  });
}

export function clearSessionCookies(res: Response, options: { secure: boolean }): void {
  const base = { httpOnly: true, sameSite: 'lax' as const, secure: options.secure };
  res.clearCookie(ACCESS_COOKIE, { ...base, path: '/' });
  res.clearCookie(REFRESH_COOKIE, { ...base, path: REFRESH_PATH });
}

/**
 * Until every legacy router moves to `requireAuth` (#29, #30), a session also sets the old
 * cookie so those routes keep working; logging out clears both.
 */
export function setLegacyCookie(res: Response, token: string, options: { secure: boolean; ttl: string }): void {
  res.cookie('student_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: options.secure,
    path: '/',
    maxAge: ttlToMs(options.ttl),
  });
}

/** The admin console's own cookie, so a platform admin signs in once, not twice. */
export function setLegacyAdminCookie(res: Response, token: string, options: { secure: boolean; ttl: string }): void {
  res.cookie('admin_token', token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: options.secure,
    path: '/',
    maxAge: ttlToMs(options.ttl),
  });
}

export function clearLegacyCookies(res: Response): void {
  for (const name of LEGACY_COOKIES) res.clearCookie(name, { path: '/' });
}
