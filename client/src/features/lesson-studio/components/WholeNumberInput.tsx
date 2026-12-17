import { useState, type InputHTMLAttributes } from 'react';

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'> & {
  /** The number shown; `null` shows an empty box. */
  value: number | null;
  /** The typed whole number, or `null` once the box is cleared. */
  onValue: (value: number | null) => void;
};

/**
 * A box for a whole number that can be cleared and retyped (#1301). A plain number input bound to
 * a number always shows one, so a cleared box snaps back to 0 and the teacher cannot type over it.
 * Only digits are kept; the range is checked when the form is saved, with its own message.
 */
export function WholeNumberInput({ value, onValue, ...rest }: Props) {
  const [text, setText] = useState(value === null ? '' : String(value));
  const [shown, setShown] = useState(value);
  if (value !== shown) {
    setShown(value);
    setText(value === null ? '' : String(value));
  }
  return (
    <input
      {...rest}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={text}
      onChange={(event) => {
        const digits = event.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '').slice(0, 4);
        const next = digits === '' ? null : Number(digits);
        setText(digits);
        setShown(next);
        onValue(next);
      }}
    />
  );
}
