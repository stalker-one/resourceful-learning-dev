import { useEffect, useState } from 'react';
import { apiRequest } from '../../core/api';
import { useSession } from '../../core/session';

/** `GET /api/worksheets/quota` — `limit` and `remaining` are null on a plan with no cap. */
type Quota = { limit: number | null; used: number; remaining: number | null };

/**
 * How many free worksheets are left this month, or null when there is no cap to report.
 *
 * The Worksheet Builder is the one tool no plan gates: a free account gets a few a month, which
 * is the funnel. So its card says what is left instead of showing a lock (#563) — the number the
 * builder itself enforces, read from the same endpoint rather than guessed from the plan.
 */
export function useFreeWorksheets(enabled: boolean): number | null {
  const { status } = useSession();
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    if (!enabled || status !== 'authenticated') return undefined;

    let cancelled = false;
    apiRequest<Quota>('/api/worksheets/quota')
      .then((quota) => {
        if (!cancelled) setRemaining(quota?.remaining ?? null);
      })
      // A count we could not fetch is a line we leave off, not an error to show.
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [enabled, status]);

  return remaining;
}

/**
 * The sentence for that count, or undefined when there is nothing worth saying.
 *
 * "Free" only when there is no plan behind it. Every paid plan has a monthly allowance — 50 on
 * each, unlimited on Insider (#966) — and telling a Family Access customer that
 * their fifty are free tells them they are paying for nothing (#600).
 */
export function allowanceNote(remaining: number | null, hasPlan = false): string | undefined {
  if (remaining === null) return undefined;
  if (remaining <= 0) return hasPlan ? 'No worksheets left this month' : 'No free worksheets left this month';
  const noun = hasPlan ? 'worksheet' : 'free worksheet';
  return `${remaining} ${noun}${remaining === 1 ? '' : 's'} left this month`;
}
