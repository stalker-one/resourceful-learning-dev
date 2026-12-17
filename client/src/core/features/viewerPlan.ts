import { useEffect, useState } from 'react';
import { getSubscriptionStatus } from '../../utils/api.js';
import { useSession } from '../session';

/** The viewer's entitlement, as the gates need it. */
export type ViewerPlan = {
  /** The active plan id, or undefined for a free or signed-out visitor. */
  plan?: string;
  /** The subject a One Subject plan is for; undefined when the plan covers every subject. */
  subject?: string;
  /** `false` until the server has answered, so nothing is locked on a guess. */
  planKnown: boolean;
};

type StatusBody = {
  hasActiveSubscription?: boolean;
  plan?: string | null;
  subject?: string | null;
};

/**
 * The plan this viewer is on, from the one endpoint that already decides it.
 *
 * `GET /api/subscription/status` answers with the *effective* plan, which is the point: an admin,
 * an owner, a complimentary tester and a child on a parent's family plan all come back with the
 * plan the server itself will gate on (`resolveSubscriptionAccess`). Working it out from the user
 * document on the client would be a second copy of that policy, and the copy would drift.
 *
 * A signed-out visitor is not asked — the endpoint needs a session — so they are simply on no
 * plan, which is the right answer for them.
 */
export function useViewerPlan(): ViewerPlan {
  const { status } = useSession();
  const [state, setState] = useState<ViewerPlan>({ planKnown: false });

  useEffect(() => {
    if (status === 'loading') return undefined;
    if (status !== 'authenticated') {
      setState({ planKnown: true });
      return undefined;
    }

    let cancelled = false;
    getSubscriptionStatus()
      .then((body: StatusBody | null) => {
        if (cancelled) return;
        const active = Boolean(body?.hasActiveSubscription);
        setState({
          ...(active && body?.plan ? { plan: body.plan } : {}),
          ...(active && body?.subject ? { subject: body.subject } : {}),
          planKnown: true,
        });
      })
      .catch(() => {
        // A failed check must not hand out access; it also must not pretend to know a plan.
        if (!cancelled) setState({ planKnown: true });
      });

    return () => {
      cancelled = true;
    };
  }, [status]);

  return state;
}
