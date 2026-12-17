import React, { useState, useEffect } from 'react';
import type { IconType } from 'react-icons';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  IoCheckmarkCircle,
  IoBook,
  IoStar,
  IoPeople,
  IoShieldCheckmark,
  IoTrophy,
  IoStatsChart,
  IoLockClosed,
  IoHeart,
  IoChatbubbleEllipses,
  IoCalendarOutline,
  IoCalculator,
  IoFlask,
  IoSparkles,
  IoPaperPlaneOutline,
  IoWarning,
  IoSchool,
  IoBusiness,
} from 'react-icons/io5';
import {
  authMe,
  createCheckoutSession,
  getInsiderEligibility,
  getSubscriptionStatus,
} from '../utils/api.js';
import { useTrialDays } from '../components/premium/trial';

type PlanTheme = {
  accent: string;
  accentBg: string;
  accentLight: string;
  accentBorder: string;
  check: string;
  ring: string;
  gradient: string;
  btnOutline?: string;
  btnSolid?: string;
};

type Plan = {
  id: string;
  name: string;
  tagline: string;
  monthly: number;
  yearly: number;
  theme: PlanTheme;
  icon: IconType;
  features: string[];
  cta: string;
  popular: boolean;
  hasSubjectPicker?: boolean;
  badge?: string;
  /** Family plans are Stripe Checkout; teacher/school are one-time licences (#523). */
  cadence?: 'subscription' | 'one-time';
  priceHint?: string;
  extraHint?: string;
  /** Sold monthly only, so the yearly toggle does not apply to it (#696). */
  monthlyOnly?: boolean;
  purchase?: 'stripe' | 'signup-teacher' | 'school-enquiry';
};

type AuthUser = Record<string, unknown>;

type SubscriptionStatus = {
  hasActiveSubscription?: boolean;
  plan?: string;
};

/**
 * The £1 team plan (#696).
 *
 * Not in `PLANS`: it is rendered in its own section and only for an account the server says is
 * eligible. Hiding it is presentation — `POST /api/subscription/create-checkout-session` refuses
 * the plan for anybody else, which is the control that actually matters.
 */
const INSIDER_PLAN: Plan = {
  id: 'insider',
  name: 'Insider',
  tagline: 'Everything, for the team',
  monthly: 1,
  yearly: 1,
  theme: {
    accent: 'text-slate-700',
    accentBg: 'bg-slate-800',
    accentLight: 'bg-slate-50',
    accentBorder: 'border-slate-400',
    check: 'text-slate-500',
    ring: 'ring-slate-200',
    gradient: 'from-slate-700 to-slate-900',
    btnOutline: 'border-slate-500 text-slate-700 hover:bg-slate-50',
  },
  icon: IoSparkles,
  features: [
    'Every subject, tool and game',
    'Everything a Family Access plan includes',
    'For testing the product as a customer sees it',
  ],
  cta: 'Subscribe for £1',
  popular: false,
  badge: 'Team only',
  cadence: 'subscription',
  monthlyOnly: true,
  purchase: 'stripe',
};

const PLANS: Plan[] = [
  {
    id: 'one-subject',
    name: 'One Subject',
    tagline: 'Choose Maths or Science',
    monthly: 6.99,
    yearly: 69.99,
    theme: {
      accent: 'text-teal-600',
      accentBg: 'bg-teal-500',
      accentLight: 'bg-teal-50',
      accentBorder: 'border-teal-400',
      check: 'text-teal-500',
      ring: 'ring-teal-100',
      gradient: 'from-teal-400 to-cyan-500',
      btnOutline: 'border-teal-500 text-teal-600 hover:bg-teal-50',
    },
    icon: IoBook,
    features: [
      'All lessons & topics for one subject',
      'Quizzes, worksheets & practice',
    ],
    cta: 'Choose One Subject',
    popular: false,
    hasSubjectPicker: true,
  },
  {
    id: 'full-access',
    name: 'Full Access',
    tagline: 'Maths + Science',
    monthly: 10.99,
    yearly: 109.99,
    theme: {
      accent: 'text-violet-600',
      accentBg: 'bg-violet-600',
      accentLight: 'bg-violet-50',
      accentBorder: 'border-violet-500',
      check: 'text-violet-500',
      ring: 'ring-violet-200',
      gradient: 'from-violet-500 to-purple-600',
      btnSolid: 'bg-violet-600 text-white hover:bg-violet-700 shadow-lg shadow-violet-200',
    },
    icon: IoStar,
    features: [
      'Maths (Reception – Year 11)',
      'English (Reception – Year 11)',
      'Science (Year 1 – Year 11)',
      'GCSE resources (Years 10–11)',
      'All SkillQuest units & resources',
      'Quizzes, worksheets, videos & more',
      'Points, trophies & leaderboards',
      'Revision tools & AI quizzes',
      'A Level — coming soon',
    ],
    cta: 'Choose Full Access',
    popular: true,
  },
  {
    id: 'family-access',
    name: 'Family Access',
    tagline: 'Best value for 2+ children',
    monthly: 15.99,
    yearly: 159.99,
    theme: {
      accent: 'text-orange-500',
      accentBg: 'bg-orange-500',
      accentLight: 'bg-orange-50',
      accentBorder: 'border-orange-400',
      check: 'text-orange-500',
      ring: 'ring-orange-100',
      gradient: 'from-orange-400 to-amber-500',
      btnOutline: 'border-orange-500 text-orange-600 hover:bg-orange-50',
    },
    icon: IoPeople,
    features: [
      'Everything in Full Access',
      'Up to 3 children',
      'Individual profiles for each child',
      'Track progress for the whole family',
      'Points, trophies & leaderboards',
    ],
    cta: 'Choose Family Access',
    popular: false,
  },
];

/**
 * Teacher and school licences sit under the family row (#523).
 * Fees match the commercial account plans (individual teacher £120; school bundle £349 / 4 licences).
 * Aliyan's Stripe catalogue only sells the three family plans — these CTAs do not call Checkout.
 */
const ORG_PLANS: Plan[] = [
  {
    id: 'teacher-individual',
    name: 'Teacher',
    tagline: 'For independent teachers',
    monthly: 120,
    yearly: 120,
    cadence: 'one-time',
    priceHint: 'one-time licence',
    purchase: 'stripe',
    theme: {
      accent: 'text-sky-600',
      accentBg: 'bg-sky-500',
      accentLight: 'bg-sky-50',
      accentBorder: 'border-sky-400',
      check: 'text-sky-500',
      ring: 'ring-sky-100',
      gradient: 'from-sky-400 to-blue-500',
      btnOutline: 'border-sky-500 text-sky-600 hover:bg-sky-50',
    },
    icon: IoSchool,
    features: [
      'Teacher Hub and lesson resources',
      '1 classroom, up to 30 students',
      'Assign worksheets and track progress',
      'One-time licence — no monthly fee',
    ],
    cta: 'Choose Teacher',
    popular: false,
  },
  {
    id: 'school-pro-teacher',
    name: 'School',
    tagline: 'For schools and tuition centres',
    monthly: 349,
    yearly: 349,
    cadence: 'one-time',
    priceHint: 'for 4 teacher licences',
    extraHint: '+ £80 per extra licence',
    purchase: 'stripe',
    theme: {
      accent: 'text-indigo-600',
      accentBg: 'bg-indigo-600',
      accentLight: 'bg-indigo-50',
      accentBorder: 'border-indigo-400',
      check: 'text-indigo-500',
      ring: 'ring-indigo-100',
      gradient: 'from-indigo-500 to-violet-600',
      btnOutline: 'border-indigo-500 text-indigo-600 hover:bg-indigo-50',
    },
    icon: IoBusiness,
    features: [
      '4 Pro Teacher licences included',
      'Extra licences £80 each',
      'Up to 5 classrooms per teacher',
      '30 students per class',
      'Whole-school resources and reporting',
    ],
    cta: 'Get a school licence',
    popular: false,
  },
];

const TRUST_ITEMS = [
  { icon: IoShieldCheckmark, title: 'Curriculum aligned', desc: 'Designed for the UK curriculum', color: 'text-blue-500', bg: 'bg-blue-50' },
  { icon: IoTrophy, title: 'Motivating & rewarding', desc: 'Points, trophies & streaks', color: 'text-amber-500', bg: 'bg-amber-50' },
  { icon: IoStatsChart, title: 'Track progress', desc: 'See improvement over time', color: 'text-emerald-500', bg: 'bg-emerald-50' },
  { icon: IoLockClosed, title: 'Safe & secure', desc: 'Your data is always protected', color: 'text-violet-500', bg: 'bg-violet-50' },
];

function fmtPrice(n: number) {
  return Number(n).toFixed(2);
}

export default function Pricing() {
  const trialDays = useTrialDays();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [annual, setAnnual] = useState(false);
  const [oneSubject, setOneSubject] = useState('maths');
  const [user, setUser] = useState<AuthUser | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionStatus | null>(null);
  const [, setLoading] = useState(true);
  const [checkoutLoading, setCheckoutLoading] = useState<string | null>(null);
  const [error, setError] = useState('');
  /** Whether this account may buy the insider plan. The server decides; we only draw it (#696). */
  const [insider, setInsider] = useState(false);
  useEffect(() => {
    const init = async () => {
      try {
        const me = (await authMe()) as { loggedIn?: boolean; user?: AuthUser };
        if (me?.loggedIn) {
          setUser(me.user ?? null);
          const subStatus = (await getSubscriptionStatus().catch(() => null)) as SubscriptionStatus | null;
          if (subStatus) setSubscription(subStatus);
          const eligible = (await getInsiderEligibility().catch(() => null)) as { eligible?: boolean } | null;
          setInsider(eligible?.eligible === true);
        }
      } catch {
        setUser(null);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  useEffect(() => {
    if (searchParams.get('cancelled') === 'true') {
      setError('Payment was cancelled. Please try again when you\'re ready.');
    }
  }, [searchParams]);

  // A locked tool on the hub links here naming the plan that opens it (#563), so arrive on that
  // plan rather than at the top of a page of five.
  const wantedPlan = searchParams.get('plan');
  useEffect(() => {
    if (!wantedPlan) return;
    document.getElementById(`plan-${wantedPlan}`)?.scrollIntoView({ block: 'center' });
  }, [wantedPlan]);

  const handleSelectPlan = async (planId: string) => {
    setError('');
    const selected = [...PLANS, ...ORG_PLANS].find((item) => item.id === planId);
    const purchase = selected?.purchase ?? 'stripe';

    if (purchase === 'signup-teacher') {
      navigate('/signup?role=teacher');
      return;
    }
    if (purchase === 'school-enquiry') {
      navigate('/for-schools');
      return;
    }

    if (!user) {
      const params = new URLSearchParams({ plan: planId, billing: annual ? 'yearly' : 'monthly' });
      if (planId === 'one-subject') params.set('subject', oneSubject);
      navigate(`/signup?${params.toString()}`);
      return;
    }

    if (subscription?.hasActiveSubscription) {
      setError('You already have an active subscription. Change or cancel it in Subscription & Billing.');
      return;
    }

    setCheckoutLoading(planId);
    try {
      const result = (await createCheckoutSession({
        plan: planId,
        billing: annual ? 'yearly' : 'monthly',
        subject: planId === 'one-subject' ? oneSubject : null,
      })) as { url?: string };

      if (result.url) {
        window.location.href = result.url;
      } else {
        setError('Failed to create checkout session. Please try again.');
      }
    } catch (err: unknown) {
      console.error('Checkout error:', err);
      setError(err instanceof Error ? err.message : 'Failed to start checkout. Please try again.');
    } finally {
      setCheckoutLoading(null);
    }
  };

  const renderPlanCard = (plan: Plan) => {
    const Icon = plan.icon;
    const oneTime = plan.cadence === 'one-time';
    // A monthly-only plan ignores the yearly toggle: showing £1 /year would be wrong, and asking
    // checkout for a yearly price that does not exist answers 503 (#696).
    const fixedPrice = oneTime || plan.monthlyOnly === true;
    // List prices, always. A campaign discount is entered as a code at Stripe Checkout and
    // applied there, so this page quotes what a plan costs rather than what somebody with a code
    // might pay (#704).
    const price = fixedPrice ? plan.monthly : annual ? plan.yearly : plan.monthly;
    const period = fixedPrice ? 'month' : annual ? 'year' : 'month';
    const altPrice = annual ? plan.monthly : plan.yearly;
    const altPeriod = annual ? 'month' : 'year';
    const isCurrent = Boolean(subscription?.hasActiveSubscription && subscription?.plan === plan.id);

    const asked = plan.id === wantedPlan;

    return (
      <div
        key={plan.id}
        id={`plan-${plan.id}`}
        className={`relative flex flex-col rounded-3xl bg-white border-2 p-6 sm:p-7 shadow-lg transition-all hover:shadow-xl ${
          plan.popular
            ? `border-violet-400 ring-4 ${plan.theme.ring} scale-[1.02] lg:scale-105 z-10`
            : asked
              ? `${plan.theme.accentBorder} ring-4 ${plan.theme.ring}`
              : 'border-slate-100'
        }`}
      >
        {plan.popular && (
          <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-violet-600 text-white text-xs font-bold uppercase tracking-wider shadow-lg flex items-center gap-1.5 whitespace-nowrap">
            <IoStar className="text-amber-300" /> Most Popular
          </div>
        )}

        <div className="text-center mb-5 pt-2">
          <div className={`w-16 h-16 mx-auto rounded-full bg-gradient-to-br ${plan.theme.gradient} flex items-center justify-center shadow-lg mb-4`}>
            <Icon className="text-white text-3xl" />
          </div>
          <h3 className={`text-sm font-bold uppercase tracking-widest ${plan.theme.accent}`}>
            {plan.name}
          </h3>
          <p className="text-slate-700 mt-1">{plan.tagline}</p>
        </div>

        {plan.hasSubjectPicker && (
          <div className="mb-5 rounded-2xl border border-slate-200 bg-slate-50/80 p-3 space-y-2">
            <button
              type="button"
              onClick={() => setOneSubject('maths')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 transition-all ${
                oneSubject === 'maths'
                  ? 'border-teal-400 bg-white shadow-sm'
                  : 'border-transparent bg-transparent hover:bg-white/60'
              }`}
            >
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                oneSubject === 'maths' ? 'border-teal-500 bg-teal-500' : 'border-slate-300'
              }`}>
                {oneSubject === 'maths' && <IoCheckmarkCircle className="text-white text-xs" />}
              </div>
              <IoCalculator className="text-teal-500 text-lg" />
              <span className="text-slate-700">Maths</span>
            </button>
            <button
              type="button"
              onClick={() => setOneSubject('science')}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 transition-all ${
                oneSubject === 'science'
                  ? 'border-teal-400 bg-white shadow-sm'
                  : 'border-transparent bg-transparent hover:bg-white/60'
              }`}
            >
              <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                oneSubject === 'science' ? 'border-teal-500 bg-teal-500' : 'border-slate-300'
              }`}>
                {oneSubject === 'science' && <IoCheckmarkCircle className="text-white text-xs" />}
              </div>
              <IoFlask className="text-teal-500 text-lg" />
              <span className="text-slate-700">Science</span>
            </button>
          </div>
        )}

        {plan.badge && (
          <div className="mb-5 flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-violet-50 border border-violet-100 text-violet-600 text-xs font-bold uppercase tracking-wide">
            <IoBook className="text-sm" />
            {plan.badge}
          </div>
        )}

        <ul className="space-y-2.5 mb-6 flex-1">
          {plan.features.map((feat) => (
            <li key={feat} className="flex items-start gap-2.5 text-sm text-slate-600">
              <IoCheckmarkCircle className={`text-lg shrink-0 mt-0.5 ${plan.theme.check}`} />
              <span>{feat}</span>
            </li>
          ))}
        </ul>

        {/* Free-trial banner (#899) — subscription plans only; licences are one-time. */}
        {(plan.cadence !== 'one-time') && (
          <div
            className={`mb-5 flex items-center gap-3 rounded-2xl border px-3.5 py-3 bg-gradient-to-r ${
              plan.id === 'one-subject'
                ? 'from-teal-50 to-cyan-50/40 border-teal-100'
                : plan.id === 'family-access'
                  ? 'from-orange-50 to-amber-50/40 border-orange-100'
                  : plan.id === 'insider'
                    ? 'from-slate-50 to-slate-100/60 border-slate-200'
                    : 'from-violet-50 to-purple-50/40 border-violet-100'
            }`}
          >
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                plan.id === 'one-subject'
                  ? 'bg-teal-100 text-teal-600'
                  : plan.id === 'family-access'
                    ? 'bg-orange-100 text-orange-600'
                    : plan.id === 'insider'
                      ? 'bg-slate-200 text-slate-700'
                      : 'bg-violet-100 text-violet-600'
              }`}
            >
              <IoCalendarOutline className="text-xl" aria-hidden />
            </div>
            <div className="min-w-0 text-left leading-tight">
              <p
                className={`text-sm font-bold sm:text-base ${
                  plan.id === 'one-subject'
                    ? 'text-teal-800'
                    : plan.id === 'family-access'
                      ? 'text-orange-800'
                      : plan.id === 'insider'
                        ? 'text-slate-800'
                        : 'text-violet-800'
                }`}
              >
                {trialDays} Days Free Trial
              </p>
              <p
                className={`text-xs sm:text-sm ${
                  plan.id === 'one-subject'
                    ? 'text-teal-600/90'
                    : plan.id === 'family-access'
                      ? 'text-orange-600/90'
                      : plan.id === 'insider'
                        ? 'text-slate-600'
                        : 'text-violet-600/90'
                }`}
              >
                Cancel any time before it ends
              </p>
            </div>
          </div>
        )}

        {/*
          The sentence that keeps the trial honest (#899).

          The card is taken at checkout and charged when the trial ends — that is how Stripe's
          `trial_period_days` works, and a band that says only "Cancel Anytime" lets somebody
          believe no card is needed. Saying it here, before the button, is the difference between
          a trial and a surprise: Stripe's own page says it too, but by then they have clicked.
        */}
        {(plan.cadence !== 'one-time') && (
          <p className="mb-5 text-center text-xs leading-relaxed text-slate-500">
            Your card is saved at checkout and charged on day {trialDays}. Cancel before then and you
            pay nothing.
          </p>
        )}

        <div className="text-center mb-5">
          <div className="flex items-baseline justify-center gap-1">
            <span className="text-4xl font-black text-slate-900">£{fmtPrice(price)}</span>
            {oneTime ? (
              <span className="text-slate-500">one-time</span>
            ) : (
              <span className="text-slate-500">/{period}</span>
            )}
          </div>
          <div className="mt-2 flex flex-col items-center justify-center gap-1 text-sm text-slate-400">
            {/* A monthly-only plan has no yearly price, so it gets no "£x /year — 2 months free"
                line either; that row would be quoting a price nothing sells at (#696). */}
            {fixedPrice ? (
              <>
                {plan.priceHint ? <span>{plan.priceHint}</span> : null}
                {plan.extraHint ? <span>{plan.extraHint}</span> : null}
              </>
            ) : (
              <div className="flex items-center justify-center gap-2">
                <span>£{fmtPrice(altPrice)} /{altPeriod}</span>
                {!annual && (
                  <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-600 text-[10px] font-bold uppercase">
                    2 months free
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => handleSelectPlan(plan.id)}
          disabled={checkoutLoading === plan.id || isCurrent}
          className={`block w-full py-3.5 rounded-full text-center font-bold text-sm transition-all border-2 disabled:opacity-60 disabled:cursor-not-allowed ${
            plan.popular
              ? plan.theme.btnSolid
              : `${plan.theme.btnOutline} bg-white`
          }`}
        >
          {checkoutLoading === plan.id ? (
            <span className="inline-flex items-center gap-2">
              <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
              </svg>
              Processing...
            </span>
          ) : isCurrent ? (
            'Current Plan'
          ) : (
            plan.cta
          )}
        </button>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 via-white to-violet-50/30">
      {/* Hero */}
      <section className="relative pt-24 sm:pt-28 pb-10 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none overflow-hidden">
          <div className="absolute top-24 left-[8%] text-slate-200 text-3xl rotate-12">
            <IoPaperPlaneOutline />
          </div>
          <div className="absolute top-32 right-[12%] text-amber-200 text-2xl">
            <IoSparkles />
          </div>
          <div className="absolute top-40 left-[18%] text-emerald-200 text-xl font-serif">√x</div>
          <div className="absolute top-28 right-[22%] text-violet-200 text-lg font-serif">x²</div>
          <div className="absolute top-20 left-1/2 -translate-x-1/2 w-[500px] h-[500px] bg-gradient-to-br from-violet-100/40 via-blue-50/30 to-transparent rounded-full blur-3xl" />
        </div>

        <div className="relative max-w-4xl mx-auto px-4 text-center">
          <h1 className="text-3xl sm:text-4xl lg:text-5xl text-slate-800 leading-tight">
            Choose the plan that{' '}
            <span className="italic text-transparent bg-clip-text bg-gradient-to-r from-violet-500 via-purple-500 to-fuchsia-500 font-serif">
              powers progress!
            </span>
          </h1>
          <p className="mt-4 text-slate-500 text-base sm:text-lg max-w-2xl mx-auto">
            High quality learning. Built for results. Loved by thousands of learners.
          </p>
        </div>
      </section>

      {/* Billing toggle */}
      <section className="pb-10">
        <div className="max-w-md mx-auto px-4">
          <div className="flex items-center justify-center gap-3 mb-4 text-slate-500 text-sm">
            <IoCalendarOutline className="text-lg" />
            <span>Billing cycle</span>
          </div>
          <div className="relative flex items-center p-1.5 rounded-full bg-white border border-slate-200 shadow-sm">
            <button
              type="button"
              onClick={() => setAnnual(false)}
              className={`flex-1 py-2.5 rounded-full text-sm transition-all ${
                !annual ? 'bg-violet-600 text-white shadow-md' : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              Pay monthly
            </button>
            <button
              type="button"
              onClick={() => setAnnual(true)}
              className={`relative flex-1 py-2.5 rounded-full text-sm transition-all ${
                annual ? 'bg-violet-600 text-white shadow-md' : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              Pay yearly
            </button>
            <span className="absolute -top-3 right-8 px-2 py-0.5 rounded-full bg-emerald-500 text-white text-[10px] font-bold uppercase tracking-wide shadow-sm">
              2 months free
            </span>
          </div>
        </div>
      </section>

      {/* Error/Info Messages */}
      {error && (
        <div className="max-w-2xl mx-auto px-4 mb-6">
          <div className="flex items-center gap-3 p-4 rounded-xl bg-red-50 border border-red-100 text-red-700">
            <IoWarning className="text-xl shrink-0" />
            <p className="text-sm">{error}</p>
            <button type="button" onClick={() => setError('')} className="ml-auto text-red-400 hover:text-red-600">×</button>
          </div>
        </div>
      )}

      {subscription?.hasActiveSubscription && (
        <div className="max-w-2xl mx-auto px-4 mb-6">
          <div className="flex items-center justify-between gap-4 p-4 rounded-xl bg-emerald-50 border border-emerald-100">
            <div className="flex items-center gap-3">
              <IoCheckmarkCircle className="text-2xl text-emerald-500" />
              <div>
                <p className="font-bold text-emerald-800">You have an active subscription</p>
                <p className="text-sm text-emerald-600">Plan: {subscription.plan?.replace('-', ' ').replace(/\b\w/g, l => l.toUpperCase())}</p>
              </div>
            </div>
            <Link to="/billing" className="px-4 py-2 rounded-full bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 transition-colors">
              Manage
            </Link>
          </div>
        </div>
      )}

      {/* Pricing cards */}
      <section className="pb-16">
        <div className="max-w-6xl mx-auto px-4">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 lg:gap-5 items-stretch">
            {PLANS.map((plan) => renderPlanCard(plan))}
          </div>
        </div>
      </section>

      {insider && (
        <section className="pb-16">
          <div className="max-w-md mx-auto px-4">
            <div className="text-center mb-6">
              <h2 className="text-2xl font-black text-slate-800">For the team</h2>
              <p className="mt-2 text-slate-500 text-sm">
                Full access at £1 a month, so the paid journey gets walked the way a customer walks
                it. Only visible to the team.
              </p>
            </div>
            {renderPlanCard(INSIDER_PLAN)}
          </div>
        </section>
      )}

      <section className="pb-16">
        <div className="max-w-4xl mx-auto px-4">
          <div className="text-center mb-8">
            <h2 className="text-2xl sm:text-3xl font-black text-slate-800">For teachers and schools</h2>
            <p className="mt-2 text-slate-500 text-sm sm:text-base">
              One-time licences for classrooms. Same curriculum tools, with seats for students.
            </p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-5 items-stretch">
            {ORG_PLANS.map((plan) => renderPlanCard(plan))}
          </div>
        </div>
      </section>

      {/* Trust bar */}
      <section className="pb-12">
        <div className="max-w-5xl mx-auto px-4">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            {TRUST_ITEMS.map((item) => (
              <div key={item.title} className="flex flex-col items-center text-center p-4">
                <div className={`w-12 h-12 rounded-2xl ${item.bg} flex items-center justify-center mb-3`}>
                  <item.icon className={`text-2xl ${item.color}`} />
                </div>
                <h4 className="text-sm font-bold text-slate-800">{item.title}</h4>
                <p className="text-xs text-slate-500 mt-1">{item.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer banner */}
      <section className="pb-20">
        <div className="max-w-5xl mx-auto px-4">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-6 p-6 sm:p-8 rounded-3xl bg-slate-50 border border-slate-100">
            <div className="flex items-start gap-3 text-center sm:text-left">
              <div className="w-10 h-10 rounded-full bg-violet-100 flex items-center justify-center shrink-0">
                <IoHeart className="text-violet-500 text-xl" />
              </div>
              <p className="text-sm text-slate-600 leading-relaxed max-w-md">
                <span className="font-bold text-slate-800">Risk free.</span>{' '}
                Cancel online anytime. No contracts. No hidden fees. Just flexible learning.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row items-center gap-3 shrink-0">
              <span className="text-sm text-slate-500">Questions? We&apos;re here to help!</span>
              <a
                href="mailto:support@resourcefullearning.co.uk"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-white border border-slate-200 text-slate-700 text-sm font-bold shadow-sm hover:shadow-md hover:border-violet-200 transition-all"
              >
                <IoChatbubbleEllipses className="text-violet-500" />
                Contact us
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
