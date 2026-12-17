import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoLockClosed, IoCheckmarkCircle } from 'react-icons/io5';
import { AppLoadingScreen } from './AppLoadingScreen';
import { UnlockPremium } from './premium/UnlockPremium';
import { trialOnOffer } from './premium/trial';
import { authMe, getSubscriptionStatus } from '../utils/api.js';
import { SubjectClaimContext } from '../core/features/subjectClaim';
import { subjectAllowed } from '../core/features/subjects';

/** "maths" is a key; the sentence a learner reads wants a word. */
function subjectName(subject) {
  const raw = String(subject || '').trim();
  if (!raw) return 'one subject';
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function useSubscription() {
  const [user, setUser] = useState(null);
  const [subscription, setSubscription] = useState(null);
  const [loading, setLoading] = useState(true);
  const [hasAccess, setHasAccess] = useState(false);

  useEffect(() => {
    const check = async () => {
      try {
        const me = await authMe();
        if (me?.loggedIn) {
          setUser(me.user);
          
          if (me.user?.role === 'admin' || me.user?.isOwner) {
            setHasAccess(true);
            setLoading(false);
            return;
          }
          
          const subStatus = await getSubscriptionStatus().catch(() => null);
          setSubscription(subStatus);
          setHasAccess(subStatus?.hasActiveSubscription || false);
        } else {
          setUser(null);
          setHasAccess(false);
        }
      } catch {
        setUser(null);
        setHasAccess(false);
      } finally {
        setLoading(false);
      }
    };
    check();
  }, []);

  return { user, subscription, loading, hasAccess };
}

/**
 * The paywall for a page.
 *
 * `subject` is for pages that are about one subject. A One Subject plan is an active
 * subscription, so `hasAccess` is true on it — which is why the subject has to be its own
 * refusal rather than a variation on "no plan at all", and why the upgrade state below sat
 * unreachable until #562 wired it up. The server refuses the same request anyway; this is what
 * the learner sees instead of a failed fetch.
 *
 * @param {{ children?: import('react').ReactNode, subject?: string | null }} props
 */
export default function SubscriptionGuard({ children, subject = null }) {
  const { user, subscription, loading, hasAccess } = useSubscription();
  const [claimed, setClaimed] = useState(null);
  const asked = subject || claimed;
  const wrongSubject =
    Boolean(asked) && !subjectAllowed(subscription?.plan, subscription?.subject, asked);

  if (loading) {
    return <AppLoadingScreen variant="section" />;
  }

  if (!user) {
    return (
      <div className="min-h-screen pt-28 pb-16 flex items-center justify-center bg-gradient-to-b from-violet-50/50 via-white to-white px-4">
        <div className="max-w-md w-full text-center">
          <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-gradient-to-br from-violet-500 to-purple-600 flex items-center justify-center shadow-xl shadow-violet-200">
            <IoLockClosed className="text-4xl text-white" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-800 mb-3">
            Sign in to continue
          </h1>
          <p className="text-slate-500 mb-8">
            Create an account or sign in to access all learning resources.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/login"
              className="w-full sm:w-auto px-8 py-3.5 rounded-full bg-violet-600 text-white font-bold shadow-lg shadow-violet-200 hover:bg-violet-700 transition-all"
            >
              Sign in
            </Link>
            <Link
              to="/signup"
              className="w-full sm:w-auto px-8 py-3.5 rounded-full border-2 border-violet-200 text-violet-600 font-bold hover:bg-violet-50 transition-all"
            >
              Create account
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (!hasAccess || wrongSubject) {
    return (
      <UnlockPremium
        wrongSubject={wrongSubject ? { subject: subjectName(subscription?.subject) } : null}
        trialAvailable={trialOnOffer(subscription)}
      />
    );
  }

  return <SubjectClaimContext.Provider value={setClaimed}>{children}</SubjectClaimContext.Provider>;
}

export function SubscriptionBadge({ className = '' }) {
  const { subscription } = useSubscription();

  if (!subscription?.hasActiveSubscription) return null;

  const planLabels = {
    'one-subject': 'Single Subject',
    'full-access': 'Full Access',
    'family-access': 'Family',
  };

  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold ${className}`}>
      <IoCheckmarkCircle className="text-sm" />
      {planLabels[subscription.plan] || 'Premium'}
    </span>
  );
}
