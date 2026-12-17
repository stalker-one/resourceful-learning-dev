import type { CSSProperties } from 'react';
import { cx } from '../cx';
import styles from './ProgressBar.module.css';

export type ProgressBarProps = {
  /** 0–100. Omit for an indeterminate bar. */
  value?: number;
  label?: string;
  /**
   * Keep the label for a screen reader but not on screen, for a bar whose meaning the
   * surrounding copy already carries. Without it every caller with its own heading had to
   * hand-roll a bar to avoid a second one (#356).
   */
  labelHidden?: boolean;
  /** Show "42%" (or `valueText`) on the right. */
  showValue?: boolean;
  valueText?: string;
  size?: 'sm' | 'md' | 'lg';
  tone?: 'brand' | 'success' | 'warn' | 'danger';
  className?: string;
};

function clamp(value: number): number {
  if (Number.isNaN(value)) return 0;
  return Math.min(100, Math.max(0, value));
}

/** Determinate/indeterminate progress. The width is the one sanctioned dynamic inline value. */
export function ProgressBar({ value, label, labelHidden = false, showValue = false, valueText, size = 'md', tone = 'brand', className }: ProgressBarProps) {
  const indeterminate = value === undefined;
  const percent = indeterminate ? undefined : clamp(value);
  const text = valueText ?? (percent === undefined ? '' : `${Math.round(percent)}%`);
  const fillStyle = { '--progress': `${percent ?? 0}%` } as CSSProperties;

  return (
    <div className={cx(styles.wrap, className)}>
      {((label && !labelHidden) || showValue) && (
        <div className={styles.labels}>
          <span>{label}</span>
          {showValue && <span aria-hidden>{text}</span>}
        </div>
      )}
      <div
        className={cx(styles.track, styles[size], styles[tone], indeterminate && styles.indeterminate)}
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={indeterminate ? 'In progress' : text}
      >
        <div className={styles.fill} style={fillStyle} />
      </div>
    </div>
  );
}
