import { useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { IoAddCircleOutline, IoCheckmark, IoChevronDown } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import s from '../styles/studio.module.css';
import p from './PickOrType.module.css';

export type PickOption = { value: string; label: string };

type Props = {
  id: string;
  /** What the field holds now: a listed option's label, or the teacher's own words. */
  value: string;
  options: PickOption[];
  /** A listed option was chosen. */
  onPick: (option: PickOption) => void;
  /** The teacher typed their own (trimmed, never empty). */
  onType: (text: string) => void;
  placeholder?: string;
  maxLength?: number;
  disabled?: boolean;
};

type Row = { kind: 'own'; text: string } | { kind: 'option'; option: PickOption };

const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/**
 * A list to choose from that also takes the teacher's own words: open it and pick, or type a
 * name and press Enter (#1260). LessonStudio is used beyond the Resource Hub curriculum, so a
 * subject, unit or topic is never limited to what the curriculum lists.
 */
export function PickOrType({ id, value, options, onPick, onType, placeholder, maxLength = 160, disabled }: Props) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(value);
  const [typed, setTyped] = useState(false);
  const [active, setActive] = useState(-1);

  const rows = useMemo<Row[]>(() => {
    const words = typed ? query.trim() : '';
    const shown = words ? options.filter((option) => option.label.toLowerCase().includes(words.toLowerCase())) : options;
    const exact = shown.find((option) => same(option.label, words));
    const ordered = exact ? [exact, ...shown.filter((option) => option !== exact)] : shown;
    return [...(words && !exact ? [{ kind: 'own' as const, text: words }] : []), ...ordered.map((option) => ({ kind: 'option' as const, option }))];
  }, [options, query, typed]);

  const close = (text = value) => {
    setOpen(false);
    setTyped(false);
    setActive(-1);
    setQuery(text);
  };

  const choose = (row: Row) => {
    if (row.kind === 'own') {
      onType(row.text);
      close(row.text);
    } else {
      onPick(row.option);
      close(row.option.label);
    }
  };

  /** Enter or leaving the field: the highlighted row, else what was typed. */
  const commit = () => {
    const row = active >= 0 ? rows[active] : undefined;
    if (row) return choose(row);
    const words = query.trim();
    if (!typed || !words || same(words, value)) return close();
    const match = options.find((option) => same(option.label, words));
    return choose(match ? { kind: 'option', option: match } : { kind: 'own', text: words });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((current) => (rows.length ? (current + step + rows.length) % rows.length : -1));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      commit();
    } else if (event.key === 'Escape' && open) {
      event.preventDefault();
      close();
    }
  };

  const activeId = active >= 0 ? `${listId}-${active}` : undefined;

  return (
    <div className={p.wrap}>
      <input
        ref={input}
        id={id}
        className={cx(s.input, p.input)}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open ? activeId : undefined}
        autoComplete="off"
        maxLength={maxLength}
        placeholder={placeholder}
        disabled={disabled}
        value={open ? query : value}
        onFocus={() => {
          setQuery(value);
          setOpen(true);
        }}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setTyped(true);
          setOpen(true);
          setActive(event.target.value.trim() ? 0 : -1);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => (open ? commit() : undefined)}
      />
      <button
        type="button"
        className={p.toggle}
        tabIndex={-1}
        aria-label={open ? 'Close the list' : 'Show the list'}
        disabled={disabled}
        onMouseDown={(event) => event.preventDefault()}
        onClick={() => {
          if (open) close();
          else {
            setOpen(true);
            input.current?.focus();
          }
        }}
      >
        <IoChevronDown aria-hidden="true" />
      </button>
      {open && rows.length ? (
        <ul id={listId} className={p.list} role="listbox">
          {rows.map((row, index) => {
            const label = row.kind === 'own' ? row.text : row.option.label;
            const chosen = row.kind === 'option' && same(row.option.label, value);
            return (
              <li
                key={row.kind === 'own' ? 'own' : `${row.option.value}-${index}`}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={cx(p.row, index === active && p.rowActive, row.kind === 'own' && p.rowOwn)}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => choose(row)}
              >
                {row.kind === 'own' ? <IoAddCircleOutline aria-hidden="true" /> : null}
                <span className={p.rowText}>{row.kind === 'own' ? `Use “${label}”` : label}</span>
                {chosen ? <IoCheckmark aria-hidden="true" className={p.tick} /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
