import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cx } from '../cx';
import styles from './Checkbox.module.css';

export type CheckboxProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'> & {
  label: ReactNode;
  hint?: ReactNode;
  className?: string;
};

/** Native checkbox with custom styling; keeps form semantics and keyboard behaviour. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox({ label, hint, className, id: idProp, disabled, ...rest }, ref) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <label className={cx(styles.wrap, disabled && styles.disabled, className)} htmlFor={id}>
      <input ref={ref} id={id} type="checkbox" className={styles.input} disabled={disabled} aria-labelledby={`${id}-label`} aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
      <span className={styles.text}>
        <span className={styles.label} id={`${id}-label`}>{label}</span>
        {hint && <span className={styles.hint} id={`${id}-hint`}>{hint}</span>}
      </span>
    </label>
  );
});
