import { useState } from 'react';
import { cx } from '../cx';
import { keysFor, type KeypadGroup } from './keys';
import styles from './MathKeypad.module.css';

export type MathKeypadProps = {
  /** Called with the text to insert at the caret. */
  onInsert: (text: string) => void;
  /** Curriculum position — decides which symbols appear. */
  subject?: string;
  keyStage?: string;
  disabled?: boolean;
  className?: string;
};

/**
 * Symbol strip for a typed answer: everything a learner cannot reach on a keyboard, from − and ×
 * to ⇌ and Ω, grouped and chosen by the subject and key stage the question came from.
 */
export function MathKeypad({ onInsert, subject, keyStage, disabled, className }: MathKeypadProps) {
  const groups: KeypadGroup[] = keysFor(subject, keyStage);
  const [active, setActive] = useState(groups[0]?.id ?? '');
  const shown = groups.find((group) => group.id === active) ?? groups[0];
  if (!shown) return null;

  return (
    <div className={cx(styles.keypad, className)}>
      {groups.length > 1 && (
        <div className={styles.tabs} role="tablist" aria-label="Symbol groups">
          {groups.map((group) => (
            <button
              key={group.id}
              type="button"
              role="tab"
              aria-selected={group.id === shown.id}
              className={cx(styles.tab, group.id === shown.id && styles.tabOn)}
              disabled={disabled}
              onClick={() => setActive(group.id)}
            >
              {group.label}
            </button>
          ))}
        </div>
      )}
      <div className={styles.keys} role="group" aria-label={`${shown.label} symbols`}>
        {shown.keys.map((item) => (
          <button
            key={`${shown.id}-${item.label}`}
            type="button"
            className={styles.key}
            title={item.name}
            aria-label={item.name}
            disabled={disabled}
            // The answer box must keep the caret, so the press never takes focus.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => onInsert(item.insert)}
          >
            {item.label}
          </button>
        ))}
      </div>
    </div>
  );
}
