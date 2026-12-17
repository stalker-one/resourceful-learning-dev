import { IoCheckmarkOutline } from 'react-icons/io5';
import { useId, useRef, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../cx';
import type { Tone } from '../subjectTone';
import styles from './SegmentedChoice.module.css';

export type ChoiceOption<T extends string> = {
  value: T;
  label: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  disabled?: boolean;
  /**
   * The colour this choice wears when it is chosen. Without one it takes the brand blue, which
   * is what every choice in the product used to take whatever it was about (#320).
   */
  tone?: Tone;
};

export type SegmentedChoiceProps<T extends string> = {
  /** Group label (rendered as the fieldset legend). */
  label: ReactNode;
  hint?: ReactNode;
  /**
   * What is wrong with this group, said here rather than in a card at the foot of the page
   * (#981). A form that answers "choose a topic" four hundred pixels below the topic picker has
   * not answered anybody — on a phone that message is off-screen entirely.
   */
  error?: ReactNode;
  /** Marks the legend and tells assistive technology the group must be answered. */
  required?: boolean;
  options: ChoiceOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  /** Grid columns on wide screens (stacks to one column on narrow phones). */
  columns?: 1 | 2 | 3 | 4 | 5;
  /** Centre the text — for short labels like "10 min". */
  centered?: boolean;
  /**
   * Smaller boxes, for a row of groups rather than a page of them (#1114).
   *
   * Worksheet Builder puts Length, Difficulty and Question style side by side on one page, so a
   * third of the width has to hold three choices. The description goes, the icon shrinks to a
   * tick on the chosen one, and the padding comes in — the label is doing the work at that size,
   * and a two-line description in a third of a column is unreadable anyway.
   */
  compact?: boolean;
  name?: string;
  className?: string;
};

/** Single-select tile group (Purpose · Length · Difficulty). Arrow keys move the selection like a radio group. */
export function SegmentedChoice<T extends string>({ label, hint, error, required, options, value, onChange, columns = 2, centered = false, compact = false, name, className }: SegmentedChoiceProps<T>) {
  const id = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const groupStyle = { '--columns': columns } as CSSProperties;

  const move = (from: number, delta: number) => {
    const enabled = options.map((option, index) => (option.disabled ? -1 : index)).filter((index) => index >= 0);
    if (enabled.length === 0) return;
    const position = enabled.indexOf(from);
    const next = enabled[(position + delta + enabled.length) % enabled.length];
    onChange(options[next].value);
    refs.current[next]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { event.preventDefault(); move(index, 1); }
    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { event.preventDefault(); move(index, -1); }
  };

  const selectedIndex = options.findIndex((option) => option.value === value);

  /*
   * The legend is the group's name. It used to be a `<span hidden>` filled in only when the label
   * happened to be a string, so every group labelled with a node — an icon beside a word, say —
   * had an empty accessible name and was announced as an unnamed radio group (#981).
   */
  const describedBy = [hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ');

  return (
    <fieldset className={cx(styles.fieldset, className)} name={name}>
      <legend className={styles.legend} id={`${id}-legend`}>
        {label}
        {required && <span className={styles.required} aria-hidden> *</span>}
      </legend>
      {hint && <p className={styles.hint} id={`${id}-hint`}>{hint}</p>}
      <div
        className={cx(styles.group, error && styles.groupInvalid)}
        role="radiogroup"
        aria-labelledby={`${id}-legend`}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : undefined}
        aria-required={required || undefined}
        style={groupStyle}
      >
        {options.map((option, index) => {
          const selected = option.value === value;
          const tabbable = selected || (selectedIndex === -1 && index === 0);
          return (
            <button
              key={option.value}
              ref={(el) => { refs.current[index] = el; }}
              type="button"
              role="radio"
              aria-checked={selected}
              tabIndex={tabbable ? 0 : -1}
              disabled={option.disabled}
              data-tone={option.tone}
              className={cx(
                styles.option,
                selected && styles.selected,
                centered && styles.centered,
                compact && styles.compact,
              )}
              onClick={() => onChange(option.value)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              {/*
                Compact shows a tick on the chosen box instead of the option's own icon: at that
                size three icons in a row is the only thing the eye sees, and which one is
                chosen is the thing it needs to see (#1114).
              */}
              {compact ? (
                selected && (
                  <span className={styles.icon} aria-hidden>
                    <IoCheckmarkOutline />
                  </span>
                )
              ) : (
                option.icon && <span className={styles.icon} aria-hidden>{option.icon}</span>
              )}
              <span className={styles.text}>
                <span className={styles.label}>{option.label}</span>
                {option.description && !compact && (
                  <span className={styles.description}>{option.description}</span>
                )}
              </span>
            </button>
          );
        })}
      </div>
      {error && (
        <p className={styles.error} id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
