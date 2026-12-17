import { useEffect, useState } from 'react';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { Button } from '../../../ui/Button/Button';
import {
  listForModeration,
  moderateSuggestion,
  ToolSuggestionsError,
} from '../suggestions/api';
import type { ModerationSuggestion } from '../suggestions/types';
import styles from './ToolSuggestionsModerationPage.module.css';

export default function ToolSuggestionsModerationPage() {
  const [items, setItems] = useState<ModerationSuggestion[]>([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listForModeration();
      setItems(res.items);
    } catch (err) {
      setError(err instanceof ToolSuggestionsError ? err.message : 'Could not load queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const approve = async (id: string) => {
    try {
      await moderateSuggestion(id, { moderated: true, status: 'under_review' });
      await load();
    } catch (err) {
      setError(err instanceof ToolSuggestionsError ? err.message : 'Could not approve.');
    }
  };

  const setStatus = async (id: string, status: ModerationSuggestion['status']) => {
    try {
      await moderateSuggestion(id, { status });
      await load();
    } catch (err) {
      setError(err instanceof ToolSuggestionsError ? err.message : 'Could not update.');
    }
  };

  return (
    <AdminPage title="Tool suggestions" description="Approve new ideas and set delivery status.">
      {error ? <p role="alert">{error}</p> : null}
      {loading ? <AppLoadingScreen variant="section" /> : null}
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item.id} className={styles.row}>
            <div>
              <p className={styles.title}>{item.title}</p>
              <p className={styles.body}>{item.body}</p>
              <p className={styles.meta}>
                {item.moderated ? 'Public' : 'Awaiting approval'} · {item.status} · {item.upvotes} votes
              </p>
            </div>
            <div className={styles.actions}>
              {!item.moderated ? (
                <Button type="button" size="sm" onClick={() => void approve(item.id)}>
                  Approve
                </Button>
              ) : null}
              <select
                className={styles.select}
                value={item.status}
                aria-label={`Status for ${item.title}`}
                onChange={(e) => void setStatus(item.id, e.target.value as ModerationSuggestion['status'])}
              >
                <option value="pending">Pending</option>
                <option value="under_review">Under review</option>
                <option value="in_development">In development</option>
                <option value="launched">Launched</option>
                <option value="rejected">Rejected</option>
              </select>
            </div>
          </li>
        ))}
      </ul>
    </AdminPage>
  );
}
