import React from 'react';
import { Link } from 'react-router-dom';
import {
  IoArrowForward,
  IoPlay,
  IoClipboardOutline,
  IoTrophyOutline,
  IoPeopleOutline,
} from 'react-icons/io5';
import { ImageSeamFade, MobileEdgeFade, StepBadge } from './MarketingDecor.jsx';
import { MARKETING_IMAGES } from '../utils/marketingImages.js';

const ACHIEVEMENTS = [
  {
    label: 'Test completed',
    icon: IoClipboardOutline,
    grad: 'from-violet-500 to-purple-500',
  },
  {
    label: 'Unique trophy earned',
    icon: IoTrophyOutline,
    grad: 'from-amber-400 to-orange-500',
  },
  {
    label: 'Leaderboard points earned',
    icon: IoPeopleOutline,
    grad: 'from-sky-400 to-blue-500',
  },
];

export default function EndOfUnitSection() {
  return (
    <section className="relative overflow-hidden bg-white">
      <div className="grid min-w-0 lg:grid-cols-[2fr_3fr] min-h-[480px] lg:min-h-[580px]">
        <div className="relative flex items-center min-w-0">
          <div className="relative z-10 w-full min-w-0 px-4 sm:px-10 lg:pl-12 lg:pr-8 xl:pl-16 xl:pr-10 py-10 lg:py-14">
            <div className="max-w-lg">
              <StepBadge num="04" label="End of unit challenge" tone="amber" />

              <h2 className="mt-4 text-[1.9rem] sm:text-4xl lg:text-[2.5rem] font-black text-[#1a2744] leading-[1.12]">
                End of Unit Test{' '}
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-amber-500 to-orange-500">Complete!</span>
              </h2>

              <p className="mt-3 text-slate-600 leading-relaxed text-[15px] lg:text-base max-w-md">
                You&apos;ve shown what you&apos;ve learned and mastered this unit. Amazing work — collect your rewards!
              </p>

              <ul className="mt-6 space-y-3">
                {ACHIEVEMENTS.map(({ label, icon: Icon, grad }) => (
                  <li key={label} className="flex items-center gap-3">
                    <span className={`w-10 h-10 rounded-xl bg-gradient-to-br ${grad} text-white flex items-center justify-center shrink-0 shadow-sm`}>
                      <Icon className="text-lg" aria-hidden />
                    </span>
                    <span className="text-[15px] font-semibold text-slate-700">{label}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-8 flex flex-wrap items-center gap-5">
                <Link
                  to="/leaderboard"
                  className="group inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 text-white text-[15px] font-bold shadow-md shadow-orange-500/25 hover:shadow-lg transition-all"
                >
                  View Leaderboard
                  <IoArrowForward className="text-lg transition-transform group-hover:translate-x-0.5" aria-hidden />
                </Link>
                <Link
                  to="/skill-quest"
                  className="inline-flex items-center gap-2 text-[#3a7dcc] text-[15px] font-semibold hover:text-[#3369b0] transition-colors"
                >
                  <span className="w-9 h-9 rounded-full border-2 border-[#3a7dcc] flex items-center justify-center shrink-0">
                    <IoPlay className="text-sm ml-0.5" aria-hidden />
                  </span>
                  What&apos;s next?
                </Link>
              </div>
            </div>
          </div>
        </div>

        <div className="relative overflow-hidden min-h-[280px] sm:min-h-[360px] lg:min-h-full bg-white">
          <img
            src={MARKETING_IMAGES.path2}
            alt="End of unit challenge"
            className="absolute inset-0 h-full w-full object-cover object-[58%_40%] lg:object-[62%_38%]"
            loading="lazy"
            draggable={false}
          />
          <ImageSeamFade variant="endOfUnit" />
          <MobileEdgeFade edge="top" />
          <MobileEdgeFade edge="bottom" />
        </div>
      </div>
    </section>
  );
}
