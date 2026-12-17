import React from 'react';
import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import {
  IoArrowForward,
  IoBookOutline,
  IoCheckmarkCircle,
  IoDocumentTextOutline,
  IoExtensionPuzzleOutline,
  IoHeartOutline,
  IoHelpCircleOutline,
  IoReaderOutline,
  IoRocketOutline,
  IoSparklesOutline,
  IoStatsChartOutline,
  IoTimeOutline,
  IoVideocamOutline,
} from 'react-icons/io5';
import { MARKETING_IMAGES } from '../utils/marketingImages.js';
import { KEY_STAGE_IDS } from '../utils/keyStages.js';
import styles from './marketing.module.css';

const HERO_BULLETS = [
  { icon: IoBookOutline, text: 'Curriculum aligned' },
  { icon: IoTimeOutline, text: 'Learn at their own pace' },
  { icon: IoStatsChartOutline, text: 'Progress you can actually see' },
];

const LEARN_STEPS = [
  { icon: IoVideocamOutline, label: 'Watch', color: 'bg-violet-100 text-violet-600' },
  { icon: IoReaderOutline, label: 'Read', color: 'bg-sky-100 text-sky-600' },
  { icon: IoDocumentTextOutline, label: 'Practise', color: 'bg-emerald-100 text-emerald-600' },
  { icon: IoExtensionPuzzleOutline, label: 'Quiz', color: 'bg-amber-100 text-amber-600' },
];

const CONFIDENCE_CARDS = [
  { q: 'What should I revise?', icon: IoHelpCircleOutline, color: 'border-violet-100 bg-violet-50/80', iconColor: 'text-violet-600 bg-violet-100' },
  { q: 'Are they actually making progress?', icon: IoStatsChartOutline, color: 'border-emerald-100 bg-emerald-50/80', iconColor: 'text-emerald-600 bg-emerald-100' },
  { q: 'How do we stay organized?', icon: IoBookOutline, color: 'border-sky-100 bg-sky-50/80', iconColor: 'text-sky-600 bg-sky-100' },
  { q: 'They actually enjoy using it!', icon: IoHeartOutline, color: 'border-rose-100 bg-rose-50/80', iconColor: 'text-rose-600 bg-rose-100' },
];

const STAGE_CARDS = [
  {
    title: 'Primary',
    years: 'Year 1 – 6',
    href: `/packs?keyStage=${KEY_STAGE_IDS.ks2}`,
    bullets: ['Build strong foundations', 'Fun, age-appropriate resources'],
    icon: 'primary',
  },
  {
    title: 'Secondary',
    years: 'Year 7 – 9',
    href: `/packs?keyStage=${KEY_STAGE_IDS.ks3}`,
    bullets: ['Structured unit paths', 'Videos, slides & practice'],
    icon: 'secondary',
  },
  {
    title: 'Post-16',
    years: 'Year 10 – 11',
    href: `/packs?keyStage=${KEY_STAGE_IDS.gcse}`,
    bullets: ['GCSE-ready content', 'Revision & exam prep'],
    icon: 'post16',
  },
  {
    title: 'Beyond',
    years: 'A Level & more',
    href: '/coming-soon',
    bullets: ['Stretching further', 'More subjects coming'],
    icon: 'beyond',
    comingSoon: true,
  },
];

const AVAILABLE_NOW = [
  'Skill Quest units & topics',
  'Videos, slides & worksheets',
  'Quizzes & end-of-unit tests',
  'Points, trophies & leaderboards',
  'Progress tracking for parents',
];

const COMING_NEXT = [
  'Revision notes & flashcards',
  'AI-powered quiz generator',
  'More subjects & key stages',
  'Family profiles & shared plans',
];

const TRUST_STRIP = [
  'Cancel anytime',
  'UK curriculum aligned',
  'Safe & secure platform',
  'Motivating for learners',
];

function StageIconPrimary() {
  return (
    <svg viewBox="0 0 64 64" className="w-14 h-14" aria-hidden>
      <path d="M18 22c0-4 4-7 9-7h10c5 0 9 3 9 7v3H18v-3z" fill="#c2410c" stroke="#7c2d12" strokeWidth="1.5" strokeLinejoin="round" />
      <rect x="16" y="25" width="32" height="28" rx="6" fill="#ef4444" stroke="#7c2d12" strokeWidth="1.5" />
      <path d="M24 18v7M40 18v7" stroke="#92400e" strokeWidth="3" strokeLinecap="round" />
      <rect x="28" y="34" width="8" height="7" rx="2" fill="#fbbf24" stroke="#92400e" strokeWidth="1.2" />
      <path d="M22 53v5c0 2 3 3 6 3h8c3 0 6-1 6-3v-5" fill="#dc2626" stroke="#7c2d12" strokeWidth="1.5" />
    </svg>
  );
}

function StageIconSecondary() {
  return (
    <svg viewBox="0 0 64 64" className="w-14 h-14" aria-hidden>
      <rect x="14" y="18" width="12" height="34" rx="2" fill="#22c55e" stroke="#14532d" strokeWidth="1.5" />
      <rect x="26" y="14" width="12" height="38" rx="2" fill="#eab308" stroke="#854d0e" strokeWidth="1.5" />
      <rect x="38" y="20" width="12" height="32" rx="2" fill="#38bdf8" stroke="#0c4a6e" strokeWidth="1.5" />
      <rect x="22" y="24" width="8" height="2" rx="1" fill="#fff" opacity="0.5" />
      <rect x="34" y="20" width="8" height="2" rx="1" fill="#fff" opacity="0.5" />
      <rect x="46" y="26" width="8" height="2" rx="1" fill="#fff" opacity="0.5" />
    </svg>
  );
}

function StageIconPost16() {
  return (
    <svg viewBox="0 0 64 64" className="w-14 h-14" aria-hidden>
      <circle cx="32" cy="34" r="18" fill="#fff" stroke="#dc2626" strokeWidth="3" />
      <circle cx="32" cy="34" r="11" fill="#fff" stroke="#dc2626" strokeWidth="2.5" />
      <circle cx="32" cy="34" r="4" fill="#dc2626" />
      <path d="M44 18 L32 34" stroke="#2563eb" strokeWidth="3" strokeLinecap="round" />
      <path d="M44 18 L38 20 L41 26 Z" fill="#3b82f6" stroke="#1e40af" strokeWidth="1.2" strokeLinejoin="round" />
    </svg>
  );
}

function StageIconBeyond() {
  return (
    <svg viewBox="0 0 64 64" className="w-14 h-14" aria-hidden>
      <path d="M8 28 L32 16 L56 28 L32 24 Z" fill="#1e293b" stroke="#0f172a" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M32 24v28" stroke="#0f172a" strokeWidth="2" />
      <ellipse cx="32" cy="28" rx="24" ry="5" fill="none" stroke="#334155" strokeWidth="1.5" />
      <path d="M48 20c4 8 4 16 0 24" stroke="#eab308" strokeWidth="2.5" strokeLinecap="round" fill="none" />
      <circle cx="48" cy="44" r="3" fill="#fbbf24" stroke="#ca8a04" strokeWidth="1.2" />
    </svg>
  );
}

const STAGE_ICONS = {
  primary: StageIconPrimary,
  secondary: StageIconSecondary,
  post16: StageIconPost16,
  beyond: StageIconBeyond,
};

function SectionTag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-block px-3 py-1 rounded-full bg-sky-100 text-sky-700 text-[11px] font-bold uppercase tracking-wider">
      {children}
    </span>
  );
}

export default function ForParents() {
  return (
    <div className="min-h-screen bg-white">
      {/* Hero */}
      <section className="relative overflow-hidden pt-24 sm:pt-28 pb-14 lg:pb-20">
        <div aria-hidden className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_#eef6ff_0%,_#ffffff_55%)]" />
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-10 lg:gap-14 items-center">
          <div>
            <SectionTag>For Parents & Students</SectionTag>
            <h1 className="mt-4 text-3xl sm:text-4xl lg:text-[2.75rem] font-black text-[#1a2744] leading-[1.12]">
              Give them a clearer way to learn.
            </h1>
            <p className="mt-4 text-slate-600 leading-relaxed text-base lg:text-lg max-w-lg">
              From Year 1 through to GCSE and beyond — structured paths, engaging resources and progress you can see together.
            </p>
            <ul className="mt-6 space-y-3">
              {HERO_BULLETS.map(({ icon: Icon, text }) => (
                <li key={text} className="flex items-center gap-3 text-slate-700 font-medium">
                  <span className="w-9 h-9 rounded-xl bg-sky-100 text-sky-600 flex items-center justify-center shrink-0">
                    <Icon className="text-lg" aria-hidden />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-primary hover:bg-[#3369b0] text-white font-bold shadow-lg shadow-blue-200/50 transition-all hover:-translate-y-0.5"
              >
                Start Learning
                <IoArrowForward aria-hidden />
              </Link>
              <Link
                to="/skill-quest"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl border-2 border-primary text-primary font-bold hover:bg-sky-50 transition-colors"
              >
                Explore Skill Quest
              </Link>
            </div>
          </div>

          <div className="relative">
            <div className="rounded-3xl overflow-hidden shadow-2xl shadow-blue-200/30 border border-white ring-1 ring-slate-100">
              <img
                src={MARKETING_IMAGES.parentStudent}
                alt="Parent and student learning together"
                width={1200}
                height={800}
                className="w-full h-auto object-cover"
                loading="eager"
              />
            </div>
            <div className="absolute -left-2 sm:-left-4 top-8 max-w-[180px] rounded-2xl bg-white shadow-xl border border-slate-100 p-3 animate-bounce-slow">
              <p className="text-[10px] font-bold text-sky-600 uppercase">Maths · Year 7</p>
              <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
                <div className="h-full w-[68%] bg-sky-500 rounded-full" />
              </div>
              <p className="mt-1.5 text-xs font-bold text-slate-800">68% unit complete</p>
            </div>
            <div className="absolute -right-1 sm:right-0 bottom-16 max-w-[200px] rounded-2xl bg-violet-600 text-white shadow-xl p-3 text-sm font-semibold leading-snug">
              &ldquo;I actually understand this now!&rdquo;
            </div>
            <div className="absolute left-8 -bottom-2 sm:bottom-4 max-w-[190px] rounded-2xl bg-emerald-500 text-white shadow-xl p-3 text-sm font-semibold leading-snug">
              Keep going! You&apos;re making progress!
            </div>
          </div>
        </div>
      </section>

      {/* Learn · Practise · Master */}
      <section className="py-14 lg:py-18 bg-slate-50/80 border-y border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <h2 className="text-2xl sm:text-3xl font-black text-[#1a2744]">
              Learn. Practise. <span className="text-primary">Master.</span>
            </h2>
            <p className="mt-3 text-slate-600 leading-relaxed">
              Every topic follows a clear path — watch, read, practise and quiz — so learners always know what to do next.
            </p>
            <div className="mt-8 grid grid-cols-2 gap-4">
              {LEARN_STEPS.map(({ icon: Icon, label, color }) => (
                <div key={label} className="flex items-center gap-3 p-3 rounded-2xl bg-white border border-slate-100 shadow-sm">
                  <span className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${color}`}>
                    <Icon className="text-xl" aria-hidden />
                  </span>
                  <span className="font-bold text-slate-800">{label}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="rounded-2xl overflow-hidden shadow-xl border-8 border-slate-800 bg-slate-900">
            <img
              src={MARKETING_IMAGES.howYouLearn}
              alt="Resourceful Learning lesson interface"
              width={1200}
              height={800}
              className="w-full h-auto object-cover"
              loading="lazy"
            />
          </div>
        </div>
      </section>

      {/* Support with confidence */}
      <section className="relative py-14 lg:py-18 overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute inset-0 opacity-30">
          <IoSparklesOutline className="absolute top-12 left-[8%] text-sky-200 text-4xl rotate-12" />
          <IoRocketOutline className="absolute top-24 right-[12%] text-violet-200 text-5xl -rotate-6" />
          <span className="absolute bottom-16 left-[15%] w-3 h-3 rounded-full bg-amber-200" />
          <span className="absolute top-1/2 right-[20%] w-2 h-2 rounded-full bg-sky-300" />
        </div>
        <div className="relative max-w-6xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6 mb-10">
            <div className="max-w-xl">
              <SectionTag>Less guessing, more independent learning</SectionTag>
              <h2 className="mt-3 text-2xl sm:text-3xl font-black text-[#1a2744]">
                Support their learning with confidence.
              </h2>
            </div>
            <p className={`hidden lg:block ${styles.heroTagline} text-2xl text-sky-400/80 rotate-3 max-w-[220px] text-right leading-snug`}>
              Build good habits for a brighter future ↓
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {CONFIDENCE_CARDS.map(({ q, icon: Icon, color, iconColor }) => (
              <div key={q} className={`rounded-2xl border p-5 shadow-sm ${color}`}>
                <span className={`inline-flex w-10 h-10 rounded-xl items-center justify-center ${iconColor}`}>
                  <Icon className="text-xl" aria-hidden />
                </span>
                <p className="mt-4 text-sm font-bold text-slate-800 leading-snug">{q}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stage cards */}
      <section className="py-14 lg:py-18 bg-gradient-to-b from-white to-slate-50">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <h2 className="text-2xl sm:text-3xl font-black text-[#1a2744] text-center">
            A path for every stage
          </h2>
          <p className="mt-2 text-slate-600 text-center max-w-2xl mx-auto">
            Pick the right starting point — from primary foundations to GCSE and beyond.
          </p>
          <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {STAGE_CARDS.map(({ title, years, href, bullets, icon, comingSoon }) => {
              const Icon = STAGE_ICONS[icon as keyof typeof STAGE_ICONS];
              return (
              <Link
                key={title}
                to={href}
                className="group rounded-2xl bg-white border border-slate-200 shadow-sm hover:shadow-lg hover:-translate-y-1 transition-all p-5 sm:p-6 flex flex-col items-center text-center"
              >
                <span className="flex items-center justify-center w-16 h-16 rounded-2xl bg-slate-50/80 group-hover:scale-105 transition-transform">
                  <Icon />
                </span>
                <h3 className="mt-4 text-lg font-black text-[#1a2744]">{title}</h3>
                <p className="mt-1 text-sm font-semibold text-primary">{years}</p>
                <ul className="mt-4 space-y-2 flex-1 w-full text-left">
                  {bullets.map((b) => (
                    <li key={b} className="flex items-start gap-2 text-xs text-slate-600">
                      <IoCheckmarkCircle className="text-emerald-500 shrink-0 mt-0.5" aria-hidden />
                      {b}
                    </li>
                  ))}
                </ul>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-bold text-primary group-hover:gap-2 transition-all">
                  {comingSoon ? 'Coming soon' : 'Explore'}
                  <IoArrowForward aria-hidden />
                </span>
              </Link>
              );
            })}
          </div>
        </div>
      </section>

      {/* Available / Coming */}
      <section className="py-14 lg:py-18 border-t border-slate-100">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-10">
          <div className="rounded-3xl bg-white border border-slate-200 shadow-md p-6 sm:p-8">
            <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-600 flex items-center gap-1.5">
              <IoCheckmarkCircle aria-hidden /> Available now
            </p>
            <h3 className="mt-2 text-xl font-black text-slate-900">Everything in one place</h3>
            <ul className="mt-5 space-y-3">
              {AVAILABLE_NOW.map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-sm text-slate-700">
                  <IoCheckmarkCircle className="text-emerald-500 shrink-0" aria-hidden />
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative rounded-3xl bg-gradient-to-br from-violet-50 to-indigo-50 border border-violet-100 p-6 sm:p-8">
            <p className={`${styles.heroTagline} text-xl text-violet-500/80 absolute top-4 right-6 rotate-6 hidden sm:block`}>
              Always improving ✨
            </p>
            <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600 flex items-center gap-1.5">
              <IoRocketOutline aria-hidden /> Coming next
            </p>
            <h3 className="mt-2 text-xl font-black text-slate-900">Even more ways to learn</h3>
            <ul className="mt-5 space-y-3">
              {COMING_NEXT.map((item) => (
                <li key={item} className="flex items-center gap-2.5 text-sm text-slate-700">
                  <span className="w-5 h-5 rounded-full bg-violet-100 text-violet-600 flex items-center justify-center text-[10px] font-bold shrink-0">+</span>
                  {item}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Pricing teaser */}
      <section className="py-14 bg-slate-50 border-y border-slate-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 text-center">
          <h2 className="text-2xl sm:text-3xl font-black text-[#1a2744]">Simple plans for families</h2>
          <p className="mt-3 text-slate-600">
            One subject, full access or family plans — choose what fits your home.
          </p>
          <Link
            to="/pricing"
            className="mt-6 inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl bg-primary hover:bg-[#3369b0] text-white font-bold shadow-lg transition-all hover:-translate-y-0.5"
          >
            View Plans & Pricing
            <IoArrowForward aria-hidden />
          </Link>
          <div className="mt-8 flex flex-wrap justify-center gap-x-6 gap-y-2">
            {TRUST_STRIP.map((t) => (
              <span key={t} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <IoCheckmarkCircle className="text-emerald-500" aria-hidden />
                {t}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-14 px-4 sm:px-6">
        <div className="max-w-5xl mx-auto rounded-[2rem] bg-gradient-to-br from-[#1a2744] via-[#243656] to-primary p-8 sm:p-12 text-center text-white relative overflow-hidden shadow-2xl">
          <div aria-hidden className="absolute inset-0 opacity-20">
            <span className="absolute top-6 left-10 w-4 h-4 rounded-full bg-amber-400" />
            <span className="absolute top-12 right-16 w-3 h-3 rounded-full bg-pink-400 rotate-45" />
            <span className="absolute bottom-10 left-1/4 w-5 h-5 rounded-sm bg-emerald-400 rotate-12" />
            <span className="absolute bottom-8 right-1/3 w-4 h-4 rounded-full bg-violet-400" />
          </div>
          <h2 className="relative text-2xl sm:text-3xl font-black">Ready to make learning simpler?</h2>
          <p className="relative mt-3 text-white/80 max-w-lg mx-auto">
            Join families using Resourceful Learning to build confidence, track progress and celebrate wins together.
          </p>
          <Link
            to="/signup"
            className="relative mt-8 inline-flex items-center gap-2 px-8 py-3.5 rounded-2xl bg-white text-[#1a2744] font-black hover:bg-slate-50 transition-colors shadow-lg"
          >
            Start Learning Today
            <IoArrowForward aria-hidden />
          </Link>
        </div>
      </section>

      <style dangerouslySetInnerHTML={{ __html: `
        @keyframes bounce-slow {
          0%, 100% { transform: translateY(-4px); }
          50% { transform: translateY(0); }
        }
        .animate-bounce-slow { animation: bounce-slow 3.5s ease-in-out infinite; }
      `}} />
    </div>
  );
}
