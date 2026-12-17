import { IoBookOutline, IoChatbubbleEllipsesOutline, IoChevronDown, IoArrowForward } from 'react-icons/io5';
import type { Act } from '../../types';
import { ArtImage } from '../ArtImage';
import styles from './ActIntro.module.css';
import { unitOf, useTextWords } from '../../content/wording';

type Props = {
  act: Act;
  total: number;
  /** Scrolls to The Story Unfolds; hidden when the act has no scenes yet. */
  onExplore: (() => void) | null;
};

export function ActIntro({ act, total, onExplore }: Props) {
  const words = useTextWords();
  const things = act.keyPoints.length;
  return (
    <section className={styles.card} aria-labelledby="act-heading">
      <div className={styles.lead}>
        <p className={styles.pill}>
          {act.label} of {total}
        </p>
        <h2 id="act-heading" className={styles.heading}>
          {act.heading}
        </h2>
        {act.tagline ? <p className={styles.tagline}>{act.tagline}</p> : null}
        <div className={styles.picture}>
          <ArtImage src={act.imageUrl} />
        </div>
      </div>

      <div className={styles.detail}>
        <div className={styles.block}>
          <h3 className={styles.blockTitle}>
            <IoBookOutline aria-hidden />
            What Happens in {act.label}?
          </h3>
          <p className={styles.summary}>{act.summary}</p>
        </div>

        {things > 0 ? (
          <div className={styles.block}>
            <h3 className={styles.blockTitle}>
              <IoChatbubbleEllipsesOutline aria-hidden />
              {things} {things === 1 ? 'Thing' : 'Things'} to Remember
            </h3>
            <ol className={styles.points}>
              {act.keyPoints.map((point, i) => (
                <li key={point.title} className={styles.point}>
                  <span className={styles.pointNumber} aria-hidden>
                    {i + 1}
                  </span>
                  <span className={styles.pointTitle}>{point.title}</span>
                  <span className={styles.pointText}>{point.text}</span>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>

      {onExplore ? (
        <button type="button" className={styles.explore} onClick={onExplore}>
          <IoChevronDown aria-hidden className={styles.exploreLead} />
          <span>Explore Detailed {unitOf(act.label, words.Unit)} Summary</span>
          <IoArrowForward aria-hidden className={styles.exploreArrow} />
        </button>
      ) : null}
    </section>
  );
}
