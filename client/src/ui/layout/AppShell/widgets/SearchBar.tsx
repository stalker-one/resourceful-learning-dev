import { useId, useState, type FormEvent } from 'react';
import { IoSearchOutline } from 'react-icons/io5';
import { cx } from '../../../cx';
import styles from './widgets.module.css';

export type SearchBarProps = {
  /** Receives the trimmed term on submit. Empty submits are ignored. */
  onSearch: (term: string) => void;
  placeholder?: string;
  defaultValue?: string;
  label?: string;
  /** Fill the available width (drawer) instead of the compact header field. */
  block?: boolean;
  className?: string;
};

/** Header search field. Stub until the search API lands in Sprint 2 — the caller decides where a term goes. */
export function SearchBar({ onSearch, placeholder = 'Search topics, packs, papers…', defaultValue = '', label = 'Search', block = false, className }: SearchBarProps) {
  const id = useId();
  const [term, setTerm] = useState(defaultValue);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = term.trim();
    if (trimmed) onSearch(trimmed);
  };

  return (
    <form role="search" className={cx(styles.search, block && styles.searchBlock, className)} onSubmit={submit}>
      <label htmlFor={id} className={styles.srOnly}>{label}</label>
      <div className={styles.searchField}>
        <span className={styles.searchIcon} aria-hidden="true"><IoSearchOutline /></span>
        <input
          id={id}
          type="search"
          className={styles.searchInput}
          placeholder={placeholder}
          value={term}
          onChange={(event) => setTerm(event.target.value)}
          autoComplete="off"
          enterKeyHint="search"
        />
      </div>
    </form>
  );
}
