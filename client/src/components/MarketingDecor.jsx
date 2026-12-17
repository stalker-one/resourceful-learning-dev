import React from 'react';
import { IoSparkles, IoStar } from 'react-icons/io5';

/**
 * Shared playful decorations for the homepage marketing sections.
 * Designed for a kid-friendly "learning is an adventure" theme.
 */

/** Soft pastel washes on the left & right edges — keeps the centre readable on white. */
export function SideGradientWash({ variant = 'violet' }) {
  const palettes = {
    violet: [
      'from-violet-200/55 via-fuchsia-100/25 to-transparent',
      'from-sky-200/45 via-cyan-100/20 to-transparent',
      'from-amber-100/40 via-orange-50/15 to-transparent',
    ],
    sky: [
      'from-sky-200/50 via-blue-100/25 to-transparent',
      'from-emerald-100/40 via-teal-50/15 to-transparent',
      'from-violet-100/35 via-indigo-50/15 to-transparent',
    ],
  };
  const [left, right, accent] = palettes[variant] || palettes.violet;

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className={`absolute -left-24 sm:-left-16 top-0 h-full w-[42%] max-w-xl bg-gradient-to-r ${left}`} />
      <div className={`absolute -right-20 sm:-right-12 top-[18%] h-[62%] w-[38%] max-w-lg bg-gradient-to-l ${right} blur-[1px]`} />
      <span className={`absolute top-[12%] left-[6%] w-40 h-40 sm:w-52 sm:h-52 rounded-full bg-gradient-to-br ${accent} blur-3xl rl-float-slow`} />
      <span
        className={`absolute bottom-[10%] right-[8%] w-36 h-36 sm:w-48 sm:h-48 rounded-full bg-gradient-to-br from-violet-100/35 to-sky-100/25 blur-3xl rl-float`}
        style={{ animationDelay: '1.8s' }}
      />
    </div>
  );
}

/** White feather at top or bottom of imagery — mobile only, softens hard section edges. */
export function MobileEdgeFade({ edge = 'top', className = '', subtle = false }) {
  const height = subtle ? 'h-12 sm:h-14' : 'h-20 sm:h-24';
  const via = subtle ? 'via-white/55' : 'via-white/75';
  const edgeClasses =
    edge === 'bottom'
      ? `bottom-0 bg-gradient-to-t from-white from-0% ${via} via-45% to-transparent`
      : `top-0 bg-gradient-to-b from-white from-0% ${via} via-45% to-transparent`;

  return (
    <div
      aria-hidden
      className={`pointer-events-none absolute inset-x-0 z-20 lg:hidden ${height} ${edgeClasses} ${className}`}
    />
  );
}

/** Soft blurred gradient orbs that gently float — great on light sections. */
export function FloatingOrbs({ variant = 'candy' }) {
  const palettes = {
    candy: ['from-violet-300/50 to-fuchsia-300/40', 'from-sky-300/50 to-cyan-300/40', 'from-amber-200/60 to-orange-300/40'],
    cool: ['from-sky-300/40 to-indigo-300/40', 'from-emerald-200/50 to-teal-300/40', 'from-violet-300/40 to-purple-300/40'],
    warm: ['from-amber-200/50 to-orange-300/40', 'from-rose-200/50 to-pink-300/40', 'from-violet-200/50 to-fuchsia-300/40'],
  };
  const [a, b, c] = palettes[variant] || palettes.candy;
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <span className={`absolute -top-10 -left-10 w-56 h-56 rounded-full bg-gradient-to-br ${a} blur-3xl rl-float-slow`} />
      <span className={`absolute top-1/3 -right-16 w-72 h-72 rounded-full bg-gradient-to-br ${b} blur-3xl rl-float`} style={{ animationDelay: '1.2s' }} />
      <span className={`absolute -bottom-16 left-1/4 w-64 h-64 rounded-full bg-gradient-to-br ${c} blur-3xl rl-float-slow`} style={{ animationDelay: '2.4s' }} />
    </div>
  );
}

/** Twinkling sparkles/stars scattered around — works over imagery or gradients. */
export function Sparkles({ className = '' }) {
  const items = [
    { top: '10%', left: '6%', size: 'text-lg', delay: '0s', color: 'text-amber-300' },
    { top: '22%', left: '92%', size: 'text-2xl', delay: '0.6s', color: 'text-sky-300' },
    { top: '68%', left: '4%', size: 'text-xl', delay: '1.1s', color: 'text-fuchsia-300' },
    { top: '80%', left: '88%', size: 'text-lg', delay: '1.7s', color: 'text-emerald-300' },
    { top: '46%', left: '50%', size: 'text-base', delay: '2.2s', color: 'text-violet-300' },
  ];
  return (
    <div aria-hidden className={`pointer-events-none absolute inset-0 overflow-hidden ${className}`}>
      {items.map((s, i) => {
        const Icon = i % 2 === 0 ? IoSparkles : IoStar;
        return (
          <Icon
            key={i}
            className={`absolute ${s.size} ${s.color} rl-twinkle drop-shadow-[0_0_8px_currentColor]`}
            style={{ top: s.top, left: s.left, animationDelay: s.delay }}
          />
        );
      })}
    </div>
  );
}

/** Consistent numbered eyebrow badge used on every section. */
export function StepBadge({ num, label, tone = 'sky', onDark = false }) {
  const tones = {
    sky: 'from-sky-500 to-blue-600',
    violet: 'from-violet-500 to-indigo-600',
    amber: 'from-amber-400 to-orange-500',
    emerald: 'from-emerald-500 to-teal-600',
  };
  const dot = tones[tone] || tones.sky;
  return (
    <div className="inline-flex items-center gap-2.5">
      <span className={`inline-flex items-center justify-center w-8 h-8 rounded-full bg-gradient-to-br ${dot} text-white text-[12px] font-black leading-none shadow-md`}>
        {num}
      </span>
      <span className={`text-[13px] font-extrabold uppercase tracking-[0.16em] ${onDark ? 'text-white/90' : 'text-[#1a2744]'}`}>
        {label}
      </span>
    </div>
  );
}

/** A wavy SVG divider to softly transition between colored sections. */
export function WaveDivider({ className = '', color = '#ffffff', flip = false }) {
  return (
    <div aria-hidden className={`pointer-events-none w-full leading-[0] ${className}`}>
      <svg
        viewBox="0 0 1440 80"
        preserveAspectRatio="none"
        className={`w-full h-[40px] sm:h-[60px] ${flip ? 'rotate-180' : ''}`}
      >
        <path
          d="M0,40 C240,90 480,0 720,32 C960,64 1200,90 1440,40 L1440,80 L0,80 Z"
          fill={color}
        />
      </svg>
    </div>
  );
}

/**
 * White blend at the left edge of a split-panel image column.
 * Each variant looks different so stacked sections don't feel copy-pasted.
 */
export function ImageSeamFade({ variant = 'skillQuest' }) {
  if (variant === 'howYouLearn') {
    return (
      <svg
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden lg:block h-full w-[7.5rem] xl:w-[10.5rem]"
        preserveAspectRatio="none"
        viewBox="0 0 140 600"
      >
        <defs>
          <linearGradient id="seamFadeHowLearn" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="48%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d="M0,0 L0,600 L48,600
             C72,545 34,470 58,395
             C82,318 40,248 62,175
             C84,102 46,48 54,0 Z"
          fill="url(#seamFadeHowLearn)"
        />
      </svg>
    );
  }

  if (variant === 'endOfUnit') {
    return (
      <svg
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden lg:block h-full w-[6.5rem] xl:w-[9rem]"
        preserveAspectRatio="none"
        viewBox="0 0 130 600"
      >
        <defs>
          <linearGradient id="seamFadeEndUnit" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="1" />
            <stop offset="52%" stopColor="#ffffff" stopOpacity="0" />
          </linearGradient>
        </defs>
        {/* Gentle rolling hills — different curve from section 03 */}
        <path
          d="M0,0 L0,600 L44,600
             C62,530 38,455 52,385
             C66,310 42,235 50,160
             C58,88 36,42 40,0 Z"
          fill="url(#seamFadeEndUnit)"
        />
      </svg>
    );
  }

  if (variant === 'onePlatform') {
    return (
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden lg:block w-[5.5rem] xl:w-[7.5rem] bg-gradient-to-r from-white from-0% via-white/55 via-[55%] to-transparent"
      />
    );
  }

  /* Skill Quest — narrow vertical blend, full height (no diagonal — avoids top white bar) */
  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-y-0 left-0 z-10 hidden lg:block w-[4.5rem] xl:w-[6rem] bg-gradient-to-r from-white from-0% via-white/70 via-[45%] to-transparent"
    />
  );
}
