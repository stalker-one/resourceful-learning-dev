import type { FeatureFlag, FeatureUser, FeaturesResponse } from '../../types/index.js';
import { FEATURE_DEFAULTS, FEATURE_KEYS } from './catalogue.js';

export { FEATURE_DEFAULTS, FEATURE_KEYS };

export function parseEnabledKeys(raw: string | undefined): string[] | null {
  if (raw == null || raw.trim() === '') {
    return null;
  }
  return raw.split(',').map((key) => key.trim()).filter(Boolean);
}

/**
 * Shipped product pages (not experimental tools). A production FEATURES_ENABLED allowlist often
 * lists tools only and would otherwise flip these off → Coming Soon on `/parent`, `/teacher`,
 * `/english-hub` (#436, #413).
 */
const SHIPPED_PAGE_FLAGS = new Set([
  'parent-hub',
  'teacher-hub',
  'homework',
  'file-proxy',
  'school-hub',
  'english-hub',
  'rewards-centre',
  'leaderboard',
  // Billing is not an experiment, and an allowlist that forgot it would take away the one page a
  // customer uses to cancel, renew or read what they have paid (#780).
  'billing-centre',
  // The affiliate programme is live and linked from the account menu, so an allowlist of tools
  // must not turn it back into Coming Soon (#843).
  'affiliates',
  // A linked game is in players' hands; an allowlist of tools must not cut it off (#993).
  'game-integration',
  // Grade Target is live and free for every signed-in account (#1223).
  'grade-calculator',
  // The Learning Assistant is on every page (#1254).
  'learning-assistant',
]);

export function getFeatures(envValue = process.env.FEATURES_ENABLED): Record<string, FeatureFlag> {
  const allowlist = parseEnabledKeys(envValue);
  const features: Record<string, FeatureFlag> = {};
  for (const key of FEATURE_KEYS) {
    const defaults = FEATURE_DEFAULTS[key];
    if (!defaults) {
      continue;
    }
    const enabled =
      allowlist == null
        ? defaults.enabled
        : allowlist.includes(key) || (SHIPPED_PAGE_FLAGS.has(key) && defaults.enabled === true);
    features[key] = {
      enabled,
      ...(defaults.roles ? { roles: defaults.roles } : {}),
      ...(defaults.plans ? { plans: defaults.plans } : {}),
    };
  }
  return features;
}

export function getFeaturesResponse(envValue = process.env.FEATURES_ENABLED): FeaturesResponse {
  return { features: getFeatures(envValue) };
}

/**
 * Whether the flag itself is on, regardless of who is asking. Mounting a module and reads that
 * any signed-in user may make check this; `isFeatureEnabled` adds the role/plan limits for the
 * actions the catalogue restricts.
 */
export function isFeatureOn(key: string, envValue = process.env.FEATURES_ENABLED): boolean {
  return getFeatures(envValue)[key]?.enabled === true;
}

/** Why a feature is not available to this user, or `ok` when it is. */
export type FeatureVerdict = 'ok' | 'off' | 'role' | 'plan';

/**
 * The same decision `isFeatureEnabled` makes, but it says which rule turned the answer down.
 *
 * The caller needs that difference. A flag that is off, or a role that may never use a tool, is
 * something we decline to admit exists at all. A plan that does not include it is the opposite:
 * the person has an account, the tool is real, and they have a way to reach it — so they should
 * be told, not shown a dead end.
 */
export function featureVerdict(
  key: string,
  user?: FeatureUser | null,
  envValue = process.env.FEATURES_ENABLED,
): FeatureVerdict {
  const flag = getFeatures(envValue)[key];
  if (!flag?.enabled) {
    return 'off';
  }
  if (flag.roles && flag.roles.length > 0) {
    if (!user?.role || !flag.roles.includes(user.role)) {
      return 'role';
    }
  }
  if (flag.plans && flag.plans.length > 0) {
    // No plan at all lands here too: a free account is simply not on a plan that includes this.
    if (!user?.plan || !flag.plans.includes(user.plan)) {
      return 'plan';
    }
  }
  return 'ok';
}

export function isFeatureEnabled(key: string, user?: FeatureUser | null, envValue = process.env.FEATURES_ENABLED): boolean {
  return featureVerdict(key, user, envValue) === 'ok';
}

/** The plans that would unlock `key`, so we can say what to upgrade to. Empty means any plan. */
export function plansFor(key: string, envValue = process.env.FEATURES_ENABLED): string[] {
  return getFeatures(envValue)[key]?.plans ?? [];
}
