import type { HTMLAttributes, ReactNode } from 'react';
import { cx } from '../cx';
import styles from './Badge.module.css';

export type BadgeTone = 'neutral' | 'info' | 'success' | 'warn' | 'danger' | 'violet';

export type BadgeProps = HTMLAttributes<HTMLSpanElement> & {
  tone?: BadgeTone;
  /** Leading status dot. */
  dot?: boolean;
  outline?: boolean;
  icon?: ReactNode;
  children: ReactNode;
};

/** Small status pill: "Needs attention", "Due for review", "Coming soon", … */
export function Badge({ tone = 'neutral', dot = false, outline = false, icon, className, children, ...rest }: BadgeProps) {
  return (
    <span className={cx(styles.badge, styles[tone], outline && styles.outline, className)} {...rest}>
      {dot && <span className={styles.dot} aria-hidden />}
      {icon && <span aria-hidden>{icon}</span>}
      {children}
    </span>
  );
}

/** Learning-status pills used across Skill Quest, plans and tools. */
export const STATUS_TONES = {
  needs_attention: { tone: 'danger', label: 'Needs attention' },
  due_for_review: { tone: 'warn', label: 'Due for review' },
  keep_it_fresh: { tone: 'success', label: 'Keep it fresh' },
  coming_soon: { tone: 'neutral', label: 'Coming soon' },
  new: { tone: 'violet', label: 'New' },
} as const satisfies Record<string, { tone: BadgeTone; label: string }>;

export type StatusKey = keyof typeof STATUS_TONES;

export function StatusBadge({ status, className }: { status: StatusKey; className?: string }) {
  const { tone, label } = STATUS_TONES[status];
  return <Badge tone={tone} dot className={className}>{label}</Badge>;
}

/** Alias kept for callers that prefer the "chip" naming. */
export const Chip = Badge;
