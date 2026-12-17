import React from 'react';
import { Link } from 'react-router-dom';
import {
  IoAdd,
  IoArrowForward,
  IoBookOutline,
  IoDocumentTextOutline,
  IoFlashOutline,
  IoLayersOutline,
  IoSchoolOutline,
  IoSparklesOutline,
  IoStatsChartOutline,
  IoTimeOutline,
} from 'react-icons/io5';
import { ImageSeamFade, MobileEdgeFade, SideGradientWash, StepBadge } from './MarketingDecor.jsx';
import { MARKETING_IMAGES } from '../utils/marketingImages.js';

const WHY_ITEMS = [
  {
    title: 'Year 1 → GCSE → beyond',
    desc: 'All stages in one journey',
    icon: IoSchoolOutline,
    color: 'bg-[#4a7fd4]',
  },
  {
    title: 'Maths, English & Science',
    desc: 'All core subjects covered',
    icon: IoBookOutline,
    color: 'bg-sky-400',
  },
  {
    title: 'Learn at your own pace',
    desc: 'Your journey, your timeline',
    icon: IoTimeOutline,
    color: 'bg-emerald-500',
  },
  {
    title: 'Progress in one place',
    desc: 'Skills, packs & quizzes together',
    icon: IoStatsChartOutline,
    color: 'bg-amber-500',
  },
];

const COMING_ITEMS = [
  { title: 'Revision notes', desc: 'Smart notes to review faster', icon: IoDocumentTextOutline },
  { title: 'Flashcards', desc: 'Memorise key points in minutes', icon: IoLayersOutline },
  { title: 'AI quizzes', desc: 'Instant practice questions', icon: IoFlashOutline },
  { title: 'More subjects', desc: 'New areas added regularly', icon: IoAdd },
];

function PanelCard({ children, className = '' }) {
  return (
    <div className={`rounded-2xl bg-white border border-slate-200 shadow-md ${className}`}>
      {children}
    </div>
  );
}

export default function OnePlatformSection() {
  return (
    <section className="bg-gradient-to-b from-white to-[#f5f7fb]">
      {/* Intro — text left, image right */}
      <div className="relative overflow-hidden bg-white">
        <div className="grid min-w-0 lg:grid-cols-[2fr_3fr] min-h-[480px] lg:min-h-[580px]">
          <div className="relative flex items-center overflow-hidden min-w-0">
            <SideGradientWash variant="violet" />
            <div className="relative z-10 w-full min-w-0 px-4 sm:px-10 lg:pl-12 lg:pr-8 xl:pl-16 xl:pr-10 py-10 lg:py-14">
              <div className="max-w-lg">
                <StepBadge num="05" label="One platform" tone="violet" />

                <h2 className="mt-4 text-[1.75rem] sm:text-3xl lg:text-[2.2rem] font-black text-[#1a2744] leading-[1.12]">
                  One platform that{' '}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#3a7dcc] to-violet-600">
                    grows with you.
                  </span>
                </h2>

                <p className="mt-3 text-slate-600 leading-relaxed text-[15px] lg:text-base max-w-md">
                  From building the basics to preparing for exams and beyond, everything you need lives in one connected learning space.
                </p>
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden min-h-[280px] sm:min-h-[360px] lg:min-h-full bg-white">
            <img
              src={MARKETING_IMAGES.campus}
              alt="Resourceful Learning campus"
              className="absolute inset-0 w-full h-full object-cover object-[52%_center] lg:object-[56%_center]"
              loading="lazy"
              draggable={false}
            />
            <ImageSeamFade variant="onePlatform" />
            <MobileEdgeFade edge="top" />
          </div>
        </div>
      </div>

      <div className="w-full px-4 sm:px-6 lg:px-8 pb-12 pt-8">
        <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-5 lg:gap-6 items-start">
          {/* Why Resourceful */}
          <PanelCard className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600 flex items-center gap-1.5 mb-3">
              <IoSparklesOutline className="text-sm" aria-hidden />
              Why Resourceful?
            </p>
            <ul className="grid sm:grid-cols-2 gap-3">
              {WHY_ITEMS.map(({ title, desc, icon: Icon, color }) => (
                <li key={title} className="flex items-start gap-2.5 min-w-0">
                  <span className={`w-9 h-9 rounded-xl ${color} text-white flex items-center justify-center shrink-0 shadow-sm`}>
                    <Icon className="text-base" aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-slate-800 leading-snug">{title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">{desc}</p>
                  </div>
                </li>
              ))}
            </ul>
          </PanelCard>

          {/* What's coming */}
          <PanelCard className="p-5">
            <p className="text-[11px] font-bold uppercase tracking-wider text-violet-600 flex items-center gap-1.5 mb-3">
              <IoSparklesOutline className="text-sm" aria-hidden />
              What&apos;s coming
            </p>
            <ul className="divide-y divide-slate-100">
              {COMING_ITEMS.map(({ title, desc, icon: Icon }) => (
                <li key={title} className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
                  <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                    <Icon className="text-base" aria-hidden />
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-bold text-slate-800 leading-snug">{title}</p>
                    <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">{desc}</p>
                  </div>
                  <span className="shrink-0 text-[9px] font-bold uppercase tracking-wide px-2 py-1 rounded-full bg-violet-100 text-violet-700">
                    Coming soon
                  </span>
                </li>
              ))}
            </ul>
          </PanelCard>
        </div>

        {/* Bottom CTA pill */}
        <div className="mt-8 max-w-6xl mx-auto rounded-2xl sm:rounded-full bg-white border border-slate-200 shadow-md px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-gradient-to-br from-violet-500 to-fuchsia-500 flex items-center justify-center shrink-0 shadow-sm">
              <IoSparklesOutline className="text-white text-lg" aria-hidden />
            </span>
            <p className="text-sm font-semibold text-slate-700">
              Start with what you need today. Unlock more as you grow.
            </p>
          </div>
          <Link
            to="/packs"
            className="group inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#3a7dcc] hover:bg-[#3369b0] text-white text-sm font-bold shadow-md transition-all shrink-0"
          >
            Explore Resourceful Learning
            <IoArrowForward className="transition-transform group-hover:translate-x-0.5" aria-hidden />
          </Link>
        </div>
      </div>
    </section>
  );
}
