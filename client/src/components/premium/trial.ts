import { useEffect, useState } from 'react';

/** The trial length until the server has said otherwise: 30 days from #1305. */
export const DEFAULT_TRIAL_DAYS = 30;

let known: number | null = null;
let asking: Promise<number> | null = null;

/** The server's free trial length (`GET /api/billing/trial`), asked once per page load. */
export function fetchTrialDays(): Promise<number> {
  if (known !== null) return Promise.resolve(known);
  asking ??= fetch('/api/billing/trial', { credentials: 'include' })
    .then((response) => (response.ok ? (response.json() as Promise<{ days?: unknown }>) : { days: null }))
    .then(({ days }) => {
      known = typeof days === 'number' && days > 0 ? days : DEFAULT_TRIAL_DAYS;
      return known;
    })
    .catch(() => {
      asking = null;
      return DEFAULT_TRIAL_DAYS;
    });
  return asking;
}

/**
 * How many days the free trial lasts, for every page that mentions it (#1305). The server owns
 * the number (`TRIAL_DAYS_DEFAULT`), so the pricing cards, banners and Stripe always agree.
 */
export function useTrialDays(): number {
  const [days, setDays] = useState(known ?? DEFAULT_TRIAL_DAYS);
  useEffect(() => {
    let live = true;
    void fetchTrialDays().then((value) => {
      if (live) setDays(value);
    });
    return () => {
      live = false;
    };
  }, []);
  return days;
}

/** Forgets the cached length (tests). */
export function resetTrialDays(): void {
  known = null;
  asking = null;
}

/** The plan most learners take, and the one the pricing page opens on from a trial button (#1075). */
export const TRIAL_PLAN_PATH = '/pricing?plan=full-access';

type SubscriptionStatus = { hasActiveSubscription?: boolean; freeTrialClaimed?: boolean } | null | undefined;

/**
 * A free trial is on offer to anyone without a plan who has not used theirs (#899, #1075).
 * Signed-out visitors count as on offer: the pricing page asks them to sign in first.
 */
export function trialOnOffer(subscription: SubscriptionStatus): boolean {
  return !subscription?.hasActiveSubscription && subscription?.freeTrialClaimed !== true;
}
