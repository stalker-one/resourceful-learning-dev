import { useState } from 'react';
import { IoBookOutline, IoBulbOutline, IoChevronForward, IoLocateOutline, IoTrendingUpOutline } from 'react-icons/io5';
import { cx } from '../../../../ui/cx';
import type { Character } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import styles from './JourneyTab.module.css';

export function JourneyTab({ character }: { character: Character }) {
  const { stages, intro, bigPicture } = character.journey;
  // Opens on the middle stage, like the reference, so both directions of the change are in view.
  const [index, setIndex] = useState(() => Math.floor(Math.max(0, stages.length - 1) / 2));
  const stage = stages[index];

  if (!stage) return <p className={shared.empty}>{character.name}’s journey arrives with the AI import.</p>;

  return (
    <div className={styles.stack}>
      <section className={shared.card} aria-labelledby="journey-heading">
        <header className={styles.head}>
          <h2 id="journey-heading" className={shared.title}>
            <IoTrendingUpOutline aria-hidden />
            How {character.name} Changes
          </h2>
          {intro ? <p className={shared.lead}>{intro}</p> : null}
        </header>

        <ol className={styles.stages}>
          {stages.map((s, i) => (
            <li key={s.actKey} className={styles.stageItem}>
              <button
                type="button"
                className={cx(styles.stage, i === index && styles.stageOn)}
                aria-pressed={i === index}
                onClick={() => setIndex(i)}
              >
                <span className={styles.stageArt}>
                  <ArtImage src={s.imageUrl} />
                  <span className={styles.stageLabel}>{s.label}</span>
                </span>
                <span className={styles.stageTitle}>{s.title}</span>
                <span className={styles.stageSummary}>{s.summary}</span>
              </button>
              {i < stages.length - 1 ? <IoChevronForward aria-hidden className={styles.stageArrow} /> : null}
            </li>
          ))}
        </ol>

        <div className={styles.detail} aria-live="polite">
          <div className={styles.detailArt}>
            <ArtImage src={stage.imageUrl} />
          </div>
          <div className={styles.detailBody}>
            <p className={styles.detailPill}>
              {stage.label} – {stage.title}
            </p>
            <div className={styles.columns}>
              <div>
                <h3 className={styles.colTitle}>
                  <IoBookOutline aria-hidden />
                  What Happens?
                </h3>
                <p className={styles.colText}>{stage.whatHappens}</p>
              </div>
              <div>
                <h3 className={styles.colTitle}>
                  <IoLocateOutline aria-hidden />
                  What Does This Reveal?
                </h3>
                <p className={styles.colText}>{stage.whatItReveals}</p>
              </div>
              {stage.quote ? (
                <div>
                  <h3 className={styles.colTitle}>
                    <span className={styles.glyph} aria-hidden>
                      “
                    </span>
                    Key Quotation
                  </h3>
                  <p className={`${shared.quote} ${styles.quote}`}>“{stage.quote.text}”</p>
                  <p className={styles.ref}>{stage.quote.ref}</p>
                </div>
              ) : null}
              <div>
                <h3 className={styles.colTitle}>
                  <IoBulbOutline aria-hidden />
                  Why It Matters
                </h3>
                <p className={styles.colText}>{stage.whyItMatters}</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {bigPicture.length > 0 ? (
        <section className={`${shared.card} ${styles.bigPicture}`} aria-labelledby="big-picture-heading">
          <h2 id="big-picture-heading" className={styles.bigTitle}>
            The Big Picture: {character.name}’s Transformation
          </h2>
          <ol className={styles.chain}>
            {bigPicture.map((step, i) => (
              <li key={step} className={cx(styles.link, i === bigPicture.length - 1 && styles.linkLast)}>
                {step}
              </li>
            ))}
          </ol>
        </section>
      ) : null}
    </div>
  );
}
