import { cx } from '../../../ui/cx';
import type { EnglishHubCategory } from '../types';
import type { HubFilter } from '../hooks/useEnglishHub';
import styles from './CategoryFilter.module.css';

type Props = {
  categories: EnglishHubCategory[];
  value: HubFilter;
  onChange: (next: HubFilter) => void;
};

export function CategoryFilter({ categories, value, onChange }: Props) {
  return (
    <div className={styles.row} role="tablist" aria-label="Filter by text type">
      <button
        type="button"
        role="tab"
        aria-selected={value === 'all'}
        className={cx(styles.pill, value === 'all' && styles.active)}
        onClick={() => onChange('all')}
      >
        All
      </button>
      {categories.map((cat) => (
        <button
          key={cat.id}
          type="button"
          role="tab"
          aria-selected={value === cat.id}
          className={cx(styles.pill, value === cat.id && styles.active)}
          onClick={() => onChange(cat.id)}
        >
          {cat.label}
        </button>
      ))}
    </div>
  );
}
