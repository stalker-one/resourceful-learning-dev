// @ts-nocheck
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { AdminPage } from '../../../ui/layout/AdminPage';
import {
  adminMe,
  getAdminKeyStages, getGrades, getSubjects, getUnits, getTopics,
  getResources, createResource,
  getQuizzes, createQuiz,
  adminGetStudyPacks, adminCreateStudyPack, adminUpdateStudyPack, adminDeleteStudyPack,
} from '../../../utils/api.js';

export default function AdminStudyPacks() {
  const navigate = useNavigate();
  const [keyStages, setKeyStages] = useState([]);
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [units, setUnits] = useState([]);
  const [topics, setTopics] = useState([]);
  const [existing, setExisting] = useState([]);
  const [loading, setLoading] = useState(false);
  const [editingId, setEditingId] = useState('');
  const [edit, setEdit] = useState({ title: '', description: '', gradeId: '', subjectId: '', coverImageUrl: '', isPublic: true, isRecommended: false });
  const [savingEdit, setSavingEdit] = useState(false);
  const [deletingId, setDeletingId] = useState('');

  // List filters
  const [listGradeId, setListGradeId] = useState('');
  const [listSubjects, setListSubjects] = useState([]);
  const [listSubjectId, setListSubjectId] = useState('');
  const [listSearch, setListSearch] = useState('');

  const [form, setForm] = useState({
    title: '', description: '', keyStageId: '', gradeId: '', subjectId: '',
    unitIds: [], topicIds: [],
    links: [], coverImageUrl: '', isPublic: true, isRecommended: false,
  });
  const [newLink, setNewLink] = useState({ text: '', url: '' });

  // Pending content to include when saving the pack (all-in-one)
  const [pendingResourceIds, setPendingResourceIds] = useState([]);
  const [pendingQuizIds, setPendingQuizIds] = useState([]);
  const [pendingResources, setPendingResources] = useState([]);
  const [pendingQuizzes, setPendingQuizzes] = useState([]);

  // Materials form
  const [material, setMaterial] = useState({
    title: '', type: 'other', url: '', isPublic: true, imageUrl: '', rating: 0,
  });
  const [materialSaving, setMaterialSaving] = useState(false);
  const [materialCategory, setMaterialCategory] = useState('worksheet');
  const materialCategories = [
    { key: 'powerpoint', label: 'Powerpoints' },
    { key: 'video', label: 'Videos' },
    { key: 'past_paper', label: 'Past papers' },
    { key: 'qna', label: 'QnA' },
    { key: 'flashcards', label: 'Flashcards' },
    { key: 'mindmap', label: 'Mindmaps' },
    { key: 'link', label: 'Links' },
    { key: 'worksheet', label: 'Worksheets' },
  ];

  // Quiz form
  const [quiz, setQuiz] = useState({ title: '', passThresholdPct: 70 });
  const [questions, setQuestions] = useState([
    { text: '', choices: ['', '', '', ''], correctIndex: 0 },
  ]);
  const [quizSaving, setQuizSaving] = useState(false);
  const [editSubjects, setEditSubjects] = useState([]);

  const allowedSubjects = ['maths', 'english', 'science'];
  const normalizeSubjectKey = (subjectObj) => {
    const raw = ((subjectObj?.key) || (subjectObj?.name) || '').trim().toLowerCase();
    if (raw.includes('math')) return 'maths';
    if (raw.includes('eng')) return 'english';
    if (raw.includes('sci')) return 'science';
    return raw; // if already 'maths'/'english'/'science', pass-through
  };

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) { navigate('/admin/login'); return; }
        setLoading(true);
        const [ks, us, ts, ex] = await Promise.all([
          getAdminKeyStages(), getUnits(), getTopics(), adminGetStudyPacks()
        ]);
        setKeyStages(Array.isArray(ks) ? ks : []);
        setGrades([]);
        setUnits(Array.isArray(us) ? us : []);
        setTopics(Array.isArray(ts) ? ts : []);
        setExisting(Array.isArray(ex) ? ex : []);
        setSubjects([]); // subjects loaded when a grade is selected
      } catch (err) {
        navigate('/admin/login');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, []);

  // Load grades when key stage changes
  useEffect(() => {
    const run = async () => {
      try {
        if (!form.keyStageId) { setGrades([]); return; }
        const gs = await getGrades(form.keyStageId);
        const list = Array.isArray(gs) ? gs : [];
        setGrades(list);
        if (form.gradeId && !list.find(g => g._id === form.gradeId)) {
          setForm({ ...form, gradeId: '', subjectId: '', unitIds: [], topicIds: [] });
        }
      } catch {
        setGrades([]);
      }
    };
    run();
  }, [form.keyStageId]);

  // Load subjects when grade changes
  useEffect(() => {
    const run = async () => {
      try {
        if (!form.gradeId) { setSubjects([]); return; }
        const ss = await getSubjects(form.gradeId);
        const list = Array.isArray(ss) ? ss : [];
        setSubjects(list);
        if (form.subjectId && !list.find(s => s._id === form.subjectId)) {
          setForm({ ...form, subjectId: '', unitIds: [], topicIds: [] });
        }
      } catch (err) {
        // keep silent, show empty
        setSubjects([]);
      }
    };
    run();
  }, [form.gradeId]);

  // Load subjects for editing when edit grade changes
  useEffect(() => {
    const run = async () => {
      try {
        if (!editingId || !edit.gradeId) { setEditSubjects([]); return; }
        const ss = await getSubjects(edit.gradeId);
        setEditSubjects(Array.isArray(ss) ? ss : []);
      } catch {
        setEditSubjects([]);
      }
    };
    run();
  }, [editingId, edit.gradeId]);

  // Load subjects for list filters
  useEffect(() => {
    const run = async () => {
      try {
        if (!listGradeId) { setListSubjects([]); setListSubjectId(''); return; }
        const ss = await getSubjects(listGradeId);
        const list = Array.isArray(ss) ? ss : [];
        setListSubjects(list);
        if (listSubjectId && !list.find(s => s._id === listSubjectId)) {
          setListSubjectId('');
        }
      } catch {
        setListSubjects([]);
      }
    };
    run();
  }, [listGradeId]);

  const filteredUnits = useMemo(() => {
    return (Array.isArray(units) ? units : []).filter(u => (!form.gradeId || u.gradeId === form.gradeId) && (!form.subjectId || u.subjectId === form.subjectId));
  }, [units, form.gradeId, form.subjectId]);
  const filteredTopics = useMemo(() => {
    return (Array.isArray(topics) ? topics : []).filter(t => (!form.gradeId || t.gradeId === form.gradeId) && (!form.subjectId || t.subjectId === form.subjectId) && (!form.unitIds.length || form.unitIds.includes(t.unitId)));
  }, [topics, form.gradeId, form.subjectId, form.unitIds]);

  const toggleMulti = (key, id) => {
    const cur = new Set(form[key] || []);
    if (cur.has(id)) cur.delete(id); else cur.add(id);
    setForm({ ...form, [key]: Array.from(cur) });
  };

  const addLink = () => {
    if (!newLink.url) return;
    setForm({ ...form, links: [...(form.links || []), { text: newLink.text, url: newLink.url }] });
    setNewLink({ text: '', url: '' });
  };

  // Materials: create via URL and add to current builder (pending list)
  const handleCreateMaterial = async () => {
    if (!form.subjectId || !(form.unitIds || []).length) {
      alert('Select Subject and at least one Unit');
      return;
    }
    if (!material.title || !material.url) {
      alert('Provide material title and a URL');
      return;
    }
    setMaterialSaving(true);
    try {
      const subjectObj = (subjects || []).find(s => s._id === form.subjectId);
      const unitObj = (units || []).find(u => u._id === (form.unitIds || [])[0]);
      const subjectKey = normalizeSubjectKey(subjectObj);
      if (!allowedSubjects.includes(subjectKey)) {
        alert('Subject key must be one of maths, english, or science. Please update the Subject in Content Manager.');
        return;
      }
      const unitKey = unitObj?.key || unitObj?.name || '';

      const topicId = (form.topicIds || [])[0] || '';
      const typeForCategory = materialCategory === 'video' ? 'video' : (materialCategory === 'past_paper' ? 'past_paper' : (material.type === 'worksheet' ? 'worksheet' : 'other'));
      const payload = {
        title: material.title,
        type: typeForCategory,
        subject: subjectKey,
        unit: unitKey,
        url: material.url,
        isPublic: !!material.isPublic,
        imageUrl: material.imageUrl || '',
        rating: typeof material.rating === 'number' ? material.rating : 0,
        tags: [
          `unit:${unitObj?._id || (form.unitIds || [])[0]}`,
          ...(topicId ? [`topic:${topicId}`] : []),
          `subtype:${materialCategory}`,
        ],
      };
      const created = await createResource(payload);

      // Add to pending builder lists for all-in-one save
      setPendingResourceIds(prev => [...prev, created._id]);
      setPendingResources(prev => [...prev, created]);

      // Clear form and notify
      setMaterial({ title: '', type: 'other', url: '', isPublic: true, imageUrl: '', rating: 0 });
      setMaterialCategory('worksheet');
      alert('Material added to current pack');
    } catch (err) {
      console.error(err);
      alert('Failed to add material');
    } finally {
      setMaterialSaving(false);
    }
  };

  // Quiz: create with questions and add to current builder
  const handleCreateQuiz = async () => {
    if (!form.subjectId || !(form.unitIds || []).length) {
      alert('Select Subject and at least one Unit');
      return;
    }
    if (!quiz.title) { alert('Provide quiz title'); return; }
    setQuizSaving(true);
    try {
      const subjectObj = (subjects || []).find(s => s._id === form.subjectId);
      const unitObj = (units || []).find(u => u._id === (form.unitIds || [])[0]);
      const subjectKey = normalizeSubjectKey(subjectObj);
      if (!allowedSubjects.includes(subjectKey)) {
        alert('Subject key must be one of maths, english, or science. Please update the Subject in Content Manager.');
        return;
      }
      const unitKey = unitObj?.key || unitObj?.name || '';
      const topicId = (form.topicIds || [])[0] || null;

      // Normalize questions
      const prepared = (questions || []).map(q => ({
        text: q.text,
        choices: (q.choices || []).map(c => c || '').filter(c => c !== ''),
        correctIndex: Number(q.correctIndex || 0),
      }));

      const { id } = await createQuiz({
        title: quiz.title,
        subject: subjectKey,
        unit: unitKey,
        topicId,
        questions: prepared,
        passThresholdPct: Number(quiz.passThresholdPct || 70),
      });

      // Add to pending builder lists for all-in-one save
      setPendingQuizIds(prev => [...prev, id]);
      setPendingQuizzes(prev => [...prev, { id, title: quiz.title, subject: subjectKey, unit: unitKey, topicId }]);

      setQuiz({ title: '', passThresholdPct: 70 });
      setQuestions([{ text: '', choices: ['', '', '', ''], correctIndex: 0 }]);
      alert('Quiz added to current pack');
    } catch (err) {
      console.error(err);
      alert('Failed to create quiz');
    } finally {
      setQuizSaving(false);
    }
  };

  const savePack = async (isDraft) => {
    if (!(form.gradeId && form.subjectId && (form.title || '').trim())) {
      alert('Provide Title and select Grade and Subject first');
      return;
    }
    const payload = {
      ...form,
      resourceIds: pendingResourceIds,
      quizIds: pendingQuizIds,
      isPublic: isDraft ? false : true,
    };
    try {
      await adminCreateStudyPack(payload);
      alert(isDraft ? 'Draft saved' : 'Pack published');
      // reset builder
      setForm({ title: '', description: '', gradeId: '', subjectId: '', unitIds: [], topicIds: [], links: [], coverImageUrl: '', isPublic: true, isRecommended: false });
      setPendingResourceIds([]);
      setPendingQuizIds([]);
      setPendingResources([]);
      setPendingQuizzes([]);
      const ex = await adminGetStudyPacks();
      setExisting(Array.isArray(ex) ? ex : []);
    } catch (err) {
      alert('Save failed');
    }
  };

  const startEdit = (p) => {
    setEditingId(p.id || p._id);
    setEdit({
      title: p.title || '',
      description: p.description || '',
      gradeId: p.gradeId || '',
      subjectId: p.subjectId || '',
      coverImageUrl: p.coverImageUrl || '',
      isPublic: !!p.isPublic,
      isRecommended: !!p.isRecommended,
    });
  };

  const cancelEdit = () => {
    setEditingId('');
    setEdit({ title: '', description: '', gradeId: '', subjectId: '', coverImageUrl: '', isPublic: true, isRecommended: false });
  };

  const saveEdit = async () => {
    if (!editingId) return;
    setSavingEdit(true);
    try {
      await adminUpdateStudyPack(editingId, { ...edit });
      const ex = await adminGetStudyPacks();
      setExisting(Array.isArray(ex) ? ex : []);
      cancelEdit();
      alert('Pack updated');
    } catch (err) {
      alert('Update failed');
    } finally {
      setSavingEdit(false);
    }
  };

  const deletePack = async (id) => {
    if (!id) return;
    if (!confirm('Delete this pack? This cannot be undone.')) return;
    setDeletingId(id);
    try {
      await adminDeleteStudyPack(id);
      const ex = await adminGetStudyPacks();
      setExisting(Array.isArray(ex) ? ex : []);
      alert('Pack deleted');
    } catch (err) {
      alert('Delete failed');
    } finally {
      setDeletingId('');
    }
  };

  const selectedGrade = (Array.isArray(grades) ? grades : []).find(g => g._id === form.gradeId);
  const selectedSubject = (Array.isArray(subjects) ? subjects : []).find(s => s._id === form.subjectId);
  const subjectKeyForLists = useMemo(() => normalizeSubjectKey(selectedSubject || {}), [selectedSubject]);
  const selectedUnitIdForLists = useMemo(() => (form.unitIds || [])[0] || '', [form.unitIds]);
  const selectedUnitObjForLists = useMemo(() => (units || []).find(u => u._id === selectedUnitIdForLists), [units, selectedUnitIdForLists]);
  const unitKeyForLists = useMemo(() => selectedUnitObjForLists?.key || selectedUnitObjForLists?.name || '', [selectedUnitObjForLists]);
  const canCreatePack = !!(form.gradeId && form.subjectId && (form.title || '').trim());
  const draftPacks = useMemo(() => (Array.isArray(existing) ? existing : []).filter(p => !p.isPublic), [existing]);
  const publishedPacks = useMemo(() => (Array.isArray(existing) ? existing : []).filter(p => !!p.isPublic), [existing]);
  const draftFiltered = useMemo(() => {
    return draftPacks.filter(p => (
      (!listGradeId || p.gradeId === listGradeId) &&
      (!listSubjectId || p.subjectId === listSubjectId) &&
      (!listSearch || `${p.title || ''} ${p.description || ''}`.toLowerCase().includes(listSearch.toLowerCase()))
    ));
  }, [draftPacks, listGradeId, listSubjectId, listSearch]);
  const publishedFiltered = useMemo(() => {
    return publishedPacks.filter(p => (
      (!listGradeId || p.gradeId === listGradeId) &&
      (!listSubjectId || p.subjectId === listSubjectId) &&
      (!listSearch || `${p.title || ''} ${p.description || ''}`.toLowerCase().includes(listSearch.toLowerCase()))
    ));
  }, [publishedPacks, listGradeId, listSubjectId, listSearch]);

  return (
    <AdminPage title="Create Study Pack" description="Build a pack from curriculum, materials, and quizzes">
{/* Content */}
{/* Top banner */}
<div className="p-6 max-w-6xl mx-auto">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-semibold">Create Study Pack</h2>
          {loading && <AppLoadingScreen variant="section" />}
        </div>

        {/* Guided steps */}
        <div className="mt-4 grid grid-cols-1 lg:grid-cols-3 gap-4">
          {/* Step 1: Key Stage, Grade & Subject */}
          <section className="p-4 bg-white rounded shadow-sm">
            <h3 className="font-semibold mb-3">Step 1 — Choose Key Stage, Grade & Subject</h3>
            <div className="space-y-2">
              <select className="p-2 border w-full" value={form.keyStageId} onChange={(e) => setForm({ ...form, keyStageId: e.target.value, gradeId: '', subjectId: '', unitIds: [], topicIds: [] })}>
                <option value="">Select Key Stage</option>
                {(keyStages || []).map(k => (<option key={k._id || k.id} value={k._id || k.id}>{k.name}</option>))}
              </select>
              <select className="p-2 border w-full" value={form.gradeId} onChange={(e) => setForm({ ...form, gradeId: e.target.value, subjectId: '', unitIds: [], topicIds: [] })}>
                <option value="">Select Grade</option>
                {(grades || []).map(g => (<option key={g._id} value={g._id}>{g.name}</option>))}
              </select>
              <select className={`p-2 border w-full ${!form.gradeId ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`} value={form.subjectId} disabled={!form.gradeId} onChange={(e) => setForm({ ...form, subjectId: e.target.value, unitIds: [], topicIds: [] })}>
                <option value="">Select Subject</option>
                {(subjects || []).map(s => (<option key={s._id} value={s._id}>{s.name}</option>))}
              </select>
            </div>
            {!form.keyStageId && <p className="text-xs text-ink/60 mt-2">Pick a key stage to load grades.</p>}
            {form.keyStageId && !form.gradeId && <p className="text-xs text-ink/60 mt-1">Pick a grade to load its subjects.</p>}
          </section>

          {/* Step 2: Details */}
          <section className="p-4 bg-white rounded shadow-sm">
            <h3 className="font-semibold mb-3">Step 2 — Pack Details</h3>
            <div className="space-y-2">
              <input className="p-2 border w-full" type="text" placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              <textarea className="p-2 border w-full" placeholder="Description" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
              <input className="p-2 border w-full" type="text" placeholder="Cover Image URL (optional)" value={form.coverImageUrl} onChange={(e) => setForm({ ...form, coverImageUrl: e.target.value })} />
              <div className="flex items-center gap-4">
                <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} /> Public</label>
                <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={form.isRecommended} onChange={(e) => setForm({ ...form, isRecommended: e.target.checked })} /> Recommended</label>
              </div>
            </div>
          </section>

          {/* Step 3: Scope */}
          <section className="p-4 bg-white rounded shadow-sm">
            <h3 className="font-semibold mb-3">Step 3 — Scope (Units & Topics)</h3>
            {!form.gradeId || !form.subjectId ? (
              <p className="text-sm text-ink/60">Select grade and subject first.</p>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center gap-2">
                  <div className="text-sm text-ink/60">Grade</div>
                  <span className="px-3 py-1 rounded-full text-xs bg-rose-600 text-white">{selectedGrade?.name || '—'}</span>
                  <div className="ml-3 text-sm text-ink/60">Subject</div>
                  <span className="px-3 py-1 rounded-full text-xs bg-ink/5">{selectedSubject?.name || '—'}</span>
                </div>
                <div>
                  <div className="text-sm font-medium">Units</div>
                  <div className="mt-2 grid grid-cols-2 gap-2 max-h-40 overflow-auto border p-2 rounded">
                    {filteredUnits.map(u => (
                      <label key={u._id} className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={form.unitIds.includes(u._id)} onChange={() => toggleMulti('unitIds', u._id)} /> {u.name}</label>
                    ))}
                  </div>
                </div>
                <div>
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-medium">Topics</div>
                    <div className="flex items-center gap-2">
                      <label className="inline-flex items-center gap-2 text-xs">
                        <input
                          type="checkbox"
                          checked={(form.unitIds.length > 0) && (filteredTopics.filter(t => form.unitIds.includes(t.unitId)).every(t => (form.topicIds || []).includes(t._id)) && filteredTopics.filter(t => form.unitIds.includes(t.unitId)).length > 0)}
                          onChange={(e) => {
                            const allIds = filteredTopics.filter(t => form.unitIds.includes(t.unitId)).map(t => t._id);
                            if (!form.unitIds.length || allIds.length === 0) return;
                            if (e.target.checked) {
                              const set = new Set([...(form.topicIds || [])]);
                              allIds.forEach(id => set.add(id));
                              setForm({ ...form, topicIds: Array.from(set) });
                            } else {
                              const set = new Set([...(form.topicIds || [])]);
                              allIds.forEach(id => set.delete(id));
                              setForm({ ...form, topicIds: Array.from(set) });
                            }
                          }}
                        />
                        Select all in selected unit(s)
                      </label>
                    </div>
                  </div>
                  <div className="mt-2 grid grid-cols-2 gap-2 max-h-40 overflow-auto border p-2 rounded">
                    {filteredTopics.map(t => (
                      <label key={t._id} className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={form.topicIds.includes(t._id)} onChange={() => toggleMulti('topicIds', t._id)} /> {t.name}</label>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>

        {/* Save controls */}
        <div className="mt-4 flex items-center justify-end gap-2">
          <button type="button" onClick={() => savePack(true)} disabled={!canCreatePack} className={`px-4 py-2 rounded ${canCreatePack ? 'bg-ink/10 border' : 'bg-gray-300 text-gray-600 cursor-not-allowed'}`}>Save Draft</button>
          <button type="button" onClick={() => savePack(false)} disabled={!canCreatePack} className={`px-4 py-2 rounded ${canCreatePack ? 'bg-blue-600 text-white' : 'bg-gray-300 text-gray-600 cursor-not-allowed'}`}>Publish Pack</button>
        </div>

        {/* Materials & Quizzes */}
        <section className="mt-8">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xl font-semibold">Materials & Quizzes for This Pack</h3>
            <div className="text-sm text-ink/60">Add items below; they’ll be included when saving.</div>
          </div>

          {/* Selection context row */}
          {!form.gradeId || !form.subjectId ? (
            <div className="p-3 rounded bg-yellow-50 border mb-4 text-sm">Select grade and subject above to attach materials and quizzes.</div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 mb-4">
              <div className="p-2 rounded bg-indigo-50 border text-sm flex items-center gap-2">
                <span className="text-ink/60">Grade:</span>
                <span className="font-medium">{selectedGrade?.name || '—'}</span>
                <span className="ml-4 text-ink/60">Subject:</span>
                <span className="font-medium">{selectedSubject?.name || '—'}</span>
              </div>
              <select className="p-2 border" value={(form.unitIds || [])[0] || ''} onChange={(e) => setForm({ ...form, unitIds: e.target.value ? [e.target.value] : [], topicIds: [] })}>
                <option value="">Unit</option>
                {filteredUnits.map(u => (<option key={u._id} value={u._id}>{u.name}</option>))}
              </select>
              <select className="p-2 border" value={(form.topicIds || [])[0] || ''} onChange={(e) => setForm({ ...form, topicIds: e.target.value ? [e.target.value] : [] })}>
                <option value="">Topic</option>
                {filteredTopics.filter(t => t.unitId === ((form.unitIds || [])[0] || '')).map(t => (<option key={t._id} value={t._id}>{t.name}</option>))}
              </select>
            </div>
          )}

          {/* Two columns: Materials and Quiz */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Materials */}
            <div className="p-4 border rounded bg-white shadow-sm">
              <h4 className="font-semibold mb-2">Study Materials</h4>
              {/* Category picker */}
              <div className="mb-3 grid grid-cols-2 md:grid-cols-4 gap-2">
                {materialCategories.map(cat => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setMaterialCategory(cat.key)}
                    className={`px-3 py-4 rounded border text-sm ${materialCategory === cat.key ? 'bg-ink/10 border-ink' : 'bg-milk'} hover:bg-ink/5`}
                    title={cat.label}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              {/* Inputs */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                <input className="p-2 border" type="text" placeholder="Title" value={material.title} onChange={(e) => setMaterial({ ...material, title: e.target.value })} />
                <input className="p-2 border md:col-span-2" type="text" placeholder="https://link-to-material" value={material.url} onChange={(e) => setMaterial({ ...material, url: e.target.value })} />
                <input className="p-2 border" type="text" placeholder="Image URL (optional)" value={material.imageUrl} onChange={(e) => setMaterial({ ...material, imageUrl: e.target.value })} />
                <input className="p-2 border" type="number" min="0" max="5" step="1" placeholder="Rating (0–5)" value={material.rating} onChange={(e) => setMaterial({ ...material, rating: Number(e.target.value) })} />
                <div className="flex items-center gap-2 md:col-span-2">
                  <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={material.isPublic} onChange={(e) => setMaterial({ ...material, isPublic: e.target.checked })} /> Public</label>
                  <button type="button" disabled={materialSaving || !form.gradeId || !form.subjectId || !(form.unitIds || []).length} onClick={handleCreateMaterial} className={`ml-auto px-3 py-2 rounded ${materialSaving || !form.gradeId || !form.subjectId || !(form.unitIds || []).length ? 'bg-gray-300 text-gray-600 cursor-not-allowed' : 'bg-primary text-white'}`}>{materialSaving ? 'Saving…' : 'Add Material'}</button>
                </div>
              </div>

              {/* Quick Links */}
              <div className="mt-4 border rounded p-3 bg-milk">
                <div className="font-medium mb-2">Quick Links</div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <input className="p-2 border" type="text" placeholder="Link label (optional)" value={newLink.text} onChange={(e) => setNewLink({ ...newLink, text: e.target.value })} />
                  <input className="p-2 border" type="text" placeholder="https://link.example" value={newLink.url} onChange={(e) => setNewLink({ ...newLink, url: e.target.value })} />
                </div>
                <div className="mt-2 flex items-center">
                  <button type="button" onClick={addLink} className="px-3 py-2 rounded border bg-ink/10">Add Link</button>
                </div>
                {!!(form.links || []).length && (
                  <ul className="mt-2 text-sm space-y-1">
                    {(form.links || []).map((l, i) => (
                      <li key={i} className="flex items-center justify-between">
                        <span className="font-medium">{l.text || 'Link'}</span>
                        <span className="text-ink/60 break-all ml-2">{l.url}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>

              {/* Existing materials for selection context */}
              <MaterialsList subjectKey={subjectKeyForLists} unitKey={unitKeyForLists} topicId={(form.topicIds || [])[0]} />

              {/* Pending materials for current builder */}
              {!!pendingResources.length && (
                <div className="mt-4">
                  <div className="flex items-center justify-between">
                    <h5 className="font-medium">Added to Current Pack</h5>
                    <span className="text-xs text-ink/50">{pendingResources.length} item(s)</span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
                    {pendingResources.map(r => (
                      <div key={r._id} className="border rounded p-3 bg-milk">
                        <div className="flex items-center justify-between">
                          <div className="font-semibold">{r.title}</div>
                          <span className="text-xs px-2 py-1 rounded bg-lavender/40 border">{(r.tags || []).find(t => t.startsWith('subtype:'))?.replace('subtype:', '') || r.type}</span>
                        </div>
                        <div className="text-xs text-ink/60 break-all mt-1">{r.url}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}


            {/* Quiz */}
            <div className="p-4 border rounded bg-white shadow-sm">
              <h4 className="font-semibold mb-2">Quiz</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-3">
                <input className="p-2 border" type="text" placeholder="Quiz title" value={quiz.title} onChange={(e) => setQuiz({ ...quiz, title: e.target.value })} />
                <input className="p-2 border" type="number" min="0" max="100" placeholder="Pass %" value={quiz.passThresholdPct} onChange={(e) => setQuiz({ ...quiz, passThresholdPct: e.target.value })} />
              </div>
              <div className="space-y-3">
                {(questions || []).map((q, idx) => (
                  <div key={idx} className="border rounded p-3">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-sm text-ink/50">Q{idx + 1}</span>
                      <input className="p-2 border flex-1" type="text" placeholder="Question text" value={q.text} onChange={(e) => {
                        const copy = [...questions];
                        copy[idx] = { ...copy[idx], text: e.target.value };
                        setQuestions(copy);
                      }} />
                      <button type="button" className="px-2 py-1 rounded border" onClick={() => {
                        const copy = [...questions];
                        copy.splice(idx, 1);
                        setQuestions(copy.length ? copy : [{ text: '', choices: ['', '', '', ''], correctIndex: 0 }]);
                      }}>Remove</button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                      {(q.choices || []).map((c, ci) => (
                        <input key={ci} className="p-2 border" type="text" placeholder={`Choice ${ci + 1}`} value={c} onChange={(e) => {
                          const copy = [...questions];
                          const ch = [...(copy[idx].choices || [])];
                          ch[ci] = e.target.value;
                          copy[idx] = { ...copy[idx], choices: ch };
                          setQuestions(copy);
                        }} />
                      ))}
                    </div>
                    <div className="flex items-center gap-2 mt-2">
                      <label className="text-sm">Correct:</label>
                      <select className="p-2 border" value={q.correctIndex} onChange={(e) => {
                        const copy = [...questions];
                        copy[idx] = { ...copy[idx], correctIndex: Number(e.target.value) };
                        setQuestions(copy);
                      }}>
                        {(q.choices || []).map((_, ci) => (<option key={ci} value={ci}>{ci + 1}</option>))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex items-center gap-2 mt-3">
                <button type="button" onClick={() => setQuestions([...(questions || []), { text: '', choices: ['', '', '', ''], correctIndex: 0 }])} className="px-3 py-2 rounded border">Add Question</button>
                <button type="button" disabled={quizSaving || !form.gradeId || !form.subjectId || !(form.unitIds || []).length} onClick={handleCreateQuiz} className={`ml-auto px-3 py-2 rounded ${quizSaving || !form.gradeId || !form.subjectId || !(form.unitIds || []).length ? 'bg-gray-300 text-gray-600 cursor-not-allowed' : 'bg-primary text-white'}`}>{quizSaving ? 'Saving…' : 'Create Quiz'}</button>
              </div>

              {/* Existing quizzes for unit */}
              <QuizzesList subjectKey={subjectKeyForLists} unitKey={unitKeyForLists} />

              {/* Pending quizzes for current builder */}
              {!!pendingQuizzes.length && (
                <div className="mt-4">
                  <div className="flex items-center justify-between">
                    <h5 className="font-medium">Added Quizzes</h5>
                    <span className="text-xs text-ink/50">{pendingQuizzes.length} item(s)</span>
                  </div>
                  <ul className="space-y-2 mt-2">
                    {pendingQuizzes.map(q => (
                      <li key={q.id} className="border rounded p-3 bg-milk">
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="font-medium">{q.title}</div>
                            <div className="text-xs text-ink/60">{q.subject} / {q.unit}</div>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Filters & Draft Packs */}
        <section className="mt-8">
          <div className="flex items-center justify-between">
            <h3 className="text-xl font-semibold">Filters</h3>
            <div className="flex items-center gap-2 text-xs text-ink/60">
              <span>Filter packs by grade and subject</span>
            </div>
          </div>
          <div className="mt-2 grid grid-cols-1 md:grid-cols-4 gap-2">
            <select className="p-2 border" value={listGradeId} onChange={(e) => { setListGradeId(e.target.value); }}>
              <option value="">All Grades</option>
              {(grades || []).map(g => (<option key={g._id} value={g._id}>{g.name}</option>))}
            </select>
            <select className={`p-2 border ${!listGradeId ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`} value={listSubjectId} disabled={!listGradeId} onChange={(e) => setListSubjectId(e.target.value)}>
              <option value="">All Subjects</option>
              {(listSubjects || []).map(s => (<option key={s._id} value={s._id}>{s.name}</option>))}
            </select>
            <input className="p-2 border md:col-span-2" type="text" placeholder="Search title or description…" value={listSearch} onChange={(e) => setListSearch(e.target.value)} />
          </div>
        </section>

        {/* Draft Packs */}
        <section className="mt-8">
          <h3 className="text-xl font-semibold">Draft Packs</h3>
          {draftFiltered.length === 0 ? (
            <div className="text-sm text-ink/60 mt-2">No draft packs yet.</div>
          ) : (
            <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
              {draftFiltered.map(p => (
                <li key={p.id || p._id} className="p-3 border rounded bg-white">
                  {editingId === (p.id || p._id) ? (
                    <div className="space-y-2">
                      <div className="text-sm text-ink/60">Editing: {p.title}</div>
                      <input className="p-2 border w-full" type="text" placeholder="Title" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
                      <textarea className="p-2 border w-full" placeholder="Description" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
                      <div className="grid grid-cols-2 gap-2">
                        <select className="p-2 border" value={edit.gradeId} onChange={(e) => setEdit({ ...edit, gradeId: e.target.value })}>
                          <option value="">Grade</option>
                          {(grades || []).map(g => (<option key={g._id} value={g._id}>{g.name}</option>))}
                        </select>
                        <select className="p-2 border" value={edit.subjectId} onChange={(e) => setEdit({ ...edit, subjectId: e.target.value })}>
                          <option value="">Subject</option>
                          {(editSubjects || []).map(s => (<option key={s._id} value={s._id}>{s.name}</option>))}
                        </select>
                      </div>
                      <input className="p-2 border w-full" type="text" placeholder="Cover image URL" value={edit.coverImageUrl} onChange={(e) => setEdit({ ...edit, coverImageUrl: e.target.value })} />
                      <div className="flex items-center gap-4">
                        <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.isPublic} onChange={(e) => setEdit({ ...edit, isPublic: e.target.checked })} /> Public</label>
                        <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.isRecommended} onChange={(e) => setEdit({ ...edit, isRecommended: e.target.checked })} /> Recommended</label>
                      </div>
                      <div className="flex items-center gap-2">
                        <button type="button" className="px-3 py-1 rounded bg-blue-600 text-white" disabled={savingEdit} onClick={saveEdit}>{savingEdit ? 'Saving…' : 'Save'}</button>
                        <button type="button" className="px-3 py-1 rounded border" onClick={cancelEdit}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium">{p.title}</div>
                        <div className="text-xs text-ink/60">{p.description}</div>
                        <span className="mt-1 inline-block text-[10px] px-2 py-1 rounded bg-yellow-100 border">Draft</span>
                        {p.isRecommended && <span className="mt-1 ml-2 inline-block text-[10px] px-2 py-1 rounded bg-secondary/30 border">Recommended</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <Link to={`/admin/packs/${p.id || p._id}`} className="px-3 py-1 rounded bg-ink/5 border">Manage</Link>
                        <button type="button" className="px-3 py-1 rounded border" onClick={() => startEdit(p)}>Edit</button>
                        <button type="button" className="px-3 py-1 rounded border text-red-600" disabled={deletingId === (p.id || p._id)} onClick={() => deletePack(p.id || p._id)}>{deletingId === (p.id || p._id) ? 'Deleting…' : 'Delete'}</button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Published Packs */}
        <section className="mt-8">
          <h3 className="text-xl font-semibold">Published Packs</h3>
          {publishedFiltered.length === 0 ? (
            <div className="text-sm text-ink/60 mt-2">No published packs yet.</div>
          ) : (
            <ul className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
              {publishedFiltered.map(p => (
                <li key={p.id || p._id} className="p-3 border rounded bg-white">
                  {editingId === (p.id || p._id) ? (
                    <div className="space-y-2">
                      <div className="text-sm text-ink/60">Editing: {p.title}</div>
                      <input className="p-2 border w-full" type="text" placeholder="Title" value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} />
                      <textarea className="p-2 border w-full" placeholder="Description" value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} />
                      <div className="grid grid-cols-2 gap-2">
                        <select className="p-2 border" value={edit.gradeId} onChange={(e) => setEdit({ ...edit, gradeId: e.target.value })}>
                          <option value="">Grade</option>
                          {(grades || []).map(g => (<option key={g._id} value={g._id}>{g.name}</option>))}
                        </select>
                        <select className="p-2 border" value={edit.subjectId} onChange={(e) => setEdit({ ...edit, subjectId: e.target.value })}>
                          <option value="">Subject</option>
                          {(editSubjects || []).map(s => (<option key={s._id} value={s._id}>{s.name}</option>))}
                        </select>
                      </div>
                      <input className="p-2 border w-full" type="text" placeholder="Cover image URL" value={edit.coverImageUrl} onChange={(e) => setEdit({ ...edit, coverImageUrl: e.target.value })} />
                      <div className="flex items-center gap-4">
                        <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.isPublic} onChange={(e) => setEdit({ ...edit, isPublic: e.target.checked })} /> Public</label>
                        <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.isRecommended} onChange={(e) => setEdit({ ...edit, isRecommended: e.target.checked })} /> Recommended</label>
                      </div>
                      <div className="flex items-center gap-2">
                        <button type="button" className="px-3 py-1 rounded bg-blue-600 text-white" disabled={savingEdit} onClick={saveEdit}>{savingEdit ? 'Saving…' : 'Save'}</button>
                        <button type="button" className="px-3 py-1 rounded border" onClick={cancelEdit}>Cancel</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <div>
                        <div className="font-medium">{p.title}</div>
                        <div className="text-xs text-ink/60">{p.description}</div>
                        <span className="mt-1 inline-block text-[10px] px-2 py-1 rounded bg-green-100 border">Published</span>
                        {p.isRecommended && <span className="mt-1 ml-2 inline-block text-[10px] px-2 py-1 rounded bg-secondary/30 border">Recommended</span>}
                      </div>
                      <div className="flex items-center gap-2">
                        <Link to={`/packs/${p.id || p._id}`} className="px-3 py-1 rounded bg-ink/5 border">View</Link>
                        <Link to={`/admin/packs/${p.id || p._id}`} className="px-3 py-1 rounded bg-ink/5 border">Manage</Link>
                        <button type="button" className="px-3 py-1 rounded border" onClick={() => startEdit(p)}>Edit</button>
                        <button type="button" className="px-3 py-1 rounded border text-red-600" disabled={deletingId === (p.id || p._id)} onClick={() => deletePack(p.id || p._id)}>{deletingId === (p.id || p._id) ? 'Deleting…' : 'Delete'}</button>
                      </div>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
        </div>
    </AdminPage>
  );
}

// Subcomponents: Materials list and Quizzes list
function MaterialsList({ subjectKey, unitKey, topicId }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true); setError('');
        if (!subjectKey || !unitKey) { setItems([]); return; }
        const res = await getResources({ subject: subjectKey, unit: unitKey });
        const base = Array.isArray(res) ? res : [];
        const byTopic = (topicId ? base.filter(r => (r.tags || []).includes(`topic:${topicId}`)) : base);
        setItems(byTopic);
      } catch (err) {
        setError('Failed to load materials');
      } finally {
        setLoading(false);
      }
    };
    run();
  }, [subjectKey, unitKey, topicId]);

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between">
        <h5 className="font-medium">Existing Materials for Unit</h5>
        {loading && <span className="text-xs text-ink/50">Loading…</span>}
      </div>
      {error && <div className="text-xs text-red-600 mt-1">{error}</div>}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mt-2">
        {(Array.isArray(items) ? items : []).map(it => (
          <div key={it._id} className={`border rounded p-3 bg-milk`}>
            <div className="flex items-center justify-between">
              <div className="font-semibold">{it.title}</div>
              <span className="text-xs px-2 py-1 rounded bg-lavender/40 border">{it.type}</span>
            </div>
            <div className="text-xs text-ink/60 break-all mt-1">{it.url}</div>
            <div className="flex items-center gap-2 mt-2">
              {(it.tags || []).map((t, i) => (<span key={i} className="text-[10px] px-2 py-1 rounded bg-secondary/30">{t}</span>))}
              <span className="text-[10px] px-2 py-1 rounded bg-mint/30">{it.isPublic ? 'Public' : 'Private'}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function QuizzesList({ subjectKey, unitKey }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true); setError('');
        const all = await getQuizzes();
        const filtered = (Array.isArray(all) ? all : []).filter(q => (!subjectKey || q.subject === subjectKey) && (!unitKey || q.unit === unitKey));
        setItems(filtered);
      } catch (err) {
        setError('Failed to load quizzes');
      } finally {
        setLoading(false);
      }
    };
    if (subjectKey && unitKey) run(); else setItems([]);
  }, [subjectKey, unitKey]);

  return (
    <div className="mt-4">
      <div className="flex items-center justify-between">
        <h5 className="font-medium">Existing Quizzes for Unit</h5>
        {loading && <span className="text-xs text-ink/50">Loading…</span>}
      </div>
      {error && <div className="text-xs text-red-600 mt-1">{error}</div>}
      <ul className="space-y-2 mt-2">
        {(Array.isArray(items) ? items : []).map(it => (
          <li key={it.id} className="border rounded p-3 bg-milk">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-medium">{it.title}</div>
                <div className="text-xs text-ink/60">{it.subject} / {it.unit}</div>
              </div>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
