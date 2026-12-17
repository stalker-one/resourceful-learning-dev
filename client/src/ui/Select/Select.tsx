import { forwardRef, useId, type ReactNode, type SelectHTMLAttributes } from 'react';
import { IoChevronDown } from 'react-icons/io5';
import { cx } from '../cx';
import { Field, fieldAria, fieldStyles } from '../Input/Field';

export type SelectOption<T extends string = string> = { value: T; label: string; disabled?: boolean };

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, 'className' | 'children'> & {
  label: ReactNode;
  hint?: ReactNode;
  error?: ReactNode;
  options: SelectOption[];
  /** Placeholder shown as a disabled first option. */
  placeholder?: string;
  className?: string;
};

/** Native `<select>` with the kit's field chrome — keyboard, mobile and screen-reader behaviour for free. */
export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select({ label, hint, error, options, placeholder, className, id: idProp, required, ...rest }, ref) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <Field id={id} label={label} hint={hint} error={error} required={required} className={className}>
      <div className={fieldStyles.selectWrap}>
        <select ref={ref} id={id} required={required} className={cx(fieldStyles.control, fieldStyles.select, error && fieldStyles.invalid)} {...fieldAria(id, { hint, error })} {...rest}>
          {placeholder && <option value="" disabled>{placeholder}</option>}
          {options.map((option) => (
            <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>
          ))}
        </select>
        <IoChevronDown className={fieldStyles.chevron} aria-hidden />
      </div>
    </Field>
  );
});
