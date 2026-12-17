import React from 'react';
import { Link } from 'react-router-dom';
import {
  IoArrowForward,
  IoBookOutline,
  IoCheckmarkCircle,
  IoFlameOutline,
  IoHomeOutline,
  IoLockClosedOutline,
  IoPeopleOutline,
  IoSchoolOutline,
  IoShieldCheckmarkOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import { StepBadge } from './MarketingDecor.jsx';
import { MARKETING_VIDEOS } from '../utils/marketingImages.js';

const PARENT_BULLETS = [
  'Learn at your own pace',
  'Year 1 → GCSE & beyond',
  'Track progress & achievements',
];

const SCHOOL_BULLETS = [
  'Curriculum-aligned learning',
  'Student & class progress',
  'Easy access to learning resources',
];

const TRUST_ITEMS = [
  { icon: IoLockClosedOutline, title: 'Safe & Secure', desc: 'Always protected' },
  { icon: IoBookOutline, title: 'Curriculum Aligned', desc: 'British Curriculum' },
  { icon: IoTrophyOutline, title: 'Built to Motivate', desc: 'Progress that matters' },
  { icon: IoPeopleOutline, title: 'Schools & Tuition', desc: 'Used by centres' },
];

function ProgressMiniRing({ pct = 78 }) {
  const r = 22;
  const c = 2 * Math.PI * r;
  const offset = c - (pct / 100) * c;
  return (
    <svg width="56" height="56" viewBox="0 0 56 56" aria-hidden>
      <circle cx="28" cy="28" r={r} fill="none" stroke="#e2e8f0" strokeWidth="5" />
      <circle
        cx="28"
        cy="28"
        r={r}
        fill="none"
        stroke="#8b5cf6"
        strokeWidth="5"
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={offset}
        transform="rotate(-90 28 28)"
      />
      <text x="28" y="31" textAnchor="middle" fill="#6d28d9" fontSize="11" fontWeight="700">{pct}%</text>
    </svg>
  );
}

function MarketingClip({ src, label }) {
  return (
    <video
      src={src}
      autoPlay
      loop
      muted
      playsInline
      preload="metadata"
      aria-label={label}
      className="absolute inset-0 w-full h-full object-cover object-center"
    />
  );
}

function HomeLearningVisual() {
  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl overflow-hidden shadow-lg border border-slate-200/80 ring-1 ring-violet-100/60 aspect-[4/3] bg-slate-100">
        <MarketingClip
          src={MARKETING_VIDEOS.homeLearning}
          label="Parents and students learning at home"
        />
      </div>

      <div className="rounded-xl bg-white border border-slate-200/90 shadow-sm px-4 py-3">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <ProgressMiniRing pct={78} />
            <div className="min-w-0">
              <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wide">Progress tracking</p>
              <p className="text-xs font-bold text-slate-800">78% mastery</p>
              <p className="text-[11px] text-violet-600 font-semibold truncate">Next: Quadratic Equations</p>
            </div>
          </div>
          <div className="hidden sm:block w-px h-10 bg-slate-200 shrink-0" aria-hidden />
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            {[
              { icon: IoTrophyOutline, label: 'Topic Master', color: 'text-violet-700 bg-violet-50 border-violet-100' },
              { icon: IoTrophyOutline, label: 'Quiz Champ', color: 'text-emerald-700 bg-emerald-50 border-emerald-100' },
              { icon: IoFlameOutline, label: '7 Day Streak', color: 'text-orange-700 bg-orange-50 border-orange-100' },
            ].map(({ icon: Icon, label, color }) => (
              <span
                key={label}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-[10px] font-semibold ${color}`}
              >
                <Icon className="text-sm shrink-0" aria-hidden />
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ClassroomLearningVisual() {
  const students = [
    { name: 'Ali R.', colors: ['bg-violet-400', 'bg-sky-400', 'bg-emerald-400', 'bg-slate-200'] },
    { name: 'Zara K.', colors: ['bg-violet-400', 'bg-sky-400', 'bg-slate-200', 'bg-slate-200'] },
    { name: 'Jack V.', colors: ['bg-violet-400', 'bg-sky-400', 'bg-emerald-400', 'bg-amber-400'] },
    { name: 'Mia T.', colors: ['bg-violet-400', 'bg-slate-200', 'bg-slate-200', 'bg-slate-200'] },
  ];

  return (
    <div className="space-y-3">
      <div className="relative rounded-2xl overflow-hidden shadow-lg border border-slate-200/80 ring-1 ring-sky-100/60 aspect-[4/3] bg-slate-100">
        <MarketingClip
          src={MARKETING_VIDEOS.classroomLearning}
          label="Teacher using Resourceful Learning in the classroom"
        />
      </div>

      <div className="rounded-xl bg-white border border-slate-200/90 shadow-sm px-4 py-3">
        <p className="text-[10px] font-bold text-sky-600 uppercase tracking-wide">Class progress at a glance</p>
        <ul className="mt-2.5 space-y-2">
          {students.map(({ name, colors }) => (
            <li key={name} className="flex items-center gap-3">
              <span className="text-[11px] font-semibold text-slate-700 w-12 shrink-0 truncate">{name}</span>
              <div className="flex-1 flex gap-1 h-2">
                {colors.map((c, i) => (
                  <div key={i} className={`flex-1 rounded-full ${c}`} />
                ))}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function AudienceCard({ theme, icon: Icon, title, desc, bullets, ctaLabel, ctaTo }) {
  const isViolet = theme === 'violet';
  const pillClass = isViolet ? 'bg-violet-100 text-violet-700' : 'bg-sky-100 text-sky-700';
  const iconBox = isViolet ? 'bg-violet-100 text-violet-600' : 'bg-sky-100 text-sky-600';
  const checkColor = isViolet ? 'text-violet-600' : 'text-sky-600';
  const btnClass = isViolet
    ? 'bg-violet-600 hover:bg-violet-700 shadow-violet-200'
    : 'bg-sky-600 hover:bg-sky-700 shadow-sky-200';

  return (
    <div className="rounded-3xl bg-white border-2 border-white shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all duration-300 p-5 sm:p-6">
      <div className={`w-12 h-12 rounded-2xl ${iconBox} flex items-center justify-center mb-4 shadow-sm`}>
        <Icon className="text-xl" aria-hidden />
      </div>
      <h3 className="text-xl font-black text-slate-900">{title}</h3>
      <p className="mt-2 text-sm text-slate-600 leading-relaxed">{desc}</p>
      <ul className="mt-4 space-y-2.5">
        {bullets.map((b) => (
          <li key={b} className="flex items-center gap-2 text-sm text-slate-600">
            <IoCheckmarkCircle className={`${checkColor} text-lg shrink-0`} aria-hidden />
            {b}
          </li>
        ))}
      </ul>
      <Link
        to={ctaTo}
        className={`group mt-6 inline-flex items-center gap-2 px-6 py-3 rounded-full text-white text-sm font-bold shadow-lg hover:-translate-y-0.5 active:scale-95 transition-all ${btnClass}`}
      >
        {ctaLabel}
        <IoArrowForward className="transition-transform group-hover:translate-x-0.5" aria-hidden />
      </Link>
    </div>
  );
}

export default function BuiltForLearningSection() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#f5f7fb] to-[#eef2fb] py-12 lg:py-16 px-4 sm:px-6">
      <div className="relative max-w-6xl mx-auto text-center">
        <div className="flex justify-center">
          <StepBadge num="06" label="Built for every way of learning" tone="violet" />
        </div>

        <h2 className="mt-4 text-3xl sm:text-4xl lg:text-[2.5rem] font-black text-[#1a2744] max-w-3xl mx-auto leading-tight">
          Learning that works{' '}
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-600 to-indigo-600">
            wherever it happens.
          </span>
        </h2>

        <p className="mt-4 text-slate-600 max-w-2xl mx-auto text-[15px] leading-relaxed">
          Whether you&apos;re learning independently, supporting your child, teaching a class or running a tuition centre, Resourceful Learning keeps learning structured and progress visible.
        </p>
      </div>

      <div className="relative max-w-6xl mx-auto mt-10 lg:mt-12">
        <div className="grid min-w-0 lg:grid-cols-[1fr_auto_1fr] gap-8 lg:gap-6 items-start">
          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-violet-100 text-violet-700 text-[11px] font-bold uppercase tracking-wide">
              <IoHomeOutline aria-hidden />
              Home Learning
            </span>
            <HomeLearningVisual />
            <AudienceCard
              theme="violet"
              icon={IoPeopleOutline}
              title="For Parents & Students"
              desc="Learn independently with clear paths, engaging resources and progress you can see."
              bullets={PARENT_BULLETS}
              ctaLabel="Start Learning"
              ctaTo="/for-parents"
            />
          </div>

          <div className="hidden lg:flex flex-col items-center justify-center pt-16 px-2">
            <div className="relative flex flex-col items-center">
              <div className="w-px h-16 border-l-2 border-dashed border-slate-300 absolute -top-16 left-1/2 -translate-x-1/2" aria-hidden />
              <img
                src="/logos/logo-new.png"
                alt="Resourceful Learning"
                className="w-16 h-16 object-contain drop-shadow-md"
              />
              <p className="mt-2 text-[9px] font-bold uppercase tracking-[0.12em] text-slate-500 text-center leading-tight max-w-[90px]">
                Resourceful Learning
              </p>
              <div className="absolute top-1/2 -left-20 w-16 border-t-2 border-dashed border-slate-300 -translate-y-1/2" aria-hidden />
              <div className="absolute top-1/2 -right-20 w-16 border-t-2 border-dashed border-slate-300 -translate-y-1/2" aria-hidden />
            </div>
          </div>

          <div className="space-y-4">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-sky-100 text-sky-700 text-[11px] font-bold uppercase tracking-wide">
              <IoSchoolOutline aria-hidden />
              Classroom Learning
            </span>
            <ClassroomLearningVisual />
            <AudienceCard
              theme="sky"
              icon={IoSchoolOutline}
              title="For Schools & Tuition Centres"
              desc="Give learners structured resources while teachers get a clearer view of progress."
              bullets={SCHOOL_BULLETS}
              ctaLabel="For Schools & Tuition"
              ctaTo="/for-schools"
            />
          </div>
        </div>
      </div>

      <div className="relative max-w-6xl mx-auto mt-10 rounded-3xl bg-white border-2 border-white px-5 sm:px-6 py-5 shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-start gap-3">
            <IoShieldCheckmarkOutline className="text-[#4a7fd4] text-2xl shrink-0 mt-0.5" aria-hidden />
            <div className="text-left">
              <p className="font-bold text-slate-900">Trusted by families, tutors and schools.</p>
              <p className="text-sm text-slate-500 mt-0.5">
                Designed to make learning simpler, smarter and more effective for everyone.
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
            {TRUST_ITEMS.map(({ icon: Icon, title, desc }) => (
              <div key={title} className="flex items-start gap-2 min-w-0">
                <Icon className="text-[#4a7fd4] text-base shrink-0 mt-0.5" aria-hidden />
                <div>
                  <p className="text-xs font-bold text-slate-800 leading-tight">{title}</p>
                  <p className="text-[10px] text-slate-500 mt-0.5 leading-snug">{desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
