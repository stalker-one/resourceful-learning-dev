import type { CSSProperties } from 'react';
import { cx } from '../cx';
import styles from './Skeleton.module.css';

export type SkeletonProps = {
  variant?: 'line' | 'title' | 'block' | 'circle';
  /** Override width/height (e.g. `"40%"`, `"3rem"`); dynamic sizes are the sanctioned inline exception. */
  width?: string;
  height?: string;
  className?: string;
};

/** Shimmering placeholder. Wrap groups in `SkeletonGroup` so screen readers get one "Loading" announcement. */
export function Skeleton({ variant = 'line', width, height, className }: SkeletonProps) {
  const style: CSSProperties | undefined = width || height ? { width, height } : undefined;
  return <span className={cx(styles.skeleton, styles[variant], className)} style={style} aria-hidden />;
}

export function SkeletonGroup({ label = 'Loading', className, children }: { label?: string; className?: string; children: React.ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true" aria-label={label} className={className}>
      {children}
    </div>
  );
}

/** Ready-made placeholders for the common shapes. */
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div className={cx(styles.stack, className)}>
      {Array.from({ length: lines }, (_, index) => (
        <Skeleton key={index} width={index === lines - 1 ? '70%' : undefined} />
      ))}
    </div>
  );
}

export function SkeletonCard({ className }: { className?: string }) {
  return (
    <div className={cx(styles.card, className)}>
      <div className={styles.row}>
        <Skeleton variant="circle" />
        <div className={cx(styles.stack, styles.grow)}>
          <Skeleton variant="title" />
          <Skeleton width="40%" />
        </div>
      </div>
      <SkeletonText lines={2} />
    </div>
  );
}

export function SkeletonList({ count = 3, className }: { count?: number; className?: string }) {
  return (
    <div className={cx(styles.stack, className)}>
      {Array.from({ length: count }, (_, index) => <SkeletonCard key={index} />)}
    </div>
  );
}
