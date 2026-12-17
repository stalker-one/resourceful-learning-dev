import { Skeleton, SkeletonGroup } from '../../../ui';
import hubStyles from './ParentHub.module.css';
import styles from './ParentSubscription.module.css';

/**
 * The plan picker while the subscription status loads (#780).
 *
 * This page used to render **nothing at all** until the status came back — a header, a footer and
 * a band of empty white in between, which reads as broken rather than busy. The placeholder is
 * the page's own shape: the hero, the interval switch and three plan cards, so the layout is
 * settled before the data arrives and nothing moves under the reader's cursor.
 */
export function SubscriptionSkeleton() {
  return (
    <SkeletonGroup label="Loading the plans" className={`${hubStyles.page} ${styles.page}`}>
      <Skeleton width="12rem" height="1rem" />

      <header className={styles.hero}>
        <div>
          <Skeleton width="8rem" height="0.72rem" />
          <div className={styles.skeletonTitle}>
            <Skeleton variant="title" width="22rem" height="2rem" />
          </div>
          <div className={styles.skeletonLead}>
            <Skeleton width="100%" height="0.9rem" />
            <Skeleton width="70%" height="0.9rem" />
          </div>
        </div>
        <Skeleton variant="block" width="12rem" height="8rem" />
      </header>

      <Skeleton variant="block" width="14rem" height="2.75rem" className={styles.skeletonCentred} />

      <div className={styles.planGrid}>
        {[0, 1, 2].map((index) => (
          <div key={index} className={styles.planCard}>
            <Skeleton width="7rem" height="1.05rem" />
            <Skeleton width="10rem" height="0.82rem" />
            <Skeleton width="9rem" height="1.75rem" />
            <Skeleton width="11rem" height="0.8rem" />
            <div className={styles.skeletonFeatures}>
              {[0, 1, 2, 3].map((line) => (
                <Skeleton key={line} width={line === 3 ? '60%' : '90%'} height="0.85rem" />
              ))}
            </div>
          </div>
        ))}
      </div>

      <Skeleton variant="block" width="100%" height="4.5rem" />
      <Skeleton variant="block" width="100%" height="5.5rem" />
    </SkeletonGroup>
  );
}
