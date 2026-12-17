// @ts-nocheck
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { adminMe, adminGetStudyPacks, adminUpdateStudyPack, adminDeleteStudyPack, getSubjects, getGrades } from '../../../utils/api.js';

export default function AdminPacksList() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [items, setItems] = useState([]);
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [listGradeId, setListGradeId] = useState('');
  const [listSubjectId, setListSubjectId] = useState('');
  const [listSearch, setListSearch] = useState('');

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) { navigate('/admin/login'); return; }
        setLoading(true); setError('');
        const [ksGrades, packs] = await Promise.all([
          getGrades(''),
          adminGetStudyPacks(),
        ]);
        setGrades(Array.isArray(ksGrades) ? ksGrades : []);
        setItems(Array.isArray(packs) ? packs : []);
      } catch (e) {
        setError('Failed to load packs');
      } finally { setLoading(false); }
    };
    init();
  }, []);

  useEffect(() => {
    const run = async () => {
      try {
        if (!listGradeId) { setSubjects([]); setListSubjectId(''); return; }
        const ss = await getSubjects(listGradeId);
        const list = Array.isArray(ss) ? ss : [];
        setSubjects(list);
        if (listSubjectId && !list.find(s => s._id === listSubjectId)) setListSubjectId('');
      } catch { setSubjects([]); }
    };
    run();
  }, [listGradeId]);

  const filtered = useMemo(() => {
    const q = listSearch.toLowerCase();
    return (Array.isArray(items) ? items : []).filter(p => (
      (!listGradeId || p.gradeId === listGradeId) &&
      (!listSubjectId || p.subjectId === listSubjectId) &&
      (!q || `${p.title || ''} ${p.description || ''}`.toLowerCase().includes(q))
    ));
  }, [items, listGradeId, listSubjectId, listSearch]);

  const published = useMemo(() => filtered.filter(p => !!p.isPublic), [filtered]);
  const drafts = useMemo(() => filtered.filter(p => !p.isPublic), [filtered]);

  const toggleRecommended = async (id, next) => {
    try {
      await adminUpdateStudyPack(id, { isRecommended: next });
      setItems(prev => prev.map(p => (p.id || p._id) === id ? { ...p, isRecommended: next } : p));
    } catch { alert('Failed to update'); }
  };

  const togglePublic = async (id, next) => {
    try {
      await adminUpdateStudyPack(id, { isPublic: next });
      setItems(prev => prev.map(p => (p.id || p._id) === id ? { ...p, isPublic: next } : p));
    } catch { alert('Failed to update'); }
  };

  const remove = async (id) => {
    if (!window.confirm('Delete this pack?')) return;
    try {
      await adminDeleteStudyPack(id);
      setItems(prev => prev.filter(p => (p.id || p._id) !== id));
    } catch { alert('Delete failed'); }
  };

  return (
    <AdminPage title="Manage Study Packs" description="Edit, attach quizzes/materials, publish, recommend" actions={<Link to="/admin/packs" className="rounded border border-white/40 bg-white/20 px-3 py-2 text-sm">Create Pack</Link>}>
<div className="p-6 max-w-6xl mx-auto">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold">Filters</h3>
          </div>
          <div className="mt-2 grid grid-cols-1 md:grid-cols-4 gap-2">
            <select className="p-2 border" value={listGradeId} onChange={(e) => setListGradeId(e.target.value)}>
              <option value="">All Grades</option>
              {(grades || []).map(g => (<option key={g._id} value={g._id}>{g.name}</option>))}
            </select>
            <select className={`p-2 border ${!listGradeId ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`} value={listSubjectId} disabled={!listGradeId} onChange={(e) => setListSubjectId(e.target.value)}>
              <option value="">All Subjects</option>
              {(subjects || []).map(s => (<option key={s._id} value={s._id}>{s.name}</option>))}
            </select>
            <input className="p-2 border md:col-span-2" type="text" placeholder="Search title or description…" value={listSearch} onChange={(e) => setListSearch(e.target.value)} />
          </div>

          <section className="mt-8">
            <h3 className="text-xl font-semibold">Published</h3>
            {published.length === 0 ? (
              <div className="text-sm text-ink/60 mt-2">No published packs.</div>
            ) : (
              <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                {published.map(p => (
                  <li key={p.id || p._id} className="p-3 border rounded bg-white">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium">{p.title}</div>
                        <div className="text-xs text-ink/60">{p.description}</div>
                        <span className="mt-1 inline-block text-[10px] px-2 py-1 rounded bg-green-100 border">Published</span>
                        {p.isRecommended && <span className="mt-1 ml-2 inline-block text-[10px] px-2 py-1 rounded bg-secondary/30 border">Recommended</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <Link to={`/admin/packs/${p.id || p._id}`} className="px-3 py-1 rounded bg-ink/5 border">Manage</Link>
                        <button type="button" className="px-3 py-1 rounded border" onClick={() => toggleRecommended(p.id || p._id, !p.isRecommended)}>{p.isRecommended ? 'Unrecommend' : 'Recommend'}</button>
                        <button type="button" className="px-3 py-1 rounded border" onClick={() => togglePublic(p.id || p._id, false)}>Unpublish</button>
                        <button type="button" className="px-3 py-1 rounded border text-red-600" onClick={() => remove(p.id || p._id)}>Delete</button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="mt-8">
            <h3 className="text-xl font-semibold">Drafts</h3>
            {drafts.length === 0 ? (
              <div className="text-sm text-ink/60 mt-2">No drafts.</div>
            ) : (
              <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
                {drafts.map(p => (
                  <li key={p.id || p._id} className="p-3 border rounded bg-white">
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium">{p.title}</div>
                        <div className="text-xs text-ink/60">{p.description}</div>
                        <span className="mt-1 inline-block text-[10px] px-2 py-1 rounded bg-yellow-100 border">Draft</span>
                        {p.isRecommended && <span className="mt-1 ml-2 inline-block text-[10px] px-2 py-1 rounded bg-secondary/30 border">Recommended</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <Link to={`/admin/packs/${p.id || p._id}`} className="px-3 py-1 rounded bg-ink/5 border">Manage</Link>
                        <button type="button" className="px-3 py-1 rounded border" onClick={() => toggleRecommended(p.id || p._id, !p.isRecommended)}>{p.isRecommended ? 'Unrecommend' : 'Recommend'}</button>
                        <button type="button" className="px-3 py-1 rounded border" onClick={() => togglePublic(p.id || p._id, true)}>Publish</button>
                        <button type="button" className="px-3 py-1 rounded border text-red-600" onClick={() => remove(p.id || p._id)}>Delete</button>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
    </AdminPage>
  );
}

