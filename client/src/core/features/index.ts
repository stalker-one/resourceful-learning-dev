import { createContext, createElement, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import type { FeatureFlag, FeaturesResponse } from '@contracts/index';
import { useSession } from '../session';

export { PLAN_LABELS, planLabel, unlockedByLabel } from './plans';
export { RequirePlan } from './RequirePlan';
export { useViewerPlan } from './viewerPlan';
export type { ViewerPlan } from './viewerPlan';
export { SUBJECT_SCOPED_PLAN, canonicalSubjectKey, subjectAllowed, useSubjectLock } from './subjects';
export type { SubjectLock } from './subjects';
export { SubjectClaimContext, useSubjectClaim } from './subjectClaim';
export type { ClaimSubject } from './subjectClaim';

type FeatureFlagsState = {
  features: Record<string, FeatureFlag>;
  status: 'loading' | 'ready' | 'error';
  role?: string;
};

const emptyState: FeatureFlagsState = {
  features: {},
  status: 'loading',
};

/** Client-shipped flags the server catalogue may not list yet. Omitted keys stay on; an explicit `enabled: false` still wins. */
export const CLIENT_FEATURE_DEFAULTS: Record<string, FeatureFlag> = {
  'tools-hub': { enabled: true },
  'worksheet-builder': { enabled: true },
  'exam-plan': { enabled: true },
  'lesson-studio': { enabled: true },
  'test-me': { enabled: true },
  'revision-roulette': { enabled: true },
  'word-quest': { enabled: true },
  'parent-hub': { enabled: true },
  'teacher-hub': { enabled: true },
  'school-hub': { enabled: true },
  'rewards-centre': { enabled: true },
  'english-hub': { enabled: true },
  leaderboard: { enabled: true },
};

/**
 * Shipped product pages — never let an incomplete FEATURES_ENABLED allowlist show Coming Soon
 * (#436, english-hub from #413).
 */
const SHIPPED_PAGE_FLAGS = new Set(['parent-hub', 'teacher-hub', 'school-hub', 'english-hub', 'rewards-centre', 'leaderboard']);

export function mergeKnownFeatures(payload: Record<string, FeatureFlag>): Record<string, FeatureFlag> {
  const merged = { ...CLIENT_FEATURE_DEFAULTS };
  for (const [key, flag] of Object.entries(payload)) {
    if (SHIPPED_PAGE_FLAGS.has(key) && CLIENT_FEATURE_DEFAULTS[key]?.enabled && flag.enabled === false) {
      merged[key] = { ...flag, enabled: true };
      continue;
    }
    merged[key] = flag;
  }
  return merged;
}

const FeatureFlagsContext = createContext<FeatureFlagsState>(emptyState);

/** The catalogue changes with a deploy, not with a navigation: one request per page load. */
let featuresInFlight: Promise<FeaturesResponse> | null = null;

export function resetFeaturesCache(): void {
  featuresInFlight = null;
}

export async function fetchFeatures(): Promise<FeaturesResponse> {
  if (featuresInFlight) return featuresInFlight;
  featuresInFlight = (async () => {
    const res = await fetch('/api/features', { credentials: 'include' });
    if (!res.ok) {
      throw new Error('Failed to load features');
    }
    return res.json() as Promise<FeaturesResponse>;
  })();
  try {
    return await featuresInFlight;
  } catch (error) {
    featuresInFlight = null;
    throw error;
  }
}

export function FeatureFlagsProvider({ children }: { children: ReactNode }) {
  const { user } = useSession();
  const [state, setState] = useState<FeatureFlagsState>(emptyState);

  useEffect(() => {
    let cancelled = false;
    fetchFeatures()
      .then((payload) => {
        if (!cancelled) {
          setState({ features: mergeKnownFeatures(payload.features), status: 'ready' });
        }
      })
      .catch(() => {
        if (!cancelled) {
          const useFallback = import.meta.env.DEV || import.meta.env.VITE_MOCK_API === 'true';
          setState({
            features: useFallback ? CLIENT_FEATURE_DEFAULTS : {},
            status: useFallback ? 'ready' : 'error',
          });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The session already speaks one role name for the whole client (#235), so nothing is mapped
  // here — a second mapping is the thing that went out of step.
  const value = useMemo<FeatureFlagsState>(
    () => ({ ...state, role: user?.role }),
    [state, user?.role],
  );
  return createElement(FeatureFlagsContext.Provider, { value }, children);
}

export function useFeatureFlags(): FeatureFlagsState {
  return useContext(FeatureFlagsContext);
}

export function useFeature(key: string): FeatureFlag {
  const { features } = useFeatureFlags();
  return features[key] ?? { enabled: false };
}
