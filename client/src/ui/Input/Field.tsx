import type { ReactNode } from 'react';
import { cx } from '../cx';
import styles from './Field.module.css';

export type FieldProps = {
  id: string;
  label: ReactNode;
  /** Keep the label for screen readers but not on screen (search boxes, filter rows). */
  labelHidden?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  /** Extra content on the hint row (e.g. a character counter). */
  trailing?: ReactNode;
  className?: string;
  children: ReactNode;
};

/** Shared chrome for form controls: label, hint, error message, and ARIA wiring ids. */
export function Field({ id, label, labelHidden = false, hint, error, required, trailing, className, children }: FieldProps) {
  return (
    <div className={cx(styles.field, className)}>
      <label className={cx(styles.label, labelHidden && styles.labelHidden)} htmlFor={id}>
        {label}
        {required && <span className={styles.required} aria-hidden>*</span>}
      </label>
      {children}
      {(hint || error || trailing) && (
        <div className={styles.footer}>
          {error ? (
            <span className={styles.error} id={`${id}-error`} role="alert">{error}</span>
          ) : hint ? (
            <span className={styles.hint} id={`${id}-hint`}>{hint}</span>
          ) : <span />}
          {trailing}
        </div>
      )}
    </div>
  );
}

/** ARIA attributes a control inside `Field` should spread. */
export function fieldAria(id: string, { hint, error }: { hint?: ReactNode; error?: ReactNode }) {
  return {
    'aria-invalid': error ? true : undefined,
    'aria-describedby': error ? `${id}-error` : hint ? `${id}-hint` : undefined,
  };
}

export { styles as fieldStyles };
