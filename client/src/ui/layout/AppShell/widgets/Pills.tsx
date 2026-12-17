import { IoFlame, IoSparkles } from 'react-icons/io5';
import { cx } from '../../../cx';
import styles from './widgets.module.css';

export type StreakPillProps = {
  /** Consecutive learning days. */
  count: number;
  className?: string;
};

/** Daily streak indicator. Reads as "Day streak: 7" to assistive tech. */
export function StreakPill({ count, className }: StreakPillProps) {
  const days = Math.max(0, Math.floor(count));
  return (
    <span className={cx(styles.pill, styles.streak, className)} role="img" aria-label={`Day streak: ${days}`}>
      <span className={styles.pillIcon} aria-hidden="true"><IoFlame /></span>
      <span aria-hidden="true">{days}</span>
      <span className={styles.pillLabel} aria-hidden="true">{days === 1 ? 'day' : 'days'}</span>
    </span>
  );
}

export type XpPillProps = {
  points: number;
  className?: string;
};

/** Experience points indicator, thousands-separated ("1,240 XP"). */
export function XpPill({ points, className }: XpPillProps) {
  const value = Math.max(0, Math.floor(points));
  const formatted = value.toLocaleString('en-GB');
  return (
    <span className={cx(styles.pill, styles.xp, className)} role="img" aria-label={`${formatted} XP`}>
      <span className={styles.pillIcon} aria-hidden="true"><IoSparkles /></span>
      <span aria-hidden="true">{formatted}</span>
      <span className={styles.pillLabel} aria-hidden="true">XP</span>
    </span>
  );
}
