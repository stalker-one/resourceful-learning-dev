import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { Button } from '../../../ui/Button/Button';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { cx } from '../../../ui';
import { listTopicRequests, setTopicRequestStatus, type TopicRequest } from '../api';
import styles from './TopicRequestsPage.module.css';

const KEY = ['admin', 'assistant', 'requests'] as const;

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '';
}

/** What people asked the Learning Assistant for and could not find (#1254). */
export default function TopicRequestsPage() {
  const client = useQueryClient();
  const requests = useQuery({ queryKey: KEY, queryFn: listTopicRequests });
  const toggle = useMutation({
    mutationFn: (row: TopicRequest) => setTopicRequestStatus(row.id, row.status === 'new' ? 'done' : 'new'),
    onSuccess: () => client.invalidateQueries({ queryKey: KEY }),
  });
  const rows = requests.data ?? [];
  const open = rows.filter((r) => r.status === 'new').length;

  return (
    <AdminPage
      title="Topic requests"
      description="Topics and resources people asked the Learning Assistant for and could not find. Mark one done once it is added."
    >
      {requests.isLoading ? <AppLoadingScreen variant="section" /> : null}
      {requests.isError ? <p role="alert">The requests could not be loaded.</p> : null}
      {requests.isSuccess && rows.length === 0 ? <p className={styles.empty}>No requests yet.</p> : null}
      {rows.length > 0 ? (
        <>
          <p className={styles.count}>
            {open} open of {rows.length}
          </p>
          <table className={styles.table}>
            <thead>
              <tr>
                <th>Request</th>
                <th>They typed</th>
                <th>Who</th>
                <th>Page</th>
                <th>Date</th>
                <th>
                  <span className={styles.srOnly}>Status</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={cx(row.status === 'done' && styles.done)}>
                  <td className={styles.text}>{row.text}</td>
                  <td>{row.query}</td>
                  <td>{[row.role || 'visitor', row.yearGroup].filter(Boolean).join(' · ')}</td>
                  <td>{row.page}</td>
                  <td>{when(row.createdAt)}</td>
                  <td>
                    <Button type="button" size="sm" variant={row.status === 'new' ? 'primary' : 'secondary'} onClick={() => toggle.mutate(row)}>
                      {row.status === 'new' ? 'Mark done' : 'Reopen'}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      ) : null}
    </AdminPage>
  );
}
