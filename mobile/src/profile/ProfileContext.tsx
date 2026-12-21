import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { useAuth } from '../auth/AuthContext';
import type { KeyStage } from '../theme';

// TODO(api): the server does not store year group, goals or reminder choices for students yet
// (see "Where subscription status, year group and key stage come from" in docs/mobile/AUTH_CONTRACT.md). Until it does, they are kept on the device, per account.
export type LocalProfile = {
  onboarded: boolean;
  yearGroup: number; // 1-13
  subjects: string[];
  goals: string[];
  dailyMinutes: number | null;
  reminders: { homework: boolean; daily: boolean; exams: boolean; revision: boolean };
};

const defaults: LocalProfile = {
  onboarded: false,
  yearGroup: 10,
  subjects: ['Maths', 'English', 'Science'],
  goals: [],
  dailyMinutes: 10,
  reminders: { homework: true, daily: false, exams: true, revision: false },
};

export function keyStageOf(year: number): KeyStage {
  return year <= 6 ? 'ks1-2' : year <= 9 ? 'ks3' : 'gcse';
}
export function yearLabel(year: number) {
  const ks = year <= 2 ? 'KS1' : year <= 6 ? 'KS2' : year <= 9 ? 'KS3' : year <= 11 ? 'GCSE' : 'A-Level';
  return `Year ${year} • ${ks}`;
}

type Ctx = { profile: LocalProfile; ready: boolean; update: (p: Partial<LocalProfile>) => Promise<void> };
const C = createContext<Ctx | null>(null);

export function ProfileProvider({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const [profile, setProfile] = useState<LocalProfile>(defaults);
  const [ready, setReady] = useState(false);
  const key = user ? `rl.profile.${user.id}` : null;

  useEffect(() => {
    setReady(false);
    if (!key) { setProfile(defaults); setReady(true); return; }
    SecureStore.getItemAsync(key)
      .then((raw) => setProfile(raw ? { ...defaults, ...JSON.parse(raw) } : defaults))
      .catch(() => setProfile(defaults))
      .finally(() => setReady(true));
  }, [key]);

  const update = useCallback(async (p: Partial<LocalProfile>) => {
    const next = { ...profile, ...p };
    setProfile(next);
    if (key) await SecureStore.setItemAsync(key, JSON.stringify(next)).catch(() => {});
  }, [profile, key]);

  const value = useMemo(() => ({ profile, ready, update }), [profile, ready, update]);
  return <C.Provider value={value}>{children}</C.Provider>;
}

export const useProfile = () => {
  const v = useContext(C);
  if (!v) throw new Error('useProfile must be used inside ProfileProvider');
  return v;
};
