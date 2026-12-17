// @ts-nocheck
import { useEffect, useState, useMemo, useRef } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { AdminPage } from '../../../ui/layout/AdminPage';
import {
  adminMe,
  getGrades,
  getSubjects,
  getUnits,
  getTopics,
  getQuizzes,
  createQuiz,
  createResource,
  getAdminQuiz,
  updateQuiz,
  deleteQuiz,
  getResources,
  updateResource,
  deleteResource,
  toggleResourceVisibility,
  uploadFile,
  resolveAssetUrl,
} from '../../../utils/api.js';

export default function AdminSkillQuest() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const editHandledRef = useRef(false);
  const [loading, setLoading] = useState(false);
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [units, setUnits] = useState([]);
  const [topics, setTopics] = useState([]);
  const [list, setList] = useState([]);
  const [form, setForm] = useState({ gradeId: '', subjectId: '', unitId: '', topicId: '', title: '', passThresholdPct: 70 });
  const [questions, setQuestions] = useState([{ text: '', choices: ['', '', '', ''], correctIndex: 0, imageUrl: '', explanation: '' }]);
  const [questionImageUploading, setQuestionImageUploading] = useState(null);
  const [saving, setSaving] = useState(false);
  const [material, setMaterial] = useState({ title: '', url: '', type: 'google_slide' });
  const [materialSaving, setMaterialSaving] = useState(false);
  const [topicResources, setTopicResources] = useState([]);
  const [topicResourcesLoading, setTopicResourcesLoading] = useState(false);
  const [editingResourceId, setEditingResourceId] = useState('');
  const [editingId, setEditingId] = useState('');
  const [editingLoading, setEditingLoading] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) { navigate('/admin/login'); return; }
        setLoading(true);
        const [gs, qs, ts] = await Promise.all([getGrades(), getQuizzes(), getTopics()]);
        setGrades(Array.isArray(gs) ? gs : []);
        setList(Array.isArray(qs) ? qs : []);
        setTopics(Array.isArray(ts) ? ts : []);
      } catch (err) {
        navigate('/admin/login');
      } finally { setLoading(false); }
    };
    init();
  }, []);

  useEffect(() => {
    const run = async () => {
      try {
        if (!form.gradeId) { setSubjects([]); setForm(prev => ({ ...prev, subjectId: '', unitId: '', topicId: '' })); return; }
        const ss = await getSubjects(form.gradeId);
        const list = Array.isArray(ss) ? ss : [];
        setSubjects(list);
      } catch { setSubjects([]); }
    };
    run();
  }, [form.gradeId]);

  useEffect(() => {
    const run = async () => {
      try {
        if (!form.subjectId) { setUnits([]); setForm(prev => ({ ...prev, unitId: '', topicId: '' })); return; }
        const all = await getUnits();
        const filtered = (Array.isArray(all) ? all : []).filter(u => u.gradeId === form.gradeId && u.subjectId === form.subjectId);
        setUnits(filtered);
      } catch { setUnits([]); }
    };
    run();
  }, [form.gradeId, form.subjectId]);

  const filteredTopics = useMemo(() => {
    return (Array.isArray(topics) ? topics : []).filter(t => t.gradeId === form.gradeId && t.subjectId === form.subjectId && t.unitId === form.unitId);
  }, [topics, form.gradeId, form.subjectId, form.unitId]);

  const canonicalResourceSubject = (keyOrName = '') => {
    const raw = String(keyOrName || '').trim().toLowerCase();
    if (!raw) return '';
    if (raw === 'maths' || raw === 'english' || raw === 'science') return raw;
    if (raw.includes('math')) return 'maths';
    if (raw.includes('eng')) return 'english';
    if (raw.includes('sci') || raw.includes('chem') || raw.includes('bio') || raw.includes('phys')) return 'science';
    return raw;
  };

  const currentSubjectUnitKeys = useMemo(() => {
    const subjectObj = (subjects || []).find(s => s._id === form.subjectId);
    const unitObj = (units || []).find(u => u._id === form.unitId);
    const subjectKey = canonicalResourceSubject(subjectObj?.key || subjectObj?.name || '');
    const unitKey = unitObj?.key || unitObj?.name || '';
    return { subjectKey, unitKey };
  }, [subjects, units, form.subjectId, form.unitId]);

  useEffect(() => {
    const run = async () => {
      if (!(form.subjectId && form.unitId && form.topicId)) {
        setTopicResources([]);
        return;
      }
      const { subjectKey, unitKey } = currentSubjectUnitKeys;
      if (!subjectKey || !unitKey) {
        setTopicResources([]);
        return;
      }
      try {
        setTopicResourcesLoading(true);
        const rows = await getResources({ subject: subjectKey, unit: unitKey });
        const tag = `topic:${form.topicId}`;
        const filtered = (Array.isArray(rows) ? rows : []).filter(r => Array.isArray(r.tags) && r.tags.includes(tag));
        setTopicResources(filtered);
      } catch {
        setTopicResources([]);
      } finally {
        setTopicResourcesLoading(false);
      }
    };
    run();
  }, [form.subjectId, form.unitId, form.topicId, currentSubjectUnitKeys]);

  const save = async () => {
    if (!(form.title && form.gradeId && form.subjectId && form.unitId)) { alert('Provide title, grade, subject, unit'); return; }
    setSaving(true);
    try {
      const subjectObj = subjects.find(s => s._id === form.subjectId);
      const unitObj = units.find(u => u._id === form.unitId);
      const subjectKey = canonicalResourceSubject(subjectObj?.key || subjectObj?.name || '') || 'maths';
      const unitName = unitObj?.name || '';
      const payload = {
        title: form.title,
        subject: subjectKey,
        unit: unitName,
        passThresholdPct: Number(form.passThresholdPct || 70),
        questions: (questions || [])
          .filter(q => (q.text || '').trim())
          .map(q => ({
            text: q.text.trim(),
            choices: q.choices.filter(Boolean),
            correctIndex: Number(q.correctIndex || 0),
            imageUrl: (q.imageUrl || '').trim(),
            explanation: (q.explanation || '').trim(),
          })),
        topicId: form.topicId || null,
      };
      if (editingId) {
        await updateQuiz(editingId, payload);
        alert('Skill Quest quiz updated');
        setList(prev => (prev || []).map(q => (q.id === editingId ? { ...q, title: payload.title, subject: payload.subject, unit: payload.unit } : q)));
      } else {
        const { id } = await createQuiz(payload);
        alert('Skill Quest quiz created');
        setList(prev => [{ id, title: payload.title, subject: payload.subject, unit: payload.unit }, ...(prev || [])]);
      }
      setForm({ gradeId: '', subjectId: '', unitId: '', topicId: '', title: '', passThresholdPct: 70 });
      setQuestions([{ text: '', choices: ['', '', '', ''], correctIndex: 0, imageUrl: '', explanation: '' }]);
      setEditingId('');
    } catch (err) {
      alert(err?.message || 'Failed to save quiz');
    } finally { setSaving(false); }
  };

  const startEdit = async (qid) => {
    try {
      setEditingLoading(true);
      setEditingId(qid);
      const detail = await getAdminQuiz(qid);
      const topicId = detail?.topicId || '';
      const topic = (Array.isArray(topics) ? topics : []).find(t => t._id === topicId);
      setForm(prev => ({
        ...prev,
        gradeId: topic ? topic.gradeId : '',
        subjectId: topic ? topic.subjectId : '',
        unitId: topic ? topic.unitId : '',
        topicId: topicId || '',
        title: detail?.title || '',
        passThresholdPct: detail?.passThresholdPct ?? 70,
      }));
      const qs = Array.isArray(detail?.questions) && detail.questions.length
        ? detail.questions.map(q => ({
            text: q.text || '',
            choices: q.choices || ['', '', '', ''],
            correctIndex: q.correctIndex ?? 0,
            imageUrl: q.imageUrl || '',
            explanation: q.explanation || '',
          }))
        : [{ text: '', choices: ['', '', '', ''], correctIndex: 0, imageUrl: '', explanation: '' }];
      setQuestions(qs);
    } catch (err) {
      alert('Failed to load quiz for editing');
      setEditingId('');
    } finally {
      setEditingLoading(false);
    }
  };

  const cancelEdit = () => {
    setEditingId('');
    setForm({ gradeId: '', subjectId: '', unitId: '', topicId: '', title: '', passThresholdPct: 70 });
    setQuestions([{ text: '', choices: ['', '', '', ''], correctIndex: 0, imageUrl: '', explanation: '' }]);
  };

  const removeQuiz = async (qid) => {
    if (!window.confirm('Delete this quiz permanently?')) return;
    try {
      await deleteQuiz(qid);
      setList(prev => (prev || []).filter(q => q.id !== qid));
      if (editingId === qid) {
        cancelEdit();
      }
      alert('Quiz deleted');
    } catch (err) {
      alert('Failed to delete quiz');
    }
  };

  useEffect(() => {
    const editId = searchParams.get('edit');
    if (!editId || loading || editHandledRef.current) return;
    editHandledRef.current = true;
    startEdit(editId).finally(() => {
      setSearchParams({}, { replace: true });
    });
  }, [loading, searchParams]);

  return (
    <AdminPage title="Skill Quest Quizzes" description="Create quizzes to appear in Skill Quest" actions={<Link to="/admin/skill-quest/browse" className="rounded border border-white/40 bg-white/20 px-3 py-2 text-sm">Browse by Key Stage</Link>}>
<div className="p-6 max-w-6xl mx-auto">
          {loading && <AppLoadingScreen variant="section" />}

          <section className="p-4 bg-white rounded shadow-sm">
            <h3 className="font-semibold mb-3">{editingId ? 'Edit Quiz' : 'New Quiz'}</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <select className="p-2 border" value={form.gradeId} onChange={(e) => setForm({ ...form, gradeId: e.target.value, subjectId: '', unitId: '', topicId: '' })}>
                <option value="">Grade</option>
                {(grades || []).map(g => (<option key={g._id} value={g._id}>{g.name}</option>))}
              </select>
              <select className={`p-2 border ${!form.gradeId ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`} value={form.subjectId} disabled={!form.gradeId} onChange={(e) => setForm({ ...form, subjectId: e.target.value, unitId: '', topicId: '' })}>
                <option value="">Subject</option>
                {(subjects || []).map(s => (<option key={s._id} value={s._id}>{s.name}</option>))}
              </select>
              <select className={`p-2 border ${!form.subjectId ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`} value={form.unitId} disabled={!form.subjectId} onChange={(e) => setForm({ ...form, unitId: e.target.value, topicId: '' })}>
                <option value="">Unit</option>
                {(units || []).map(u => (<option key={u._id} value={u._id}>{u.name}</option>))}
              </select>
            </div>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
              <select className={`p-2 border ${!form.unitId ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`} value={form.topicId} disabled={!form.unitId} onChange={(e) => setForm({ ...form, topicId: e.target.value })}>
                <option value="">Attach to topic (optional)</option>
                {filteredTopics.map(t => (<option key={t._id} value={t._id}>{t.name}</option>))}
              </select>
            </div>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3">
              <input className="p-2 border" type="text" placeholder="Quiz title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
              <input className="p-2 border" type="number" min="0" max="100" placeholder="Pass threshold %" value={form.passThresholdPct} onChange={(e) => setForm({ ...form, passThresholdPct: Number(e.target.value) })} />
            </div>
            <div className="mt-3">
              <div className="flex items-center justify-between mb-2">
                <h4 className="font-semibold">Questions</h4>
                <button type="button" className="px-2 py-1 rounded border" onClick={() => setQuestions(prev => [...prev, { text: '', choices: ['', '', '', ''], correctIndex: 0, imageUrl: '', explanation: '' }])}>Add Question</button>
              </div>
              {(questions || []).map((q, idx) => (
                <div key={idx} className="p-2 border rounded mb-2">
                  <div className="flex items-start gap-2">
                    <textarea
                      className="p-2 border flex-1 h-[250px] min-h-[250px] resize-y text-sm"
                      placeholder="Question text"
                      value={q.text}
                      onChange={(e) => setQuestions(prev => prev.map((qq, i) => i === idx ? { ...qq, text: e.target.value } : qq))}
                    />
                    <select className="p-2 border" value={q.correctIndex} onChange={(e) => setQuestions(prev => prev.map((qq, i) => i === idx ? { ...qq, correctIndex: Number(e.target.value) } : qq))}>
                      {[0,1,2,3].map(i => (<option key={i} value={i}>Correct {i+1}</option>))}
                    </select>
                    <button
                      type="button"
                      className="px-2 py-1 rounded border"
                      onClick={() => {
                        setQuestions(prev => {
                          const copy = [...prev];
                          copy.splice(idx, 1);
                          return copy.length ? copy : [{ text: '', choices: ['', '', '', ''], correctIndex: 0, imageUrl: '', explanation: '' }];
                        });
                      }}
                    >
                      Remove
                    </button>
                  </div>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2 mt-2">
                    {(q.choices || []).map((c, i) => (
                      <input key={i} className="p-2 border" type="text" placeholder={`Choice ${i+1}`} value={c} onChange={(e) => setQuestions(prev => prev.map((qq, qi) => qi === idx ? { ...qq, choices: qq.choices.map((cc, ci) => ci === i ? e.target.value : cc) } : qq))} />
                    ))}
                  </div>
                  {/* Optional: Question image upload */}
                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <label className="text-xs text-ink/60 whitespace-nowrap">Image (optional):</label>
                    <label className="px-3 py-1.5 rounded border text-xs cursor-pointer hover:bg-gray-50 bg-white">
                      {questionImageUploading === idx ? 'Uploading…' : q.imageUrl ? 'Change image' : 'Upload image'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={questionImageUploading === idx}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          setQuestionImageUploading(idx);
                          try {
                            const result = await uploadFile(file, 'quiz-images');
                            if (result?.url) {
                              setQuestions(prev => prev.map((qq, qi) => qi === idx ? { ...qq, imageUrl: result.url } : qq));
                            } else {
                              alert('Image upload failed: server did not return a URL');
                            }
                          } catch (err) {
                            alert(`Image upload failed: ${err?.message || 'unknown error'}. If this says "401" or "unauthorized", log out and log back into the admin panel.`);
                          }
                          finally { setQuestionImageUploading(null); e.target.value = ''; }
                        }}
                      />
                    </label>
                    {q.imageUrl && (
                      <button type="button" className="text-xs text-red-500" onClick={() => setQuestions(prev => prev.map((qq, qi) => qi === idx ? { ...qq, imageUrl: '' } : qq))}>Remove</button>
                    )}
                  </div>
                  {q.imageUrl && (
                    <div className="mt-1">
                      <img src={resolveAssetUrl(q.imageUrl)} alt="Question" className="max-h-24 rounded border object-contain" />
                    </div>
                  )}
                  {/* Optional: Explanation */}
                  <div className="mt-2">
                    <textarea
                      className="p-2 border w-full text-sm resize-y min-h-[5rem]"
                      rows={4}
                      placeholder="Explanation (optional) — why is this the correct answer?"
                      value={q.explanation || ''}
                      onChange={(e) => setQuestions(prev => prev.map((qq, qi) => qi === idx ? { ...qq, explanation: e.target.value } : qq))}
                    />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 flex items-center gap-3">
              <button
                type="button"
                className="px-3 py-2 rounded bg-blue-600 text-white disabled:opacity-60"
                disabled={saving || editingLoading}
                onClick={save}
              >
                {saving ? 'Saving…' : editingId ? 'Update Quiz' : 'Create Quiz'}
              </button>
              {editingId && (
                <button
                  type="button"
                  className="px-3 py-2 rounded border text-sm"
                  disabled={saving || editingLoading}
                  onClick={cancelEdit}
                >
                  Cancel edit
                </button>
              )}
            </div>
          </section>

          <section className="mt-8 p-4 bg-white rounded shadow-sm">
            <h3 className="font-semibold mb-3">Topic materials</h3>
            <p className="text-xs text-ink/60 mb-3">Attach videos, worksheets or other materials to a specific topic.</p>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <select className="p-2 border" value={form.gradeId} onChange={(e) => setForm({ ...form, gradeId: e.target.value, subjectId: '', unitId: '', topicId: '' })}>
                <option value="">Grade</option>
                {(grades || []).map(g => (<option key={g._id} value={g._id}>{g.name}</option>))}
              </select>
              <select className={`p-2 border ${!form.gradeId ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`} value={form.subjectId} disabled={!form.gradeId} onChange={(e) => setForm({ ...form, subjectId: e.target.value, unitId: '', topicId: '' })}>
                <option value="">Subject</option>
                {(subjects || []).map(s => (<option key={s._id} value={s._id}>{s.name}</option>))}
              </select>
              <select className={`p-2 border ${!form.subjectId ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`} value={form.unitId} disabled={!form.subjectId} onChange={(e) => setForm({ ...form, unitId: e.target.value, topicId: '' })}>
                <option value="">Unit</option>
                {(units || []).map(u => (<option key={u._id} value={u._id}>{u.name}</option>))}
              </select>
              <select className={`p-2 border ${!form.unitId ? 'bg-gray-100 cursor-not-allowed' : 'bg-white'}`} value={form.topicId} disabled={!form.unitId} onChange={(e) => setForm({ ...form, topicId: e.target.value })}>
                <option value="">Topic</option>
                {filteredTopics.map(t => (<option key={t._id} value={t._id}>{t.name}</option>))}
              </select>
            </div>
            <div className="mt-3 grid grid-cols-1 md:grid-cols-3 gap-3">
              <input className="p-2 border" type="text" placeholder="Title" value={material.title} onChange={(e) => setMaterial({ ...material, title: e.target.value })} />
              <input className="p-2 border" type="text" placeholder="URL (Google Slides, PDF, YouTube, etc.)" value={material.url} onChange={(e) => setMaterial({ ...material, url: e.target.value })} />
              <select
                className="p-2 border"
                value={material.type}
                onChange={(e) => setMaterial({ ...material, type: e.target.value })}
              >
                <option value="google_slide">Google slide</option>
                <option value="worksheet">Worksheet</option>
                <option value="youtube_video">YouTube video</option>
                <option value="video">Plain video file</option>
                <option value="past_paper">Past paper</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="mt-3">
              <button
                type="button"
                disabled={materialSaving}
                onClick={async () => {
                  if (!(form.subjectId && form.unitId && form.topicId && material.title && material.url)) {
                    alert('Select grade, subject, unit, topic and provide title and URL');
                    return;
                  }
                  setMaterialSaving(true);
                  try {
                    const { subjectKey, unitKey } = currentSubjectUnitKeys;
                    const subtype = material.type;
                    const coreType =
                      subtype === 'worksheet'
                        ? 'worksheet'
                        : subtype === 'youtube_video' || subtype === 'video'
                        ? 'video'
                        : subtype === 'past_paper'
                        ? 'past_paper'
                        : 'other';
                    const payload = {
                      title: material.title,
                      type: coreType,
                      subject: subjectKey,
                      unit: unitKey,
                      url: material.url,
                      isPublic: true,
                      tags: [
                        `unit:${form.unitId}`,
                        `topic:${form.topicId}`,
                        `subtype:${subtype}`,
                      ],
                    };
                    if (editingResourceId) {
                      await updateResource(editingResourceId, payload);
                      alert('Topic material updated');
                    } else {
                      await createResource(payload);
                      alert('Topic material saved');
                    }
                    setMaterial({ title: '', url: '', type: 'google_slide' });
                    setEditingResourceId('');
                    try {
                      const rows = await getResources({ subject: subjectKey, unit: unitKey });
                      const tag = `topic:${form.topicId}`;
                      const filtered = (Array.isArray(rows) ? rows : []).filter(r => Array.isArray(r.tags) && r.tags.includes(tag));
                      setTopicResources(filtered);
                    } catch {}
                  } catch {
                    alert('Failed to save material');
                  } finally {
                    setMaterialSaving(false);
                  }
                }}
                className="px-3 py-2 rounded bg-secondary text-ink text-sm font-semibold"
              >
                {materialSaving ? 'Saving…' : editingResourceId ? 'Update material' : 'Add material to topic'}
              </button>
              {editingResourceId && (
                <button
                  type="button"
                  disabled={materialSaving}
                  onClick={() => {
                    setEditingResourceId('');
                    setMaterial({ title: '', url: '', type: 'video' });
                  }}
                  className="ml-3 px-3 py-2 rounded border text-xs"
                >
                  Cancel edit
                </button>
              )}
            </div>
            {form.topicId && (
              <div className="mt-5 border-t border-ink/10 pt-3">
                <h4 className="font-semibold mb-2 text-sm">Existing attachments for this topic</h4>
                {topicResourcesLoading ? (
                  <div className="text-xs text-ink/60">Loading topic attachments…</div>
                ) : !topicResources.length ? (
                  <div className="text-xs text-ink/60">No attachments added for this topic yet.</div>
                ) : (
                  <ul className="space-y-2">
                    {topicResources.map(r => (
                      <li key={r._id} className="p-2 border border-ink/10 rounded bg-milk flex items-start justify-between gap-3">
                        <div className="flex-1">
                          <div className="text-xs font-semibold text-ink truncate">{r.title}</div>
                          <div className="text-[11px] text-ink/60">
                            {r.type} · {r.isPublic ? 'Public' : 'Hidden'}
                          </div>
                          <div className="text-[10px] text-ink/50 truncate">{r.url}</div>
                        </div>
                        <div className="flex flex-col items-end gap-1">
                          <button
                            type="button"
                            className="px-2 py-1 rounded border text-[11px]"
                            onClick={() => {
                              setEditingResourceId(r._id);
                              const subtype =
                                (Array.isArray(r.tags)
                                  ? r.tags.find(t => t.startsWith('subtype:'))
                                  : ''
                                )?.replace('subtype:', '') || r.type || 'other';
                              setMaterial({
                                title: r.title || '',
                                url: r.url || '',
                                type: subtype,
                              });
                            }}
                          >
                            Edit
                          </button>
                          <button
                            type="button"
                            className="px-2 py-1 rounded border text-[11px]"
                            onClick={async () => {
                              try {
                                await toggleResourceVisibility(r._id, !r.isPublic);
                                const { subjectKey, unitKey } = currentSubjectUnitKeys;
                                const rows = await getResources({ subject: subjectKey, unit: unitKey });
                                const tag = `topic:${form.topicId}`;
                                const filtered = (Array.isArray(rows) ? rows : []).filter(x => Array.isArray(x.tags) && x.tags.includes(tag));
                                setTopicResources(filtered);
                              } catch {
                                alert('Failed to toggle visibility');
                              }
                            }}
                          >
                            {r.isPublic ? 'Hide' : 'Make public'}
                          </button>
                          <button
                            type="button"
                            className="px-2 py-1 rounded border border-red-500 text-red-600 text-[11px]"
                            onClick={async () => {
                              if (!window.confirm('Delete this attachment?')) return;
                              try {
                                await deleteResource(r._id);
                                setTopicResources(prev => (prev || []).filter(x => x._id !== r._id));
                                if (editingResourceId === r._id) {
                                  setEditingResourceId('');
                                  setMaterial({ title: '', url: '', type: 'google_slide' });
                                }
                              } catch {
                                alert('Failed to delete attachment');
                              }
                            }}
                          >
                            Delete
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </section>

          <section className="mt-8 p-4 bg-white rounded shadow-sm">
            <h3 className="font-semibold mb-3">Existing Quizzes</h3>
            <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {(list || []).map(q => (
                <li key={q.id} className="p-3 border rounded bg-milk">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">{q.title}</div>
                      <div className="text-xs text-ink/60">{q.subject} · {q.unit}</div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        className="px-2 py-1 rounded border text-xs"
                        onClick={() => startEdit(q.id)}
                      >
                        Edit
                      </button>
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
        </div>
    </AdminPage>
  );
}
