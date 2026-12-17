import { IoChevronForward, IoLocate, IoPeople, IoTime } from 'react-icons/io5';
import { isActive, isOnTrack, minutesLabel } from '../format';
import type { ChildSummary } from '../types';
import styles from './ParentHub.module.css';

type Props = {
  /**
   * The parent's children. Named `learners` rather than `children`: a prop called `children`
   * that is not React children reads as a nesting mistake at every call site, which is what
   * `react/no-children-prop` is there to catch.
   */
  learners: ChildSummary[];
};

/** Compact family strip: profiles, week minutes, goals on track. */
export function FamilyStats({ learners: list }: Props) {
  const now = new Date();
  const weekMinutes = list.reduce((sum, child) => sum + child.weekMinutes, 0);
  const active = list.filter((child) => isActive(child, now)).length;
  const onTrack = list.filter((child) => isOnTrack(child, now)).length;

  return (
    <section aria-label="Family summary" className={styles.summary}>
      <article className={styles.statCard}>
        <span className={`${styles.statIcon} ${styles.statIconViolet}`} aria-hidden>
          <IoPeople />
        </span>
        <div className={styles.statCopy}>
          <p className={styles.statValue}>
            {active} <span className={styles.statOf}>/ {list.length}</span>
          </p>
          <p className={styles.statLabel}>Active profiles this week</p>
        </div>
        <IoChevronForward className={styles.statChevron} aria-hidden />
      </article>
      <article className={styles.statCard}>
        <span className={`${styles.statIcon} ${styles.statIconGreen}`} aria-hidden>
          <IoTime />
        </span>
        <div className={styles.statCopy}>
          <p className={styles.statValue}>{minutesLabel(weekMinutes)}</p>
          <p className={styles.statLabel}>Total study time this week</p>
        </div>
        <IoChevronForward className={styles.statChevron} aria-hidden />
      </article>
      <article className={styles.statCard}>
        <span className={`${styles.statIcon} ${styles.statIconBlue}`} aria-hidden>
          <IoLocate />
        </span>
        <div className={styles.statCopy}>
          <p className={styles.statValue}>
            {onTrack} / {list.length}
          </p>
          <p className={styles.statLabel}>Children on track</p>
        </div>
        <IoChevronForward className={styles.statChevron} aria-hidden />
      </article>
    </section>
  );
}
