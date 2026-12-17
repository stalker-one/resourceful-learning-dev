import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { getProfile } from '../api';
import type { TeachingProfile } from '../types';
import { StudioStateContext } from './studioState';

/** The teaching profile, loaded once for the whole studio: every page prefills from it. */
export function StudioProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<TeachingProfile | null>(null);

  const reloadProfile = useCallback(async () => {
    try {
      setProfile(await getProfile());
    } catch {
      // The pages that need it say so; the shell still renders.
    }
  }, []);

  useEffect(() => {
    void reloadProfile();
  }, [reloadProfile]);

  const value = useMemo(() => ({ profile, setProfile, reloadProfile }), [profile, reloadProfile]);
  return <StudioStateContext.Provider value={value}>{children}</StudioStateContext.Provider>;
}
