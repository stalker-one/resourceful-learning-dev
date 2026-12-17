// @ts-nocheck
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { adminMe, deleteQuiz, getAdminKeyStages, getQuizzes } from '../../../utils/api.js';

export default function AdminSkillQuestBrowse() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [keyStages, setKeyStages] = useState([]);
  const [quizzes, setQuizzes] = useState([]);
  const [search, setSearch] = useState('');
  const [activeKeyStageId, setActiveKeyStageId] = useState('all');

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) {
          navigate('/admin/login');
          return;
        }
        setLoading(true);
        setError('');
        const [ks, qs] = await Promise.all([getAdminKeyStages(), getQuizzes()]);
        setKeyStages(Array.isArray(ks) ? ks : []);
        setQuizzes(Array.isArray(qs) ? qs : []);
      } catch {
        setError('Failed to load skill quests');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [navigate]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (quizzes || []).filter((quiz) => {
      const matchesSearch = !q || [
        quiz.title,
        quiz.subject,
        quiz.subjectName,
        quiz.unit,
        quiz.gradeName,
        quiz.keyStageName,
      ].some((v) => String(v || '').toLowerCase().includes(q));
      const matchesKeyStage = activeKeyStageId === 'all'
        || (activeKeyStageId === 'unassigned' && !quiz.keyStageId)
        || quiz.keyStageId === activeKeyStageId;
      return matchesSearch && matchesKeyStage;
    });
  }, [quizzes, search, activeKeyStageId]);

  const grouped = useMemo(() => {
    const map = new Map();
    const addGroup = (id, name) => {
      if (!map.has(id)) map.set(id, { id, name, items: [] });
    };

    keyStages.forEach((ks) => addGroup(ks._id, ks.name));
    addGroup('unassigned', 'Unassigned');

    filtered.forEach((quiz) => {
      const groupId = quiz.keyStageId || 'unassigned';
      const groupName = quiz.keyStageName || 'Unassigned';
      if (!map.has(groupId)) addGroup(groupId, groupName);
      map.get(groupId).items.push(quiz);
    });

    const ordered = [];
    keyStages.forEach((ks) => {
      const group = map.get(ks._id);
      if (group?.items.length) ordered.push(group);
    });
    const unassigned = map.get('unassigned');
    if (unassigned?.items.length) ordered.push(unassigned);
    return ordered;
  }, [filtered, keyStages]);

  const removeQuiz = async (qid) => {
    if (!window.confirm('Delete this quiz permanently?')) return;
    try {
      await deleteQuiz(qid);
      setQuizzes((prev) => prev.filter((q) => q.id !== qid));
    } catch {
      alert('Failed to delete quiz');
    }
  };

  const totalCount = filtered.length;

  return (
    <AdminPage title="Skill Quest by Key Stage" description="Browse, edit, and delete existing quizzes" actions={<Link to="/admin/skill-quest" className="rounded border border-white/40 bg-white/20 px-3 py-2 text-sm">Create Quiz</Link>}>

<div className="p-4 sm:p-6 max-w-6xl mx-auto">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-5">
            <h3 className="text-lg font-semibold">
              {totalCount} quiz{totalCount === 1 ? '' : 'zes'}
            </h3>
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by title, subject, unit…"
              className="w-full sm:w-72 px-3 py-2 rounded border bg-white text-sm"
            />
          </div>

          <div className="flex flex-wrap gap-2 mb-6">
            <button
              type="button"
              onClick={() => setActiveKeyStageId('all')}
              className={`px-3 py-1.5 rounded-full text-sm border transition ${
                activeKeyStageId === 'all'
                  ? 'bg-primary text-white border-primary'
                  : 'bg-white text-ink/80 border-ink/20 hover:border-ink/40'
              }`}
            >
              All
            </button>
            {keyStages.map((ks) => (
              <button
                key={ks._id}
                type="button"
                onClick={() => setActiveKeyStageId(ks._id)}
                className={`px-3 py-1.5 rounded-full text-sm border transition ${
                  activeKeyStageId === ks._id
                    ? 'bg-primary text-white border-primary'
                    : 'bg-white text-ink/80 border-ink/20 hover:border-ink/40'
                }`}
              >
                {ks.name}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setActiveKeyStageId('unassigned')}
              className={`px-3 py-1.5 rounded-full text-sm border transition ${
                activeKeyStageId === 'unassigned'
                  ? 'bg-primary text-white border-primary'
                  : 'bg-white text-ink/80 border-ink/20 hover:border-ink/40'
              }`}
            >
              Unassigned
            </button>
          </div>

          {loading && <AppLoadingScreen variant="section" />}
          {error && <p className="text-red-600">{error}</p>}

          {!loading && !error && grouped.length === 0 && (
            <div className="p-6 bg-white rounded shadow-sm text-center text-ink/60">
              No quizzes found.
            </div>
          )}

          {!loading && !error && grouped.map((group) => (
            <section key={group.id} className="mb-8">
              <h4 className="text-base font-semibold mb-3 flex items-center gap-2">
                <span>{group.name}</span>
                <span className="text-xs font-normal text-ink/50">({group.items.length})</span>
              </h4>
              <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {group.items.map((q) => (
                  <li key={q.id} className="p-3 border rounded bg-white">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-medium truncate">{q.title}</div>
                        <div className="text-xs text-ink/60 mt-0.5">
                          {q.subjectName || q.subject}
                          {q.gradeName ? ` · ${q.gradeName}` : ''}
                          {q.unit ? ` · ${q.unit}` : ''}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          to={`/admin/skill-quest?edit=${q.id}`}
                          className="px-2 py-1 rounded border text-xs hover:bg-milk"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          className="px-2 py-1 rounded border border-red-500 text-red-600 text-xs"
                          onClick={() => removeQuiz(q.id)}
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
    </AdminPage>
  );
}
