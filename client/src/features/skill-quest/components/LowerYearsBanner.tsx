import {
  IoBookOutline,
  IoGameControllerOutline,
  IoStatsChartOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { bannerCopy, isKs2Hub, isKs3Hub } from '../heroCopy';
import styles from './LowerYearsBanner.module.css';

const ICONS = {
  Learn: IoBookOutline,
  Practise: IoGameControllerOutline,
  'Earn Rewards': IoTrophyOutline,
  Progress: IoStatsChartOutline,
} as const;

const POSTS = [
  { label: 'Maths', tone: 'maths' },
  { label: 'English', tone: 'english' },
  { label: 'Science', tone: 'science' },
] as const;

export type LowerYearsBannerProps = {
  gradeName?: string;
  keyStage?: string;
};

/**
 * The pictured strip above Skill Quest for EYFS–KS3 (#379 / #403 / #432).
 *
 * Art comes from `bannerCopy` (KS2 adventure, KS3 classroom; EYFS/KS1 cartoon campus).
 * Title and features are HTML. Wooden sign / subject posts only fit the cartoon campus.
 * KS2 and KS3 use a soft copy wash so the words stay readable on busy art (#434).
 */
export function LowerYearsBanner({ gradeName, keyStage }: LowerYearsBannerProps) {
  const copy = bannerCopy(gradeName, keyStage);
  const ks2 = isKs2Hub(gradeName, keyStage);
  const ks3 = isKs3Hub(gradeName, keyStage);
  const cartoonCampus = !ks2 && !ks3;

  return (
    <div className={styles.band}>
      <header className={cx(styles.banner, ks2 && styles.ks2, ks3 && styles.ks3)}>
        <img className={styles.hero} src={copy.image} alt="" aria-hidden />
        <div className={styles.inner}>
          {cartoonCampus && (
            <p className={styles.sign}>
              Build
              <br />
              Confidence
              <br />
              Achieve
              <br />
              More!
            </p>
          )}

          <div className={styles.copy}>
            <p className={styles.eyebrow}>{copy.eyebrow}</p>
            <h1 className={styles.title}>
              <span className={styles.learn}>Learn</span>
              {', '}
              <span className={styles.practise}>Practise</span>
              {' and '}
              <span className={styles.achieve}>Achieve</span>
              !
            </h1>
            <p className={styles.subtitle}>{copy.subtitle}</p>
            <ul className={styles.features}>
              {copy.features.map((item) => {
                const Icon = ICONS[item.label as keyof typeof ICONS] ?? IoBookOutline;
                return (
                  <li key={item.label} className={styles.feature}>
                    <span className={styles.featureIcon} aria-hidden><Icon /></span>
                    <span>
                      <strong>{item.label}</strong>
                      <span>{item.text}</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          {cartoonCampus && (
            <ul className={styles.posts} aria-hidden>
              {POSTS.map((post) => (
                <li key={post.label} className={styles[post.tone]}>{post.label}</li>
              ))}
            </ul>
          )}
        </div>
      </header>
    </div>
  );
}
