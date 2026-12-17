import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { authLogout, authMe } from '../../utils/api.js';
import { setProfileOwner } from '../../utils/profile.js';

/** The RBAC role names (`docs/architecture/roles-and-permissions.md`); Sprint 2 makes the server
 *  return these directly and `canonicalRole` can go. */
export type SessionRole = 'student' | 'parent' | 'teacher' | 'school_admin' | 'platform_admin' | string;

/**
 * One role name for the whole client.
 *
 * The legacy cookie says `admin`; the feature catalogue, the nav and every other gate speak the
 * RBAC names. Mapping it anywhere but here meant each gate had to remember, and the ones that
 * forgot silently dropped features rather than refusing them (#235).
 */
export function canonicalRole(role?: string | null): SessionRole | undefined {
  if (!role) return undefined;
  return role === 'admin' ? 'platform_admin' : role;
}

export type SessionUser = {
  id?: string;
  name?: string;
  displayName?: string;
  friendCode?: string;
  email?: string;
  role?: SessionRole;
  avatarIcon?: string;
  /** Whether they have confirmed their address (#631, #814). The server decides; this mirrors it. */
  emailVerified?: boolean;
};

export type SessionState = {
  status: 'loading' | 'anonymous' | 'authenticated';
  user: SessionUser | null;
  /** Re-check the cookie session; resolves with the user (or null). Legacy pages trigger this via `announceAuthChange()`. */
  refresh: () => Promise<SessionUser | null>;
  /** Log out on the server and drop the local user. */
  signOut: () => Promise<void>;
};

const AUTH_CHANGED = 'auth:changed';

type RefreshSession = () => Promise<SessionUser | null>;
let boundRefresh: RefreshSession | null = null;

/**
 * Tell listeners (navbar, session provider) that login/logout happened.
 * Resolves after the session provider has re-read `/api/auth/me`, so callers can navigate
 * without RequireAuth bouncing them back to `/login` on the first click.
 */
export function announceAuthChange(): Promise<SessionUser | null> {
  window.dispatchEvent(new Event(AUTH_CHANGED));
  return boundRefresh ? boundRefresh() : Promise.resolve(null);
}

const SessionContext = createContext<SessionState>({
  status: 'loading',
  user: null,
  refresh: async () => null,
  signOut: async () => {},
});

type MeResponse = { loggedIn?: boolean; user?: SessionUser };

type SessionRead = { user: SessionUser | null; transient: boolean };

function isTransient(error: unknown): boolean {
  const status = (error as { status?: number; transient?: boolean } | null)?.status;
  if ((error as { transient?: boolean } | null)?.transient) return true;
  if (status === 401 || status === 403) return false;
  return status === undefined || status >= 500;
}

async function fetchMe(): Promise<SessionRead> {
  try {
    const me = (await authMe({ skipCache: true })) as MeResponse;
    if (!me?.loggedIn || !me.user) return { user: null, transient: false };
    return { user: { ...me.user, role: canonicalRole(me.user.role) }, transient: false };
  } catch (error) {
    // A blip (dropped request, 503) is not a sign-out. Only a refused session is.
    return { user: null, transient: isTransient(error) };
  }
}

/** Learner session (student/parent/teacher cookie). Admin sessions are separate — see `AdminShell`. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<SessionState['status']>('loading');
  const [user, setUser] = useState<SessionUser | null>(null);
  const userRef = useRef<SessionUser | null>(null);
  userRef.current = user;

  const apply = useCallback((next: SessionUser | null) => {
    // Before anyone renders with the new user, so no page reads the last account's profile (#1073).
    setProfileOwner(next?.id ?? null);
    userRef.current = next;
    setUser(next);
    setStatus(next ? 'authenticated' : 'anonymous');
    return next;
  }, []);

  const refresh = useCallback(async () => {
    const next = await fetchMe();
    if (next.transient) return userRef.current;
    // One refused check is not enough to take the menu away from someone who is signed in.
    // A real sign-out fails the second time too; a blip comes back with the same account.
    if (!next.user && userRef.current) {
      const again = await fetchMe();
      if (again.transient) return userRef.current;
      if (again.user) return apply(again.user);
    }
    return apply(next.user);
  }, [apply]);

  const signOut = useCallback(async () => {
    try {
      await authLogout();
    } catch {
      // The cookie may already be gone; treat as signed out either way.
    }
    apply(null);
    announceAuthChange();
  }, [apply]);

  useEffect(() => {
    boundRefresh = refresh;
    return () => {
      if (boundRefresh === refresh) boundRefresh = null;
    };
  }, [refresh]);

  useEffect(() => {
    let cancelled = false;
    const settle = (read: SessionRead) => {
      if (cancelled || read.transient) return false;
      apply(read.user);
      return true;
    };
    fetchMe().then(async (first) => {
      if (settle(first) || cancelled) return;
      const second = await fetchMe();
      if (cancelled) return;
      apply(second.transient ? null : second.user);
    });
    // Legacy pages announce profile edits with window events; keep the header in sync.
    const onName = (event: Event) => {
      const name = (event as CustomEvent<string>).detail || '';
      setUser((prev) => (prev ? { ...prev, name } : prev));
    };
    const onAvatar = (event: Event) => {
      const avatarIcon = (event as CustomEvent<string>).detail || '';
      setUser((prev) => (prev ? { ...prev, avatarIcon } : prev));
    };
    window.addEventListener('profile:name', onName);
    window.addEventListener('profile:avatar', onAvatar);
    return () => {
      cancelled = true;
      window.removeEventListener('profile:name', onName);
      window.removeEventListener('profile:avatar', onAvatar);
    };
  }, [apply]);

  const value = useMemo<SessionState>(() => ({ status, user, refresh, signOut }), [status, user, refresh, signOut]);
  return createElement(SessionContext.Provider, { value }, children);
}

export function useSession(): SessionState {
  return useContext(SessionContext);
}
