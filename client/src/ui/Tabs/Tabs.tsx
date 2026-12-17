import { useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from '../cx';
import styles from './Tabs.module.css';

export type TabItem<T extends string> = { value: T; label: ReactNode; content: ReactNode; disabled?: boolean };

export type TabsProps<T extends string> = {
  tabs: TabItem<T>[];
  /** Controlled value; omit for uncontrolled (first enabled tab). */
  value?: T;
  defaultValue?: T;
  onChange?: (value: T) => void;
  variant?: 'pill' | 'underline';
  'aria-label': string;
  className?: string;
};

/** WAI-ARIA tabs with roving tabindex and arrow/Home/End navigation. */
export function Tabs<T extends string>({ tabs, value, defaultValue, onChange, variant = 'pill', 'aria-label': ariaLabel, className }: TabsProps<T>) {
  const id = useId();
  const firstEnabled = tabs.find((tab) => !tab.disabled)?.value;
  const [internal, setInternal] = useState<T | undefined>(defaultValue ?? firstEnabled);
  const active = value ?? internal;
  const refs = useRef<Array<HTMLButtonElement | null>>([]);

  const select = (next: T, focus = false) => {
    if (value === undefined) setInternal(next);
    onChange?.(next);
    if (focus) refs.current[tabs.findIndex((tab) => tab.value === next)]?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const enabled = tabs.map((tab, i) => (tab.disabled ? -1 : i)).filter((i) => i >= 0);
    const position = enabled.indexOf(index);
    const step = (delta: number) => enabled[(position + delta + enabled.length) % enabled.length];
    let next: number | undefined;
    if (event.key === 'ArrowRight') next = step(1);
    if (event.key === 'ArrowLeft') next = step(-1);
    if (event.key === 'Home') next = enabled[0];
    if (event.key === 'End') next = enabled[enabled.length - 1];
    if (next !== undefined) {
      event.preventDefault();
      select(tabs[next].value, true);
    }
  };

  return (
    <div className={className}>
      <div role="tablist" aria-label={ariaLabel} className={cx(styles.list, variant === 'underline' && styles.underline)}>
        {tabs.map((tab, index) => {
          const selected = tab.value === active;
          return (
            <button
              key={tab.value}
              ref={(el) => { refs.current[index] = el; }}
              type="button"
              role="tab"
              id={`${id}-tab-${tab.value}`}
              aria-selected={selected}
              aria-controls={`${id}-panel-${tab.value}`}
              tabIndex={selected ? 0 : -1}
              disabled={tab.disabled}
              className={styles.tab}
              onClick={() => select(tab.value)}
              onKeyDown={(event) => onKeyDown(event, index)}
            >
              {tab.label}
            </button>
          );
        })}
      </div>
      {tabs.map((tab) => (
        <div
          key={tab.value}
          role="tabpanel"
          id={`${id}-panel-${tab.value}`}
          aria-labelledby={`${id}-tab-${tab.value}`}
          hidden={tab.value !== active}
          tabIndex={0}
          className={styles.panel}
        >
          {tab.value === active && tab.content}
        </div>
      ))}
    </div>
  );
}
