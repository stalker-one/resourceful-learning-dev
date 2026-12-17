import { useState } from 'react';
import { IoChevronBack, IoChevronForward } from 'react-icons/io5';
import { buildGoogleSlidesEmbedUrl } from '../utils/googleSlides.js';
import styles from './GoogleSlidesEmbed.module.css';

type GoogleSlidesEmbedProps = {
  url: string;
  title?: string;
  className?: string;
};

/**
 * Embeds a Google Slides deck.
 *
 * Desktop keeps Google's own slide navigation (‹ page ›) and covers the rest of its bar — the ⋮
 * download / open menu and the "Google Slides" link (#917).
 *
 * Phones and tablets get large Previous / Next buttons under the deck instead (#936), because
 * Google's arrows are too small to tap reliably. The viewer is cross-origin, so the buttons move
 * it the one way it allows: reloading the frame at `#slide=N`. Google's whole bar is covered on
 * those screens so the counter stays in step with the buttons. The deck's length is not readable
 * across origins, so the counter shows the current slide only; past the end Google stays on the
 * last slide.
 */
export default function GoogleSlidesEmbed({ url, title = 'Lesson slides', className = '' }: GoogleSlidesEmbedProps) {
  const [slide, setSlide] = useState(1);
  const base = buildGoogleSlidesEmbedUrl(url);
  if (!base) return null;
  const src = slide > 1 ? `${base}#slide=${slide}` : base;

  return (
    <div className={className}>
      <div className={styles.layout}>
        <div className={styles.root}>
          <iframe src={src} title={title} className={styles.frame} loading="lazy" allowFullScreen />
          <div aria-hidden data-testid="slides-chrome-mask" className={styles.chromeMask} />
        </div>
        <div className={styles.controls} data-testid="slides-controls">
          <button
            type="button"
            className={styles.navButton}
            onClick={() => setSlide((n) => Math.max(1, n - 1))}
            disabled={slide === 1}
            aria-label="Previous slide"
          >
            <IoChevronBack aria-hidden />
          </button>
          <p className={styles.counter} aria-live="polite">
            Slide {slide}
          </p>
          <button
            type="button"
            className={`${styles.navButton} ${styles.navNext}`}
            onClick={() => setSlide((n) => n + 1)}
            aria-label="Next slide"
          >
            <IoChevronForward aria-hidden />
          </button>
        </div>
      </div>
    </div>
  );
}
