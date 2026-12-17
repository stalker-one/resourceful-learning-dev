import React from 'react';
import { Link } from 'react-router-dom';
import {
  IoArrowForward,
  IoPlay,
  IoShieldCheckmarkOutline,
  IoSparkles,
  IoSparklesOutline,
  IoStatsChartOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import { MARKETING_IMAGES, MARKETING_VIDEOS } from '../utils/marketingImages.js';

const FEATURES = [
  { icon: IoSparklesOutline, label: 'Engaging content' },
  { icon: IoStatsChartOutline, label: 'Track progress' },
  { icon: IoShieldCheckmarkOutline, label: 'Safe & secure' },
];

const PARTNERS = [
  'Smart Tuition Online',
  'Smart AI Tutor',
  'Tutor 4 Schools',
  'Smart Global Academy',
  'Smart Progress Tracker',
  'MorphX',
];

export default function StartTodaySection() {
  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-[#eef2ff] via-[#f8f7ff] to-[#ede9fe] px-4 sm:px-6 pt-12 pb-8">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 opacity-40"
        style={{
          backgroundImage: `url(${MARKETING_IMAGES.hero})`,
          backgroundSize: 'cover',
          backgroundPosition: 'center top',
          maskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.35), transparent 70%)',
          WebkitMaskImage: 'linear-gradient(to bottom, rgba(0,0,0,0.35), transparent 70%)',
        }}
      />

      <div className="relative max-w-6xl mx-auto">
        <div className="grid min-w-0 lg:grid-cols-2 gap-10 lg:gap-12 items-center">
          <div>
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/80 border border-violet-200 text-violet-700 text-[12px] font-extrabold uppercase tracking-[0.14em] shadow-sm">
              <IoSparkles className="text-amber-400" aria-hidden />
              Ready to begin?
            </span>
            <h2 className="mt-4 text-3xl sm:text-4xl lg:text-[2.75rem] font-black text-[#1a2744] leading-tight">
              Start your learning journey{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-violet-600 via-fuchsia-500 to-[#4a7fd4]">today.</span>
            </h2>

            <p className="mt-4 text-slate-600 leading-relaxed text-[15px] lg:text-base max-w-lg">
              Join thousands of students already building skills, earning trophies and achieving their goals with Resourceful Learning.
            </p>

            <div className="mt-6 flex flex-wrap gap-x-6 gap-y-3">
              {FEATURES.map(({ icon: Icon, label }) => (
                <span key={label} className="inline-flex items-center gap-2 text-sm font-semibold text-slate-700">
                  <Icon className="text-violet-600 text-lg shrink-0" aria-hidden />
                  {label}
                </span>
              ))}
            </div>

            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                to="/signup"
                className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white font-bold shadow-lg shadow-violet-300/40 hover:-translate-y-0.5 transition-all"
              >
                Start Free Today
                <IoArrowForward aria-hidden />
              </Link>
              <Link
                to="/how-it-works"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl border-2 border-violet-200 bg-white/80 text-slate-700 font-semibold hover:bg-white transition-colors"
              >
                <span className="w-8 h-8 rounded-full border-2 border-violet-400 flex items-center justify-center shrink-0">
                  <IoPlay className="text-violet-600 text-sm ml-0.5" aria-hidden />
                </span>
                See How It Works
              </Link>
            </div>
          </div>

          <div className="relative rounded-[2rem] overflow-hidden shadow-2xl border-4 border-white aspect-video bg-slate-900 rl-float-slow">
            <iframe
              title="Resourceful Learning — learning is an adventure"
              src={`https://www.youtube.com/embed/${MARKETING_VIDEOS.startToday}?rel=0&modestbranding=1&playsinline=1`}
              className="absolute inset-0 w-full h-full border-0"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              allowFullScreen
              loading="lazy"
            />
          </div>
        </div>

        <div className="mt-10 rounded-2xl bg-white/90 backdrop-blur-sm border border-white shadow-md px-4 sm:px-6 py-5">
          <p className="text-center text-xs font-bold uppercase tracking-widest text-slate-400 mb-4">
            Trusted by
          </p>
          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-3">
            {PARTNERS.map((name) => (
              <span
                key={name}
                className="text-xs sm:text-sm font-semibold text-slate-500 hover:text-slate-700 transition-colors whitespace-nowrap"
              >
                {name}
              </span>
            ))}
          </div>
        </div>

        <div className="mt-6 rounded-[2rem] bg-gradient-to-r from-violet-600 via-indigo-600 to-[#4a7fd4] px-5 sm:px-8 py-6 sm:py-7 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-xl shadow-indigo-300/30">
          <div className="flex items-start sm:items-center gap-4">
            <span className="w-14 h-14 rounded-full bg-amber-400/25 border border-amber-300/40 flex items-center justify-center shrink-0">
              <IoTrophyOutline className="text-amber-300 text-3xl" aria-hidden />
            </span>
            <div>
              <p className="text-xl sm:text-2xl font-black text-white leading-tight">
                Learn. Practice. Succeed.
              </p>
              <p className="mt-1 text-sm sm:text-base text-white/85">
                Your future is built one step at a time.
              </p>
              <p className="mt-1 text-amber-200 italic font-medium text-sm sm:text-base">
                Let&apos;s build it together.
              </p>
            </div>
          </div>
          <Link
            to="/signup"
            className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl bg-white text-violet-700 font-bold shadow-lg hover:bg-violet-50 transition-colors shrink-0"
          >
            Start Free Today
            <IoArrowForward className="text-violet-600" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
