// @ts-nocheck
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AdminPage } from '../../../ui/layout/AdminPage';
import {
  adminMe,
  getGrades, createGrade, updateGrade, deleteGrade,
  getSubjects, createSubject, updateSubject, deleteSubject,
  getUnits, createUnit, updateUnit, deleteUnit,
  getTopics, createTopic, updateTopic, deleteTopic,
  getAdminKeyStages, createKeyStage, updateKeyStage, deleteKeyStage,
  uploadFile,
  resolveAssetUrl,
} from '../../../utils/api';

const AdminContentManager = () => {
  const navigate = useNavigate();

  // Data
  const [keyStages, setKeyStages] = useState([]);
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [units, setUnits] = useState([]);
  const [topics, setTopics] = useState([]);

  // Selection
  const [selectedKeyStageId, setSelectedKeyStageId] = useState('');
  const [selectedGradeId, setSelectedGradeId] = useState('');
  const [selectedSubjectId, setSelectedSubjectId] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState('');

  // Inline add forms visibility
  const [showAddKeyStage, setShowAddKeyStage] = useState(false);
  const [showAddGrade, setShowAddGrade] = useState(false);
  const [showAddSubject, setShowAddSubject] = useState(false);
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [showAddTopic, setShowAddTopic] = useState(false);

  // Inline add forms values
  const [newKeyStage, setNewKeyStage] = useState({ name: '' });
  const [newGrade, setNewGrade] = useState({ name: '' });
  const [newSubject, setNewSubject] = useState({ name: '' });
  const [newUnit, setNewUnit] = useState({ name: '' });
  const [newTopic, setNewTopic] = useState({ name: '', videoUrl: '', overviewImageUrl: '', trophyImageUrl: '' });
  const [topicImageUploading, setTopicImageUploading] = useState(false);
  const [trophyImageUploading, setTrophyImageUploading] = useState(false);
  const [subjectImageUploading, setSubjectImageUploading] = useState(false);

  // Inline edit state
  const [editing, setEditing] = useState({ type: '', id: '', name: '', videoUrl: '', overviewImageUrl: '', trophyImageUrl: '', imageUrl: '' });
  const [isMigrating, setIsMigrating] = useState(false);

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) {
          navigate('/admin/login');
          return;
        }
        await loadAll();
      } catch (err) {
        navigate('/admin/login');
      }
    };
    init();
  }, []);

  const loadAll = async () => {
    try {
      const ks = await getAdminKeyStages();
      setKeyStages(Array.isArray(ks) ? ks : []);
      const gs = await getGrades(selectedKeyStageId || '');
      const gradesArr = Array.isArray(gs) ? gs : [];
      setGrades(gradesArr);
      // Only load subjects if a grade is selected; otherwise, clear
      if (selectedGradeId) {
        const ss = await getSubjects(selectedGradeId);
        setSubjects(Array.isArray(ss) ? ss : []);
      } else {
        setSubjects([]);
      }
      const [us, ts] = await Promise.all([
        getUnits(),
        getTopics(),
      ]);
      setUnits(Array.isArray(us) ? us : []);
      setTopics(Array.isArray(ts) ? ts : []);
    } catch (err) {
      console.error('Error loading content:', err);
    }
  };

  // Removed migration helper

  // Auto-load subjects whenever the selected grade changes
  useEffect(() => {
    const run = async () => {
      try {
        if (!selectedGradeId) { setSubjects([]); return; }
        const ss = await getSubjects(selectedGradeId);
        setSubjects(Array.isArray(ss) ? ss : []);
      } catch {
        setSubjects([]);
      }
    };
    run();
  }, [selectedGradeId]);

  // Helpers
  const toKey = (s) => (s || '').trim().toLowerCase()
    .replace(/\s+/g, '-')
    .replace(/[^a-z0-9-]/g, '');

  // Create handlers (inline forms)
  const handleCreateKeyStage = async (e) => {
    e.preventDefault();
    try {
      if (!newKeyStage.name.trim()) return;
      const key = toKey(newKeyStage.name);
      await createKeyStage({ key, name: newKeyStage.name });
      setNewKeyStage({ name: '' });
      setShowAddKeyStage(false);
      const ks = await getAdminKeyStages();
      setKeyStages(Array.isArray(ks) ? ks : []);
    } catch (err) {
      alert('Failed to create key stage');
    }
  };

  const handleCreateGrade = async (e) => {
    e.preventDefault();
    try {
      if (!selectedKeyStageId) { alert('Select a key stage first'); return; }
      if (!newGrade.name.trim()) return;
      const key = toKey(newGrade.name);
      await createGrade({ key, name: newGrade.name, keyStageId: selectedKeyStageId });
      setNewGrade({ name: '' });
      setShowAddGrade(false);
      const gs = await getGrades(selectedKeyStageId);
      const list = Array.isArray(gs) ? gs : [];
      setGrades(list);
      const created = list.find(g => g.key === key);
      if (created) {
        setSelectedGradeId(created._id);
        setSelectedSubjectId('');
        setSelectedUnitId('');
        try {
          const ss = await getSubjects(created._id);
          setSubjects(Array.isArray(ss) ? ss : []);
        } catch {}
      }
    } catch (err) {
      alert('Failed to create grade');
    }
  };

  const handleCreateSubject = async (e) => {
    e.preventDefault();
    try {
      if (!selectedGradeId) {
        alert('Select a grade first');
        return;
      }
      if (!newSubject.name.trim()) return;
      await createSubject({ key: toKey(newSubject.name), name: newSubject.name, gradeId: selectedGradeId });
      setNewSubject({ name: '' });
      setShowAddSubject(false);
      const ss = await getSubjects(selectedGradeId);
      setSubjects(Array.isArray(ss) ? ss : []);
    } catch (err) {
      alert('Failed to create subject');
    }
  };

  const handleCreateUnit = async (e) => {
    e.preventDefault();
    try {
      if (!selectedGradeId || !selectedSubjectId) {
        alert('Select a grade and subject first');
        return;
      }
      if (!newUnit.name.trim()) return;
      await createUnit({
        key: toKey(newUnit.name),
        name: newUnit.name,
        gradeId: selectedGradeId,
        subjectId: selectedSubjectId,
      });
      setNewUnit({ name: '' });
      setShowAddUnit(false);
      const us = await getUnits();
      setUnits(Array.isArray(us) ? us : []);
    } catch (err) {
      alert('Failed to create unit');
    }
  };

  const handleCreateTopic = async (e) => {
    e.preventDefault();
    try {
      if (!selectedGradeId || !selectedSubjectId || !selectedUnitId) {
        alert('Select grade, subject, and unit first');
        return;
      }
      if (!newTopic.name.trim()) return;
      await createTopic({
        key: toKey(newTopic.name),
        name: newTopic.name,
        gradeId: selectedGradeId,
        subjectId: selectedSubjectId,
        unitId: selectedUnitId,
        videoUrl: (newTopic.videoUrl || '').trim(),
        overviewImageUrl: (newTopic.overviewImageUrl || '').trim(),
        trophyImageUrl: (newTopic.trophyImageUrl || '').trim(),
      });
      setNewTopic({ name: '', videoUrl: '', overviewImageUrl: '', trophyImageUrl: '' });
      setShowAddTopic(false);
      const ts = await getTopics();
      setTopics(Array.isArray(ts) ? ts : []);
    } catch (err) {
      alert('Failed to create topic');
    }
  };

  // Delete handlers
  const handleDeleteGrade = async (id) => {
    if (!window.confirm('Delete grade and all its units/topics/packs?')) return;
    try {
      await deleteGrade(id);
      await loadAll();
      if (selectedGradeId === id) {
        setSelectedGradeId('');
        setSelectedSubjectId('');
        setSelectedUnitId('');
      }
    } catch (err) {
      alert('Failed to delete grade');
    }
  };
  const handleDeleteSubject = async (id) => {
    if (!window.confirm('Delete subject and its units/topics?')) return;
    try {
      await deleteSubject(id);
      await loadAll();
    } catch (err) {
      alert('Failed to delete subject');
    }
  };

  const handleDeleteUnit = async (id) => {
    if (!window.confirm('Delete unit and its topics?')) return;
    try {
      await deleteUnit(id);
      await loadAll();
    } catch (err) {
      alert('Failed to delete unit');
    }
  };

  const handleDeleteTopic = async (id) => {
    if (!window.confirm('Delete topic?')) return;
    try {
      await deleteTopic(id);
      await loadAll();
    } catch (err) {
      alert('Failed to delete topic');
    }
  };

  // Edit handlers
  const handleTopicOverviewUpload = async (file, target) => {
    if (!file) return;
    setTopicImageUploading(true);
    try {
      const asset = await uploadFile(file, 'topics');
      const url = asset?.url || '';
      if (target === 'new') {
        setNewTopic((prev) => ({ ...prev, overviewImageUrl: url }));
      } else {
        setEditing((prev) => ({ ...prev, overviewImageUrl: url }));
      }
    } catch (err) {
      alert(`Upload failed: ${err.message}`);
    } finally {
      setTopicImageUploading(false);
    }
  };

  const handleTopicTrophyUpload = async (file, target) => {
    if (!file) return;
    setTrophyImageUploading(true);
    try {
      const asset = await uploadFile(file, 'topics');
      const url = asset?.url || '';
      if (target === 'new') {
        setNewTopic((prev) => ({ ...prev, trophyImageUrl: url }));
      } else {
        setEditing((prev) => ({ ...prev, trophyImageUrl: url }));
      }
    } catch (err) {
      alert(`Upload failed: ${err.message}`);
    } finally {
      setTrophyImageUploading(false);
    }
  };

  const handleSubjectImageUpload = async (file) => {
    if (!file) return;
    setSubjectImageUploading(true);
    try {
      const asset = await uploadFile(file, 'subjects');
      const url = asset?.url || '';
      setEditing((prev) => ({ ...prev, imageUrl: url }));
    } catch (err) {
      alert(`Upload failed: ${err.message}`);
    } finally {
      setSubjectImageUploading(false);
    }
  };

  const startEdit = (type, item) => {
    setEditing({
      type,
      id: item._id,
      name: item.name || '',
      videoUrl: item.videoUrl || '',
      overviewImageUrl: item.overviewImageUrl || '',
      trophyImageUrl: item.trophyImageUrl || '',
      imageUrl: item.imageUrl || '',
    });
  };
  const cancelEdit = () => setEditing({ type: '', id: '', name: '', videoUrl: '', overviewImageUrl: '', trophyImageUrl: '', imageUrl: '' });
  const saveEdit = async () => {
    try {
      const newName = (editing.name || '').trim();
      if (!newName) return;
      const payload = { name: newName, key: toKey(newName) };
      if (editing.type === 'subject') {
        await updateSubject(editing.id, { ...payload, imageUrl: (editing.imageUrl || '').trim() });
        const ss = await getSubjects(selectedGradeId);
        setSubjects(Array.isArray(ss) ? ss : []);
      } else if (editing.type === 'grade') {
        await updateGrade(editing.id, payload);
        const gs = await getGrades(selectedKeyStageId || '');
        setGrades(Array.isArray(gs) ? gs : []);
      } else if (editing.type === 'unit') {
        await updateUnit(editing.id, payload);
        const us = await getUnits();
        setUnits(Array.isArray(us) ? us : []);
      } else if (editing.type === 'topic') {
        const topicPayload = {
          ...payload,
          videoUrl: (editing.videoUrl || '').trim(),
          overviewImageUrl: (editing.overviewImageUrl || '').trim(),
          trophyImageUrl: (editing.trophyImageUrl || '').trim(),
        };
        await updateTopic(editing.id, topicPayload);
        const ts = await getTopics();
        setTopics(Array.isArray(ts) ? ts : []);
      }
      cancelEdit();
    } catch (err) {
      alert('Failed to update');
    }
  };

  // Derived lists for browsing
  const visibleUnits = (Array.isArray(units) ? units : []).filter(u =>
    (!selectedGradeId || u.gradeId === selectedGradeId) && (!selectedSubjectId || u.subjectId === selectedSubjectId)
  );
  const visibleTopics = (Array.isArray(topics) ? topics : [])
    .filter(t => (!selectedUnitId || t.unitId === selectedUnitId))
    .sort((a, b) => new Date(a.createdAt || 0) - new Date(b.createdAt || 0));
  const lastTopicInUnit = visibleTopics.length ? visibleTopics[visibleTopics.length - 1] : null;
  const isLastTopic = (topicId) => lastTopicInUnit?._id === topicId;

  return (
    <AdminPage title="Content Manager" description="Manage grades, subjects, units, and topics">
{/* Content */}
{/* Top banner */}
<div className="p-8 max-w-6xl mx-auto">
          {/* Header */}
          <div className="flex flex-wrap items-center justify-between mb-6">
            <h2 className="text-3xl font-bold">Subject Management</h2>
            <div className="flex items-center gap-3">
              <select
                value={selectedKeyStageId}
                onChange={async (e) => {
                  const ksId = e.target.value;
                  setSelectedKeyStageId(ksId);
                  setSelectedGradeId('');
                  setSelectedSubjectId('');
                  setSelectedUnitId('');
                  const gs = await getGrades(ksId || '');
                  setGrades(Array.isArray(gs) ? gs : []);
                }}
                className="p-2 border rounded bg-white"
              >
                <option value="">Select Key Stage</option>
                {(Array.isArray(keyStages) ? keyStages : []).map(k => (
                  <option key={k._id || k.id} value={k._id || k.id}>{k.name}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowAddKeyStage(v => !v)}
                className="px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700"
              >
                + Add Key Stage
              </button>
              <select
                value={selectedGradeId}
                onChange={async (e) => {
                  const gId = e.target.value;
                  setSelectedGradeId(gId);
                  setSelectedSubjectId('');
                  setSelectedUnitId('');
                  if (!gId) {
                    setSubjects([]);
                    return;
                  }
                  try {
                    const ss = await getSubjects(gId);
                    setSubjects(Array.isArray(ss) ? ss : []);
                  } catch (err) {
                    console.error('Failed to load subjects for grade', err);
                  }
                }}
                className="p-2 border rounded bg-white"
              >
                <option value="">Select Grade</option>
                {(Array.isArray(grades) ? grades : []).map(g => (
                  <option key={g._id} value={g._id}>{g.name}</option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => setShowAddGrade(v => !v)}
                className="px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700"
              >
                + Add Grade
              </button>
              <button
                type="button"
                onClick={() => setShowAddSubject(v => !v)}
                disabled={!selectedGradeId}
                className={`px-4 py-2 rounded ${!selectedGradeId ? 'bg-gray-300 text-gray-600 cursor-not-allowed' : 'bg-indigo-600 text-white hover:bg-indigo-700'}`}
              >
                + Add Subject
              </button>
            </div>
          </div>

          {showAddKeyStage && (
            <form onSubmit={handleCreateKeyStage} className="mb-4 flex gap-2 items-center">
              <input
                type="text"
                placeholder="Key Stage Name"
                value={newKeyStage.name}
                onChange={(e) => setNewKeyStage({ name: e.target.value })}
                className="p-2 border rounded flex-1 max-w-md"
              />
              <button type="submit" className="px-3 py-2 bg-indigo-600 text-white rounded">Add</button>
              <button type="button" onClick={() => { setShowAddKeyStage(false); setNewKeyStage({ name: '' }); }} className="px-3 py-2 border rounded">Cancel</button>
            </form>
          )}

          {showAddGrade && (
            <form onSubmit={handleCreateGrade} className="mb-4 flex gap-2 items-center">
              <input
                type="text"
                placeholder="Grade Name"
                value={newGrade.name}
                onChange={(e) => setNewGrade({ name: e.target.value })}
                className="p-2 border rounded flex-1 max-w-md"
              />
              <button type="submit" className="px-3 py-2 bg-indigo-600 text-white rounded">Add</button>
              <button type="button" onClick={() => { setShowAddGrade(false); setNewGrade({ name: '' }); }} className="px-3 py-2 border rounded">Cancel</button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Grades */}
            <section className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-semibold">Grades</h3>
              </div>
              {!selectedKeyStageId && (
                <p className="text-sm text-gray-600">No key stage selected — showing all grades.</p>
              )}
              <ul className="space-y-2">
                {(Array.isArray(grades) ? grades : []).map(g => (
                  <li key={g._id} className={`px-3 py-2 rounded ${selectedGradeId === g._id ? 'bg-indigo-100 ring-1 ring-indigo-300' : 'hover:bg-indigo-50'}`}>
                    {editing.type === 'grade' && editing.id === g._id ? (
                      <div className="flex items-center gap-2">
                        <input
                          className="flex-1 p-2 border rounded"
                          value={editing.name}
                          onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                        />
                        <button aria-label="Save" onClick={saveEdit} className="p-2 rounded bg-green-600 text-white">
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M9 16.2l-3.5-3.5-1.4 1.4L9 19 20.3 7.7l-1.4-1.4z"/></svg>
                        </button>
                        <button aria-label="Cancel" onClick={cancelEdit} className="p-2 rounded bg-gray-200">
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M18.3 5.7L12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z"/></svg>
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between">
                        <button
                          className="text-sm font-medium text-left flex-1"
                          onClick={() => { setSelectedGradeId(g._id); setSelectedSubjectId(''); setSelectedUnitId(''); }}
                        >
                          {g.name}
                        </button>
                        <div className="flex items-center gap-2">
                          <button aria-label="Edit" onClick={() => startEdit('grade', g)} className="p-2 rounded bg-indigo-600 text-white">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 000-1.42l-2.34-2.34a1.003 1.003 0 00-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z"/></svg>
                          </button>
                          <button aria-label="Delete" onClick={() => handleDeleteGrade(g._id)} className="p-2 rounded bg-red-600 text-white">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1z"/></svg>
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
            {/* Subjects */}
            <section className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-semibold">Subjects</h3>
              </div>

              {showAddSubject && (
                <form onSubmit={handleCreateSubject} className="mb-4 flex gap-2">
                  <input
                    type="text"
                    placeholder="Subject Name"
                    value={newSubject.name}
                    onChange={(e) => setNewSubject({ name: e.target.value })}
                    className="flex-1 p-2 border rounded"
                  />
                  <button type="submit" className="px-3 py-2 bg-indigo-600 text-white rounded">Add</button>
                  <button type="button" onClick={() => { setShowAddSubject(false); setNewSubject({ name: '' }); }} className="px-3 py-2 border rounded">Cancel</button>
                </form>
              )}

              {!selectedGradeId ? (
                <p className="text-sm text-gray-600">Select a grade to view subjects.</p>
              ) : (
                <ul className="space-y-2">
                {(Array.isArray(subjects) ? subjects : []).map(s => (
                  <li key={s._id} className={`px-3 py-2 rounded ${selectedSubjectId === s._id ? 'bg-indigo-100 ring-1 ring-indigo-300' : 'hover:bg-indigo-50'}`}>
                    {editing.type === 'subject' && editing.id === s._id ? (
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <input
                            className="flex-1 p-2 border rounded"
                            value={editing.name}
                            onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                          />
                          <button aria-label="Save" onClick={saveEdit} className="p-2 rounded bg-green-600 text-white">
                            {/* Check icon */}
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M9 16.2l-3.5-3.5-1.4 1.4L9 19 20.3 7.7l-1.4-1.4z"/></svg>
                          </button>
                          <button aria-label="Cancel" onClick={cancelEdit} className="p-2 rounded bg-gray-200">
                            {/* X icon */}
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M18.3 5.7L12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z"/></svg>
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <label className="px-3 py-2 border rounded cursor-pointer text-sm bg-white hover:bg-gray-50">
                            {subjectImageUploading ? 'Uploading…' : editing.imageUrl ? 'Change image' : 'Upload image'}
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              disabled={subjectImageUploading}
                              onChange={(e) => {
                                handleSubjectImageUpload(e.target.files?.[0]);
                                e.target.value = '';
                              }}
                            />
                          </label>
                          {editing.imageUrl && (
                            <button
                              type="button"
                              className="text-xs text-red-500"
                              onClick={() => setEditing({ ...editing, imageUrl: '' })}
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-gray-500">
                          Optional card image shown on Skill Quest. Year 7 defaults stay until you upload one.
                        </p>
                        {editing.imageUrl && (
                          <img
                            src={resolveAssetUrl(editing.imageUrl)}
                            alt="Subject preview"
                            className="max-h-24 rounded border bg-white object-contain"
                            onError={(e) => { e.currentTarget.hidden = true; }}
                          />
                        )}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2">
                        <button
                          className="text-sm font-medium text-left flex-1 min-w-0 flex items-center gap-2"
                          onClick={() => { setSelectedSubjectId(s._id); setSelectedUnitId(''); }}
                        >
                          {s.imageUrl ? (
                            <img
                              src={resolveAssetUrl(s.imageUrl)}
                              alt=""
                              className="w-10 h-7 rounded object-cover border bg-white shrink-0"
                              onError={(e) => { e.currentTarget.hidden = true; }}
                            />
                          ) : null}
                          <span className="truncate">{s.name}</span>
                        </button>
                        <div className="flex items-center gap-2">
                          <button aria-label="Edit" onClick={() => startEdit('subject', s)} className="p-2 rounded bg-indigo-600 text-white">
                            {/* Pencil icon */}
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 000-1.42l-2.34-2.34a1.003 1.003 0 00-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z"/></svg>
                          </button>
                          <button aria-label="Delete" onClick={() => handleDeleteSubject(s._id)} className="p-2 rounded bg-red-600 text-white">
                            {/* Trash icon */}
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1z"/></svg>
                          </button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
              )}
            </section>

            {/* Units */}
            <section className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-semibold">Units</h3>
                <button
                  type="button"
                  onClick={() => setShowAddUnit(v => !v)}
                  className="w-9 h-9 rounded-full bg-indigo-600 text-white text-lg"
                  title="Add Unit"
                >
                  +
                </button>
              </div>

              {showAddUnit && (
                <form onSubmit={handleCreateUnit} className="mb-4 flex gap-2">
                  <input
                    type="text"
                    placeholder="Unit Name"
                    value={newUnit.name}
                    onChange={(e) => setNewUnit({ name: e.target.value })}
                    className="flex-1 p-2 border rounded"
                  />
                  <button type="submit" className="px-3 py-2 bg-indigo-600 text-white rounded">Add</button>
                  <button type="button" onClick={() => { setShowAddUnit(false); setNewUnit({ name: '' }); }} className="px-3 py-2 border rounded">Cancel</button>
                </form>
              )}

              {!selectedSubjectId || !selectedGradeId ? (
                <p className="text-sm text-gray-600">Select a grade and subject to view units.</p>
              ) : (
                <ul className="space-y-2">
                  {visibleUnits.map(u => (
                    <li key={u._id} className={`px-3 py-2 rounded ${selectedUnitId === u._id ? 'bg-indigo-100 ring-1 ring-indigo-300' : 'hover:bg-indigo-50'}`}>
                      {editing.type === 'unit' && editing.id === u._id ? (
                        <div className="flex items-center gap-2">
                          <input className="flex-1 p-2 border rounded" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                          <button aria-label="Save" onClick={saveEdit} className="p-2 rounded bg-green-600 text-white">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M9 16.2l-3.5-3.5-1.4 1.4L9 19 20.3 7.7l-1.4-1.4z"/></svg>
                          </button>
                          <button aria-label="Cancel" onClick={cancelEdit} className="p-2 rounded bg-gray-200">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M18.3 5.7L12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z"/></svg>
                          </button>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between">
                          <button className="text-sm font-medium text-left flex-1" onClick={() => setSelectedUnitId(u._id)}>{u.name}</button>
                          <div className="flex items-center gap-2">
                            <button aria-label="Edit" onClick={() => startEdit('unit', u)} className="p-2 rounded bg-indigo-600 text-white">
                              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 000-1.42l-2.34-2.34a1.003 1.003 0 00-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z"/></svg>
                            </button>
                            <button aria-label="Delete" onClick={() => handleDeleteUnit(u._id)} className="p-2 rounded bg-red-600 text-white">
                              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1z"/></svg>
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Topics */}
            <section className="bg-white rounded-xl shadow-sm p-6">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-xl font-semibold">Topics</h3>
                <button
                  type="button"
                  onClick={() => setShowAddTopic(v => !v)}
                  className="w-9 h-9 rounded-full bg-indigo-600 text-white text-lg"
                  title="Add Topic"
                >
                  +
                </button>
              </div>

              {showAddTopic && (
                <form onSubmit={handleCreateTopic} className="mb-4 space-y-3">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="Topic Name"
                    value={newTopic.name}
                    onChange={(e) => setNewTopic({ ...newTopic, name: e.target.value })}
                    className="p-2 border rounded"
                  />
                  <input
                    type="url"
                    placeholder="YouTube URL (optional)"
                    value={newTopic.videoUrl}
                    onChange={(e) => setNewTopic({ ...newTopic, videoUrl: e.target.value })}
                    className="p-2 border rounded"
                  />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="px-3 py-2 border rounded cursor-pointer text-sm bg-white hover:bg-gray-50">
                      {topicImageUploading ? 'Uploading…' : 'Upload overview screenshot'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        disabled={topicImageUploading}
                        onChange={(e) => handleTopicOverviewUpload(e.target.files?.[0], 'new')}
                      />
                    </label>
                    <input
                      type="url"
                      placeholder="Or paste image URL"
                      value={newTopic.overviewImageUrl}
                      onChange={(e) => setNewTopic({ ...newTopic, overviewImageUrl: e.target.value })}
                      className="flex-1 min-w-[200px] p-2 border rounded text-sm"
                    />
                  </div>
                  <p className="text-xs text-gray-500">
                    Optional — if left empty, the lesson overview uses the first slide from the topic&apos;s Google Slides automatically.
                  </p>
                  {newTopic.overviewImageUrl && (
                    <img
                      src={resolveAssetUrl(newTopic.overviewImageUrl)}
                      alt="Overview preview"
                      className="max-h-32 rounded border"
                      onError={(e) => { e.currentTarget.hidden = true; }}
                    />
                  )}
                  <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                    <p className="text-xs font-semibold text-amber-800">Final challenge trophy (optional)</p>
                    <p className="text-xs text-amber-700">
                      Used when this is the last topic in the unit — shown in the Final Challenge block instead of the default trophy icon.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <label className="px-3 py-2 border rounded cursor-pointer text-sm bg-white hover:bg-gray-50">
                        {trophyImageUploading ? 'Uploading…' : 'Upload trophy image'}
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          disabled={trophyImageUploading}
                          onChange={(e) => handleTopicTrophyUpload(e.target.files?.[0], 'new')}
                        />
                      </label>
                      <input
                        type="url"
                        placeholder="Or paste trophy image URL"
                        value={newTopic.trophyImageUrl}
                        onChange={(e) => setNewTopic({ ...newTopic, trophyImageUrl: e.target.value })}
                        className="flex-1 min-w-[200px] p-2 border rounded text-sm"
                      />
                    </div>
                    {newTopic.trophyImageUrl && (
                      <img
                        src={resolveAssetUrl(newTopic.trophyImageUrl)}
                        alt="Trophy preview"
                        className="max-h-24 rounded border bg-white"
                        onError={(e) => { e.currentTarget.hidden = true; }}
                      />
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button type="submit" className="px-3 py-2 bg-indigo-600 text-white rounded">Add</button>
                    <button type="button" onClick={() => { setShowAddTopic(false); setNewTopic({ name: '', videoUrl: '', overviewImageUrl: '', trophyImageUrl: '' }); }} className="px-3 py-2 border rounded">Cancel</button>
                  </div>
                </form>
              )}

              {!selectedUnitId ? (
                <p className="text-sm text-gray-600">Select a unit to view topics.</p>
              ) : (
                <ul className="space-y-2">
                  {visibleTopics.map(t => (
                    <li key={t._id} className="px-3 py-2 rounded hover:bg-indigo-50">
                      {editing.type === 'topic' && editing.id === t._id ? (
                        <div className="space-y-2">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                            <input className="p-2 border rounded" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
                            <input className="p-2 border rounded" type="url" placeholder="YouTube URL (optional)" value={editing.videoUrl} onChange={(e) => setEditing({ ...editing, videoUrl: e.target.value })} />
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label className="px-3 py-2 border rounded cursor-pointer text-sm bg-white hover:bg-gray-50">
                              {topicImageUploading ? 'Uploading…' : 'Upload overview screenshot'}
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                disabled={topicImageUploading}
                                onChange={(e) => handleTopicOverviewUpload(e.target.files?.[0], 'edit')}
                              />
                            </label>
                            <input
                              className="flex-1 min-w-[200px] p-2 border rounded text-sm"
                              type="url"
                              placeholder="Or paste image URL"
                              value={editing.overviewImageUrl}
                              onChange={(e) => setEditing({ ...editing, overviewImageUrl: e.target.value })}
                            />
                          </div>
                          <p className="text-xs text-gray-500">
                            Optional — if left empty, the lesson overview uses the first slide from the topic&apos;s Google Slides automatically.
                          </p>
                          {editing.overviewImageUrl && (
                            <img
                              src={resolveAssetUrl(editing.overviewImageUrl)}
                              alt="Overview preview"
                              className="max-h-32 rounded border"
                              onError={(e) => { e.currentTarget.hidden = true; }}
                            />
                          )}
                          {isLastTopic(t._id) && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2">
                              <p className="text-xs font-semibold text-amber-800">Final challenge trophy</p>
                              <p className="text-xs text-amber-700">
                                Shown in the Final Challenge block instead of the default trophy icon.
                              </p>
                              <div className="flex flex-wrap items-center gap-2">
                                <label className="px-3 py-2 border rounded cursor-pointer text-sm bg-white hover:bg-gray-50">
                                  {trophyImageUploading ? 'Uploading…' : 'Upload trophy image'}
                                  <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    disabled={trophyImageUploading}
                                    onChange={(e) => handleTopicTrophyUpload(e.target.files?.[0], 'edit')}
                                  />
                                </label>
                                <input
                                  className="flex-1 min-w-[200px] p-2 border rounded text-sm"
                                  type="url"
                                  placeholder="Or paste trophy image URL"
                                  value={editing.trophyImageUrl}
                                  onChange={(e) => setEditing({ ...editing, trophyImageUrl: e.target.value })}
                                />
                              </div>
                              {editing.trophyImageUrl && (
                                <img
                                  src={resolveAssetUrl(editing.trophyImageUrl)}
                                  alt="Trophy preview"
                                  className="max-h-24 rounded border bg-white"
                                  onError={(e) => { e.currentTarget.hidden = true; }}
                                />
                              )}
                            </div>
                          )}
                          <div className="flex items-center gap-2">
                          <button aria-label="Save" onClick={saveEdit} className="p-2 rounded bg-green-600 text-white">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M9 16.2l-3.5-3.5-1.4 1.4L9 19 20.3 7.7l-1.4-1.4z"/></svg>
                          </button>
                          <button aria-label="Cancel" onClick={cancelEdit} className="p-2 rounded bg-gray-200">
                            <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M18.3 5.7L12 12l6.3 6.3-1.4 1.4L10.6 13.4 4.3 19.7 2.9 18.3 9.2 12 2.9 5.7 4.3 4.3l6.3 6.3 6.3-6.3z"/></svg>
                          </button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {t.overviewImageUrl && (
                              <img
                                src={resolveAssetUrl(t.overviewImageUrl)}
                                alt=""
                                className="w-12 h-12 rounded object-cover border shrink-0"
                                onError={(e) => { e.currentTarget.hidden = true; }}
                              />
                            )}
                            <div className="min-w-0">
                              <div className="text-sm font-medium truncate">{t.name}</div>
                              {isLastTopic(t._id) && (
                                <div className="text-[11px] text-amber-700 font-medium">Final topic · trophy for Final Challenge</div>
                              )}
                            </div>
                            {isLastTopic(t._id) && t.trophyImageUrl && (
                              <img
                                src={resolveAssetUrl(t.trophyImageUrl)}
                                alt="Trophy"
                                className="w-10 h-10 rounded object-contain border border-amber-200 bg-amber-50 shrink-0"
                                onError={(e) => { e.currentTarget.hidden = true; }}
                              />
                            )}
                          </div>
                          <div className="flex items-center gap-2">
                            <button aria-label="Edit" onClick={() => startEdit('topic', t)} className="p-2 rounded bg-indigo-600 text-white">
                              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 000-1.42l-2.34-2.34a1.003 1.003 0 00-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z"/></svg>
                            </button>
                            <button aria-label="Delete" onClick={() => handleDeleteTopic(t._id)} className="p-2 rounded bg-red-600 text-white">
                              <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" className="w-5 h-5"><path d="M16 9v10H8V9h8m-1.5-6h-5l-1 1H5v2h14V4h-3.5l-1-1z"/></svg>
                            </button>
                          </div>
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
          {/* Close content wrapper */}
          </div>
    </AdminPage>
  );
};

export default AdminContentManager;
