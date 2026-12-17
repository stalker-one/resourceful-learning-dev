import { useMemo, useState, type ReactNode } from 'react';
import { EmptyState } from '../EmptyState/EmptyState';
import styles from './DataTable.module.css';

export type DataTableColumn<T> = {
  id: string;
  header: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
};

export type DataTableProps<T> = {
  columns: DataTableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  actions?: (row: T) => ReactNode;
  emptyTitle?: string;
  emptyDescription?: string;
  loading?: boolean;
  pageSize?: number;
};

function compareValues(a: string | number, b: string | number) {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: 'base' });
}

export function DataTable<T>({
  columns,
  rows,
  rowKey,
  actions,
  emptyTitle = 'Nothing here yet',
  emptyDescription,
  loading = false,
  pageSize = 10,
}: DataTableProps<T>) {
  const [sortId, setSortId] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);

  const sorted = useMemo(() => {
    const column = columns.find((item) => item.id === sortId);
    if (!column?.sortValue) return rows;
    const copy = [...rows];
    copy.sort((left, right) => {
      const result = compareValues(column.sortValue!(left), column.sortValue!(right));
      return sortDir === 'asc' ? result : -result;
    });
    return copy;
  }, [columns, rows, sortId, sortDir]);

  const pageCount = Math.max(1, Math.ceil(sorted.length / pageSize));
  const safePage = Math.min(page, pageCount - 1);
  const visible = sorted.slice(safePage * pageSize, safePage * pageSize + pageSize);

  const toggleSort = (column: DataTableColumn<T>) => {
    if (!column.sortable) return;
    if (sortId === column.id) {
      setSortDir((dir) => (dir === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortId(column.id);
      setSortDir('asc');
    }
    setPage(0);
  };

  if (!loading && rows.length === 0) {
    return <EmptyState title={emptyTitle} description={emptyDescription} />;
  }

  return (
    <div className={styles.wrap}>
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.id} className={styles.th} scope="col">
                {column.sortable ? (
                  <button type="button" className={styles.sort} onClick={() => toggleSort(column)}>
                    {column.header}
                    {sortId === column.id ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                  </button>
                ) : column.header}
              </th>
            ))}
            {actions ? <th className={styles.th} scope="col">Actions</th> : null}
          </tr>
        </thead>
        <tbody>
          {loading ? (
            <tr>
              <td className={styles.td} colSpan={columns.length + (actions ? 1 : 0)}>Loading…</td>
            </tr>
          ) : visible.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map((column) => (
                <td key={column.id} className={styles.td}>{column.render(row)}</td>
              ))}
              {actions ? <td className={`${styles.td} ${styles.actions}`}>{actions(row)}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
      {!loading && sorted.length > pageSize ? (
        <div className={styles.footer}>
          <span>
            {safePage * pageSize + 1}–{Math.min(sorted.length, (safePage + 1) * pageSize)} of {sorted.length}
          </span>
          <div className={styles.pager}>
            <button type="button" className="rounded border px-2 py-1" disabled={safePage === 0} onClick={() => setPage((p) => Math.max(0, p - 1))}>
              Previous
            </button>
            <button type="button" className="rounded border px-2 py-1" disabled={safePage >= pageCount - 1} onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}>
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
