import React from 'react';
import { Link } from 'react-router-dom';
import {
  IoArrowForward,
  IoPlay,
  IoCalendarOutline,
  IoCalculatorOutline,
  IoBookOutline,
  IoLayersOutline,
} from 'react-icons/io5';
import HowYouLearnSection from './HowYouLearnSection.jsx';
import EndOfUnitSection from './EndOfUnitSection.jsx';
import OnePlatformSection from './OnePlatformSection.jsx';
import BuiltForLearningSection from './BuiltForLearningSection.jsx';
import StartTodaySection from './StartTodaySection.jsx';
import { StepBadge, ImageSeamFade, MobileEdgeFade } from './MarketingDecor.jsx';
import { MARKETING_IMAGES } from '../utils/marketingImages.js';

const SKILL_QUEST_CHIPS = [
  { label: 'Year 7', icon: IoCalendarOutline },
  { label: 'Maths', icon: IoCalculatorOutline },
  { label: 'Number', icon: IoBookOutline },
];

export default function HomeLandingSections() {
  return (
    <>
      {/* Skill Quest — text left, image right, soft white seam fade on text column */}
      <section className="relative overflow-hidden bg-white">
        <div className="grid min-w-0 lg:grid-cols-[2fr_3fr] min-h-[480px] lg:min-h-[580px]">
          <div className="relative flex items-center min-w-0">
            <div className="relative z-10 w-full min-w-0 px-4 sm:px-10 lg:pl-12 lg:pr-8 xl:pl-16 xl:pr-10 py-10 lg:py-14">
              <div className="max-w-lg">
          <StepBadge num="02" label="Skill Quest" tone="sky" />

          <h2 className="mt-4 text-[1.9rem] sm:text-4xl lg:text-[2.6rem] font-black text-[#1a2744] leading-[1.12]">
            A clear path to{' '}
            <span className="text-[#3a7dcc]">mastery.</span>
          </h2>

          <p className="mt-3 text-slate-600 leading-relaxed text-[15px] lg:text-base max-w-md">
            Skill Quest turns each topic into a clear journey — learn one step at a time, check your understanding and keep moving forward.
          </p>

          <div className="mt-5 flex flex-wrap gap-2">
            {SKILL_QUEST_CHIPS.map(({ label, icon: Icon }) => (
              <span key={label} className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-sm font-semibold text-slate-700 shadow-sm">
                <Icon className="text-base text-slate-400 shrink-0" aria-hidden /> {label}
              </span>
            ))}
          </div>

          <div className="mt-4 max-w-full rounded-2xl bg-white border border-slate-200 shadow-sm p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <span className="w-11 h-11 rounded-xl bg-gradient-to-br from-sky-500 to-blue-600 text-white flex items-center justify-center shrink-0 shadow-sm">
                <IoLayersOutline className="text-xl" aria-hidden />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wide text-sky-600">Unit 2</p>
                <p className="font-black text-slate-900 leading-tight">Number</p>
                <p className="text-[11px] text-slate-500">5 sub-units · End-of-unit challenge</p>
              </div>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-lg font-black text-slate-900 leading-none">0<span className="text-slate-400"> / 5</span></p>
              <p className="text-[10px] text-slate-500 mt-1">Sub-units completed</p>
            </div>
          </div>

          <div className="mt-6 flex flex-col items-stretch gap-4 sm:flex-row sm:flex-wrap sm:items-center">
            <Link
              to="/skill-quest"
              className="group inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#3a7dcc] hover:bg-[#3369b0] text-white text-[15px] font-bold shadow-md shadow-blue-500/25 hover:shadow-lg transition-all"
            >
              Start this Skill Quest
              <IoArrowForward className="text-lg transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
            <Link
              to="/how-it-works"
              className="inline-flex items-center gap-2 text-[#3a7dcc] text-[15px] font-semibold hover:text-[#3369b0] transition-colors"
            >
              <span className="w-9 h-9 rounded-full border-2 border-[#3a7dcc] flex items-center justify-center shrink-0">
                <IoPlay className="text-sm ml-0.5" aria-hidden />
              </span>
              See how it works
            </Link>
          </div>
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden min-h-[280px] sm:min-h-[360px] lg:min-h-full bg-white">
            <img
              src={MARKETING_IMAGES.path}
              alt="Skill Quest learning path"
              className="absolute inset-0 h-full w-full object-cover object-[62%_40%] lg:object-[66%_38%]"
              loading="lazy"
              draggable={false}
            />
            <ImageSeamFade variant="skillQuest" />
            <MobileEdgeFade edge="top" />
          </div>
        </div>
      </section>

      <HowYouLearnSection />

      <EndOfUnitSection />

      <OnePlatformSection />

      <BuiltForLearningSection />

      <StartTodaySection />
    </>
  );
}