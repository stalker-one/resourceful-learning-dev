// @ts-nocheck
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { AdminPage } from '../../../ui/layout/AdminPage';
import {
  adminMe,
  getApiKeys,
  createApiKey,
  revokeApiKey,
  deleteApiKey,
  getGrades,
  getSubjects,
  getTopics,
} from '../../../utils/api.js';

const DEFAULT_SCOPE = 'study-materials:read';

function formatDate(d) {
  if (!d) return '—';
  try {
    return new Date(d).toLocaleString();
  } catch {
    return String(d);
  }
}

/** `children`: more on this page from elsewhere — the game integration panel (#993), placed by App. */
export default function AdminApiKeys({ children }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [keys, setKeys] = useState([]);
  const [availableScopes, setAvailableScopes] = useState([DEFAULT_SCOPE]);
  const [form, setForm] = useState({ name: '', scopes: [DEFAULT_SCOPE], expiresAt: '' });
  const [creating, setCreating] = useState(false);
  const [newlyCreated, setNewlyCreated] = useState(null);
  const [error, setError] = useState('');
  const [copyState, setCopyState] = useState('idle');

  const [grades, setGrades] = useState([]);
  const [subjectsByGrade, setSubjectsByGrade] = useState({});
  const [topicsBySubject, setTopicsBySubject] = useState({});
  const [previewGradeId, setPreviewGradeId] = useState('');
  const [previewSubjectId, setPreviewSubjectId] = useState('');
  const [previewTopicId, setPreviewTopicId] = useState('');

  const apiBase = useMemo(() => {
    try {
      const fromEnv = import.meta.env?.VITE_APP_API_URL;
      if (fromEnv) return String(fromEnv).replace(/\/$/, '');
    } catch {
      // ignored
    }
    return `${window.location.origin}/api`;
  }, []);

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) {
          navigate('/admin/login');
          return;
        }
        await Promise.all([load(), loadGrades()]);
      } catch {
        navigate('/admin/login');
      }
    };
    init();
  }, []);

  const loadGrades = async () => {
    try {
      const gs = await getGrades();
      const list = Array.isArray(gs) ? gs : (gs?.grades || []);
      setGrades(list);
      if (list.length && !previewGradeId) setPreviewGradeId(list[0]._id);
    } catch {
      // non-fatal
    }
  };

  useEffect(() => {
    if (!previewGradeId) return;
    if (subjectsByGrade[previewGradeId]) {
      // already cached
      const cached = subjectsByGrade[previewGradeId];
      if (cached.length && !cached.find((s) => s._id === previewSubjectId)) {
        setPreviewSubjectId(cached[0]._id);
      }
      return;
    }
    (async () => {
      try {
        const subs = await getSubjects(previewGradeId);
        const list = Array.isArray(subs) ? subs : (subs?.subjects || []);
        setSubjectsByGrade((prev) => ({ ...prev, [previewGradeId]: list }));
        if (list.length) setPreviewSubjectId(list[0]._id);
        else setPreviewSubjectId('');
      } catch {
        setSubjectsByGrade((prev) => ({ ...prev, [previewGradeId]: [] }));
      }
    })();
  }, [previewGradeId]);

  useEffect(() => {
    if (!previewSubjectId) {
      setPreviewTopicId('');
      return;
    }
    if (topicsBySubject[previewSubjectId]) {
      const cached = topicsBySubject[previewSubjectId];
      if (cached.length && !cached.find((t) => t._id === previewTopicId)) {
        setPreviewTopicId(cached[0]._id);
      }
      return;
    }
    (async () => {
      try {
        const ts = await getTopics();
        const all = Array.isArray(ts) ? ts : (ts?.topics || []);
        const filtered = all.filter((t) => String(t.subjectId) === String(previewSubjectId));
        setTopicsBySubject((prev) => ({ ...prev, [previewSubjectId]: filtered }));
        if (filtered.length) setPreviewTopicId(filtered[0]._id);
        else setPreviewTopicId('');
      } catch {
        setTopicsBySubject((prev) => ({ ...prev, [previewSubjectId]: [] }));
      }
    })();
  }, [previewSubjectId]);

  const selectedGrade = grades.find((g) => g._id === previewGradeId) || null;
  const selectedSubject = (subjectsByGrade[previewGradeId] || []).find((s) => s._id === previewSubjectId) || null;
  const selectedTopic = (topicsBySubject[previewSubjectId] || []).find((t) => t._id === previewTopicId) || null;

  const exampleUrl = useMemo(() => {
    const year = selectedGrade?.key || '<year-key>';
    const subject = selectedSubject?.key || '<subject-key>';
    const topic = selectedTopic?.key || '<topic-key>';
    return `${apiBase}/v1/study-materials?year=${encodeURIComponent(year)}&subject=${encodeURIComponent(subject)}&topic=${encodeURIComponent(topic)}`;
  }, [apiBase, selectedGrade, selectedSubject, selectedTopic]);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const data = await getApiKeys();
      setKeys(Array.isArray(data?.keys) ? data.keys : []);
      if (Array.isArray(data?.availableScopes) && data.availableScopes.length) {
        setAvailableScopes(data.availableScopes);
      }
    } catch (err) {
      setError(err.message || 'Failed to load API keys');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    if (!form.name.trim()) {
      setError('Please give the key a name (e.g. "Partner X – production").');
      return;
    }
    setCreating(true);
    try {
      const payload = {
        name: form.name.trim(),
        scopes: form.scopes,
      };
      if (form.expiresAt) payload.expiresAt = form.expiresAt;
      const result = await createApiKey(payload);
      setNewlyCreated(result);
      setForm({ name: '', scopes: [DEFAULT_SCOPE], expiresAt: '' });
      await load();
    } catch (err) {
      setError(err.message || 'Failed to create API key');
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id) => {
    if (!confirm('Revoke this API key? Any client using it will immediately stop working.')) return;
    try {
      await revokeApiKey(id);
      await load();
    } catch (err) {
      setError(err.message || 'Failed to revoke key');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('Permanently delete this API key record? (Prefer revoke unless you really want to remove the audit trail.)')) return;
    try {
      await deleteApiKey(id);
      await load();
    } catch (err) {
      setError(err.message || 'Failed to delete key');
    }
  };

  const toggleScope = (scope) => {
    setForm((prev) => {
      const has = prev.scopes.includes(scope);
      return {
        ...prev,
        scopes: has ? prev.scopes.filter((s) => s !== scope) : [...prev.scopes, scope],
      };
    });
  };

  const copyToClipboard = async (text) => {
    const value = String(text || '');
    if (!value) return;
    let ok = false;
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(value);
        ok = true;
      }
    } catch {
      // fall through to the textarea fallback
    }
    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = value;
        ta.setAttribute('readonly', '');
        ta.className = 'fixed -top-[1000px] h-px w-px opacity-0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ok = document.execCommand && document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }
    setCopyState(ok ? 'copied' : 'failed');
    setTimeout(() => setCopyState('idle'), 2000);
  };

  return (
    <AdminPage title="API Keys" description="Generate keys for third-party apps to fetch study materials">
<div className="max-w-5xl mx-auto space-y-8">
          <header>
            <h1 className="text-2xl md:text-3xl font-bold text-ink">API Keys</h1>
            <p className="text-sm text-ink/70 mt-1">
              Generate keys for third-party apps to fetch study materials by year, subject and topic.
            </p>
          </header>

          {error && (
            <div className="rounded-md border border-red-200 bg-red-50 text-red-700 px-4 py-3 text-sm">
              {error}
            </div>
          )}

          {newlyCreated && (
            <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="font-semibold text-emerald-900">
                    New key for &quot;{newlyCreated.name}&quot; created
                  </div>
                  <div className="text-sm text-emerald-900/80">
                    Copy it now — for security it is hashed in the database and will not be shown again.
                  </div>
                </div>
                <button
                  type="button"
                  className="text-emerald-900/70 hover:text-emerald-900 text-sm"
                  onClick={() => setNewlyCreated(null)}
                >
                  Dismiss
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={newlyCreated.key}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 bg-white border border-emerald-200 rounded px-3 py-2 text-sm font-mono"
                />
                <button
                  type="button"
                  onClick={() => copyToClipboard(newlyCreated.key)}
                  className="px-3 py-2 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-sm whitespace-nowrap"
                >
                  {copyState === 'copied' ? 'Copied!' : copyState === 'failed' ? 'Copy failed' : 'Copy'}
                </button>
              </div>
              {copyState === 'failed' && (
                <div className="text-xs text-emerald-900/70">
                  Couldn&apos;t copy automatically — click in the field, press <kbd className="px-1 bg-white border rounded">Ctrl</kbd> + <kbd className="px-1 bg-white border rounded">C</kbd>.
                </div>
              )}
            </div>
          )}

          <section className="bg-white rounded-xl border border-ink/10 shadow-sm p-6">
            <h2 className="text-lg font-semibold text-ink mb-4">Create a new key</h2>
            <form onSubmit={handleCreate} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-ink/80 mb-1">Name / label</label>
                <input
                  type="text"
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Partner name or integration"
                  className="w-full p-2 border border-ink/15 rounded text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-ink/80 mb-1">Scopes</label>
                <div className="flex flex-wrap gap-2">
                  {availableScopes.map((scope) => (
                    <label
                      key={scope}
                      className={`px-3 py-1.5 rounded border text-sm cursor-pointer ${
                        form.scopes.includes(scope)
                          ? 'bg-indigo-50 border-indigo-300 text-indigo-700'
                          : 'bg-white border-ink/15 text-ink/70'
                      }`}
                    >
                      <input
                        type="checkbox"
                        className="hidden"
                        checked={form.scopes.includes(scope)}
                        onChange={() => toggleScope(scope)}
                      />
                      {scope}
                    </label>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-ink/80 mb-1">
                  Expiry (optional)
                </label>
                <input
                  type="datetime-local"
                  value={form.expiresAt}
                  onChange={(e) => setForm({ ...form, expiresAt: e.target.value })}
                  className="p-2 border border-ink/15 rounded text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={creating}
                className="px-4 py-2 rounded bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm"
              >
                {creating ? 'Generating…' : 'Generate key'}
              </button>
            </form>
          </section>

          <section className="bg-white rounded-xl border border-ink/10 shadow-sm p-6">
            <h2 className="text-lg font-semibold text-ink mb-4">Existing keys</h2>
            {loading ? (
              <AppLoadingScreen variant="section" />
            ) : keys.length === 0 ? (
              <div className="text-sm text-ink/70">No keys yet.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-ink/60 border-b border-ink/10">
                    <tr>
                      <th className="py-2 pr-4">Name</th>
                      <th className="py-2 pr-4">Prefix</th>
                      <th className="py-2 pr-4">Scopes</th>
                      <th className="py-2 pr-4">Status</th>
                      <th className="py-2 pr-4">Last used</th>
                      <th className="py-2 pr-4">Created</th>
                      <th className="py-2 pr-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-ink/5">
                    {keys.map((k) => (
                      <tr key={k.id}>
                        <td className="py-3 pr-4 font-medium text-ink">{k.name}</td>
                        <td className="py-3 pr-4 font-mono text-xs text-ink/70">{k.prefix}…</td>
                        <td className="py-3 pr-4 text-ink/70 text-xs">
                          {(k.scopes || []).join(', ') || '—'}
                        </td>
                        <td className="py-3 pr-4">
                          {k.active ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 text-xs">
                              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" /> active
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-rose-700 text-xs">
                              <span className="w-1.5 h-1.5 rounded-full bg-rose-500" /> revoked
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-ink/70 text-xs">{formatDate(k.lastUsedAt)}</td>
                        <td className="py-3 pr-4 text-ink/70 text-xs">{formatDate(k.createdAt)}</td>
                        <td className="py-3 pr-0 text-right">
                          <div className="inline-flex items-center gap-2">
                            {k.active && (
                              <button
                                type="button"
                                onClick={() => handleRevoke(k.id)}
                                className="px-2.5 py-1 rounded bg-amber-100 hover:bg-amber-200 text-amber-800 text-xs"
                              >
                                Revoke
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDelete(k.id)}
                              className="px-2.5 py-1 rounded bg-rose-100 hover:bg-rose-200 text-rose-800 text-xs"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="bg-white rounded-xl border border-ink/10 shadow-sm p-6">
            <h2 className="text-lg font-semibold text-ink mb-3">How to use the API</h2>
            <p className="text-sm text-ink/70 mb-4">
              The API works for <strong>every</strong> year, subject and topic from the Content Manager.
              Pick a combo below to see the exact request to make. Each parameter accepts a slug key (e.g.
              <code className="bg-ink/5 px-1 rounded mx-1">year-1</code>),
              the display name (e.g. <code className="bg-ink/5 px-1 rounded mx-1">Year 1</code>),
              or the Mongo id.
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
              <div>
                <label className="block text-xs font-medium text-ink/70 mb-1">Year</label>
                <select
                  className="w-full p-2 border border-ink/15 rounded text-sm"
                  value={previewGradeId}
                  onChange={(e) => setPreviewGradeId(e.target.value)}
                >
                  <option value="">Select a year</option>
                  {grades.map((g) => (
                    <option key={g._id} value={g._id}>{g.name} ({g.key})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink/70 mb-1">Subject</label>
                <select
                  className="w-full p-2 border border-ink/15 rounded text-sm"
                  value={previewSubjectId}
                  onChange={(e) => setPreviewSubjectId(e.target.value)}
                  disabled={!previewGradeId}
                >
                  <option value="">Select a subject</option>
                  {(subjectsByGrade[previewGradeId] || []).map((s) => (
                    <option key={s._id} value={s._id}>{s.name} ({s.key})</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-ink/70 mb-1">Topic</label>
                <select
                  className="w-full p-2 border border-ink/15 rounded text-sm"
                  value={previewTopicId}
                  onChange={(e) => setPreviewTopicId(e.target.value)}
                  disabled={!previewSubjectId}
                >
                  <option value="">Select a topic</option>
                  {(topicsBySubject[previewSubjectId] || []).map((t) => (
                    <option key={t._id} value={t._id}>{t.name} ({t.key})</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={exampleUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="flex-1 p-2 border border-ink/15 rounded text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => copyToClipboard(exampleUrl)}
                  className="px-3 py-2 rounded bg-ink hover:bg-black text-white text-xs whitespace-nowrap"
                >
                  Copy URL
                </button>
              </div>

              <div>
                <div className="text-xs text-ink/60 mb-1">curl example:</div>
                <pre className="bg-ink/5 rounded p-3 text-xs overflow-x-auto whitespace-pre-wrap break-all">
{`curl '${exampleUrl}' \\
  -H 'x-api-key: <YOUR_API_KEY>'`}
                </pre>
              </div>
            </div>

            <div className="text-xs text-ink/60 mt-4">
              <div className="font-medium text-ink/80 mb-1">All endpoints:</div>
              <ul className="list-disc ml-5 space-y-1">
                <li><code>GET /api/v1/years</code> — list every year</li>
                <li><code>GET /api/v1/subjects?year=...</code> — subjects for one year</li>
                <li><code>GET /api/v1/topics?year=...&amp;subject=...</code> — topics for a subject</li>
                <li><code>GET /api/v1/study-materials?year=...&amp;subject=...&amp;topic=...</code> — slides, worksheets, videos for a topic</li>
              </ul>
            </div>
          </section>
        </div>
        {children}
    </AdminPage>
  );
}
