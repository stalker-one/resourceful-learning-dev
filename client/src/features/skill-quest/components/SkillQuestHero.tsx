import {
  IoBookOutline,
  IoDocumentTextOutline,
  IoPencilOutline,
  IoSparkles,
  IoStarOutline,
  IoStatsChartOutline,
  IoTrendingUpOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { bannerCopy } from '../heroCopy';
import styles from './SkillQuestHero.module.css';

const FEATURE_ICONS = {
  Learn: IoBookOutline,
  Practise: IoStatsChartOutline,
  'Earn Rewards': IoStarOutline,
  Progress: IoTrendingUpOutline,
  'Track Progress': IoTrendingUpOutline,
  'Get Exam Ready': IoDocumentTextOutline,
} as const;

const COMPACT_STEPS = [
  { label: 'Learn', Icon: IoBookOutline, tone: 'learn' },
  { label: 'Practise', Icon: IoPencilOutline, tone: 'practise' },
  { label: 'Master', Icon: IoTrophyOutline, tone: 'master' },
] as const;

export type SkillQuestHeroProps = {
  gradeName?: string;
  keyStage?: string;
  /** Embedded in Resources: keep a short name, not the pictured strip. */
  visible?: boolean;
  /** Compact Skill Quest title. h2 when a pictured strip already has the page h1 (#379). */
  headingLevel?: 1 | 2;
};

export function SkillQuestHero({
  gradeName,
  keyStage,
  visible = true,
  headingLevel = 1,
}: SkillQuestHeroProps) {
  if (!visible) {
    const Title = headingLevel === 2 ? 'h2' : 'h1';
    return (
      <div className={styles.compact}>
        <Title className={styles.compactTitle}>
          Skill
          <em>Quest</em>
          <IoSparkles className={styles.sparkles} aria-hidden />
        </Title>
        <p className={styles.compactTagline}>Choose a subject. Learn, practise and level up!</p>
        <ol className={styles.steps}>
          {COMPACT_STEPS.map((step, index) => {
            const Icon = step.Icon;
            return (
              <li key={step.label} className={styles.step}>
                {index > 0 && (
                  <span className={styles.stepArrow} aria-hidden>
                    →
                  </span>
                )}
                <span className={cx(styles.stepIcon, styles[step.tone])} aria-hidden>
                  <Icon />
                </span>
                <span className={styles.stepLabel}>{step.label}</span>
              </li>
            );
          })}
        </ol>
      </div>
    );
  }

  const copy = bannerCopy(gradeName, keyStage);

  return (
    <div className={styles.band}>
      <header className={cx(styles.banner, copy.kind === 'exam' && styles.exam)}>
        <img className={styles.hero} src={copy.image} alt="" aria-hidden />
        <div className={styles.inner}>
          {copy.kind === 'primary' && (
            <p className={cx(styles.flourish, styles.flourishPrimary)}>{copy.flourish.join(' ')}</p>
          )}
          {copy.kind === 'exam' && (
            <>
              <p className={cx(styles.flourish, styles.flourishExam)}>
                {copy.flourish.map((word) => (
                  <span key={word}>{word}</span>
                ))}
              </p>
              {copy.note && <p className={styles.note}>{copy.note}</p>}
            </>
          )}

          <div className={styles.copy}>
            <p className={styles.eyebrow}>{copy.eyebrow}</p>
            <h1 className={styles.title}>{copy.title}</h1>
            <p className={styles.subtitle}>{copy.subtitle}</p>
            <ul className={styles.features}>
              {copy.features.map((item) => {
                const Icon = FEATURE_ICONS[item.label as keyof typeof FEATURE_ICONS] ?? IoBookOutline;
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
        </div>
      </header>
    </div>
  );
}
