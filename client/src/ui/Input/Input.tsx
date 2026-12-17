import { forwardRef, useId, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cx } from '../cx';
import { Field, fieldAria, fieldStyles } from './Field';

type FieldChrome = {
  label: ReactNode;
  labelHidden?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
};

export type InputProps = FieldChrome & Omit<InputHTMLAttributes<HTMLInputElement>, 'className'> & {
  /** Icon button (or similar) drawn inside the trailing edge of the control — e.g. show-password. */
  endAdornment?: ReactNode;
};

/** Text input with label, hint and error. */
export const Input = forwardRef<HTMLInputElement, InputProps>(function Input({
  label, labelHidden, hint, error, className, id: idProp, required, endAdornment, ...rest
}, ref) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const control = (
    <input
      ref={ref}
      id={id}
      required={required}
      className={cx(
        fieldStyles.control,
        endAdornment && fieldStyles.hasEndAdornment,
        error && fieldStyles.invalid,
      )}
      {...fieldAria(id, { hint, error })}
      {...rest}
    />
  );
  return (
    <Field id={id} label={label} labelHidden={labelHidden} hint={hint} error={error} required={required} className={className}>
      {endAdornment ? (
        <div className={fieldStyles.controlWrap}>
          {control}
          <span className={fieldStyles.endAdornment}>{endAdornment}</span>
        </div>
      ) : control}
    </Field>
  );
});

export type TextareaProps = FieldChrome & Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'className'> & {
  /** Shows a live "n/max" counter; also sets `maxLength`. */
  maxLength?: number;
};

/** Multi-line input with an optional character counter ("0/200"). */
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea({ label, labelHidden, hint, error, className, id: idProp, required, maxLength, value, defaultValue, ...rest }, ref) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const length = String(value ?? defaultValue ?? '').length;
  const over = maxLength !== undefined && length > maxLength;
  const counter = maxLength !== undefined ? (
    <span className={cx(fieldStyles.counter, over && fieldStyles.counterOver)} aria-live="polite">
      {length}/{maxLength}
    </span>
  ) : undefined;
  return (
    <Field id={id} label={label} labelHidden={labelHidden} hint={hint} error={error} required={required} trailing={counter} className={className}>
      <textarea
        ref={ref}
        id={id}
        required={required}
        maxLength={maxLength}
        value={value}
        defaultValue={defaultValue}
        className={cx(fieldStyles.control, fieldStyles.textarea, error && fieldStyles.invalid)}
        {...fieldAria(id, { hint, error })}
        {...rest}
      />
    </Field>
  );
});
