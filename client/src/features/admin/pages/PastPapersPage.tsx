// @ts-nocheck
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppLoadingScreen } from '../../../components/AppLoadingScreen';
import { AdminPage } from '../../../ui/layout/AdminPage';
import {
  adminMe,
  createPastPaper,
  deletePastPaper,
  getAdminKeyStages,
  getGrades,
  getPastPapers,
  getSubjects,
  updatePastPaper,
} from '../../../utils/api.js';
import { sortKeyStages } from '../../../utils/keyStages.js';
import {
  deletePastPaperSubject,
  mergePastPaperBoardOptions,
  mergePastPaperNumberOptions,
  mergePastPaperSubjectOptions,
  normalizePastPaperSubjectKey,
  pastPaperSubjectLabel,
  rememberPastPaperBoard,
  rememberPastPaperNumber,
  rememberPastPaperSubject,
  updatePastPaperSubject,
} from '../../../utils/pastPaperSubjects.js';
import { IoAdd, IoChevronDown, IoCreateOutline, IoTrashOutline } from 'react-icons/io5';

const TIERS = ['Higher', 'Foundation'];
const SERIES = ['November', 'June', 'January', 'March', 'October', 'Specimen', 'Practice'];
const PAPER_TYPES = ['Non-calculator', 'Calculator', ''];
const CUSTOM_SUBJECT_VALUE = '__custom__';
const CUSTOM_PAPER_VALUE = '__custom_paper__';
const CUSTOM_BOARD_VALUE = '__custom_board__';

const EMPTY_FORM = {
  gradeId: '',
  subjectId: '',
  subject: '',
  customSubject: '',
  examYear: new Date().getFullYear(),
  series: 'June',
  board: 'General',
  customBoard: '',
  tier: '',
  paperNumber: 'Paper 1',
  customPaperNumber: '',
  paperType: '',
  examPaperUrl: '',
  markSchemeUrl: '',
  walkthroughUrl: '',
  isPublic: true,
};

function paperId(p) {
  return p?._id || p?.id || '';
}

function resolveRefId(ref) {
  if (!ref) return '';
  if (typeof ref === 'object') return ref._id?.toString?.() || ref.id?.toString?.() || '';
  return String(ref);
}

function subjectDisplay(p) {
  const ref = p?.subjectId;
  if (ref && typeof ref === 'object') {
    if (ref.name) return String(ref.name);
    if (ref.key) return pastPaperSubjectLabel(ref.key);
  }
  return pastPaperSubjectLabel(p?.subject) || '—';
}

/** Subject picker with edit/delete actions for admin-created custom subjects. */
function SubjectPicker({
  options,
  value,
  customMode,
  customValue,
  disabled,
  onSelect,
  onStartAdd,
  onCustomValueChange,
  onEditCustom,
  onDeleteCustom,
}) {
  const rootRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [editingKey, setEditingKey] = useState('');
  const [editName, setEditName] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const selected = options.find((s) => s.key === value);
  const triggerLabel = customMode
    ? (customValue?.trim() ? customValue.trim() : 'New custom subject…')
    : (selected?.name || 'Select Subject');

  const beginEdit = (s, e) => {
    e.preventDefault();
    e.stopPropagation();
    setEditingKey(s.key);
    setEditName(s.name || pastPaperSubjectLabel(s.key));
    setOpen(true);
  };

  const commitEdit = async (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    if (!editingKey || saving) return;
    setSaving(true);
    try {
      const ok = await onEditCustom?.(editingKey, editName);
      if (ok !== false) {
        setEditingKey('');
        setEditName('');
      }
    } finally {
      setSaving(false);
    }
  };

  const cancelEdit = (e) => {
    e?.preventDefault?.();
    e?.stopPropagation?.();
    setEditingKey('');
    setEditName('');
  };

  return (
    <div
      ref={rootRef}
      className="relative mt-1"
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          setEditingKey('');
          setOpen(false);
        }
      }}
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-md border bg-white p-2 text-left text-sm disabled:opacity-60"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className={`truncate ${customMode || selected ? 'text-ink' : 'text-ink/50'}`}>
          {triggerLabel}
          {selected?.isCustom && !customMode ? (
            <span className="ml-1 text-xs text-ink/50">(custom)</span>
          ) : null}
        </span>
        <IoChevronDown className="shrink-0 text-ink/40" />
      </button>

      {open ? (
        <div
          className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-md border bg-white py-1 shadow-lg"
          role="menu"
        >
          <button
            type="button"
            className="block w-full px-3 py-2 text-left text-sm text-ink/60 hover:bg-ink/[0.04]"
            onClick={() => {
              onSelect('');
              setOpen(false);
            }}
          >
            Select Subject
          </button>
          {options.filter((s) => s && s.key).map((s) => {
            const isEditing = editingKey === s.key;
            const active = !customMode && value === s.key;
            return (
              <div
                key={s.key}
                role="none"
                className={`flex items-center gap-1 px-2 py-1.5 text-sm ${active ? 'bg-primary/10' : 'hover:bg-ink/[0.04]'}`}
              >
                {isEditing ? (
                  <div className="flex min-w-0 flex-1 items-center gap-1">
                    <input
                      type="text"
                      className="min-w-0 flex-1 rounded border px-2 py-1 text-sm"
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitEdit(e);
                        if (e.key === 'Escape') cancelEdit(e);
                      }}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="rounded bg-primary px-2 py-1 text-xs font-semibold text-white disabled:opacity-60"
                      onClick={commitEdit}
                      disabled={saving}
                    >
                      {saving ? 'Saving…' : 'Save'}
                    </button>
                    <button
                      type="button"
                      className="rounded border px-2 py-1 text-xs"
                      onClick={cancelEdit}
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={active}
                      className="min-w-0 flex-1 truncate px-1 py-1 text-left"
                      onClick={() => {
                        onSelect(s.key);
                        setOpen(false);
                      }}
                    >
                      {s.name}
                      {s.isCustom || !s.subjectId ? (
                        <span className="ml-1 text-xs text-ink/50">(custom)</span>
                      ) : null}
                    </button>
                    {s.isCustom ? (
                      <div className="flex shrink-0 items-center gap-0.5">
                        <button
                          type="button"
                          role="menuitem"
                          title="Edit custom subject"
                          aria-label={`Edit ${s.name}`}
                          className="rounded p-1.5 text-ink/50 hover:bg-sky-50 hover:text-primary"
                          onClick={(e) => beginEdit(s, e)}
                        >
                          <IoCreateOutline className="text-base" />
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          title="Delete custom subject"
                          aria-label={`Delete ${s.name}`}
                          className="rounded p-1.5 text-ink/50 hover:bg-red-50 hover:text-red-600"
                          onClick={(e) => {
                            e.preventDefault();
                            e.stopPropagation();
                            onDeleteCustom?.(s);
                          }}
                        >
                          <IoTrashOutline className="text-base" />
                        </button>
                      </div>
                    ) : null}
                  </>
                )}
              </div>
            );
          })}
          <button
            type="button"
            className="flex w-full items-center gap-1.5 border-t px-3 py-2 text-left text-sm font-medium text-primary hover:bg-primary/5"
            onClick={() => {
              onStartAdd();
              setOpen(false);
            }}
          >
            <IoAdd className="text-base" />
            Add new subject…
          </button>
        </div>
      ) : null}

      {customMode ? (
        <input
          type="text"
          className="mt-2 w-full rounded-md border p-2"
          value={customValue}
          onChange={(e) => onCustomValueChange(e.target.value)}
          placeholder="e.g. English Language, History, Computer Science"
          autoFocus
        />
      ) : null}
    </div>
  );
}

export default function AdminPastPapers() {
  const navigate = useNavigate();
  const formRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [keyStages, setKeyStages] = useState([]);
  const [grades, setGrades] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [selectedKeyStageId, setSelectedKeyStageId] = useState('');
  const [selectedGradeId, setSelectedGradeId] = useState('');
  const [selectedExamYear, setSelectedExamYear] = useState(''); // '' = all years
  const [papers, setPapers] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState('');
  const [subjectMode, setSubjectMode] = useState('list'); // list | custom
  const [paperMode, setPaperMode] = useState('list'); // list | custom
  const [boardMode, setBoardMode] = useState('list'); // list | custom
  const [customSubjectsVersion, setCustomSubjectsVersion] = useState(0);
  const [customPapersVersion, setCustomPapersVersion] = useState(0);
  const [customBoardsVersion, setCustomBoardsVersion] = useState(0);

  const yearOptions = useMemo(() => {
    const current = new Date().getFullYear();
    const start = 2000;
    const end = current + 1;
    const length = Math.max(0, end - start + 1);
    return Array.from({ length }, (_, i) => end - i);
  }, []);

  const gradeNameById = useMemo(
    () => new Map((grades || []).filter(Boolean).map((g) => [g._id, g.name])),
    [grades]
  );

  const paperSubjectHints = useMemo(
    () => (papers || []).filter(Boolean).map((p) => ({
      key: p.subject,
      name: (p.subjectId && typeof p.subjectId === 'object' && p.subjectId.name)
        ? p.subjectId.name
        : pastPaperSubjectLabel(p.subject),
      subjectId: resolveRefId(p.subjectId),
    })),
    [papers]
  );

  const subjectOptions = useMemo(
    () => mergePastPaperSubjectOptions(subjects, paperSubjectHints),
    // customSubjectsVersion forces refresh after remembering a new subject
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [subjects, paperSubjectHints, customSubjectsVersion]
  );

  const paperNumberOptions = useMemo(
    () => mergePastPaperNumberOptions((papers || []).map((p) => p.paperNumber)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [papers, customPapersVersion]
  );

  const boardOptions = useMemo(
    () => mergePastPaperBoardOptions((papers || []).map((p) => p.board)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [papers, customBoardsVersion]
  );

  const pickDefaultSubject = (options) => {
    const first = options[0];
    return {
      subject: first?.key || '',
      subjectId: first?.subjectId || '',
      customSubject: '',
    };
  };

  const applySubjectSelection = (key, options = subjectOptions) => {
    if (key === CUSTOM_SUBJECT_VALUE) {
      setSubjectMode('custom');
      setForm((prev) => ({ ...prev, subject: '', subjectId: '', customSubject: prev.customSubject || '' }));
      return;
    }
    setSubjectMode('list');
    const option = options.find((s) => s.key === key);
    setForm((prev) => ({
      ...prev,
      subject: key,
      subjectId: option?.subjectId || '',
      customSubject: '',
    }));
  };

  /**
   * Past papers store a subject *key*, not a reference, and the picker also builds its options
   * from the keys papers already use. So a custom subject renamed or removed only in localStorage
   * comes straight back from the papers themselves - these helpers keep the saved list and the
   * papers telling the same story.
   */
  const papersUsingCustomSubject = async (key) => {
    const rows = await getPastPapers({}); // every grade and year, not just the current filter
    return (Array.isArray(rows) ? rows : []).filter(
      (p) => normalizePastPaperSubjectKey(p?.subject) === key && !resolveRefId(p?.subjectId)
    );
  };

  const reloadCurrentPapers = () =>
    loadPapers({
      keyStageId: selectedKeyStageId,
      gradeId: selectedGradeId,
      examYear: selectedExamYear,
    }).catch(() => {});

  const handleEditCustomSubject = async (oldKey, newName) => {
    const updated = updatePastPaperSubject(oldKey, newName);
    if (!updated) {
      alert('Could not rename subject. Choose a different name.');
      return false;
    }
    try {
      const affected = await papersUsingCustomSubject(oldKey);
      for (const paper of affected) {
        await updatePastPaper(paper._id, { subject: updated.key });
      }
      if (affected.length) await reloadCurrentPapers();
    } catch (err) {
      alert(err?.message || 'Renamed the saved subject, but some past papers still use the old name.');
    }
    setCustomSubjectsVersion((n) => n + 1);
    if (form.subject === oldKey || normalizePastPaperSubjectKey(form.customSubject) === oldKey) {
      setSubjectMode('list');
      setForm((prev) => ({
        ...prev,
        subject: updated.key,
        subjectId: '',
        customSubject: '',
      }));
    }
    return true;
  };

  const handleDeleteCustomSubject = async (subject) => {
    const label = subject?.name || pastPaperSubjectLabel(subject?.key) || 'this subject';
    let inUse = [];
    try {
      inUse = await papersUsingCustomSubject(subject.key);
    } catch (err) {
      alert(err?.message || 'Could not check which past papers use that subject.');
      return;
    }
    if (inUse.length) {
      const many = inUse.length !== 1;
      alert(`${inUse.length} past paper${many ? 's' : ''} still use${many ? '' : 's'} "${label}".

Delete or move ${many ? 'them' : 'it'} first: while a paper uses the subject it stays in this list, whatever the saved list says.`);
      return;
    }
    if (!confirm(`Remove custom subject "${label}" from the saved list?`)) return;
    if (!deletePastPaperSubject(subject.key)) {
      alert('Could not delete that custom subject.');
      return;
    }
    setCustomSubjectsVersion((n) => n + 1);
    if (form.subject === subject.key) {
      setSubjectMode('list');
      setForm((prev) => ({ ...prev, subject: '', subjectId: '', customSubject: '' }));
    }
  };

  const applyPaperSelection = (value) => {
    if (value === CUSTOM_PAPER_VALUE) {
      setPaperMode('custom');
      setForm((prev) => ({ ...prev, paperNumber: '', customPaperNumber: prev.customPaperNumber || '' }));
      return;
    }
    setPaperMode('list');
    setForm((prev) => ({ ...prev, paperNumber: value, customPaperNumber: '' }));
  };

  const applyBoardSelection = (value) => {
    if (value === CUSTOM_BOARD_VALUE) {
      setBoardMode('custom');
      setForm((prev) => ({ ...prev, board: '', customBoard: prev.customBoard || '' }));
      return;
    }
    setBoardMode('list');
    setForm((prev) => ({ ...prev, board: value, customBoard: '' }));
  };

  const loadSubjectsForGrade = async (gradeId) => {
    if (!gradeId) {
      setSubjects([]);
      return [];
    }
    try {
      const rows = await getSubjects(gradeId);
      const list = (Array.isArray(rows) ? rows : []).filter(Boolean);
      setSubjects(list);
      return list;
    } catch {
      setSubjects([]);
      return [];
    }
  };

  const loadPapers = async (filters) => {
    const rows = await getPastPapers({
      ...(filters.keyStageId ? { keyStageId: filters.keyStageId } : {}),
      ...(filters.gradeId ? { gradeId: filters.gradeId } : {}),
      ...(filters.examYear ? { examYear: filters.examYear } : {}),
    });
    setPapers(Array.isArray(rows) ? rows : []);
  };

  useEffect(() => {
    const init = async () => {
      try {
        const me = await adminMe();
        if (!me?.loggedIn) {
          navigate('/admin/login');
          return;
        }
        const ks = await getAdminKeyStages();
        setKeyStages(sortKeyStages(Array.isArray(ks) ? ks : []));
      } catch {
        navigate('/admin/login');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [navigate]);

  useEffect(() => {
    if (loading) return;
    const run = async () => {
      try {
        const gs = await getGrades(selectedKeyStageId || '');
        setGrades(Array.isArray(gs) ? gs : []);
      } catch {
        setGrades([]);
      }
      if (selectedGradeId) {
        await loadSubjectsForGrade(selectedGradeId);
      } else {
        setSubjects([]);
      }
      await loadPapers({
        keyStageId: selectedKeyStageId,
        gradeId: selectedGradeId,
        examYear: selectedExamYear,
      }).catch(() => setPapers([]));
    };
    run();
  }, [selectedKeyStageId, selectedGradeId, selectedExamYear, loading]);

  const resetForm = (examYearOverride) => {
    const defaults = pickDefaultSubject(subjectOptions);
    setSubjectMode('list');
    setPaperMode('list');
    setBoardMode('list');
    setForm({
      ...EMPTY_FORM,
      examYear: Number(examYearOverride ?? selectedExamYear) || new Date().getFullYear(),
      gradeId: selectedGradeId || '',
      subject: defaults.subject,
      subjectId: defaults.subjectId,
      customSubject: '',
      board: boardOptions[0] || 'General',
      customBoard: '',
      paperNumber: paperNumberOptions[0] || 'Paper 1',
      customPaperNumber: '',
    });
    setEditingId('');
  };

  const handleKeyStageChange = async (ksId) => {
    setSelectedKeyStageId(ksId);
    setSelectedGradeId('');
    setSubjects([]);
    setSubjectMode('list');
    setPaperMode('list');
    setBoardMode('list');
    setForm({
      ...EMPTY_FORM,
      examYear: Number(selectedExamYear) || new Date().getFullYear(),
      subject: '',
      subjectId: '',
      customSubject: '',
      board: 'General',
      customBoard: '',
      paperNumber: 'Paper 1',
      customPaperNumber: '',
    });
    setEditingId('');
    try {
      const gs = await getGrades(ksId || '');
      setGrades(Array.isArray(gs) ? gs : []);
    } catch {
      setGrades([]);
    }
  };

  const handleGradeChange = async (gradeId) => {
    setSelectedGradeId(gradeId);
    setEditingId('');
    const list = await loadSubjectsForGrade(gradeId);
    const options = mergePastPaperSubjectOptions(list, paperSubjectHints);
    const defaults = pickDefaultSubject(options);
    setSubjectMode('list');
    setPaperMode('list');
    setBoardMode('list');
    setForm({
      ...EMPTY_FORM,
      examYear: Number(selectedExamYear) || new Date().getFullYear(),
      gradeId: gradeId || '',
      subject: defaults.subject,
      subjectId: defaults.subjectId,
      customSubject: '',
      board: boardOptions[0] || 'General',
      customBoard: '',
      paperNumber: paperNumberOptions[0] || 'Paper 1',
      customPaperNumber: '',
    });
  };

  const handleFormGradeChange = async (gradeId) => {
    const list = await loadSubjectsForGrade(gradeId);
    const options = mergePastPaperSubjectOptions(list, paperSubjectHints);
    const defaults = pickDefaultSubject(options);
    setSubjectMode('list');
    setForm((prev) => ({
      ...prev,
      gradeId,
      subject: defaults.subject,
      subjectId: defaults.subjectId,
      customSubject: '',
    }));
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const gradeId = form.gradeId || selectedGradeId;
    if (!gradeId) {
      alert('Select a grade from Subject Management first');
      return;
    }

    const isCustom = subjectMode === 'custom';
    const rawSubject = isCustom ? form.customSubject : form.subject;
    const subject = normalizePastPaperSubjectKey(rawSubject);
    if (!subject) {
      alert(isCustom ? 'Enter a subject name' : 'Select a subject');
      return;
    }

    const isCustomPaper = paperMode === 'custom';
    const paperNumber = String(isCustomPaper ? form.customPaperNumber : form.paperNumber).trim();
    if (!paperNumber) {
      alert(isCustomPaper ? 'Enter a paper name' : 'Select a paper');
      return;
    }

    const isCustomBoard = boardMode === 'custom';
    const board = String(isCustomBoard ? form.customBoard : form.board).trim();
    if (!board) {
      alert(isCustomBoard ? 'Enter an exam board name' : 'Select an exam board');
      return;
    }

    const matched = subjectOptions.find((s) => s.key === subject);
    const subjectId = isCustom ? null : (form.subjectId || matched?.subjectId || null);

    setSaving(true);
    try {
      if (isCustom || !subjectId) {
        rememberPastPaperSubject(form.customSubject || rawSubject);
        setCustomSubjectsVersion((n) => n + 1);
      }
      if (isCustomPaper || !paperNumberOptions.some((p) => p.toLowerCase() === paperNumber.toLowerCase())) {
        rememberPastPaperNumber(paperNumber);
        setCustomPapersVersion((n) => n + 1);
      }
      if (isCustomBoard || !boardOptions.some((b) => b.toLowerCase() === board.toLowerCase())) {
        rememberPastPaperBoard(board);
        setCustomBoardsVersion((n) => n + 1);
      }
      const payload = {
        ...form,
        gradeId,
        keyStageId: selectedKeyStageId || undefined,
        subject,
        subjectId: subjectId || null,
        paperNumber,
        board,
        isPublic: form.isPublic !== false,
        examYear: Number(form.examYear || selectedExamYear),
      };
      delete payload.customSubject;
      delete payload.customPaperNumber;
      delete payload.customBoard;
      if (editingId) {
        await updatePastPaper(editingId, payload);
      } else {
        await createPastPaper(payload);
      }
      const savedYear = String(payload.examYear || selectedExamYear);
      setSelectedExamYear(savedYear);
      await loadPapers({
        keyStageId: selectedKeyStageId,
        gradeId: selectedGradeId,
        examYear: savedYear,
      });
      resetForm(savedYear);
    } catch (err) {
      alert(err?.message || 'Failed to save past paper');
    } finally {
      setSaving(false);
    }
  };

  const handleEdit = async (paper) => {
    const id = paperId(paper);
    const gradeId = resolveRefId(paper.gradeId);
    const subjectId = resolveRefId(paper.subjectId);
    const ksFromGrade = resolveRefId(paper.gradeId?.keyStageId);
    const subjectKey = normalizePastPaperSubjectKey(
      paper.subject || paper.subjectId?.key || paper.subjectId?.name || ''
    );

    if (ksFromGrade && ksFromGrade !== selectedKeyStageId) {
      setSelectedKeyStageId(ksFromGrade);
      try {
        const gs = await getGrades(ksFromGrade);
        setGrades(Array.isArray(gs) ? gs : []);
      } catch {
        setGrades([]);
      }
    }
    if (gradeId) {
      setSelectedGradeId(gradeId);
    }

    const list = gradeId ? await loadSubjectsForGrade(gradeId) : subjects;
    const options = mergePastPaperSubjectOptions(list, [
      ...paperSubjectHints,
      { key: subjectKey, name: paper.subjectId?.name || pastPaperSubjectLabel(subjectKey), subjectId },
    ]);
    const matched = options.find((s) => s.key === subjectKey)
      || options.find((s) => s.subjectId && s.subjectId === subjectId);

    const useCustom = !matched && Boolean(subjectKey);
    const paperLabel = String(paper.paperNumber || '').trim() || 'Paper 1';
    const paperKnown = paperNumberOptions.some((p) => p.toLowerCase() === paperLabel.toLowerCase())
      || ['Paper 1', 'Paper 2', 'Paper 3'].includes(paperLabel);
    const boardLabel = String(paper.board || '').trim() || 'General';
    const boardKnown = boardOptions.some((b) => b.toLowerCase() === boardLabel.toLowerCase());
    setSubjectMode(useCustom ? 'custom' : 'list');
    setPaperMode(paperKnown ? 'list' : 'custom');
    setBoardMode(boardKnown ? 'list' : 'custom');
    setEditingId(id);
    setForm({
      gradeId: gradeId || selectedGradeId || '',
      subject: matched?.key || (useCustom ? '' : subjectKey),
      subjectId: matched?.subjectId || subjectId || '',
      customSubject: useCustom
        ? (paper.subjectId?.name || pastPaperSubjectLabel(subjectKey) || subjectKey)
        : '',
      examYear: paper.examYear || paper.year || selectedExamYear,
      series: paper.series || 'June',
      board: boardKnown ? boardLabel : '',
      customBoard: boardKnown ? '' : boardLabel,
      tier: paper.tier || '',
      paperNumber: paperKnown ? paperLabel : '',
      customPaperNumber: paperKnown ? '' : paperLabel,
      paperType: paper.paperType || '',
      examPaperUrl: paper.examPaperUrl || paper.url || '',
      markSchemeUrl: paper.markSchemeUrl || '',
      walkthroughUrl: paper.walkthroughUrl || '',
      isPublic: paper.isPublic !== false,
    });
    requestAnimationFrame(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const handleDelete = async (paper) => {
    const id = paperId(paper);
    if (!id) return;
    const label = `${subjectDisplay(paper)} ${paper.board || ''} ${paper.series || ''} ${paper.examYear || paper.year || ''}`.trim();
    if (!confirm(`Delete past paper "${label || id}"?`)) return;
    try {
      await deletePastPaper(id);
      await loadPapers({
        keyStageId: selectedKeyStageId,
        gradeId: selectedGradeId,
        examYear: selectedExamYear,
      });
      if (editingId === id) resetForm();
    } catch (err) {
      alert(err?.message || 'Delete failed');
    }
  };

  return (
    <AdminPage title="Past Papers" description="Uses grades and subjects from Subject Management">

<div className="p-6 max-w-6xl mx-auto space-y-6">
          <div className="grid sm:grid-cols-3 gap-4 bg-white border rounded-xl p-4 shadow-sm">
            <label className="block">
              <span className="text-sm font-medium">Key Stage</span>
              <select
                className="mt-1 p-2 border w-full rounded-md bg-white"
                value={selectedKeyStageId}
                onChange={(e) => handleKeyStageChange(e.target.value)}
              >
                <option value="">Select Key Stage</option>
                {(keyStages || []).map((ks) => (
                  <option key={ks._id || ks.id} value={ks._id || ks.id}>{ks.name}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-sm font-medium">Grade</span>
              <select
                className="mt-1 p-2 border w-full rounded-md bg-white"
                value={selectedGradeId}
                onChange={(e) => handleGradeChange(e.target.value)}
                disabled={!selectedKeyStageId}
              >
                <option value="">Select Grade</option>
                {grades.map((g) => (
                  <option key={g._id} value={g._id}>{g.name}</option>
                ))}
              </select>
              <p className="text-xs text-ink/60 mt-1">Same grades as Subject Management.</p>
            </label>
            <label className="block">
              <span className="text-sm font-medium">Exam Year</span>
              <select
                className="mt-1 p-2 border w-full rounded-md bg-white"
                value={selectedExamYear}
                onChange={(e) => setSelectedExamYear(e.target.value)}
              >
                <option value="">All years</option>
                {yearOptions.map((y) => (
                  <option key={y} value={String(y)}>{y}</option>
                ))}
              </select>
            </label>
          </div>

          {!selectedKeyStageId && (
            <p className="text-sm text-ink/60 bg-white border rounded-lg p-4">
              Select a key stage, then choose a grade — the same grades you manage under Content Manager → Subject Management.
            </p>
          )}

          <section className="bg-white border rounded-xl shadow overflow-hidden">
            <div className="px-4 py-3 border-b bg-ink/5 flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold">Past papers ({papers.length})</span>
              <button
                type="button"
                onClick={resetForm}
                disabled={!selectedGradeId}
                className="text-sm font-medium text-primary hover:underline disabled:text-ink/30 disabled:no-underline"
              >
                + Add new paper
              </button>
            </div>
            {loading ? (
              <AppLoadingScreen variant="section" />
            ) : papers.length === 0 ? (
              <p className="p-4 text-sm text-ink/60">
                {selectedGradeId
                  ? (selectedExamYear
                    ? `No papers yet for this grade and exam year (${selectedExamYear}).`
                    : 'No papers yet for this grade.')
                  : 'Select a grade to view or add past papers.'}
              </p>
            ) : (
              <div className="overflow-auto">
                <table className="min-w-full text-sm">
                  <thead className="bg-ink/5 text-left">
                    <tr>
                      <th className="p-3">Grade</th>
                      <th className="p-3">Subject</th>
                      <th className="p-3">Board</th>
                      <th className="p-3">Series</th>
                      <th className="p-3">Paper</th>
                      <th className="p-3">Tier</th>
                      <th className="p-3">Public</th>
                      <th className="p-3 min-w-[140px]">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {papers.filter(Boolean).map((p, idx) => {
                      const id = paperId(p);
                      const isEditing = editingId === id;
                      const gradeName = (p.gradeId && typeof p.gradeId === 'object' && p.gradeId.name)
                        || gradeNameById.get(resolveRefId(p.gradeId))
                        || '—';
                      return (
                        <tr
                          key={id || `paper-${idx}`}
                          className={`border-t ${isEditing ? 'bg-primary/5 ring-1 ring-inset ring-primary/20' : 'hover:bg-ink/[0.02]'}`}
                        >
                          <td className="p-3">{String(gradeName)}</td>
                          <td className="p-3">{String(subjectDisplay(p))}</td>
                          <td className="p-3">{String(p.board || '—')}</td>
                          <td className="p-3">{`${String(p.series || '')} ${String(p.examYear || p.year || '')}`.trim() || '—'}</td>
                          <td className="p-3">{String(p.paperNumber || '')}{p.paperType ? ` · ${String(p.paperType)}` : ''}</td>
                          <td className="p-3">{String(p.tier || '—')}</td>
                          <td className="p-3">{p.isPublic !== false ? 'Yes' : 'No'}</td>
                          <td className="p-3">
                            <div className="flex flex-wrap gap-2">
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition"
                                onClick={() => handleEdit(p)}
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-md bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition"
                                onClick={() => handleDelete(p)}
                              >
                                Delete
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <form ref={formRef} onSubmit={handleSave} className="bg-white border rounded-xl shadow p-6 space-y-4 scroll-mt-6">
            {editingId ? (
              <div className="rounded-lg bg-primary/10 border border-primary/20 px-4 py-2 text-sm text-primary font-medium">
                Editing selected paper — make changes below, then click Update Paper, or Cancel to stop.
              </div>
            ) : null}

            <h3 className="text-lg font-semibold">{editingId ? 'Edit Past Paper' : 'Add Past Paper'}</h3>

            {!selectedGradeId && !form.gradeId && (
              <p className="text-sm text-amber-700 bg-amber-50 border border-amber-100 rounded-lg px-3 py-2">
                Select a key stage and grade above before adding a paper.
              </p>
            )}

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              <label className="block">
                <span className="text-sm">Grade</span>
                <select
                  className="mt-1 p-2 border w-full rounded-md bg-white"
                  value={form.gradeId}
                  onChange={(e) => handleFormGradeChange(e.target.value)}
                  disabled={!grades.length}
                >
                  <option value="">Select Grade</option>
                  {grades.map((g) => (
                    <option key={g._id} value={g._id}>{g.name}</option>
                  ))}
                </select>
              </label>
              <label className="block sm:col-span-2 lg:col-span-1">
                <span className="text-sm">Subject</span>
                <SubjectPicker
                  options={subjectOptions}
                  value={form.subject}
                  customMode={subjectMode === 'custom'}
                  customValue={form.customSubject}
                  disabled={!form.gradeId && !selectedGradeId}
                  onSelect={(key) => applySubjectSelection(key)}
                  onStartAdd={() => applySubjectSelection(CUSTOM_SUBJECT_VALUE)}
                  onCustomValueChange={(v) => setForm({ ...form, customSubject: v })}
                  onEditCustom={handleEditCustomSubject}
                  onDeleteCustom={handleDeleteCustomSubject}
                />
                <p className="text-xs text-ink/60 mt-1">
                  Pick a grade subject, or add your own (past papers only — not Content Manager). Custom subjects can be edited or deleted with the icons.
                </p>
              </label>
              <label className="block">
                <span className="text-sm">Exam Year</span>
                <select className="mt-1 p-2 border w-full rounded-md bg-white" value={String(form.examYear || '')} onChange={(e) => setForm({ ...form, examYear: Number(e.target.value) })}>
                  {yearOptions.map((y) => (
                    <option key={y} value={String(y)}>{y}</option>
                  ))}
                </select>
              </label>
              <label className="block">
                <span className="text-sm">Exam Board</span>
                <select
                  className="mt-1 p-2 border w-full rounded-md bg-white"
                  value={boardMode === 'custom' ? CUSTOM_BOARD_VALUE : form.board}
                  onChange={(e) => applyBoardSelection(e.target.value)}
                >
                  {boardOptions.map((b) => (
                    <option key={b} value={b}>{b}</option>
                  ))}
                  <option value={CUSTOM_BOARD_VALUE}>+ Add new exam board…</option>
                </select>
                {boardMode === 'custom' ? (
                  <input
                    type="text"
                    className="mt-2 p-2 border w-full rounded-md"
                    value={form.customBoard}
                    onChange={(e) => setForm({ ...form, customBoard: e.target.value })}
                    placeholder="e.g. Pearson, Cambridge, CCEA"
                    autoFocus
                  />
                ) : null}
              </label>
              <label className="block">
                <span className="text-sm">Series</span>
                <select className="mt-1 p-2 border w-full rounded-md bg-white" value={form.series} onChange={(e) => setForm({ ...form, series: e.target.value })}>
                  {SERIES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-sm">Tier</span>
                <select className="mt-1 p-2 border w-full rounded-md bg-white" value={form.tier} onChange={(e) => setForm({ ...form, tier: e.target.value })}>
                  <option value="">—</option>
                  {TIERS.map((t) => <option key={t} value={t}>{t}</option>)}
                </select>
              </label>
              <label className="block">
                <span className="text-sm">Paper</span>
                <select
                  className="mt-1 p-2 border w-full rounded-md bg-white"
                  value={paperMode === 'custom' ? CUSTOM_PAPER_VALUE : form.paperNumber}
                  onChange={(e) => applyPaperSelection(e.target.value)}
                >
                  {paperNumberOptions.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                  <option value={CUSTOM_PAPER_VALUE}>+ Add new paper…</option>
                </select>
                {paperMode === 'custom' ? (
                  <input
                    type="text"
                    className="mt-2 p-2 border w-full rounded-md"
                    value={form.customPaperNumber}
                    onChange={(e) => setForm({ ...form, customPaperNumber: e.target.value })}
                    placeholder="e.g. AS-Paper 1, Paper 3A"
                    autoFocus
                  />
                ) : null}
              </label>
              <label className="block">
                <span className="text-sm">Paper Type</span>
                <select className="mt-1 p-2 border w-full rounded-md bg-white" value={form.paperType} onChange={(e) => setForm({ ...form, paperType: e.target.value })}>
                  {PAPER_TYPES.map((p) => <option key={p || 'none'} value={p}>{p || '—'}</option>)}
                </select>
              </label>
            </div>

            <div className="grid sm:grid-cols-1 gap-3">
              <label className="block">
                <span className="text-sm">Exam Paper PDF URL</span>
                <input type="url" className="mt-1 p-2 border w-full rounded-md" value={form.examPaperUrl} onChange={(e) => setForm({ ...form, examPaperUrl: e.target.value })} placeholder="https://..." />
              </label>
              <label className="block">
                <span className="text-sm">Mark Scheme PDF URL</span>
                <input type="url" className="mt-1 p-2 border w-full rounded-md" value={form.markSchemeUrl} onChange={(e) => setForm({ ...form, markSchemeUrl: e.target.value })} placeholder="https://..." />
              </label>
              <label className="block">
                <span className="text-sm">Walkthrough YouTube URL</span>
                <input type="url" className="mt-1 p-2 border w-full rounded-md" value={form.walkthroughUrl} onChange={(e) => setForm({ ...form, walkthroughUrl: e.target.value })} placeholder="https://youtube.com/..." />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-sm">
              <input type="checkbox" checked={!!form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} />
              Visible on public Past Papers page
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={saving || (!form.gradeId && !selectedGradeId)}
                className="px-4 py-2 rounded bg-blue-600 text-white disabled:opacity-60 font-medium"
              >
                {saving ? 'Saving…' : editingId ? 'Update Paper' : 'Add Paper'}
              </button>
              {editingId && (
                <button type="button" onClick={resetForm} className="px-4 py-2 rounded border font-medium">
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>
    </AdminPage>
  );
}
