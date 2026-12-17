import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';
import { cx } from '../cx';
import { Field } from '../Input/Field';
import fieldStyles from '../Input/Field.module.css';

export type FormFieldProps = {
  label: ReactNode;
  /** Id of the control inside; generated when omitted (then pass the same id to the control). */
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
};

/**
 * Admin form row: the kit's `Field` chrome (label, hint, error with `role="alert"`) around an
 * uncontrolled slot, for the CMS pages that keep their own inputs. New code should prefer
 * `Input` / `Select` / `Textarea`, which bundle the same chrome.
 */
export function FormField({ label, htmlFor, hint, error, required, className, children }: FormFieldProps) {
  const autoId = useId();
  return (
    <Field id={htmlFor ?? autoId} label={label} hint={hint} error={error} required={required} className={className}>
      {children}
    </Field>
  );
}

/** Class list for a bare control rendered inside `FormField`. */
export function controlClass(invalid?: boolean, extra = ''): string {
  return cx(fieldStyles.control, invalid && fieldStyles.invalid, extra);
}

type Invalid = { invalid?: boolean };

export function TextInput({ invalid, className, ...props }: InputHTMLAttributes<HTMLInputElement> & Invalid) {
  return <input className={controlClass(invalid, className)} aria-invalid={invalid || undefined} {...props} />;
}

export function SelectField({ invalid, className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & Invalid) {
  return (
    <select className={controlClass(invalid, cx(fieldStyles.select, className))} aria-invalid={invalid || undefined} {...props}>
      {children}
    </select>
  );
}

export function TextAreaField({ invalid, className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & Invalid) {
  return <textarea className={controlClass(invalid, cx(fieldStyles.textarea, className))} aria-invalid={invalid || undefined} {...props} />;
}
