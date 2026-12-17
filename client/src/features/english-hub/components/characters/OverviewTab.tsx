import { IoBookOutline, IoLocateOutline, IoRibbonOutline, IoSparklesOutline } from 'react-icons/io5';
import type { Character } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import styles from './OverviewTab.module.css';

const WORD_TONES = ['violet', 'rose', 'indigo', 'teal', 'amber'] as const;

export function OverviewTab({ character }: { character: Character }) {
  const { overview, name } = character;
  const points = overview.keyPoints;

  return (
    <div className={styles.grid}>
      <section className={`${shared.card} ${styles.who}`} aria-labelledby="who-heading">
        <h2 id="who-heading" className={shared.title}>
          <IoBookOutline aria-hidden />
          Who Is {name}?
        </h2>
        <p className={`${shared.body} ${styles.whoText}`}>{overview.whoIs}</p>
      </section>

      <div className={styles.side}>
        {overview.fiveWords.length > 0 ? (
          <section className={shared.card} aria-labelledby="words-heading">
            <h2 id="words-heading" className={shared.title}>
              <IoRibbonOutline aria-hidden />
              {name} in {overview.fiveWords.length} Words
            </h2>
            <ul className={styles.words}>
              {overview.fiveWords.map((word, i) => (
                <li key={word} className={styles.word} data-tone={WORD_TONES[i % WORD_TONES.length]}>
                  {word}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {overview.biggestConflict ? (
          <section className={`${shared.card} ${styles.conflict}`} aria-labelledby="conflict-heading">
            <h2 id="conflict-heading" className={shared.title}>
              <IoLocateOutline aria-hidden />
              The Biggest Conflict
            </h2>
            <p className={shared.body}>{overview.biggestConflict}</p>
          </section>
        ) : null}
      </div>

      {points.length > 0 ? (
        <section className={`${shared.card} ${styles.points}`} aria-labelledby="points-heading">
          <h2 id="points-heading" className={shared.title}>
            <IoSparklesOutline aria-hidden />
            {points.length} Things to Remember
          </h2>
          <ol className={styles.pointList}>
            {points.map((point, i) => (
              <li key={point.title} className={styles.point}>
                <span className={styles.pointArt}>
                  <ArtImage src={point.imageUrl} />
                </span>
                <span>
                  <span className={styles.pointTitle}>
                    {i + 1}. {point.title}
                  </span>
                  <span className={styles.pointText}>{point.text}</span>
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
