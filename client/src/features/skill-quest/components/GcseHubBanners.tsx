import {
  IoBookOutline,
  IoDocumentTextOutline,
  IoStatsChartOutline,
  IoTrendingUpOutline,
} from 'react-icons/io5';
import { ButtonLink } from '../../../ui/Button/Button';
import { cx } from '../../../ui/cx';
import styles from './GcseHubBanners.module.css';

const FEATURES = [
  { icon: IoBookOutline, label: 'Learn', text: 'Clear and easy lessons' },
  { icon: IoStatsChartOutline, label: 'Practise', text: 'Build your skills' },
  { icon: IoTrendingUpOutline, label: 'Track Progress', text: 'Earn rewards' },
  { icon: IoDocumentTextOutline, label: 'Get Exam Ready', text: 'Past papers & revision tools' },
] as const;

/**
 * GCSE Skill Quest promos (#377): Resource Hub above Skill Quest; English strip below (#507).
 *
 * Resource Hub uses a copy column plus `/images/gcse-left-text-bnr.png` on the right (#572).
 */
export function GcseResourceHubBanner() {
  return (
    <header className={cx(styles.banner, styles.resourceHub)} aria-labelledby="gcse-resource-hub-title">
      <div className={styles.copy}>
        <p className={styles.eyebrow}>GCSE Resource Hub</p>
        <h1 id="gcse-resource-hub-title" className={styles.title}>
          Your GCSE Success
          <span className={styles.swash}>
            <span className={styles.starts}>Starts</span>
            {' '}
            <span className={styles.here}>Here</span>
          </span>
        </h1>
        <p className={styles.subtitle}>
          Everything you need to learn, revise and prepare for your GCSEs. All in one place.
        </p>
        <ul className={styles.pills}>
          {FEATURES.map(({ icon: Icon, label, text }) => (
            <li key={label} className={styles.pill}>
              <span className={styles.pillIcon} aria-hidden><Icon /></span>
              <span>
                <strong>{label}</strong>
                <span>{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>
      <div className={styles.media}>
        <img
          className={styles.art}
          src="/images/gcse-left-text-bnr.png"
          alt=""
          aria-hidden
        />
      </div>
    </header>
  );
}

export function GcseEnglishHubBanner() {
  return (
    <section className={cx(styles.banner, styles.english)} aria-labelledby="gcse-english-title">
      <div className={styles.copy}>
        <p className={styles.eyebrow}>GCSE English</p>
        <h2 id="gcse-english-title" className={styles.englishTitle}>
          English, <span>Made Clear.</span>
        </h2>
        <p className={styles.subtitle}>
          Explore your GCSE English texts, characters, themes, quotations and exam skills — all in one place.
        </p>
        <ButtonLink className={styles.cta} to="/english-hub">
          Start now
        </ButtonLink>
      </div>
      <div className={styles.media}>
        <img
          className={styles.art}
          src="/images/gcse-english-banner.png"
          alt=""
          aria-hidden
        />
      </div>
    </section>
  );
}

export function GcseResourceHubBannerAboveSkillQuest() {
  return (
    <div className={styles.stack}>
      <GcseResourceHubBanner />
    </div>
  );
}

export function GcseEnglishHubBannerAfterSkillQuest() {
  return (
    <div className={styles.stackBelow}>
      <GcseEnglishHubBanner />
    </div>
  );
}

/** Stacks both strips (used in unit tests). */
export function GcseHubBanners() {
  return (
    <div className={styles.stack}>
      <GcseResourceHubBanner />
      <GcseEnglishHubBanner />
    </div>
  );
}
