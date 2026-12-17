// @ts-nocheck
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { AdminPage } from '../../../ui/layout/AdminPage';
import {
  adminMe,
  getMistakeReports,
  updateMistakeReportStatus,
} from '../../../utils/api.js';

const STATUS_OPTIONS = [
  { value: '', label: 'All' },
  { value: 'open', label: 'Open' },
  { value: 'resolved', label: 'Resolved' },
  { value: 'dismissed', label: 'Dismissed' },
];

const TYPE_LABELS = {
  worksheet: 'Worksheet',
  quiz: 'Quiz',
  powerpoint: 'PowerPoint',
  video: 'Video',
  other: 'Other',
};

function formatDate(d) {
  if (!d) return '';
  try {
    return new Date(d).toLocaleString();
  } catch {
    return String(d);
  }
}

export default function AdminMistakeReports() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [updatingId, setUpdatingId] = useState('');
  const [loadError, setLoadError] = useState('');

  const load = async (status = statusFilter) => {
    try {
      setLoading(true);
      setLoadError('');
      const data = await getMistakeReports(status ? { status } : {});
      setRows(data);
    } catch (err) {
      setRows([]);
      setLoadError(err?.message || 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) {
          navigate('/admin/login');
          return;
        }
        await load(statusFilter);
      } catch {
        navigate('/admin/login');
      }
    };
    init();
  }, [statusFilter]);

  const handleStatus = async (id, status) => {
    setUpdatingId(id);
    try {
      await updateMistakeReportStatus(id, status);
      setRows((prev) => prev.map((r) => (r.id === id ? { ...r, status } : r)));
    } catch (err) {
      alert(err?.message || 'Failed to update status');
    } finally {
      setUpdatingId('');
    }
  };

  const openCount = rows.filter((r) => r.status === 'open').length;

  return (
    <AdminPage title="Mistake Reports" description="User-submitted issues on worksheets, quizzes, and slides">
<div className="p-6 max-w-6xl mx-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <div className="flex items-center gap-2">
              <label htmlFor="status-filter" className="text-sm text-ink/60">Status</label>
              <select
                id="status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="p-2 border rounded-lg text-sm bg-white"
              >
                {STATUS_OPTIONS.map((o) => (
                  <option key={o.value || 'all'} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              {statusFilter === 'open' && openCount > 0 && (
                <span className="text-sm font-medium text-primary">{openCount} open report{openCount !== 1 ? 's' : ''}</span>
              )}
              <button
                type="button"
                onClick={() => load(statusFilter)}
                className="text-sm px-3 py-1.5 rounded-lg border border-ink/20 hover:bg-ink/5"
              >
                Refresh
              </button>
            </div>
          </div>

          {loading && <AppLoadingScreen variant="section" />}
          {loadError && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
              {loadError}
            </div>
          )}

          {!loading && !loadError && rows.length === 0 && (
            <div className="p-8 bg-white rounded-xl border border-ink/10 text-center text-sm text-ink/60">
              No reports found for this filter.
            </div>
          )}

          {!loading && rows.length > 0 && (
            <ul className="space-y-4">
              {rows.map((r) => (
                <li key={r.id} className="p-4 bg-white rounded-xl border border-ink/10 shadow-sm">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full bg-ink/10 text-ink/70">
                          {TYPE_LABELS[r.contentType] || r.contentType}
                        </span>
                        <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full ${
                          r.status === 'open' ? 'bg-amber-100 text-amber-800' :
                          r.status === 'resolved' ? 'bg-green-100 text-green-800' :
                          'bg-ink/10 text-ink/50'
                        }`}>
                          {r.status}
                        </span>
                      </div>
                      <h3 className="font-semibold text-ink">{r.contentTitle}</h3>
                      {r.topicName && (
                        <p className="text-xs text-ink/60 mt-0.5">Topic: {r.topicName}</p>
                      )}
                      {r.subject && (
                        <p className="text-xs text-ink/50">{r.subject}</p>
                      )}
                    </div>
                    <div className="text-xs text-ink/50 shrink-0">{formatDate(r.createdAt)}</div>
                  </div>

                  <p className="mt-3 text-sm text-ink/80 bg-milk rounded-lg p-3 border border-ink/5">
                    {r.description}
                  </p>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink/60">
                    <span>From: {r.userName || r.userEmail || 'Unknown user'}</span>
                    {r.userEmail && r.userName && <span>{r.userEmail}</span>}
                    {r.pagePath && <span className="truncate max-w-xs">Page: {r.pagePath}</span>}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {r.contentUrl && (
                      <a
                        href={r.contentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs px-3 py-1.5 rounded-lg border border-ink/20 hover:bg-ink/5"
                      >
                        Open content
                      </a>
                    )}
                    {r.quizId && (
                      <a
                        href={`/quiz/${r.quizId}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs px-3 py-1.5 rounded-lg border border-ink/20 hover:bg-ink/5"
                      >
                        View quiz
                      </a>
                    )}
                    {r.status !== 'resolved' && (
                      <button
                        type="button"
                        disabled={updatingId === r.id}
                        onClick={() => handleStatus(r.id, 'resolved')}
                        className="text-xs px-3 py-1.5 rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-60"
                      >
                        Mark resolved
                      </button>
                    )}
                    {r.status !== 'dismissed' && (
                      <button
                        type="button"
                        disabled={updatingId === r.id}
                        onClick={() => handleStatus(r.id, 'dismissed')}
                        className="text-xs px-3 py-1.5 rounded-lg border border-ink/20 hover:bg-ink/5 disabled:opacity-60"
                      >
                        Dismiss
                      </button>
                    )}
                    {r.status !== 'open' && (
                      <button
                        type="button"
                        disabled={updatingId === r.id}
                        onClick={() => handleStatus(r.id, 'open')}
                        className="text-xs px-3 py-1.5 rounded-lg border border-ink/20 hover:bg-ink/5 disabled:opacity-60"
                      >
                        Reopen
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
    </AdminPage>
  );
}
