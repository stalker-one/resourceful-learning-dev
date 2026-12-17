import { Card, Skeleton, SkeletonGroup } from '../../../ui';
import styles from '../Billing.module.css';

/**
 * The billing page while it is loading (#780).
 *
 * Shaped like the page it is standing in for, not a spinner in the middle of an empty screen.
 * The point is that nothing jumps: the plan card, the two panels, the invoice table and the
 * manage row all occupy the same space before and after the data lands, so the page settles
 * rather than assembling itself in front of the reader.
 *
 * One `SkeletonGroup` wraps the lot, so a screen reader hears "Loading" once instead of once per
 * placeholder.
 */
export function BillingSkeleton() {
  return (
    <SkeletonGroup label="Loading your billing details" className={styles.page}>
      <Skeleton width="9rem" height="1rem" />
      <div>
        <Skeleton variant="title" width="18rem" height="2rem" />
        <div className={styles.skeletonLead}>
          <Skeleton width="26rem" height="0.9rem" />
        </div>
      </div>

      <Card className={styles.planCard} padding="md">
        <div className={styles.planTop}>
          <div className={styles.planIdentity}>
            <Skeleton variant="block" width="2.75rem" height="2.75rem" />
            <div className={styles.skeletonStack}>
              <Skeleton width="11rem" height="1.3rem" />
              <Skeleton width="15rem" height="0.8rem" />
            </div>
          </div>
          <Skeleton variant="block" width="8rem" height="2.5rem" />
        </div>
        <div className={styles.facts}>
          {[0, 1, 2, 3].map((index) => (
            <div key={index} className={styles.skeletonStack}>
              <Skeleton width="5.5rem" height="0.7rem" />
              <Skeleton width="7rem" height="1.1rem" />
            </div>
          ))}
        </div>
      </Card>

      <div className={styles.pair}>
        {[0, 1].map((index) => (
          <Card key={index} padding="md">
            <div className={styles.panelHead}>
              <Skeleton variant="block" width="2.1rem" height="2.1rem" />
              <div className={styles.skeletonStack}>
                <Skeleton width="9rem" height="1rem" />
                <Skeleton width="12rem" height="0.8rem" />
              </div>
            </div>
            <div className={styles.skeletonStack}>
              <Skeleton width="100%" height="0.85rem" />
              <Skeleton width="85%" height="0.85rem" />
              <Skeleton width="60%" height="0.85rem" />
            </div>
          </Card>
        ))}
      </div>

      <Card padding="md">
        <div className={styles.panelHead}>
          <Skeleton variant="block" width="2.1rem" height="2.1rem" />
          <div className={styles.skeletonStack}>
            <Skeleton width="8rem" height="1rem" />
            <Skeleton width="11rem" height="0.8rem" />
          </div>
        </div>
        <div className={styles.skeletonRows}>
          {[0, 1, 2].map((index) => (
            <div key={index} className={styles.skeletonRow}>
              <Skeleton width="6rem" height="0.9rem" />
              <Skeleton width="40%" height="0.9rem" />
              <Skeleton width="4rem" height="0.9rem" />
            </div>
          ))}
        </div>
      </Card>

      <Card padding="md">
        <div className={styles.manageRow}>
          <div className={styles.panelHead}>
            <Skeleton variant="block" width="2.1rem" height="2.1rem" />
            <div className={styles.skeletonStack}>
              <Skeleton width="12rem" height="1rem" />
              <Skeleton width="16rem" height="0.8rem" />
            </div>
          </div>
          <Skeleton variant="block" width="11rem" height="2.5rem" />
        </div>
      </Card>
    </SkeletonGroup>
  );
}

/** Just the invoice rows, for when the table is the only thing still waiting. */
export function InvoiceRowsSkeleton() {
  return (
    <SkeletonGroup label="Loading your invoices" className={styles.skeletonRows}>
      {[0, 1, 2].map((index) => (
        <div key={index} className={styles.skeletonRow}>
          <Skeleton width="6rem" height="0.9rem" />
          <Skeleton width="45%" height="0.9rem" />
          <Skeleton width="4rem" height="0.9rem" />
        </div>
      ))}
    </SkeletonGroup>
  );
}
