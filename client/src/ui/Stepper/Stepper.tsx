import { IoCheckmark } from 'react-icons/io5';
import { cx } from '../cx';
import styles from './Stepper.module.css';

export type Step = { key: string; label: string };

export type StepperProps = {
  steps: Step[];
  /** Zero-based index of the current step. */
  current: number;
  /** Called when a selectable step is clicked; omit to make the stepper read-only. */
  onSelect?: (index: number) => void;
  /**
   * Which steps `onSelect` may reach. `earlier` (the default) suits a wizard that must be
   * filled in order. `all` suits an editor, where the steps are places to find a setting
   * rather than gates — you may be there to change one colour on step 3.
   */
  reachable?: 'earlier' | 'all';
  /** Hide labels below the markers (mobile / narrow rails). */
  compact?: boolean;
  'aria-label'?: string;
  className?: string;
};

/** Numbered wizard progress (Content → Worksheet → Generate). Earlier steps become clickable when `onSelect` is set. */
export function Stepper({ steps, current, onSelect, reachable = 'earlier', compact = false, className, 'aria-label': ariaLabel = 'Progress' }: StepperProps) {
  return (
    <ol className={cx(styles.stepper, compact && styles.compact, className)} aria-label={ariaLabel}>
      {steps.map((step, index) => {
        const done = index < current;
        const isCurrent = index === current;
        const clickable = Boolean(onSelect) && (reachable === 'all' ? !isCurrent : done);
        const content = (
          <>
            <span className={styles.marker} aria-hidden>
              {done ? <IoCheckmark /> : index + 1}
            </span>
            <span className={styles.label}>{step.label}</span>
          </>
        );
        return (
          <li key={step.key} className={cx(styles.item, done && styles.done, isCurrent && styles.current)} aria-current={isCurrent ? 'step' : undefined}>
            {clickable ? (
              <button type="button" className={styles.button} onClick={() => onSelect?.(index)} aria-label={`Step ${index + 1}: ${step.label}${done ? ' (completed)' : ''}`}>
                {content}
              </button>
            ) : (
              <span className={styles.button} aria-label={`Step ${index + 1}: ${step.label}${isCurrent ? ' (current)' : ''}`}>
                {content}
              </span>
            )}
          </li>
        );
      })}
    </ol>
  );
}
