import Constants from 'expo-constants';
import { clearTokens, getAccessToken, getRefreshToken, saveTokens } from '../auth/tokenStore';

const BASE: string =
  (Constants.expoConfig?.extra as { apiBaseUrl?: string } | undefined)?.apiBaseUrl ??
  'https://learning.resourcefullearning.co.uk/api';

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: 'student';
  schoolId: string;
  emailVerified: boolean;
  displayName?: string;
  friendCode?: string;
};

type AuthResponse = { accessToken: string; refreshToken: string; expiresIn: number; user: SessionUser };

export class ApiError extends Error {
  constructor(public status: number, public code: string | undefined, message: string) {
    super(message);
  }
}

let onSignedOut: (() => void) | null = null;
export const setSignedOutHandler = (fn: () => void) => {
  onSignedOut = fn;
};

async function parse(res: Response) {
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, body?.code, body?.message ?? body?.error ?? `Request failed (${res.status})`);
  }
  return body;
}

// One refresh at a time. Per AUTH_CONTRACT.md a spent refresh token must never be sent twice, so a
// refresh is never retried: any failure ends the session and the student signs in again.
let refreshing: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const refreshToken = await getRefreshToken();
    if (!refreshToken) return false;
    try {
      const res = await fetch(`${BASE}/auth/mobile/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      const data = (await parse(res)) as AuthResponse;
      await saveTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
      return true;
    } catch {
      await clearTokens();
      onSignedOut?.();
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export async function api<T>(path: string, init: RequestInit = {}, retried = false): Promise<T> {
  const token = getAccessToken();
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(init.headers ?? {}),
    },
  });
  if (res.status === 401 && !retried && token) {
    if (await refreshSession()) return api<T>(path, init, true);
  }
  return parse(res) as Promise<T>;
}

export async function mobileLogin(email: string, password: string): Promise<SessionUser> {
  const res = await fetch(`${BASE}/auth/mobile/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: email.trim(), password }),
  });
  const data = (await parse(res)) as AuthResponse;
  await saveTokens({ accessToken: data.accessToken, refreshToken: data.refreshToken });
  return data.user;
}

export async function mobileLogout(): Promise<void> {
  const refreshToken = await getRefreshToken();
  try {
    await fetch(`${BASE}/auth/mobile/logout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(getAccessToken() ? { Authorization: `Bearer ${getAccessToken()}` } : {}) },
      body: JSON.stringify({ refreshToken }),
    });
  } finally {
    await clearTokens();
  }
}

export const fetchMe = () => api<{ loggedIn: boolean; user?: SessionUser }>('/auth/me');
