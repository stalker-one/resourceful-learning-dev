import type { ReactNode } from 'react';
import { cx } from '../cx';
import styles from './Stat.module.css';

export type StatProps = {
  /** The big number — "42", "1,240", "7". */
  value: ReactNode;
  /** Unit or noun next to the number — "days", "XP". */
  unit?: ReactNode;
  label: ReactNode;
  hint?: ReactNode;
  icon?: ReactNode;
  tone?: 'brand' | 'success' | 'warn' | 'danger' | 'neutral';
  align?: 'start' | 'center';
  className?: string;
};

/** Big-number tile: "42 days until your first exam", "1,240 XP". */
export function Stat({ value, unit, label, hint, icon, tone = 'brand', align = 'start', className }: StatProps) {
  return (
    <div className={cx(styles.stat, styles[tone], align === 'center' && styles.center, className)}>
      {icon && <span className={styles.icon} aria-hidden>{icon}</span>}
      <div className={styles.body}>
        <div className={styles.valueRow}>
          <span className={styles.value}>{value}</span>
          {unit && <span className={styles.unit}>{unit}</span>}
        </div>
        <div className={styles.label}>{label}</div>
        {hint && <div className={styles.hint}>{hint}</div>}
      </div>
    </div>
  );
}
