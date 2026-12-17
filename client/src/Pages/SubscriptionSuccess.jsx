import { useEffect, useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { IoCheckmarkCircleOutline, IoSparklesOutline, IoArrowForward, IoRocketOutline, IoWarningOutline } from 'react-icons/io5';
import { verifyCheckoutSession } from '../utils/api.js';

export default function SubscriptionSuccess() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [status, setStatus] = useState('verifying');
  const [planInfo, setPlanInfo] = useState(null);

  useEffect(() => {
    const sessionId = searchParams.get('session_id');
    if (!sessionId) {
      setStatus('error');
      return;
    }

    const verify = async () => {
      try {
        const result = await verifyCheckoutSession(sessionId);
        if (result.success) {
          setStatus('success');
          setPlanInfo({
            plan: result.plan,
            subject: result.subject,
          });
        } else {
          setStatus('pending');
        }
      } catch (err) {
        console.error('Verification error:', err);
        setStatus('error');
      }
    };

    verify();
  }, [searchParams]);

  if (status === 'verifying') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-violet-50 via-white to-white">
        <div className="text-center">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-violet-100 flex items-center justify-center animate-pulse">
            <IoSparklesOutline className="text-3xl text-violet-500" aria-hidden />
          </div>
          <h1 className="text-2xl font-bold text-slate-800 mb-2">Verifying your subscription...</h1>
          <p className="text-slate-500">Please wait a moment.</p>
        </div>
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-red-50 via-white to-white px-4">
        <div className="text-center max-w-md">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-red-100 flex items-center justify-center">
            <IoWarningOutline className="text-3xl text-red-500" aria-hidden />
          </div>
          <h1 className="text-2xl font-bold text-slate-800 mb-2">Something went wrong</h1>
          <p className="text-slate-500 mb-6">
            We couldn't verify your subscription. If you were charged, please contact support.
          </p>
          <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
            <Link
              to="/pricing"
              className="px-6 py-3 rounded-full bg-violet-600 text-white font-bold hover:bg-violet-700 transition-colors"
            >
              Try again
            </Link>
            <a
              href="mailto:support@resourcefullearning.co.uk"
              className="px-6 py-3 rounded-full border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-colors"
            >
              Contact support
            </a>
          </div>
        </div>
      </div>
    );
  }

  const planName = planInfo?.plan?.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Your Plan';

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-emerald-50 via-white to-white px-4 pt-20">
      <div className="text-center max-w-lg">
        <div className="relative w-24 h-24 mx-auto mb-6">
          <div className="absolute inset-0 rounded-full bg-emerald-100 animate-ping opacity-30" />
          <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 flex items-center justify-center shadow-lg shadow-emerald-200">
            <IoCheckmarkCircleOutline className="text-5xl text-white" aria-hidden />
          </div>
        </div>

        <h1 className="text-3xl sm:text-4xl font-bold text-slate-800 mb-3">
          Welcome to {planName}!
        </h1>
        <p className="text-lg text-slate-600 mb-8">
          Your subscription is now active. You have full access to all the learning resources in your plan.
        </p>

        {planInfo?.subject && (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-violet-100 text-violet-700 text-sm font-bold mb-8">
            <IoSparklesOutline aria-hidden />
            Subject: {planInfo.subject.charAt(0).toUpperCase() + planInfo.subject.slice(1)}
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-100 shadow-lg p-6 mb-8">
          <h2 className="font-bold text-slate-800 mb-4 flex items-center justify-center gap-2">
            <IoRocketOutline className="text-violet-500" aria-hidden />
            What's next?
          </h2>
          <ul className="text-left space-y-3 text-slate-600">
            <li className="flex items-start gap-3">
              <IoCheckmarkCircleOutline className="text-emerald-500 text-lg shrink-0 mt-0.5" aria-hidden />
              <span>Explore all learning resources and materials</span>
            </li>
            <li className="flex items-start gap-3">
              <IoCheckmarkCircleOutline className="text-emerald-500 text-lg shrink-0 mt-0.5" aria-hidden />
              <span>Start your SkillQuest journey and earn points</span>
            </li>
            <li className="flex items-start gap-3">
              <IoCheckmarkCircleOutline className="text-emerald-500 text-lg shrink-0 mt-0.5" aria-hidden />
              <span>Track your progress and compete on leaderboards</span>
            </li>
          </ul>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3">
          <Link
            to="/skill-quest"
            className="inline-flex items-center gap-2 px-8 py-4 rounded-full bg-violet-600 text-white font-bold shadow-lg shadow-violet-200 hover:bg-violet-700 hover:shadow-xl transition-all"
          >
            Start Learning
            <IoArrowForward />
          </Link>
          {/* Straight after paying, what somebody wants to check is the payment — the plan, the
              date and the receipt — not their profile (#788). */}
          <Link
            to="/billing"
            className="px-6 py-4 rounded-full border border-slate-200 text-slate-600 font-bold hover:bg-slate-50 transition-colors"
          >
            View your subscription
          </Link>
        </div>
      </div>
    </div>
  );
}
