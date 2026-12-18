import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ApiError, SessionUser, fetchMe, mobileLogin, mobileLogout, setSignedOutHandler } from '../api/client';
import { loadTokens } from './tokenStore';

type AuthState = {
  user: SessionUser | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<AuthState | null>(null);

export function loginErrorMessage(e: unknown): string {
  if (e instanceof ApiError) {
    if (e.code === 'INVALID_CREDENTIALS') return 'That email or password is not right. Try again.';
    if (e.code === 'WRONG_ROLE') return 'This app is for student accounts. Parents and teachers can sign in on the website.';
    if (e.code === 'TOO_MANY_REQUESTS' || e.status === 429) return 'Too many attempts. Wait a few minutes and try again.';
  }
  return 'We could not sign you in. Check your connection and try again.';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setSignedOutHandler(() => setUser(null));
    (async () => {
      try {
        if (await loadTokens()) {
          const me = await fetchMe();
          if (me.loggedIn && me.user) setUser(me.user);
        }
      } catch {
        // Offline or expired: the student lands on the welcome screen.
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const signIn = useCallback(async (email: string, password: string) => {
    setUser(await mobileLogin(email, password));
  }, []);

  const signOut = useCallback(async () => {
    await mobileLogout();
    setUser(null);
  }, []);

  const value = useMemo(() => ({ user, loading, signIn, signOut }), [user, loading, signIn, signOut]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useAuth = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
};
