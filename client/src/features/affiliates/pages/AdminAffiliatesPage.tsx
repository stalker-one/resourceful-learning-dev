import { useCallback, useEffect, useMemo, useState } from 'react';
import { IoSearch } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { Badge, Card, cx } from '../../../ui';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { listAffiliates, listAllAffiliateReferrals } from '../api';
import { AdminListSkeleton } from '../components/AffiliateSkeleton';
import { joinedOn, roleLabel, statusChip } from '../format';
import type { AffiliateAdminRow, AffiliateReferralRow, AffiliateStatus } from '../types';
import styles from '../Affiliates.module.css';

const TONE_TO_BADGE = { ok: 'success', warn: 'warn', bad: 'danger', muted: 'neutral' } as const;

const FILTERS: { id: AffiliateStatus | 'all'; label: string }[] = [
  { id: 'pending', label: 'Awaiting review' },
  { id: 'approved', label: 'Approved' },
  { id: 'suspended', label: 'Suspended' },
  { id: 'rejected', label: 'Not approved' },
  { id: 'all', label: 'Everyone' },
];

function KindChip({ kind }: { kind: 'school' | 'partner' }) {
  return (
    <span className={cx(styles.kindChip, kind === 'school' ? styles.kindSchool : styles.kindPartner)}>
      {kind === 'school' ? 'School' : 'Partner'}
    </span>
  );
}

function referralTone(status: string): 'success' | 'warn' | 'neutral' {
  if (status === 'counted') return 'success';
  if (status === 'held') return 'warn';
  return 'neutral';
}

function referralLabel(status: string): string {
  if (status === 'counted') return 'Counted';
  if (status === 'held') return 'Held';
  return 'Not counted';
}

/**
 * `/admin/affiliates` — every application, and everyone they brought (#808, #810).
 *
 * Two questions an admin actually has, so two views: *which companies are in the programme* and
 * *who joined because of them*. The second spans every company, so it is its own list rather than
 * something to assemble by opening each one in turn.
 *
 * Opens on **Awaiting review**, because that is the only list with work in it; the rest answer
 * questions. The search box filters what is already on screen rather than asking the server —
 * these lists are small, and a round trip per keystroke would be slower than the filter.
 */
export default function AdminAffiliatesPage() {
  const [view, setView] = useState<'companies' | 'people'>('companies');
  const [filter, setFilter] = useState<AffiliateStatus | 'all'>('pending');
  const [rows, setRows] = useState<AffiliateAdminRow[]>([]);
  const [people, setPeople] = useState<AffiliateReferralRow[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (status: AffiliateStatus | 'all') => {
    setLoading(true);
    setError('');
    try {
      const body = await listAffiliates(status === 'all' ? undefined : status);
      setRows(body.affiliates);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load applications.');
    } finally {
      setLoading(false);
    }
  }, []);

  const loadPeople = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const body = await listAllAffiliateReferrals();
      setPeople(body.referrals);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load referred accounts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setQuery('');
    if (view === 'people') {
      void loadPeople();
      return;
    }
    void load(filter);
  }, [view, filter, load, loadPeople]);

  const visibleRows = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return rows;
    return rows.filter((row) =>
      [row.companyName, row.userEmail, row.code ?? '', row.country].some((value) =>
        value.toLowerCase().includes(term),
      ),
    );
  }, [rows, query]);

  const visiblePeople = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return people;
    return people.filter((row) =>
      [row.name, row.companyName, row.code, row.role].some((value) =>
        value.toLowerCase().includes(term),
      ),
    );
  }, [people, query]);

  const total = view === 'people' ? visiblePeople.length : visibleRows.length;

  return (
    <AdminPage
      title="Affiliates"
      description="Companies that want to send us families and schools, and everyone they brought."
      width="wide"
    >
      <div className={styles.filterGroup} role="tablist" aria-label="View">
        <button
          type="button"
          role="tab"
          aria-selected={view === 'companies'}
          className={view === 'companies' ? styles.filterActive : styles.filter}
          onClick={() => setView('companies')}
        >
          Companies
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={view === 'people'}
          className={view === 'people' ? styles.filterActive : styles.filter}
          onClick={() => setView('people')}
        >
          Everyone referred
        </button>
      </div>

      {view === 'companies' ? (
        <div className={styles.filterGroup}>
          {FILTERS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={filter === entry.id ? styles.filterActive : styles.filter}
              aria-pressed={filter === entry.id}
              onClick={() => setFilter(entry.id)}
            >
              {entry.label}
              {filter === entry.id && !loading ? (
                <span className={styles.filterCount}>{rows.length}</span>
              ) : null}
            </button>
          ))}
        </div>
      ) : null}

      {error ? (
        <p className={styles.error} role="alert">
          {error}
        </p>
      ) : null}

      <Card as="section" aria-label={view === 'people' ? 'Everyone referred' : 'Applications'}>
        <div className={styles.toolbar}>
          <label className={styles.search} aria-label="Search">
            <IoSearch aria-hidden />{' '}
            <input
              type="search"
              value={query}
              placeholder={view === 'people' ? 'Name, company or code' : 'Company, email, code or country'}
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          {!loading ? (
            <span className={styles.cellMuted}>
              {total} {total === 1 ? 'row' : 'rows'}
            </span>
          ) : null}
        </div>

        {loading ? (
          <AdminListSkeleton />
        ) : view === 'people' ? (
          visiblePeople.length === 0 ? (
            <p className={styles.empty}>
              {query ? 'Nothing matches that search.' : 'Nobody has joined through an affiliate link yet.'}
            </p>
          ) : (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Name</th>
                    <th scope="col">Role</th>
                    <th scope="col">Company</th>
                    <th scope="col">Code</th>
                    <th scope="col">Joined</th>
                    <th scope="col">Verified</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visiblePeople.map((row) => (
                    <tr key={row.id}>
                      <td>{row.name || 'A new member'}</td>
                      <td>{roleLabel(row.role)}</td>
                      <td>
                        <Link className={styles.rowLink} to={`/admin/affiliates/${row.affiliateId}`}>
                          {row.companyName || 'Unknown'}
                        </Link>
                      </td>
                      <td>{row.code}</td>
                      <td>{joinedOn(row.joinedAt)}</td>
                      <td className={row.verified ? undefined : styles.cellMuted}>
                        {row.verified ? 'Yes' : 'Not yet'}
                      </td>
                      <td>
                        <Badge tone={referralTone(row.status)}>{referralLabel(row.status)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : visibleRows.length === 0 ? (
          <p className={styles.empty}>
            {query ? 'Nothing matches that search.' : 'Nothing in this list.'}
          </p>
        ) : (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th scope="col">Company</th>
                  <th scope="col">Applied by</th>
                  <th scope="col">Code</th>
                  <th scope="col">Applied</th>
                  <th scope="col">Status</th>
                  <th scope="col" className={styles.numeric}>
                    Joined
                  </th>
                  <th scope="col" className={styles.numeric}>
                    Held
                  </th>
                </tr>
              </thead>
              <tbody>
                {visibleRows.map((row) => {
                  const chip = statusChip(row.status);
                  return (
                    <tr key={row.id}>
                      <td>
                        <div className={styles.companyCell}>
                          <Link className={styles.rowLink} to={`/admin/affiliates/${row.id}`}>
                            {row.companyName}
                          </Link>
                          <span>
                            <KindChip kind={row.kind} />
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className={styles.companyCell}>
                          <span>{row.userEmail}</span>
                          <span className={styles.cellMuted}>
                            {roleLabel(row.userRole)}
                            {row.country ? ` · ${row.country}` : ''}
                          </span>
                        </div>
                      </td>
                      <td className={row.code ? undefined : styles.cellMuted}>
                        {row.code ?? 'Not issued'}
                      </td>
                      <td>{joinedOn(row.appliedAt)}</td>
                      <td>
                        <Badge tone={TONE_TO_BADGE[chip.tone]}>{chip.label}</Badge>
                      </td>
                      <td className={cx(styles.numeric, row.totals.joined === 0 && styles.zero)}>
                        {row.totals.joined}
                      </td>
                      <td className={cx(styles.numeric, row.totals.held === 0 && styles.zero)}>
                        {row.totals.held}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AdminPage>
  );
}
