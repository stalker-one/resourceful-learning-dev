import type { ReactNode } from 'react';
import { cx } from '../cx';
import styles from './EmptyState.module.css';

export type EmptyStateProps = {
  icon?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  /** Primary and optional secondary actions (usually `Button` / `ButtonLink`). */
  action?: ReactNode;
  secondaryAction?: ReactNode;
  /** `error` tone for failed loads. */
  tone?: 'neutral' | 'error';
  className?: string;
};

/** Friendly empty / error state for lists and dashboards. */
export function EmptyState({ icon, title, description, action, secondaryAction, tone = 'neutral', className }: EmptyStateProps) {
  return (
    <div className={cx(styles.wrap, styles[tone], className)} role={tone === 'error' ? 'alert' : undefined}>
      {icon && <div className={styles.icon} aria-hidden>{icon}</div>}
      <h3 className={styles.title}>{title}</h3>
      {description && <p className={styles.description}>{description}</p>}
      {(action || secondaryAction) && (
        <div className={styles.actions}>
          {action}
          {secondaryAction}
        </div>
      )}
    </div>
  );
}
