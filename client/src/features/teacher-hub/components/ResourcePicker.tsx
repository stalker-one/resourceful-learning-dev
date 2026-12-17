import { useMemo, useState, type ReactNode } from 'react';
import { IoCheckmarkCircle, IoChevronDown, IoDocumentText, IoOptionsOutline, IoSearchOutline } from 'react-icons/io5';
import type { IconType } from 'react-icons';
import { cx } from '../../../ui';
import styles from './ResourcePicker.module.css';

/** One drop-down filter: what it is called and how to read its value from a row. */
export type ResourceFilter<T> = {
  key: string;
  label: string;
  /** "All Papers", "All Subjects"… */
  all: string;
  value: (item: T) => string;
  /** Newest first, for years. */
  descending?: boolean;
};

const MAX_SHOWN = 40;

/**
 * A filter's choices, from the resources that match the other filters chosen (#1192): pick Year 4
 * and Subject offers only Year 4's subjects. The current choice stays listed so it can be read.
 */
function optionsFor<T>(items: T[], filter: ResourceFilter<T>, filters: ResourceFilter<T>[], chosen: Record<string, string>): string[] {
  const others = filters.filter((f) => f.key !== filter.key && chosen[f.key]);
  const pool = items.filter((item) => others.every((f) => f.value(item).trim() === chosen[f.key]));
  const values = [...new Set(pool.map((item) => filter.value(item).trim()).filter(Boolean))];
  if (chosen[filter.key] && !values.includes(chosen[filter.key]!)) values.push(chosen[filter.key]!);
  values.sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return filter.descending ? values.reverse() : values;
}

/**
 * Choose a resource for homework (#1130): search, a row of filters that can be folded away, and
 * the matching resources — the same for worksheets, past papers and flashcard packs.
 */
export function ResourcePicker<T extends { id: string }>({
  label,
  items,
  loading,
  error,
  empty,
  filters,
  value,
  icon: Icon = IoDocumentText,
  row,
  searchText,
  onPick,
}: {
  /** Lower case, plural: "past papers". */
  label: string;
  items: T[];
  loading: boolean;
  error?: boolean;
  empty: ReactNode;
  filters: ResourceFilter<T>[];
  value: string;
  icon?: IconType;
  row: (item: T) => { title: string; meta: string };
  searchText: (item: T) => string;
  onPick: (item: T, shown: { title: string; meta: string }) => void;
}) {
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(true);

  const options = useMemo(
    () => Object.fromEntries(filters.map((f) => [f.key, optionsFor(items, f, filters, chosen)])),
    [items, filters, chosen],
  );
  const active = filters.filter((f) => chosen[f.key]).length;

  const matches = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        filters.every((f) => !chosen[f.key] || f.value(item).trim() === chosen[f.key]) &&
        (!needle || searchText(item).toLowerCase().includes(needle)),
    );
  }, [items, filters, chosen, query, searchText]);
  const shown = matches.slice(0, MAX_SHOWN);

  return (
    <div className={styles.picker}>
      <div className={styles.bar}>
        <label className={styles.search}>
          <IoSearchOutline aria-hidden />
          <input
            type="search"
            value={query}
            placeholder={`Search ${label}…`}
            aria-label={`Search ${label}`}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {filters.length ? (
          <button
            type="button"
            className={cx(styles.filtersBtn, open && styles.filtersBtnOn)}
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
          >
            <IoOptionsOutline aria-hidden /> Filters
            {active ? <span className={styles.count}>{active}</span> : null}
            <IoChevronDown className={cx(styles.chev, open && styles.chevUp)} aria-hidden />
          </button>
        ) : null}
      </div>

      {open && filters.length ? (
        <div className={styles.filters}>
          {filters.map((f) => (
            <label key={f.key} className={styles.filter}>
              <span>{f.label}</span>
              <select value={chosen[f.key] ?? ''} onChange={(event) => setChosen((cur) => ({ ...cur, [f.key]: event.target.value }))}>
                <option value="">{f.all}</option>
                {(options[f.key] ?? []).map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <button type="button" className={styles.clear} disabled={!active && !query} onClick={() => { setChosen({}); setQuery(''); }}>
            Clear all
          </button>
        </div>
      ) : null}

      <ul className={styles.list} aria-label={label.charAt(0).toUpperCase() + label.slice(1)}>
        {loading && <li className={styles.note}>Loading {label}…</li>}
        {error && <li className={styles.note}>The {label} could not be loaded.</li>}
        {!loading && !error && items.length === 0 && <li className={styles.note}>{empty}</li>}
        {!loading && !error && items.length > 0 && matches.length === 0 && (
          <li className={styles.note}>No {label} match. Try another search or clear a filter.</li>
        )}
        {shown.map((item) => {
          const shownRow = row(item);
          const on = value === item.id;
          return (
            <li key={item.id}>
              <button type="button" className={cx(styles.row, on && styles.rowOn)} aria-pressed={on} onClick={() => onPick(item, shownRow)}>
                <span className={styles.rowIcon} aria-hidden>
                  <Icon />
                </span>
                <span className={styles.rowText}>
                  <strong>{shownRow.title}</strong>
                  <span>{shownRow.meta}</span>
                </span>
                {on ? <IoCheckmarkCircle className={styles.tick} aria-hidden /> : null}
              </button>
            </li>
          );
        })}
        {matches.length > MAX_SHOWN ? (
          <li className={styles.note}>
            Showing {MAX_SHOWN} of {matches.length}. Search or filter to narrow it down.
          </li>
        ) : null}
      </ul>
    </div>
  );
}
