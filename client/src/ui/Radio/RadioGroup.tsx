import { useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { cx } from '../cx';
import styles from '../Checkbox/Checkbox.module.css';

export type RadioOption<T extends string> = { value: T; label: ReactNode; hint?: ReactNode; disabled?: boolean };

export type RadioGroupProps<T extends string> = {
  label: ReactNode;
  name?: string;
  options: RadioOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** Lay options out in a row. */
  inline?: boolean;
  className?: string;
};

/** Native radio inputs grouped in a fieldset — for short lists where tiles (`SegmentedChoice`) would be too heavy. */
export function RadioGroup<T extends string>({ label, name, options, value, onChange, inline = false, className }: RadioGroupProps<T>) {
  const id = useId();
  const groupName = name ?? id;
  return (
    <fieldset className={cx(styles.group, inline && styles.inline, className)}>
      <legend className={styles.legend}>{label}</legend>
      {options.map((option) => {
        const optionId = `${id}-${option.value}`;
        return (
          <label key={option.value} className={cx(styles.wrap, option.disabled && styles.disabled)} htmlFor={optionId}>
            <input
              id={optionId}
              type="radio"
              name={groupName}
              className={cx(styles.input, styles.radio)}
              value={option.value}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              aria-labelledby={`${optionId}-label`}
              aria-describedby={option.hint ? `${optionId}-hint` : undefined}
            />
            <span className={styles.text}>
              <span className={styles.label} id={`${optionId}-label`}>{option.label}</span>
              {option.hint && <span className={styles.hint} id={`${optionId}-hint`}>{option.hint}</span>}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

export type RadioProps = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "className"> & { label: ReactNode; hint?: ReactNode; className?: string };

/** Single radio input for hand-built groups; prefer RadioGroup for lists. */
export function Radio({ label, hint, className, id: idProp, disabled, ...rest }: RadioProps) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <label className={cx(styles.wrap, disabled && styles.disabled, className)} htmlFor={id}>
      <input id={id} type="radio" className={cx(styles.input, styles.radio)} disabled={disabled} aria-labelledby={`${id}-label`} aria-describedby={hint ? `${id}-hint` : undefined} {...rest} />
      <span className={styles.text}>
        <span className={styles.label} id={`${id}-label`}>{label}</span>
        {hint && <span className={styles.hint} id={`${id}-hint`}>{hint}</span>}
      </span>
    </label>
  );
}
