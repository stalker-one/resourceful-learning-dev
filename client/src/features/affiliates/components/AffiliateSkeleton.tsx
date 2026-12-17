import { Card, Skeleton, SkeletonGroup } from '../../../ui';
import styles from '../Affiliates.module.css';

/**
 * The affiliate pages while they load (#810).
 *
 * Shaped like the page they stand in for, not a line of text in an empty frame. A single
 * "Loading…" leaves a band of white between the header and the footer that reads as broken
 * rather than busy, and then the real content shoves everything down when it lands. These hold
 * the layout still — the same approach the billing centre uses.
 *
 * One `SkeletonGroup` each, so a screen reader hears "Loading" once rather than once per block.
 */
export function ProgrammeSkeleton() {
  return (
    <SkeletonGroup label="Loading the programme" className={styles.page}>
      <Skeleton width="9rem" height="1rem" />
      <div>
        <Skeleton variant="title" width="17rem" height="2rem" />
        <div className={styles.skeletonLead}>
          <Skeleton width="28rem" height="0.9rem" />
        </div>
      </div>

      {/* The link panel an approved affiliate sees first. */}
      <Card padding="md">
        <div className={styles.panelHead}>
          <Skeleton variant="block" width="2.1rem" height="2.1rem" />
          <div className={styles.skeletonStack}>
            <Skeleton width="7rem" height="1rem" />
            <Skeleton width="16rem" height="0.8rem" />
          </div>
        </div>
        <div className={styles.linkRow}>
          <Skeleton variant="block" width="60%" height="2.4rem" />
          <Skeleton variant="block" width="6rem" height="2.4rem" />
        </div>
      </Card>

      <Card padding="md">
        <div className={styles.stats}>
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className={styles.skeletonStack}>
              <Skeleton width="4.5rem" height="0.7rem" />
              <Skeleton width="2.5rem" height="1.45rem" />
            </div>
          ))}
        </div>
      </Card>

      <Card padding="md">
        <div className={styles.panelHead}>
          <Skeleton variant="block" width="2.1rem" height="2.1rem" />
          <div className={styles.skeletonStack}>
            <Skeleton width="10rem" height="1rem" />
            <Skeleton width="14rem" height="0.8rem" />
          </div>
        </div>
        <TableSkeleton rows={3} />
      </Card>
    </SkeletonGroup>
  );
}

/** Rows that hold a table's height while it loads. */
export function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className={styles.skeletonRows}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={styles.skeletonRow}>
          <Skeleton width="8rem" height="0.9rem" />
          <Skeleton width="30%" height="0.9rem" />
          <Skeleton width="5rem" height="0.9rem" />
          <Skeleton width="4rem" height="0.9rem" />
        </div>
      ))}
    </div>
  );
}

/** The admin list: filters are already drawn, so only the table needs holding. */
export function AdminListSkeleton() {
  return (
    <SkeletonGroup label="Loading applications">
      <TableSkeleton rows={5} />
    </SkeletonGroup>
  );
}

/** The admin's company page: details grid, totals, and the people table. */
export function AdminDetailSkeleton() {
  return (
    <SkeletonGroup label="Loading this affiliate">
      <Card padding="md">
        <div className={styles.details}>
          {Array.from({ length: 8 }, (_, index) => (
            <div key={index} className={styles.skeletonStack}>
              <Skeleton width="6rem" height="0.72rem" />
              <Skeleton width="10rem" height="0.92rem" />
            </div>
          ))}
        </div>
      </Card>
      <Card padding="md">
        <div className={styles.stats}>
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className={styles.skeletonStack}>
              <Skeleton width="4.5rem" height="0.7rem" />
              <Skeleton width="2.5rem" height="1.45rem" />
            </div>
          ))}
        </div>
      </Card>
      <Card padding="md">
        <TableSkeleton rows={3} />
      </Card>
    </SkeletonGroup>
  );
}
