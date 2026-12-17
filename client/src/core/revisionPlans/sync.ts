import { useEffect } from 'react';
import { apiRequest } from '../api';
import { useSession } from '../session';
import {
  getRevisionPlans,
  markRevisionPlansSynced,
  replaceRevisionPlans,
  revisionPlansUnsynced,
} from '../../utils/profile.js';

/** The account keeps this many sessions; the newest win when a planner grows past it. */
const MAX_SYNCED = 600;
/** Edits are sent in one go once the student pauses, not on every tick. */
const PUSH_DELAY_MS = 1500;

type Plan = { id?: string; date?: string };

const ENDPOINT = '/api/learning/revision-plans';

function newestFirst(plans: Plan[]): Plan[] {
  return [...plans]
    .filter((plan) => plan?.id && /^\d{4}-\d{2}-\d{2}$/.test(String(plan.date || '')))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .slice(0, MAX_SYNCED);
}

export async function pushRevisionPlans(): Promise<boolean> {
  try {
    await apiRequest(ENDPOINT, { method: 'PUT', body: JSON.stringify({ plans: newestFirst(getRevisionPlans()) }) });
    markRevisionPlansSynced();
    return true;
  } catch {
    // Still marked unsynced, so the next edit or visit tries again.
    return false;
  }
}

/**
 * Bring this browser and the account into line (#1130). Unsent edits here win, because they are
 * the newest thing the student did; otherwise the account's copy wins, because another device may
 * have changed it. A planner that only ever lived in this browser is uploaded the first time.
 */
export async function pullRevisionPlans(): Promise<void> {
  let remote: { plans?: Plan[] };
  try {
    remote = await apiRequest<{ plans?: Plan[] }>(ENDPOINT);
  } catch {
    return;
  }
  const local = getRevisionPlans() as Plan[];
  const server = Array.isArray(remote?.plans) ? remote.plans : [];
  if (revisionPlansUnsynced() || (server.length === 0 && local.length > 0)) {
    await pushRevisionPlans();
    return;
  }
  replaceRevisionPlans(server);
}

/** Keeps a signed-in student's Revision Planner on their account. Mounted once, at the app root. */
export function RevisionPlanSync(): null {
  const { status, user } = useSession();
  const learnerId = status === 'authenticated' && user?.role === 'student' ? String(user.id || '') : '';

  useEffect(() => {
    if (!learnerId) return undefined;
    let timer: number | undefined;
    void pullRevisionPlans();

    const onPlans = (event: Event) => {
      if ((event as CustomEvent<{ source?: string }>).detail?.source !== 'local') return;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void pushRevisionPlans(), PUSH_DELAY_MS);
    };
    const onHide = () => {
      if (document.visibilityState === 'hidden' && revisionPlansUnsynced()) {
        window.clearTimeout(timer);
        void pushRevisionPlans();
      }
    };
    window.addEventListener('profile:plans', onPlans);
    document.addEventListener('visibilitychange', onHide);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('profile:plans', onPlans);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [learnerId]);

  return null;
}
