import { useId, type ReactNode } from 'react';
import { cx } from '../cx';
import styles from './Toggle.module.css';

export type ToggleProps = {
  label: ReactNode;
  hint?: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  name?: string;
  className?: string;
};

/** Accessible switch (`role="switch"`) with label and optional hint — "Worked example · Show a guided example". */
export function Toggle({ label, hint, checked, onChange, disabled = false, name, className }: ToggleProps) {
  const id = useId();
  return (
    <label className={cx(styles.wrap, disabled && styles.disabled, className)} htmlFor={id}>
      <button
        id={id}
        type="button"
        role="switch"
        name={name}
        aria-checked={checked}
        aria-labelledby={`${id}-label`}
        aria-describedby={hint ? `${id}-hint` : undefined}
        disabled={disabled}
        className={styles.switch}
        onClick={() => onChange(!checked)}
      />
      <span className={styles.text}>
        <span className={styles.label} id={`${id}-label`}>{label}</span>
        {hint && <span className={styles.hint} id={`${id}-hint`}>{hint}</span>}
      </span>
    </label>
  );
}
