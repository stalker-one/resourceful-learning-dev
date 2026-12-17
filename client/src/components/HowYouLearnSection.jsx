import React from 'react';
import { ImageSeamFade, MobileEdgeFade, StepBadge } from './MarketingDecor.jsx';
import { MARKETING_IMAGES } from '../utils/marketingImages.js';

export default function HowYouLearnSection() {
  return (
    <section className="bg-white">
      {/* Intro — text left, image right */}
      <div className="relative overflow-hidden bg-white">
        <div className="grid min-w-0 lg:grid-cols-[2fr_3fr] min-h-[480px] lg:min-h-[580px]">
          <div className="relative flex items-center min-w-0">
            <div className="relative z-10 w-full min-w-0 px-4 sm:px-10 lg:pl-12 lg:pr-8 xl:pl-16 xl:pr-10 py-10 lg:py-14">
              <div className="max-w-lg">
                <StepBadge num="03" label="How you learn" tone="violet" />
                <h2 className="mt-4 text-3xl sm:text-4xl lg:text-[2.4rem] font-black text-[#1a2744] leading-[1.15]">
                  <span className="text-[#3a7dcc]">Learn.</span>{' '}
                  <span className="text-violet-600">Practise.</span>{' '}
                  <span className="text-[#3a7dcc]">Check.</span>{' '}
                  <span className="text-violet-600">Repeat.</span>
                </h2>
                <p className="mt-3 text-slate-600 text-[15px] lg:text-base leading-relaxed max-w-md">
                  Every topic becomes a simple 4-step journey — watch, learn, practise and quiz — with everything you need in one place.
                </p>
              </div>
            </div>
          </div>

          <div className="relative overflow-hidden min-h-[280px] sm:min-h-[360px] lg:min-h-full bg-white">
            <img
              src={MARKETING_IMAGES.howYouLearn}
              alt="How you learn — your journey through every subject"
              className="absolute inset-0 w-full h-full object-cover object-[38%_center] lg:object-[42%_center]"
              loading="lazy"
              draggable={false}
            />
            <ImageSeamFade variant="howYouLearn" />
            <MobileEdgeFade edge="top" />
            <MobileEdgeFade edge="bottom" subtle />
          </div>
        </div>
      </div>

      {/* Full-width learning steps artwork */}
      <div className="relative w-full">
        <img
          src={MARKETING_IMAGES.steps}
          alt="Watch, slides, practice and quiz — your four-step learning journey"
          className="w-full h-auto block"
          loading="lazy"
          draggable={false}
        />
        <MobileEdgeFade edge="top" subtle />
      </div>
    </section>
  );
}
