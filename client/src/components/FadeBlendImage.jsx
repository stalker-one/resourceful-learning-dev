import React from 'react';

/**
 * Split layout: content + sharp image with only a subtle edge fade (Canva-style).
 */
const FADE_PRESETS = {
  none: null,
  default: {
    right: 'bg-gradient-to-r from-white from-0% via-white/70 via-[5%] via-white/20 via-[12%] to-transparent',
    left: 'bg-gradient-to-l from-white from-0% via-white/70 via-[5%] via-white/20 via-[12%] to-transparent',
  },
  canva: {
    right: 'bg-gradient-to-r from-white from-0% via-white/85 via-[3%] via-white/35 via-[7%] via-white/8 via-[11%] to-transparent',
    left: 'bg-gradient-to-l from-white from-0% via-white/85 via-[3%] via-white/35 via-[7%] via-white/8 via-[11%] to-transparent',
  },
  /** Tiny seam blend — matches the narrow fade in the design mockup */
  minimal: {
    right: 'bg-gradient-to-r from-white from-0% via-white/50 via-[2%] via-white/10 via-[5%] to-transparent',
    left: 'bg-gradient-to-l from-white from-0% via-white/50 via-[2%] via-white/10 via-[5%] to-transparent',
  },
};

export function FadeBlendSection({
  image,
  imageAlt = '',
  imageSide = 'right',
  bgClass = 'bg-white',
  className = '',
  imageClassName = 'object-cover object-center',
  contentClassName = '',
  fadePreset = 'default',
  showMobileBottomFade = true,
  gridClass = 'lg:grid-cols-2',
  minHeightClass = 'min-h-[400px] lg:min-h-[500px]',
  children,
}) {
  const imageFirst = imageSide === 'left';
  const fade = FADE_PRESETS[fadePreset] ?? FADE_PRESETS.default;
  const fadeClass = fade ? (imageFirst ? fade.left : fade.right) : null;

  return (
    <section className={`relative overflow-hidden ${bgClass} ${className}`}>
      <div className={`grid min-w-0 ${gridClass} ${minHeightClass}`}>
        <div className={`relative flex items-center min-w-0 ${contentClassName} ${imageFirst ? 'lg:order-2' : 'lg:order-1'}`}>
          <div className="relative z-10 w-full min-w-0 px-4 sm:px-10 lg:pl-12 lg:pr-8 xl:pl-16 xl:pr-10 py-10 lg:py-14">
            {children}
          </div>
        </div>

        <div className={`relative overflow-hidden min-h-[280px] sm:min-h-[360px] lg:min-h-full ${imageFirst ? 'lg:order-1' : 'lg:order-2'}`}>
          <img
            src={image}
            alt={imageAlt}
            className={`absolute inset-0 w-full h-full ${imageClassName}`}
            loading="lazy"
          />
          {fadeClass && <div aria-hidden className={`absolute inset-0 ${fadeClass}`} />}
          {showMobileBottomFade && fadePreset !== 'none' && (
            <div aria-hidden className="absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-white/50 to-transparent lg:hidden" />
          )}
        </div>
      </div>
    </section>
  );
}

export function SectionBadge({ children }) {
  return (
    <span className="inline-flex items-center px-3 py-1 rounded-full bg-violet-100 text-violet-700 text-[11px] font-bold uppercase tracking-wider">
      {children}
    </span>
  );
}

/**
 * Full-bleed marketing scene: the artwork fills the entire section.
 * A short white fade on the left keeps copy readable without washing out the image.
 */
export function FullBleedFadeImage({
  image,
  imageAlt = '',
  className = '',
  imageClassName = 'object-cover object-center',
  fadeClass = 'bg-gradient-to-r from-white from-0% via-white via-[24%] via-white/55 via-[34%] via-white/12 via-[44%] to-transparent',
  minHeightClass = 'min-h-[520px] sm:min-h-[600px] lg:min-h-[680px]',
  children,
}) {
  return (
    <section className={`relative overflow-hidden bg-white ${minHeightClass} ${className}`}>
      <div className="absolute inset-0">
        <img
          src={image}
          alt={imageAlt}
          className={`w-full h-full ${imageClassName}`}
          loading="lazy"
        />
        {fadeClass && (
          <div aria-hidden className={`absolute inset-0 hidden lg:block ${fadeClass}`} />
        )}
        <div
          aria-hidden
          className="absolute inset-0 lg:hidden bg-gradient-to-b from-white from-0% via-white/92 via-[42%] via-white/35 via-[68%] to-transparent"
        />
      </div>
      <div className={`relative z-10 flex items-center ${minHeightClass}`}>
        <div className="w-full max-w-[1480px] mx-auto px-4 sm:px-6 lg:px-10 xl:px-12 py-10 sm:py-12 lg:py-16">
          {children}
        </div>
      </div>
    </section>
  );
}
