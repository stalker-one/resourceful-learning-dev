import { createContext, useContext } from 'react';
import type { TeachingProfile } from '../types';

export type StudioState = {
  profile: TeachingProfile | null;
  setProfile: (profile: TeachingProfile) => void;
  reloadProfile: () => Promise<void>;
};

export const StudioStateContext = createContext<StudioState | null>(null);

/** The teaching profile every studio page prefills from (provided by `StudioProvider`). */
export function useStudio(): StudioState {
  const state = useContext(StudioStateContext);
  if (!state) throw new Error('useStudio must be used inside StudioProvider');
  return state;
}
