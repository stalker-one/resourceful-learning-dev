// @ts-nocheck
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { IoStarOutline } from 'react-icons/io5';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { AdminPage } from '../../../ui/layout/AdminPage';
  import {
    adminMe,
    getGrades, getSubjects, getUnits, getTopics,
    getResources, getQuizzes,
    adminGetStudyPacks, adminUpdateStudyPack,
    getAdminQuiz, updateQuiz, createQuiz, deleteQuiz,
    createResource, updateResource, deleteResource,
  } from '../../../utils/api.js';

export default function AdminPackManager() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Catalogs
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [units, setUnits] = useState([]);
  const [topics, setTopics] = useState([]);

  // Pack state
  const [pack, setPack] = useState(null);
  const [edit, setEdit] = useState({
    title: '', description: '', coverImageUrl: '', isPublic: true, isRecommended: false,
    gradeId: '', subjectId: '',
    unitIds: [], topicIds: [], resourceIds: [], quizIds: [],
  });

  // Helpers: normalize subject enum used by resources/quizzes
  const allowedSubjects = ['maths', 'english', 'science'];
  const normalizeSubjectKey = (subjectObj) => {
    const raw = ((subjectObj?.key) || (subjectObj?.name) || '').trim().toLowerCase();
    if (raw.includes('math')) return 'maths';
    if (raw.includes('eng')) return 'english';
    if (raw.includes('sci')) return 'science';
    return raw;
  };

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) { navigate('/admin/login'); return; }
        setLoading(true); setError('');
        const [gs, us, ts, ex] = await Promise.all([
          getGrades(), getUnits(), getTopics(), adminGetStudyPacks()
        ]);
        setGrades(Array.isArray(gs) ? gs : []);
        setUnits(Array.isArray(us) ? us : []);
        setTopics(Array.isArray(ts) ? ts : []);
        const item = (Array.isArray(ex) ? ex : []).find(p => (p.id || p._id) === id);
        if (!item) { setError('Pack not found'); return; }
        setPack(item);
        setEdit({
          title: item.title || '',
          description: item.description || '',
          coverImageUrl: item.coverImageUrl || '',
          isPublic: !!item.isPublic,
          isRecommended: !!item.isRecommended,
          gradeId: item.gradeId || '',
          subjectId: item.subjectId || '',
          unitIds: Array.isArray(item.unitIds) ? item.unitIds : [],
          topicIds: Array.isArray(item.topicIds) ? item.topicIds : [],
          resourceIds: Array.isArray(item.resourceIds) ? item.resourceIds : [],
          quizIds: Array.isArray(item.quizIds) ? item.quizIds : [],
        });
      } catch (err) {
        setError('Failed to load');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [id]);

  // Load subjects when grade changes
  useEffect(() => {
    const run = async () => {
      try {
        if (!edit.gradeId) { setSubjects([]); return; }
        const ss = await getSubjects(edit.gradeId);
        setSubjects(Array.isArray(ss) ? ss : []);
        if (edit.subjectId && !(Array.isArray(ss) ? ss : []).find(s => s._id === edit.subjectId)) {
          setEdit(prev => ({ ...prev, subjectId: '' }));
        }
      } catch {
        setSubjects([]);
      }
    };
    run();
  }, [edit.gradeId]);

  const unitsFiltered = useMemo(() => {
    return (Array.isArray(units) ? units : []).filter(u => (!edit.gradeId || u.gradeId === edit.gradeId) && (!edit.subjectId || u.subjectId === edit.subjectId));
  }, [units, edit.gradeId, edit.subjectId]);
  const topicsFiltered = useMemo(() => {
    return (Array.isArray(topics) ? topics : []).filter(t => (!edit.gradeId || t.gradeId === edit.gradeId) && (!edit.subjectId || t.subjectId === edit.subjectId) && (!edit.unitIds.length || edit.unitIds.includes(t.unitId)));
  }, [topics, edit.gradeId, edit.subjectId, edit.unitIds]);

  const toggleSet = (key, id) => {
    setEdit(prev => {
      const cur = new Set(prev[key] || []);
      if (cur.has(id)) cur.delete(id); else cur.add(id);
      return { ...prev, [key]: Array.from(cur) };
    });
  };

  // Resources & quizzes candidates
  const subjectObj = useMemo(() => (subjects || []).find(s => s._id === edit.subjectId), [subjects, edit.subjectId]);
  const subjectKey = useMemo(() => normalizeSubjectKey(subjectObj), [subjectObj]);
  const [activeUnitId, setActiveUnitId] = useState('');
  useEffect(() => {
    if (!activeUnitId && (edit.unitIds || []).length) {
      setActiveUnitId((edit.unitIds || [])[0]);
    }
  }, [activeUnitId, edit.unitIds]);
  const selectedUnitObj = useMemo(() => (units || []).find(u => u._id === activeUnitId), [units, activeUnitId]);
  const unitKey = useMemo(() => selectedUnitObj?.key || selectedUnitObj?.name || '', [selectedUnitObj]);
  const unitName = useMemo(() => selectedUnitObj?.name || unitKey, [selectedUnitObj, unitKey]);

  const [resourceItems, setResourceItems] = useState([]);
  const [resourceLoading, setResourceLoading] = useState(false);
  const [quizItems, setQuizItems] = useState([]);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizEditorLoading, setQuizEditorLoading] = useState(false);
  const [quizSaving, setQuizSaving] = useState(false);
  const [quizEditorId, setQuizEditorId] = useState('');
  const [quizEditor, setQuizEditor] = useState(null);
  const [newResourceOpen, setNewResourceOpen] = useState(false);
  const [newResourceSaving, setNewResourceSaving] = useState(false);
  const [newResource, setNewResource] = useState({ title: '', category: 'worksheet', url: '', isPublic: true, imageUrl: '', rating: 0 });
  const [resourceEditId, setResourceEditId] = useState('');
  const [resourceEdit, setResourceEdit] = useState(null);
  const [resourceSaving, setResourceSaving] = useState(false);

  useEffect(() => {
    const run = async () => {
      try {
        setResourceLoading(true);
        if (!subjectKey) { setResourceItems([]); return; }
        const params = unitKey ? { subject: subjectKey, unit: unitKey } : { subject: subjectKey };
        const rows = await getResources(params);
        setResourceItems(Array.isArray(rows) ? rows : []);
      } catch {
        setResourceItems([]);
      } finally {
        setResourceLoading(false);
      }
    };
    run();
  }, [subjectKey, unitKey]);

  useEffect(() => {
    const run = async () => {
      try {
        setQuizLoading(true);
        const rows = await getQuizzes();
        const list = Array.isArray(rows) ? rows : [];
        setQuizItems(list);
      } catch {
        setQuizItems([]);
      } finally {
        setQuizLoading(false);
      }
    };
    run();
  }, []);

  const openQuizEditor = async (qid) => {
    try {
      setQuizEditorLoading(true);
      setQuizEditorId(qid);
      const detail = await getAdminQuiz(qid);
      setQuizEditor({
        title: detail?.title || '',
        subject: detail?.subject || subjectKey || '',
        unit: detail?.unit || unitKey || '',
        topicId: detail?.topicId || '',
        passThresholdPct: detail?.passThresholdPct ?? 80,
        questions: Array.isArray(detail?.questions) ? detail.questions : [{ text: '', choices: ['', '', '', ''], correctIndex: 0 }],
      });
    } catch (err) {
      alert('Failed to load quiz');
      setQuizEditorId('');
      setQuizEditor(null);
    } finally {
      setQuizEditorLoading(false);
    }
  };

  const cancelQuizEditor = () => {
    setQuizEditorId('');
    setQuizEditor(null);
  };

  const saveQuizEditor = async () => {
    try {
      if (!quizEditor || !subjectKey || !unitKey) { alert('Select a unit (Set Active) and ensure subject is set.'); return; }
      setQuizSaving(true);
      const payload = {
        title: quizEditor.title,
        subject: quizEditor.subject || subjectKey,
        unit: quizEditor.unit || unitName,
        passThresholdPct: quizEditor.passThresholdPct,
        questions: quizEditor.questions,
      };
      if (quizEditorId === 'NEW') {
        const created = await createQuiz(payload);
        const newId = created?.id || created?._id;
        if (newId) {
          setQuizItems(prev => [{ id: newId, title: payload.title, subject: payload.subject, unit: payload.unit }, ...(prev || [])]);
          attachQuiz(newId);
          alert('Quiz created');
        }
      } else {
        await updateQuiz(quizEditorId, payload);
        setQuizItems(prev => (prev || []).map(q => q.id === quizEditorId ? { ...q, title: payload.title, subject: payload.subject, unit: payload.unit } : q));
        alert('Quiz updated');
      }
      cancelQuizEditor();
    } catch (err) {
      alert('Failed to save quiz');
    } finally {
      setQuizSaving(false);
    }
  };

  const isAttachedResource = (rid) => (edit.resourceIds || []).includes(rid);
  const isAttachedQuiz = (qid) => (edit.quizIds || []).includes(qid);

  const attachResource = (rid) => setEdit(prev => ({ ...prev, resourceIds: Array.from(new Set([...(prev.resourceIds || []), rid])) }));
  const detachResource = (rid) => setEdit(prev => ({ ...prev, resourceIds: (prev.resourceIds || []).filter(id => id !== rid) }));
  const attachQuiz = (qid) => setEdit(prev => ({ ...prev, quizIds: Array.from(new Set([...(prev.quizIds || []), qid])) }));
  const detachQuiz = (qid) => setEdit(prev => ({ ...prev, quizIds: (prev.quizIds || []).filter(id => id !== qid) }));

  const newQuiz = () => {
    if (!activeUnitId || !unitKey || !subjectKey) { alert('Set an Active Unit to add a quiz.'); return; }
    setQuizEditorId('NEW');
    setQuizEditor({ title: '', subject: subjectKey, unit: unitName, passThresholdPct: 80, questions: [{ text: '', choices: ['', '', '', ''], correctIndex: 0 }] });
  };

  const removeQuiz = async (qid) => {
    if (!window.confirm('Delete this quiz permanently?')) return;
    try {
      await deleteQuiz(qid);
      setQuizItems(prev => (prev || []).filter(q => q.id !== qid));
      detachQuiz(qid);
      alert('Quiz deleted');
    } catch (err) {
      alert('Failed to delete quiz');
    }
  };

  const openResourceEditor = (r) => {
    setResourceEditId(r._id);
    const subtype = (r.tags || []).find(t => t.startsWith('subtype:'))?.replace('subtype:', '') || 'worksheet';
    setResourceEdit({ title: r.title, type: r.type || 'other', category: subtype, url: r.url || '', isPublic: !!r.isPublic, imageUrl: r.imageUrl || '', rating: typeof r.rating === 'number' ? r.rating : 0, tags: r.tags || [] });
  };

  const cancelResourceEditor = () => { setResourceEditId(''); setResourceEdit(null); };

  const saveResourceEditor = async () => {
    try {
      if (!resourceEditId || !resourceEdit) return;
      setResourceSaving(true);
      const tags = Array.isArray(resourceEdit.tags) ? resourceEdit.tags.filter(t => !String(t).startsWith('subtype:')) : [];
      const payload = { title: resourceEdit.title, type: resourceEdit.type, url: resourceEdit.url, isPublic: !!resourceEdit.isPublic, imageUrl: resourceEdit.imageUrl || '', rating: typeof resourceEdit.rating === 'number' ? resourceEdit.rating : 0, tags: [...tags, `subtype:${resourceEdit.category || 'worksheet'}`] };
      const doc = await updateResource(resourceEditId, payload);
      setResourceItems(prev => (prev || []).map(r => r._id === resourceEditId ? { ...r, ...doc } : r));
      alert('Resource updated');
      cancelResourceEditor();
    } catch (err) {
      alert('Failed to update resource');
    } finally {
      setResourceSaving(false);
    }
  };

  const removeResource = async (rid) => {
    if (!window.confirm('Delete this resource permanently?')) return;
    try {
      await deleteResource(rid);
      setResourceItems(prev => (prev || []).filter(r => r._id !== rid));
      detachResource(rid);
      alert('Resource deleted');
    } catch (err) {
      alert('Failed to delete resource');
    }
  };

  const createNewResource = async () => {
    try {
      if (!activeUnitId || !unitKey || !subjectKey) { alert('Set an Active Unit to add a resource.'); return; }
      setNewResourceSaving(true);
      const cat = newResource.category;
      const coreType = cat === 'video' ? 'video' : (cat === 'past_paper' ? 'past_paper' : (cat === 'worksheet' ? 'worksheet' : 'other'));
      const payload = {
        title: newResource.title,
        type: coreType,
        url: newResource.url,
        isPublic: !!newResource.isPublic,
        subject: subjectKey,
        unit: unitKey,
        imageUrl: newResource.imageUrl || '',
        rating: typeof newResource.rating === 'number' ? newResource.rating : 0,
        tags: [`unit:${activeUnitId}`, `subtype:${cat}`],
      };
      const doc = await createResource(payload);
      setResourceItems(prev => [doc, ...(prev || [])]);
      attachResource(doc._id);
      setNewResource({ title: '', category: 'worksheet', url: '', isPublic: false, imageUrl: '', rating: 0 });
      setNewResourceOpen(false);
      alert('Resource created and attached');
    } catch (err) {
      alert('Failed to create resource');
    } finally {
      setNewResourceSaving(false);
    }
  };

  const saveAll = async () => {
    try {
      setSaving(true);
      await adminUpdateStudyPack(id, {
        title: edit.title,
        description: edit.description,
        coverImageUrl: edit.coverImageUrl,
        isPublic: !!edit.isPublic,
        isRecommended: !!edit.isRecommended,
        gradeId: edit.gradeId,
        subjectId: edit.subjectId,
        unitIds: edit.unitIds,
        topicIds: edit.topicIds,
        resourceIds: edit.resourceIds,
        quizIds: edit.quizIds,
      });
      alert('Pack updated');
    } catch (err) {
      alert('Save failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminPage title="Manage Study Pack" description="Edit pack contents, quizzes, and materials" actions={<Link to="/admin/packs" className="rounded border border-white/40 bg-white/20 px-3 py-2 text-sm">Back to Packs</Link>}>
<div className="p-6 max-w-6xl mx-auto">
          {loading && <AppLoadingScreen variant="section" />}
          {error && <div className="text-red-600">{error}</div>}
          {!loading && pack && (
            <div className="space-y-8">
              {/* Metadata */}
              <section className="p-4 bg-white rounded shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-semibold">Pack Info</h3>
                  <span className="text-xs text-ink/60">ID: {id}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <input className="p-2 border" type="text" placeholder="Title" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
                  <input className="p-2 border" type="text" placeholder="Cover Image URL" value={edit.coverImageUrl} onChange={(e) => setEdit({ ...edit, coverImageUrl: e.target.value })} />
                  <textarea className="p-2 border md:col-span-2" placeholder="Description" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
                  <div className="grid grid-cols-2 gap-2 md:col-span-2">
                    <select className="p-2 border" value={edit.gradeId} onChange={(e) => setEdit({ ...edit, gradeId: e.target.value, subjectId: '', unitIds: [], topicIds: [] })}>
                      <option value="">Grade</option>
                      {(grades || []).map(g => (<option key={g._id} value={g._id}>{g.name}</option>))}
                    </select>
                    <select className={`p-2 border ${!edit.gradeId ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`} value={edit.subjectId} disabled={!edit.gradeId} onChange={(e) => setEdit({ ...edit, subjectId: e.target.value, unitIds: [], topicIds: [] })}>
                      <option value="">Subject</option>
                      {(subjects || []).map(s => (<option key={s._id} value={s._id}>{s.name}</option>))}
                    </select>
                  </div>
                  <div className="flex items-center gap-4 md:col-span-2">
                    <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.isPublic} onChange={(e) => setEdit({ ...edit, isPublic: e.target.checked })} /> Public</label>
                    <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.isRecommended} onChange={(e) => setEdit({ ...edit, isRecommended: e.target.checked })} /> Recommended</label>
                  </div>
                </div>
              </section>

              {/* Scope */}
              <section className="p-4 bg-white rounded shadow-sm">
                <h3 className="font-semibold mb-3">Scope — Units & Topics</h3>
                {!edit.gradeId || !edit.subjectId ? (
                  <p className="text-sm text-ink/60">Select grade and subject to edit scope.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {unitsFiltered.map(u => (
                      <div key={u._id} className={`p-3 border rounded ${activeUnitId === u._id ? 'bg-mint/10' : 'bg-white'}`}>
                        <div className="flex items-center justify-between">
                          <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={(edit.unitIds || []).includes(u._id)} onChange={() => toggleSet('unitIds', u._id)} /> {u.name}</label>
                          <button type="button" className="px-2 py-1 rounded border text-xs" onClick={() => setActiveUnitId(u._id)}>{activeUnitId === u._id ? 'Active' : 'Set Active'}</button>
                        </div>
                        <div className="mt-2 grid grid-cols-2 gap-2 max-h-40 overflow-auto">
                          {(topics || []).filter(t => t.unitId === u._id).map(t => (
                            <label key={t._id} className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={(edit.topicIds || []).includes(t._id)} onChange={() => toggleSet('topicIds', t._id)} /> {t.name}</label>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* Attachments */}
              <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Materials */}
                <div className="p-4 border rounded bg-white shadow-sm">
                  <h4 className="font-semibold mb-2">Materials — Active Unit</h4>
                  <div className="text-xs text-ink/60 mb-2">Active: {selectedUnitObj ? selectedUnitObj.name : 'None'}</div>
                  <div className="mb-2">
                    <button type="button" className="px-2 py-1 rounded border" onClick={() => setNewResourceOpen(v => !v)}>{newResourceOpen ? 'Close' : 'Add Resource'}</button>
                  </div>
                  {newResourceOpen && (
                    <div className="p-3 border rounded bg-milk mb-3 space-y-2">
                      <input className="p-2 border w-full" type="text" placeholder="Title" value={newResource.title} onChange={(e) => setNewResource({ ...newResource, title: e.target.value })} />
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                        <select className="p-2 border" value={newResource.category} onChange={(e) => setNewResource({ ...newResource, category: e.target.value })}>
                          <option value="powerpoint">Powerpoints</option>
                          <option value="video">Videos</option>
                          <option value="past_paper">Past papers</option>
                          <option value="qna">QnA</option>
                          <option value="flashcards">Flashcards</option>
                          <option value="mindmap">Mindmaps</option>
                          <option value="link">Links</option>
                          <option value="worksheet">Worksheets</option>
                          <option value="other">Other</option>
                        </select>
                        <input className="p-2 border" type="text" placeholder="URL" value={newResource.url} onChange={(e) => setNewResource({ ...newResource, url: e.target.value })} />
                        <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={newResource.isPublic} onChange={(e) => setNewResource({ ...newResource, isPublic: e.target.checked })} /> Public</label>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                        <input className="p-2 border" type="text" placeholder="Image URL (optional)" value={newResource.imageUrl} onChange={(e) => setNewResource({ ...newResource, imageUrl: e.target.value })} />
                        <input className="p-2 border" type="number" min="0" max="5" step="0.5" placeholder="Rating (0–5)" value={newResource.rating} onChange={(e) => setNewResource({ ...newResource, rating: Number(e.target.value) })} />
                      </div>
                      <div className="flex items-center justify-end gap-2">
                        <button type="button" className="px-3 py-1 rounded border" onClick={() => setNewResourceOpen(false)}>Cancel</button>
                        <button type="button" className={`px-3 py-1 rounded ${newResourceSaving ? 'bg-gray-300 text-gray-600' : 'bg-primary text-white'}`} disabled={newResourceSaving} onClick={createNewResource}>{newResourceSaving ? 'Saving…' : 'Create & Attach'}</button>
                      </div>
                    </div>
                  )}
                  {resourceLoading ? (
                    <div className="text-sm text-ink/60">Loading…</div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
                      {(Array.isArray(resourceItems) ? resourceItems : []).map(r => {
                        const attached = isAttachedResource(r._id);
                        return (
                          <div key={r._id} className={`border rounded p-3 ${attached ? 'bg-mint/20' : 'bg-milk'}`}>
                            <div className="flex items-center justify-between">
                              <div className="font-semibold">{r.title}</div>
                              <div className="flex items-center gap-1">
                                <span className="text-[10px] px-2 py-1 rounded bg-lavender/40 border">{((r.tags || []).find(t => String(t).startsWith('subtype:'))?.replace('subtype:', '')) || r.type}</span>
                              </div>
                            </div>
                            <div className="text-xs text-ink/60 break-all mt-1">{r.url}</div>
                          <div className="flex items-center gap-2 mt-2">
                            {attached ? (
                              <button type="button" className="px-3 py-1 rounded border" onClick={() => detachResource(r._id)}>Detach</button>
                            ) : (
                              <button type="button" className="px-3 py-1 rounded bg-primary text-white" onClick={() => attachResource(r._id)}>Attach</button>
                            )}
                            <span className="text-[10px] px-2 py-1 rounded bg-mint/30">{r.isPublic ? 'Public' : 'Private'}</span>
                            <button type="button" className="px-2 py-1 rounded border" onClick={() => openResourceEditor(r)}>Edit</button>
                            <button type="button" className="px-2 py-1 rounded border text-red-700" onClick={() => removeResource(r._id)}>Delete</button>
                          </div>
                          {r.imageUrl && (
                            <div className="mt-2">
                              <img src={r.imageUrl} alt={r.title} className="w-full h-28 object-cover rounded" />
                            </div>
                          )}
                          {typeof r.rating === 'number' && (
                            <div className="mt-2 flex items-center gap-1">
                              {Array.from({ length: 5 }).map((_, i) => (
                                <IoStarOutline key={i} className={`text-sm ${i < Math.round(r.rating) ? 'text-amber-500' : 'text-ink/30'}`} aria-hidden />
                              ))}
                            </div>
                          )}
                            {resourceEditId === r._id && resourceEdit && (
                              <div className="mt-3 p-2 border rounded bg-white space-y-2">
                                <input className="p-2 border w-full" type="text" placeholder="Title" value={resourceEdit.title} onChange={(e) => setResourceEdit({ ...resourceEdit, title: e.target.value })} />
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                  <select className="p-2 border" value={resourceEdit.category} onChange={(e) => setResourceEdit({ ...resourceEdit, category: e.target.value })}>
                                    <option value="powerpoint">Powerpoints</option>
                                    <option value="video">Videos</option>
                                    <option value="past_paper">Past papers</option>
                                    <option value="qna">QnA</option>
                                    <option value="flashcards">Flashcards</option>
                                    <option value="mindmap">Mindmaps</option>
                                    <option value="link">Links</option>
                                    <option value="worksheet">Worksheets</option>
                                    <option value="other">Other</option>
                                  </select>
                                  <input className="p-2 border" type="text" placeholder="URL" value={resourceEdit.url} onChange={(e) => setResourceEdit({ ...resourceEdit, url: e.target.value })} />
                                  <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={resourceEdit.isPublic} onChange={(e) => setResourceEdit({ ...resourceEdit, isPublic: e.target.checked })} /> Public</label>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                                  <input className="p-2 border" type="text" placeholder="Image URL (optional)" value={resourceEdit.imageUrl} onChange={(e) => setResourceEdit({ ...resourceEdit, imageUrl: e.target.value })} />
                                  <input className="p-2 border" type="number" min="0" max="5" step="0.5" placeholder="Rating (0–5)" value={resourceEdit.rating} onChange={(e) => setResourceEdit({ ...resourceEdit, rating: Number(e.target.value) })} />
                                </div>
                                <div className="flex items-center justify-end gap-2">
                                  <button type="button" className="px-3 py-1 rounded border" onClick={cancelResourceEditor}>Cancel</button>
                                  <button type="button" className={`px-3 py-1 rounded ${resourceSaving ? 'bg-gray-300 text-gray-600' : 'bg-blue-600 text-white'}`} disabled={resourceSaving} onClick={saveResourceEditor}>{resourceSaving ? 'Saving…' : 'Save Resource'}</button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Quizzes */}
                <div className="p-4 border rounded bg-white shadow-sm">
                  <h4 className="font-semibold mb-2">Quizzes — Active Unit</h4>
                  <div className="text-xs text-ink/60 mb-2">Active: {selectedUnitObj ? selectedUnitObj.name : 'None'}</div>
                  <div className="mb-2">
                    <button type="button" className="px-2 py-1 rounded border" onClick={newQuiz}>Add Quiz</button>
                  </div>
                  {quizLoading ? (
                    <div className="text-sm text-ink/60">Loading…</div>
                  ) : (
                    <ul className="space-y-2">
                      {(Array.isArray(quizItems) ? quizItems : [])
                        .filter(q => !subjectKey || q.subject === subjectKey)
                        .filter(q => !unitKey || q.unit === unitKey || q.unit === unitName)
                        .map(q => {
                        const attached = isAttachedQuiz(q.id);
                        return (
                          <li key={q.id} className={`border rounded p-3 ${attached ? 'bg-mint/20' : 'bg-milk'}`}>
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="font-medium">{q.title}</div>
                                <div className="text-xs text-ink/60">{q.subject} / {q.unit}</div>
                              </div>
                              <div className="flex items-center gap-2">
                                {attached ? (
                                  <button type="button" className="px-3 py-1 rounded border" onClick={() => detachQuiz(q.id)}>Detach</button>
                                ) : (
                                  <button type="button" className="px-3 py-1 rounded bg-primary text-white" onClick={() => attachQuiz(q.id)}>Attach</button>
                                )}
                                <button type="button" className="px-2 py-1 rounded border text-red-700" onClick={() => removeQuiz(q.id)}>Delete</button>
                              </div>
                            </div>
                            <div className="mt-2 flex items-center gap-2">
                              <button type="button" className="px-2 py-1 rounded border" onClick={() => openQuizEditor(q.id)}>Edit</button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                  {!!quizEditorId && (
                    <div className="mt-4 p-3 border rounded bg-milk">
                      {quizEditorLoading ? (
                        <div className="text-sm text-ink/60">Loading quiz…</div>
                      ) : quizEditor ? (
                        <div className="space-y-3">
                          <div className="flex items-center justify-between">
                            <h5 className="font-medium">{quizEditorId === 'NEW' ? 'Create Quiz' : 'Edit Quiz'}</h5>
                            {quizEditorId !== 'NEW' && <span className="text-xs text-ink/60">ID: {quizEditorId}</span>}
                          </div>
                          <input className="p-2 border w-full" type="text" placeholder="Title" value={quizEditor.title} onChange={(e) => setQuizEditor({ ...quizEditor, title: e.target.value })} />
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <input className="p-2 border" type="text" placeholder="Subject" value={quizEditor.subject} onChange={(e) => setQuizEditor({ ...quizEditor, subject: e.target.value })} />
                            <select className="p-2 border" value={quizEditor.unit} onChange={(e) => setQuizEditor({ ...quizEditor, unit: e.target.value })}>
                              <option value="">Unit</option>
                              {unitsFiltered.map(u => {
                                const key = u.key || u.name;
                                return (<option key={u._id} value={key}>{u.name}</option>);
                              })}
                            </select>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <input className="p-2 border" type="number" min="0" max="100" placeholder="Pass threshold %" value={quizEditor.passThresholdPct} onChange={(e) => setQuizEditor({ ...quizEditor, passThresholdPct: Number(e.target.value) })} />
                          </div>
                          <div>
                            <div className="flex items-center justify-between mb-2">
                              <h6 className="font-medium">Questions</h6>
                              <button type="button" className="px-2 py-1 rounded border" onClick={() => setQuizEditor(prev => ({ ...prev, questions: [...(prev.questions || []), { text: '', choices: ['', '', '', ''], correctIndex: 0 }] }))}>Add Question</button>
                            </div>
                            {(quizEditor.questions || []).map((q, idx) => (
                              <div key={idx} className="p-2 border rounded mb-2">
                                <div className="flex items-center gap-2">
                                  <input className="p-2 border flex-1" type="text" placeholder="Question text" value={q.text} onChange={(e) => {
                                    const copy = [...(quizEditor.questions || [])];
                                    copy[idx] = { ...copy[idx], text: e.target.value };
                                    setQuizEditor(prev => ({ ...prev, questions: copy }));
                                  }} />
                                  <button type="button" className="px-2 py-1 rounded border" onClick={() => {
                                    const copy = [...(quizEditor.questions || [])];
                                    copy.splice(idx, 1);
                                    setQuizEditor(prev => ({ ...prev, questions: copy.length ? copy : [{ text: '', choices: ['', '', '', ''], correctIndex: 0 }] }));
                                  }}>Remove</button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mt-2">
                                  {(q.choices || []).map((c, ci) => (
                                    <input key={ci} className="p-2 border" type="text" placeholder={`Choice ${ci + 1}`} value={c} onChange={(e) => {
                                      const copy = [...(quizEditor.questions || [])];
                                      const ch = [...(copy[idx].choices || [])];
                                      ch[ci] = e.target.value;
                                      copy[idx] = { ...copy[idx], choices: ch };
                                      setQuizEditor(prev => ({ ...prev, questions: copy }));
                                    }} />
                                  ))}
                                </div>
                                <div className="flex items-center gap-2 mt-2">
                                  <label className="text-sm">Correct:</label>
                                  <select className="p-2 border" value={q.correctIndex} onChange={(e) => {
                                    const copy = [...(quizEditor.questions || [])];
                                    copy[idx] = { ...copy[idx], correctIndex: Number(e.target.value) };
                                    setQuizEditor(prev => ({ ...prev, questions: copy }));
                                  }}>
                                    {(q.choices || []).map((_, ci) => (<option key={ci} value={ci}>{ci + 1}</option>))}
                                  </select>
                                </div>
                              </div>
                            ))}
                          </div>
                          <div className="flex items-center justify-end gap-2">
                            <button type="button" className="px-3 py-1 rounded border" onClick={cancelQuizEditor}>Cancel</button>
                            <button type="button" className={`px-3 py-1 rounded ${quizSaving ? 'bg-gray-300 text-gray-600' : 'bg-blue-600 text-white'}`} disabled={quizSaving} onClick={saveQuizEditor}>{quizSaving ? 'Saving…' : (quizEditorId === 'NEW' ? 'Create Quiz' : 'Save Quiz')}</button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-sm text-red-600">Failed to load editor.</div>
                      )}
                    </div>
                  )}
                </div>
              </section>

              {/* Save */}
              <div className="flex items-center justify-end gap-2">
                <button type="button" className="px-4 py-2 rounded border" onClick={() => navigate('/admin/packs')}>Cancel</button>
                <button type="button" className={`px-4 py-2 rounded ${saving ? 'bg-gray-300 text-gray-600' : 'bg-blue-600 text-white'}`} disabled={saving} onClick={saveAll}>{saving ? 'Saving…' : 'Save Changes'}</button>
              </div>
            </div>
          )}
        </div>
    </AdminPage>
  );
}
