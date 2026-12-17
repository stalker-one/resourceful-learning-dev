import { useState } from 'react';
import {
  IoArrowForward,
  IoChevronForward,
  IoFlagOutline,
  IoFlashOutline,
  IoLayersOutline,
  IoPeopleOutline,
  IoTrendingUpOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import { isLiveSection } from '../../liveSections';
import type { Character } from '../../types';
import { ArtImage } from '../ArtImage';
import shared from '../study/shared.module.css';
import styles from './RelationshipsTab.module.css';

type Props = {
  character: Character;
  articleSlug: string;
};

export function RelationshipsTab({ character, articleSlug }: Props) {
  const { relationships, themes, name } = character;
  const [index, setIndex] = useState(0);
  const rel = relationships[index];
  const themesLive = isLiveSection('themes');

  if (relationships.length === 0 && themes.length === 0) {
    return <p className={shared.empty}>{name}’s relationships and themes arrive with the AI import.</p>;
  }

  return (
    <div className={styles.grid}>
      {rel ? (
        <section className={shared.card} aria-labelledby="relationships-heading">
          <h2 id="relationships-heading" className={shared.title}>
            <IoPeopleOutline aria-hidden />
            Key Relationships
          </h2>
          <p className={shared.lead}>How {name}’s relationships influence the story and change over time.</p>

          <div className={styles.body}>
            <ul className={styles.list}>
              {relationships.map((r, i) => (
                <li key={r.key}>
                  <button
                    type="button"
                    className={cx(styles.pick, i === index && styles.pickOn)}
                    aria-pressed={i === index}
                    onClick={() => setIndex(i)}
                  >
                    <span className={styles.avatar}>
                      <ArtImage src={r.imageUrl} />
                    </span>
                    <span className={styles.pickName}>
                      {name} &amp; {r.withName}
                    </span>
                    <IoChevronForward aria-hidden className={styles.chev} />
                  </button>
                </li>
              ))}
            </ul>

            <div className={styles.detail} aria-live="polite">
              <div className={styles.detailArt}>
                <ArtImage src={rel.imageUrl} />
              </div>
              <h3 className={styles.detailTitle}>
                {name} &amp; {rel.withName}
              </h3>
              <ol className={styles.arc}>
                <li className={styles.step}>
                  <h4 className={styles.stepTitle}>
                    <IoTrendingUpOutline aria-hidden className={styles.stepGreen} />
                    Beginning
                  </h4>
                  <p className={styles.stepText}>{rel.beginning}</p>
                </li>
                <li className={styles.step}>
                  <h4 className={styles.stepTitle}>
                    <IoFlashOutline aria-hidden className={styles.stepAmber} />
                    Turning Point
                  </h4>
                  <p className={styles.stepText}>{rel.turningPoint}</p>
                </li>
                <li className={styles.step}>
                  <h4 className={styles.stepTitle}>
                    <IoFlagOutline aria-hidden className={styles.stepViolet} />
                    Ending
                  </h4>
                  <p className={styles.stepText}>{rel.ending}</p>
                </li>
              </ol>
              {rel.quote ? (
                <p className={styles.quoteBar}>
                  <span className={shared.quote}>“{rel.quote.text}”</span>
                  <span className={styles.ref}>{rel.quote.ref}</span>
                </p>
              ) : null}
            </div>
          </div>
        </section>
      ) : null}

      {themes.length > 0 ? (
        <section className={shared.card} aria-labelledby="char-themes-heading">
          <h2 id="char-themes-heading" className={shared.title}>
            <IoLayersOutline aria-hidden />
            Key Themes
          </h2>
          <p className={shared.lead}>The main ideas linked to {name}’s character.</p>
          <ul className={styles.themes}>
            {themes.map((theme) => {
              const content = (
                <>
                  <span className={styles.themeText}>
                    <span className={styles.themeTitle}>{theme.title}</span>
                    <span className={styles.themeBody}>{theme.text}</span>
                  </span>
                  {themesLive ? <IoArrowForward aria-hidden className={styles.chev} /> : <span className={styles.soon}>Soon</span>}
                </>
              );
              return (
                <li key={theme.themeKey}>
                  {themesLive ? (
                    <Link
                      className={styles.theme}
                      to={`/english-hub/${articleSlug}/themes?theme=${encodeURIComponent(theme.themeKey)}`}
                    >
                      {content}
                    </Link>
                  ) : (
                    <span className={styles.theme}>{content}</span>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
