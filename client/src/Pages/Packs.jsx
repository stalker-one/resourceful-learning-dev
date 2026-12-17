import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getStudyPacks, getPublicKeyStages, getSkillQuestSubjects } from '../utils/api.js';
import { subjects as subjectMetaData } from '../data/subjects.js';
import SkillQuestPage from '../features/skill-quest/pages/SkillQuestPage';
import { AppLoadingScreen } from '../components/AppLoadingScreen';
import AdPromo from '../components/AdPromo.jsx';
import { ComingSoonHero } from '../components/ComingSoonHero';
import { ResourcesHub } from '../features/resources-hub/ResourcesHub';
import { isHubComingSoon } from '../features/resources-hub/copy';
import {
  getKeyStageId,
  sortKeyStages,
  isComingSoonKeyStage,
  isComingSoonKeyStageId,
  inferKeyStageIdFromGradeName,
  findKeyStage,
  resolveKeyStageId,
  getGradesForKeyStage,
  KEY_STAGE_IDS,
} from '../utils/keyStages.js';

export default function Packs() {
  const [packs, setPacks] = useState([]);
  const [allPacks, setAllPacks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [keyStages, setKeyStages] = useState([]);
  const [selectedKeyStageId, setSelectedKeyStageId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [activeSubjectLabel, setActiveSubjectLabel] = useState('');
  const [params, setParams] = useSearchParams();
  const [subjectOptionsState, setSubjectOptionsState] = useState([]);
  const navigate = useNavigate();
  const forceSkillQuestView = params.get('view') === 'skillquest';

  const load = async (g, s) => {
    setLoading(true); setError('');
    try {
      const rows = await getStudyPacks(g || '', s || '');
      setPacks(Array.isArray(rows) ? rows : []);
    } catch (err) {
      setError('Failed to load packs');
    } finally {
      setLoading(false);
    }
  };

  // React to URL search param changes (including initial mount)
  useEffect(() => {
    const ksHint = params.get('keyStage') || '';
    const g = params.get('grade') || '';
    const s = params.get('subject') || '';
    const sl = params.get('subjectLabel') || '';
    const resolvedKs = keyStages.length ? resolveKeyStageId(keyStages, ksHint) : ksHint;
    setSelectedKeyStageId(resolvedKs);
    setGradeId(g);
    setSubjectId(s);
    setActiveSubjectLabel(sl);
    setSearchTerm(params.get('q') || '');
    load(g, s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params, keyStages]);

  // Fetch all packs once and load key stages
  useEffect(() => {
    const init = async () => {
      try {
        const ks = await getPublicKeyStages();
        const list = Array.isArray(ks) ? ks : [];
        const ordered = sortKeyStages(list);
        setKeyStages(ordered);
        const initialKs = params.get('keyStage') || '';
        const resolvedKs = ordered.length ? resolveKeyStageId(ordered, initialKs) : initialKs;
        setSelectedKeyStageId(resolvedKs);
      } catch {}
      try {
        const rows = await getStudyPacks('', '');
        setAllPacks(Array.isArray(rows) ? rows : []);
      } catch {}
    };
    init();
  }, []);

  // Auto-select first grade when key stage is set but grade is missing
  useEffect(() => {
    if (!selectedKeyStageId || !keyStages.length || gradeId) return;
    const grades = getGradesForKeyStage(keyStages, selectedKeyStageId);
    const firstGradeId = grades[0]?.id;
    if (!firstGradeId) return;
    setGradeId(firstGradeId);
    const next = new URLSearchParams(params);
    next.set('keyStage', selectedKeyStageId);
    next.set('grade', firstGradeId);
    setParams(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedKeyStageId, keyStages, gradeId]);

  // Load subjects for selected grade from server
  useEffect(() => {
    const run = async () => {
      try {
        if (!gradeId) { setSubjectOptionsState([]); return; }
        const res = await getSkillQuestSubjects(gradeId);
        const list = Array.isArray(res?.subjects) ? res.subjects : [];
        const opts = list.map(s => ({ id: s.id, name: s.name }));
        setSubjectOptionsState(opts);
      } catch {
        setSubjectOptionsState([]);
      }
    };
    run();
  }, [gradeId]);

  

  const gradeOptions = useMemo(() => {
    const grades = getGradesForKeyStage(keyStages, selectedKeyStageId);
    return grades.map(g => ({ id: g.id, name: g.name }));
  }, [keyStages, selectedKeyStageId]);
  const subjectOptions = useMemo(() => subjectOptionsState, [subjectOptionsState]);

  

  // Client-side search filter (title, subject name, grade name)
  const filteredPacks = useMemo(() => {
    const term = (searchTerm || '').trim().toLowerCase();
    const subjLabelLower = (activeSubjectLabel || '').trim().toLowerCase();
    return (Array.isArray(packs) ? packs : []).filter(p => {
      const title = (p.title || '').toLowerCase();
      const subj = (p.subject?.name || '').toLowerCase();
      const grade = (p.grade?.name || '').toLowerCase();
      const termMatch = term ? (title.includes(term) || subj.includes(term) || grade.includes(term)) : true;
      const labelMatch = subjLabelLower ? subj.includes(subjLabelLower) : true;
      const gradeMatch = gradeId ? (p.grade?.id === gradeId) : true;
      return termMatch && labelMatch && gradeMatch;
    });
  }, [packs, searchTerm, activeSubjectLabel]);

  const matchGradeByLabel = (label) => {
    const lower = (label || '').toLowerCase();
    const g = gradeOptions.find(x => (x.name || '').toLowerCase().includes(lower));
    return g?.id || '';
  };

  const matchSubjectByLabel = (label) => {
    const lower = (label || '').toLowerCase();
    const s = subjectOptions.find(x => (x.name || '').toLowerCase().includes(lower));
    return s?.id || '';
  };

  const subjectMeta = useMemo(() => ({
    'Maths': { desc: 'Practice worksheets, quizzes, and topic guides.', bg: 'from-sky-50 to-sky-100', icon: 'text-sky-500' },
    'English': { desc: 'Reading, writing, and literature lessons.', bg: 'from-amber-50 to-amber-100', icon: 'text-amber-500' },
    'Science': { desc: 'Experiments, topics, and printable study packs.', bg: 'from-green-50 to-green-100', icon: 'text-green-500' },
    'Geography': { desc: 'Explore maps, environments, and climate topics.', bg: 'from-teal-50 to-teal-100', icon: 'text-teal-500' },
    'History': { desc: 'Discover key events, figures, and timelines.', bg: 'from-rose-50 to-rose-100', icon: 'text-rose-500' },
    'ICT': { desc: 'Learn coding, digital safety, and computing basics.', bg: 'from-blue-50 to-blue-100', icon: 'text-blue-500' },
    'Languages': { desc: 'Practice vocabulary and grammar interactively.', bg: 'from-purple-50 to-purple-100', icon: 'text-purple-500' },
    'Art & Design': { desc: 'Creative projects and visual inspiration tasks.', bg: 'from-pink-50 to-pink-100', icon: 'text-pink-500' },
  }), []);
  const subjectNameOptions = useMemo(() => {
    const labels = subjectMetaData.map(s => s.label);
    const present = new Set();
    const ksGradeIds = new Set(gradeOptions.map(g => g.id));
    (Array.isArray(allPacks) ? allPacks : []).forEach(p => {
      if (selectedKeyStageId && !ksGradeIds.has(p.grade?.id)) return;
      const subjName = (p.subject?.name || '').toLowerCase();
      labels.forEach(lbl => { if (subjName.includes(lbl.toLowerCase())) present.add(lbl); });
    });
    return Array.from(present);
  }, [allPacks, selectedKeyStageId, gradeOptions]);

  const gradeSummaries = useMemo(() => {
    const byGrade = new Map();
    (Array.isArray(allPacks) ? allPacks : []).forEach(p => {
      const id = p.grade?.id;
      if (!id) return;
      const name = p.grade?.name || '';
      const entry = byGrade.get(id) || { id, name, count: 0 };
      entry.count += 1;
      byGrade.set(id, entry);
    });
    return Array.from(byGrade.values());
  }, [allPacks]);

  const gradeMeta = (idx) => {
    const palettes = [
      { bg: 'from-rose-50 to-rose-100', icon: 'text-rose-500' },
      { bg: 'from-purple-50 to-purple-100', icon: 'text-purple-500' },
      { bg: 'from-amber-50 to-amber-100', icon: 'text-amber-500' },
      { bg: 'from-primary/10 to-secondary/10', icon: 'text-primary' },
    ];
    return palettes[idx % palettes.length];
  };

  const gradesForActiveSubject = useMemo(() => {
    if (!activeSubjectLabel) return [];
    const byGrade = new Map();
    (Array.isArray(allPacks) ? allPacks : []).forEach(p => {
      const subjName = (p.subject?.name || '').toLowerCase();
      if (subjName.includes(activeSubjectLabel.toLowerCase()) && p.grade?.id) {
        byGrade.set(p.grade.id, p.grade.name || '');
      }
    });
    return Array.from(byGrade.entries()).map(([id, name]) => ({ id, name }));
  }, [allPacks, activeSubjectLabel]);

  const activeGradeName = useMemo(() => gradeOptions.find(g => g.id === gradeId)?.name || '', [gradeOptions, gradeId]);
  const activeGradeIndex = useMemo(() => gradeOptions.findIndex(g => g.id === gradeId), [gradeOptions, gradeId]);
  const activeGradePalette = activeGradeIndex === 0 ? 'bg-rose-600' : activeGradeIndex === 1 ? 'bg-purple-600' : activeGradeIndex === 2 ? 'bg-amber-500' : 'bg-primary';

  const selectedKeyStage = useMemo(
    () => findKeyStage(keyStages, selectedKeyStageId),
    [keyStages, selectedKeyStageId]
  );
  const selectedKeyStageComingSoon = useMemo(
    () => isComingSoonKeyStageId(selectedKeyStageId) || isComingSoonKeyStage(selectedKeyStage),
    [selectedKeyStageId, selectedKeyStage]
  );

  // Map common grade names to key stage IDs for Subject page navigation
  const inferKeyStageId = (gradeName) => inferKeyStageIdFromGradeName(gradeName);
  const toSubjectHref = (p) => {
    const ksId = inferKeyStageId(p?.grade?.name) || selectedKeyStageId || '';
    const subjectLabel = p?.subject?.name || '';
    const qs = new URLSearchParams({ subjectLabel, ...(ksId ? { keyStage: ksId } : {}) }).toString();
    return `/subject?${qs}`;
  };

  const applyFilters = async (g, s) => {
    setGradeId(g);
    setSubjectId(s);
    const next = {};
    if (activeSubjectLabel) next.subjectLabel = activeSubjectLabel;
    if (selectedKeyStageId) next.keyStage = selectedKeyStageId;
    if (g) next.grade = g;
    if (s) next.subject = s;
    setParams(next);
    await load(g, s);
  };

  const applyKeyStage = (id, ks) => {
    if (isHubComingSoon(ks) || isComingSoonKeyStage(ks) || isComingSoonKeyStageId(id)) {
      navigate('/coming-soon');
      return;
    }
    const grades = getGradesForKeyStage(keyStages, id);
    const firstGradeId = grades[0]?.id || '';
    setSelectedKeyStageId(id);
    setGradeId(firstGradeId);
    setSubjectId('');
    setActiveSubjectLabel('');
    setSubjectOptionsState([]);
    const next = { keyStage: id };
    if (firstGradeId) next.grade = firstGradeId;
    setParams(next);
  };

  const applySubject = async (label) => {
    setActiveSubjectLabel(label);
    setGradeId('');
    setSubjectId('');
    // Navigate to subject page with current key stage if present
    const qs = new URLSearchParams({ subjectLabel: label, ...(selectedKeyStageId ? { keyStage: selectedKeyStageId } : {}) }).toString();
    navigate(`/subject?${qs}`);
  };

  // Prefer certain subjects when jumping straight into a grade
  const DEFAULT_SUBJECT_ORDER = ['Maths', 'English', 'Science', 'Geography', 'History', 'ICT', 'Languages', 'Art & Design'];
  const pickPackForGrade = (list) => {
    if (!Array.isArray(list) || list.length === 0) return null;
    for (const subj of DEFAULT_SUBJECT_ORDER) {
      const found = list.find(p => (p.subject?.name || '').toLowerCase().includes(subj.toLowerCase()));
      if (found) return found;
    }
    return list[0];
  };

  const handleGradeClick = async (gId) => {
    // Update local state and URL params for consistency
    setGradeId(gId);
    setSubjectId('');
    setActiveSubjectLabel('');
    const next = { ...(selectedKeyStageId ? { keyStage: selectedKeyStageId } : {}), grade: gId };
    setParams(next);
    // Try to find a representative pack from preloaded list
    let list = (Array.isArray(allPacks) ? allPacks : []).filter(p => (p.grade?.id === gId) || (p.grade?._id === gId));
    if (!list.length) {
      try { list = await getStudyPacks(gId, ''); } catch { list = []; }
    }
    const target = pickPackForGrade(list);
    if (target?.id || target?._id) { navigate(`/packs/${target.id || target._id}`); return; }

    // No pack found by grade alone — try subjects for this grade in priority order
    try {
      const res = await getSkillQuestSubjects(gId);
      const listSubjects = Array.isArray(res?.subjects) ? res.subjects : (Array.isArray(res) ? res : []);
      // Build priority: favorites first, then the rest
      const favs = DEFAULT_SUBJECT_ORDER.map(n => listSubjects.find(s => (s?.name || '').toLowerCase().includes(n.toLowerCase()))).filter(Boolean);
      const others = listSubjects.filter(s => !favs.includes(s));
      const candidates = [...favs, ...others];
      for (const s of candidates) {
        try {
          const rows = await getStudyPacks(gId, s.id || s._id);
          if (Array.isArray(rows) && rows.length) { navigate(`/packs/${rows[0].id || rows[0]._id}`); return; }
        } catch {}
      }
    } catch {}

    // Final fallback: stay on Packs page with the selected grade; empty state will inform users.
    return;
  };

  return (
    <div className="bg-surface-muted min-h-screen">
      <section className="relative pb-12 sm:pb-16 overflow-hidden min-h-screen">
        {(forceSkillQuestView || selectedKeyStageId) && !selectedKeyStageComingSoon ? (
          <div className="relative z-10 w-full pt-24 sm:pt-28">
            <SkillQuestPage keyStageId={selectedKeyStageId} initialGradeId={gradeId} showHero={false} />
            <div className="mt-10 px-4 sm:px-6 lg:px-8 max-w-[1400px] mx-auto">
              <AdPromo />
            </div>
          </div>
        ) : (
        <div className="relative z-10">
          {!forceSkillQuestView && !selectedKeyStageId && !gradeId && !activeSubjectLabel && (
            <ResourcesHub
              keyStages={keyStages}
              searchTerm={searchTerm}
              onSearch={setSearchTerm}
              onSelectStage={applyKeyStage}
            />
          )}

          <div className={`max-w-6xl mx-auto px-4 ${selectedKeyStageComingSoon ? 'pt-24' : ''}`}>


          


         


          {(selectedKeyStageId || searchTerm || activeSubjectLabel) && loading && (
            <AppLoadingScreen variant="section" />
          )}
          {(selectedKeyStageId || searchTerm || activeSubjectLabel) && error && (
            <div className="mt-8 text-center text-red-600 text-md">Oops! {error}. Please try again.</div>
          )}

          {((activeSubjectLabel || (searchTerm || '').trim()) && (Array.isArray(filteredPacks) ? filteredPacks.length > 0 : false)) && (
            <div className="mt-10 mb-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
              {(Array.isArray(filteredPacks) ? filteredPacks : []).map((p, idx) => (
                <div key={p.id} className="group relative rounded-2xl bg-white/70 border border-ink/10 p-5 shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 ease-in-out overflow-hidden">
                  <div className="absolute inset-0 bg-gradient-to-br from-mint/5 to-lavender/5 transform rotate-12 scale-150 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />
                  <div className="relative z-10">
                    <div className="h-1 rounded-full bg-gradient-to-r from-mint via-lavender to-secondary mb-3" />
                    <div className="flex items-center justify-between mb-3">
                      <div className="text-xs px-2.5 py-1 rounded-full bg-mint/15 text-mint font-medium">{p.grade?.name || ''} · {p.subject?.name || ''}</div>
                      <div className="w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold bg-ink/10 text-ink/70">{idx + 1}</div>
                    </div>
                    <div className="flex items-center gap-2 text-ink mb-1">
                      <svg className="w-4 h-4 text-mint" viewBox="0 0 24 24" fill="currentColor"><path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1.003 1.003 0 000-1.42l-2.34-2.34a1.003 1.003 0 00-1.42 0l-1.83 1.83 3.75 3.75 1.84-1.82z" /></svg>
                      <h3 className="text-sm font-bold">{p.title}</h3>
                    </div>
                    <p className="text-xs text-ink/60 line-clamp-2 mb-2">{p.description}</p>
                    <div className="flex justify-between items-center text-xs text-ink/70 mb-2">
                      <span>Units {p.counts?.units || 0} · Topics {p.counts?.topics || 0}</span>
                      <span>Quizzes {p.counts?.quizzes || 0}</span>
                    </div>
                    <div className="flex justify-between items-center text-xs">
                      <Link to={toSubjectHref(p)} className="px-3 py-1 rounded-full bg-mint text-white font-semibold shadow-md hover:bg-mint-dark transition">Start Journey</Link>
                      <Link to={toSubjectHref(p)} className="px-3 py-1 rounded-full bg-ink/10 text-ink font-medium hover:bg-ink/20 transition">Details</Link>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
          {selectedKeyStageComingSoon && (
            <ComingSoonHero
              compact
              heading={`${selectedKeyStage?.name || 'This stage'} coming soon`}
              description="We are preparing resources for this key stage. GCSE is available now — explore Years 10–11 content today."
              actions={
                <>
                  <Link
                    to={`/packs?keyStage=${KEY_STAGE_IDS.gcse}`}
                    className="rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition hover:bg-primary/90"
                  >
                    Explore GCSE
                  </Link>
                  <Link
                    to="/"
                    className="rounded-full border border-ink/15 px-5 py-2.5 text-sm font-bold text-ink/70 transition hover:bg-ink/5"
                  >
                    Back to home
                  </Link>
                </>
              }
            />
          )}
          </div>
        </div>
        )}
      </section>
    </div>
  );
}
