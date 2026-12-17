import {
  IoArrowForward,
  IoBookOutline,
  IoChevronBack,
  IoChevronForward,
  IoGitNetworkOutline,
  IoLocateOutline,
  IoPeopleOutline,
  IoPencilOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import type { ActScene } from '../../types';
import { ArtImage } from '../ArtImage';
import styles from './SceneDetail.module.css';

type Props = {
  scene: ActScene;
  actLabel: string;
  fullTextHref: (sceneKey: string, mode?: 'analyse') => string;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
};

export function SceneDetail({ scene, actLabel, fullTextHref, onPrev, onNext }: Props) {
  return (
    <div className={styles.detail}>
      <div className={styles.picture}>
        <ArtImage src={scene.imageUrl} />
        <span className={styles.chip}>
          {actLabel}; {scene.label}
        </span>
      </div>

      <div className={styles.titleRow}>
        <h3 className={styles.title}>{scene.title}</h3>
        <div className={styles.arrows}>
          <button type="button" className={styles.arrow} onClick={onPrev ?? undefined} disabled={!onPrev} aria-label="Previous scene">
            <IoChevronBack aria-hidden />
          </button>
          <button type="button" className={styles.arrow} onClick={onNext ?? undefined} disabled={!onNext} aria-label="Next scene">
            <IoChevronForward aria-hidden />
          </button>
        </div>
      </div>

      <div className={styles.pair}>
        <div className={styles.box}>
          <IoBookOutline aria-hidden className={styles.boxIcon} />
          <div>
            <h4 className={styles.boxTitle}>What Happens?</h4>
            <p className={styles.boxText}>{scene.whatHappens}</p>
          </div>
        </div>
        <div className={styles.box}>
          <IoLocateOutline aria-hidden className={styles.boxIcon} />
          <div>
            <h4 className={styles.boxTitle}>Why It Matters?</h4>
            <p className={styles.boxText}>{scene.whyItMatters}</p>
          </div>
        </div>
      </div>

      {scene.quote ? (
        <figure className={styles.quote}>
          <span className={styles.quoteGlyph} aria-hidden>
            “
          </span>
          <blockquote className={styles.quoteText}>“{scene.quote.text}”</blockquote>
          <figcaption className={styles.speaker}>{scene.quote.speaker}</figcaption>
        </figure>
      ) : null}

      <div className={styles.trio}>
        <div className={styles.mini}>
          <h4 className={styles.miniTitle}>
            <IoPencilOutline aria-hidden />
            Key Analysis
          </h4>
          <p className={styles.boxText}>{scene.keyAnalysis}</p>
        </div>
        <div className={styles.mini}>
          <h4 className={styles.miniTitle}>
            <IoGitNetworkOutline aria-hidden />
            Themes
          </h4>
          <ul className={styles.chips}>
            {scene.themes.map((theme, i) => (
              <li key={theme} className={i % 2 ? styles.chipAlt : styles.chipTag}>
                {theme}
              </li>
            ))}
          </ul>
        </div>
        <div className={styles.mini}>
          <h4 className={styles.miniTitle}>
            <IoPeopleOutline aria-hidden />
            Characters
          </h4>
          <ul className={styles.people}>
            {scene.characters.map((person) => (
              <li key={person.name} className={styles.person}>
                <span className={styles.avatar}>
                  <ArtImage src={person.imageUrl} />
                </span>
                <span className={styles.personName}>{person.name}</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className={styles.actions}>
        <Link className={styles.secondary} to={fullTextHref(scene.sceneKey)}>
          <IoBookOutline aria-hidden />
          Read Original Scene
        </Link>
        <Link className={styles.primary} to={fullTextHref(scene.sceneKey, 'analyse')}>
          Explore Full Analysis
          <IoArrowForward aria-hidden />
        </Link>
      </div>
    </div>
  );
}
