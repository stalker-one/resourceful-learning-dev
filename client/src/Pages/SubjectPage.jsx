import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { IoStarOutline } from 'react-icons/io5';
import { authMe, getPublicKeyStages, getSkillQuestSubjects, getPublicResources, getSkillQuestQuizForUnit, getSkillsByUnit, getStudyPacks } from '../utils/api.js';
import { rememberLastActivity, updateProfile } from '../utils/profile.js';
import { currentPath } from '../utils/navigation.js';
import { googleFileRef, safeResourceHref } from '../utils/googleFiles';
import { AppLoadingScreen } from '../components/AppLoadingScreen';
import { ComingSoonHero } from '../components/ComingSoonHero';
import { sortKeyStages, isComingSoonKeyStage, isComingSoonKeyStageId, getKeyStageId, findKeyStage, resolveKeyStageId, getGradesForKeyStage, KEY_STAGE_IDS } from '../utils/keyStages.js';

export default function SubjectPage() {
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [loggedIn, setLoggedIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [keyStages, setKeyStages] = useState([]);
  const [selectedKeyStageId, setSelectedKeyStageId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [subjectId, setSubjectId] = useState('');
  const [subjectLabel, setSubjectLabel] = useState('');
  const [activeUnitId, setActiveUnitId] = useState('');
  const [activeUnitName, setActiveUnitName] = useState('');
  const [resources, setResources] = useState([]);
  const [resourcesLoading, setResourcesLoading] = useState(false);
  const [unitQuiz, setUnitQuiz] = useState(null);
  const [skills, setSkills] = useState([]);
  const [skillsLoading, setSkillsLoading] = useState(false);
  const [skillsError, setSkillsError] = useState('');
  const [videoOpen, setVideoOpen] = useState(false);
  const [videoUrl, setVideoUrl] = useState('');
  const [videoTitle, setVideoTitle] = useState('');

  // Init from URL params
  useEffect(() => {
    const ksHint = params.get('keyStage') || '';
    const g = params.get('grade') || '';
    const s = params.get('subject') || '';
    const sl = params.get('subjectLabel') || '';
    const resolvedKs = keyStages.length ? resolveKeyStageId(keyStages, ksHint) : ksHint;
    setSelectedKeyStageId(resolvedKs);
    setGradeId(g);
    setSubjectId(s);
    setSubjectLabel(sl);
  }, [params, keyStages]);

  useEffect(() => {
    const init = async () => {
      try {
        const me = await authMe().catch(() => ({ loggedIn: false }));
        setLoggedIn(!!me?.loggedIn);
      } catch {}
      try {
        const ks = await getPublicKeyStages();
        const list = Array.isArray(ks) ? ks : [];
        const ordered = sortKeyStages(list);
        setKeyStages(ordered);
      } catch {}
    };
    init();
  }, []);

  // Load subjects when grade changes
  useEffect(() => {
    const run = async () => {
      try {
        setLoading(true); setError('');
        if (!gradeId) { setSubjects([]); setActiveUnitId(''); setActiveUnitName(''); return; }
        const res = await getSkillQuestSubjects(gradeId);
        const list = Array.isArray(res?.subjects) ? res.subjects : [];
        setSubjects(list);
        // Pick subject by id or label
        const subj = list.find(s => (s.id === subjectId) || (subjectLabel && (s.name || '').toLowerCase().includes(subjectLabel.toLowerCase())));
        if (subj) {
          const firstUnit = Array.isArray(subj.unitObjs) && subj.unitObjs.length ? subj.unitObjs[0] : null;
          setActiveUnitId(firstUnit ? firstUnit.id : '');
          setActiveUnitName(firstUnit ? firstUnit.name : '');
        } else {
          setActiveUnitId(''); setActiveUnitName('');
        }
      } catch (err) {
        setSubjects([]);
        setError('Failed to load subject');
      } finally {
        setLoading(false);
      }
    };
    run();
  }, [gradeId, subjectId, subjectLabel]);

  const gradeOptions = useMemo(() => {
    const grades = getGradesForKeyStage(keyStages, selectedKeyStageId);
    return grades.map(g => ({ id: g.id, name: g.name }));
  }, [keyStages, selectedKeyStageId]);

  const activeSubject = useMemo(() => {
    return (subjects || []).find(s => (s.id === subjectId) || (subjectLabel && (s.name || '').toLowerCase().includes(subjectLabel.toLowerCase())));
  }, [subjects, subjectId, subjectLabel]);

  const selectedKeyStage = useMemo(
    () => findKeyStage(keyStages, selectedKeyStageId),
    [keyStages, selectedKeyStageId]
  );
  const selectedKeyStageComingSoon = useMemo(
    () => isComingSoonKeyStageId(selectedKeyStageId) || isComingSoonKeyStage(selectedKeyStage),
    [selectedKeyStageId, selectedKeyStage]
  );

  const unitList = useMemo(() => Array.isArray(activeSubject?.unitObjs) ? activeSubject.unitObjs : [], [activeSubject]);
  const subjectKey = useMemo(() => activeSubject?.key || ((activeSubject?.name || '').toLowerCase()), [activeSubject]);

  // Load public resources for active unit (require login to view)
  useEffect(() => {
    const run = async () => {
      try {
        setResourcesLoading(true);
        if (!loggedIn || !subjectKey || !activeUnitId) { setResources([]); return; }
        const rows = await getPublicResources({ subject: subjectKey, unitId: activeUnitId });
        setResources(Array.isArray(rows) ? rows : []);
      } catch {
        setResources([]);
      } finally {
        setResourcesLoading(false);
      }
    };
    run();
  }, [loggedIn, subjectKey, activeUnitId]);

  // Load unit-level quiz for Skill Quest
  useEffect(() => {
    const run = async () => {
      try {
        if (!activeUnitId) { setUnitQuiz(null); return; }
        const q = await getSkillQuestQuizForUnit(activeUnitId).catch(() => null);
        setUnitQuiz(q || null);
      } catch { setUnitQuiz(null); }
    };
    run();
  }, [activeUnitId]);

  useEffect(() => {
    const run = async () => {
      try {
        setSkillsLoading(true); setSkillsError('');
        if (!loggedIn || !activeUnitId) { setSkills([]); return; }
        const res = await getSkillsByUnit({ unitId: activeUnitId });
        const list = Array.isArray(res?.skills) ? res.skills : [];
        setSkills(list);
      } catch (err) {
        setSkills([]);
        setSkillsError('Failed to load topics');
      } finally {
        setSkillsLoading(false);
      }
    };
    run();
  }, [loggedIn, activeUnitId]);

  const applyKeyStage = (id, ks) => {
    if (isComingSoonKeyStage(ks) || isComingSoonKeyStageId(id)) {
      navigate('/coming-soon');
      return;
    }
    setSelectedKeyStageId(id);
    setGradeId('');
    setSubjectId('');
    setSubjects([]);
    setParams({ keyStage: id, subjectLabel });
    updateProfile({ keyStageId: id });
  };

  const DEFAULT_SUBJECT_ORDER = ['Maths','English','Science','Geography','History','ICT','Languages','Art & Design'];
  const pickSubjectForGrade = (list, targetName) => {
    if (!Array.isArray(list)) return null;
    const name = (targetName || '').toLowerCase();
    const byName = list.find(s => (s.name || '').toLowerCase().includes(name));
    if (byName) return byName;
    for (const fav of DEFAULT_SUBJECT_ORDER) {
      const m = list.find(s => (s.name || '').toLowerCase().includes(fav.toLowerCase()));
      if (m) return m;
    }
    return list[0] || null;
  };

  const navigateToGradePack = async (newGradeId) => {
    try {
      const res = await getSkillQuestSubjects(newGradeId);
      const list = Array.isArray(res?.subjects) ? res.subjects : (Array.isArray(res) ? res : []);
      const target = pickSubjectForGrade(list, activeSubject?.name || subjectLabel);
      if (target?.id) {
        const packs = await getStudyPacks(newGradeId, target.id);
        const next = Array.isArray(packs) && packs.length ? packs[0] : null;
        if (next?.id) { navigate(`/packs/${next.id}`); return; }
      }
      // No packs available for the selected grade — stay on Subject view and show subjects
      const qs = new URLSearchParams({
        ...(selectedKeyStageId ? { keyStage: selectedKeyStageId } : {}),
        grade: newGradeId,
        // Preserve current subject context if available
        ...(activeSubject?.id ? { subject: activeSubject.id } : {}),
        ...((activeSubject?.name || subjectLabel) ? { subjectLabel: activeSubject?.name || subjectLabel } : {}),
      }).toString();
      navigate(`/subject?${qs}`);
    } catch (e) {
      console.error('Failed navigating to grade pack', e);
      const qs = new URLSearchParams({
        ...(selectedKeyStageId ? { keyStage: selectedKeyStageId } : {}),
        grade: newGradeId,
        ...(activeSubject?.id ? { subject: activeSubject.id } : {}),
        ...((activeSubject?.name || subjectLabel) ? { subjectLabel: activeSubject?.name || subjectLabel } : {}),
      }).toString();
      navigate(`/subject?${qs}`);
    }
  };
  const applyGrade = (id) => {
    // Immediate navigation to the selected grade's pack page
    navigateToGradePack(id);
  };

  return (
    <section className="relative pt-24 sm:pt-32 pb-12 min-h-screen bg-gradient-to-b from-secondary/20 via-secondary/10 to-milk">
      <div className="max-w-6xl mx-auto px-4">
        <div className="mb-4">
          <div className="text-xs px-2 py-1 rounded bg-ink/5 text-ink/70 inline-flex">{subjectLabel || (activeSubject?.name || 'Subject')}</div>
          <h1 className="mt-2 text-2xl font-semibold text-ink">{activeSubject?.name || subjectLabel || 'Subject'}</h1>
        </div>

        {selectedKeyStageComingSoon ? (
          <ComingSoonHero
            compact
            heading={`${selectedKeyStage?.name || 'This stage'} coming soon`}
            description="GCSE resources for Years 10–11 are available now."
            actions={
              <Link
                to={`/packs?keyStage=${KEY_STAGE_IDS.gcse}`}
                className="inline-flex rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white transition hover:bg-primary/90"
              >
                Explore GCSE
              </Link>
            }
          />
        ) : (
        <>
        {selectedKeyStageId && (
          <div className="mb-6 flex flex-wrap items-center gap-3">
            {gradeOptions.map((g, idx) => {
              const palette = idx === 0 ? 'bg-rose-600' : idx === 1 ? 'bg-purple-600' : idx === 2 ? 'bg-amber-500' : 'bg-primary';
              const active = gradeId === g.id;
              const classes = active ? `${palette} text-white` : `${palette} text-white/90 opacity-95`;
              return (
                <button key={g.id} className={`px-5 py-2 rounded-full text-sm font-semibold shadow-sm ${classes}`} onClick={() => applyGrade(g.id)}>{g.name}</button>
              );
            })}
          </div>
        )}

        {(!selectedKeyStageId || !gradeId) && (
          <div className="mb-6">
            {!selectedKeyStageId && (
              <div>
                <div className="font-semibold">Browse by Key Stage</div>
                <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {(Array.isArray(keyStages) ? keyStages : []).map((k, idx) => {
                    const id = getKeyStageId(k);
                    const comingSoon = isComingSoonKeyStage(k);
                    const palettes = ['from-rose-50 to-rose-100', 'from-purple-50 to-purple-100', 'from-amber-50 to-amber-100', 'from-primary/10 to-secondary/10'];
                    const bg = palettes[idx % palettes.length];
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => applyKeyStage(id, k)}
                        className={`group relative rounded-2xl bg-gradient-to-b ${bg} p-6 shadow-md transition ring-1 ring-ink/10 h-[160px] flex flex-col items-center justify-center text-center ${
                          comingSoon ? 'opacity-70 cursor-not-allowed' : 'hover:shadow-lg'
                        }`}
                      >
                        {comingSoon && (
                          <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 text-[10px] font-bold uppercase">
                            Soon
                          </span>
                        )}
                        <div className="w-12 h-12 rounded-md bg-white/70 flex items-center justify-center shadow-sm">
                          <img src="/icons/data.svg" alt={`${k.name} icon`} className="w-7 h-7" />
                        </div>
                        <div className="mt-3 text-base md:text-lg font-extrabold text-ink">{k.name}</div>
                        <div className="mt-1 text-xs sm:text-sm text-ink/60 max-w-[14rem]">
                          {comingSoon ? 'Coming soon.' : 'Select to choose grades.'}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {!gradeId && selectedKeyStageId && (
              <div className="mt-4 text-sm text-ink/60">Choose a grade to view units for {subjectLabel || 'this subject'}.</div>
            )}
          </div>
        )}

        {/* Content */}
        {gradeId && activeSubject && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Left: Units */}
            <aside>
              <div className="rounded-xl bg-white border border-ink/10 shadow-sm p-4">
                <div className="font-semibold">Units</div>
                <ul className="mt-2 text-sm space-y-2">
                  {unitList.map(u => (
                    <li key={u.id}>
                      <button
                        onClick={() => { setActiveUnitId(u.id); setActiveUnitName(u.name); rememberLastActivity({ unitId: u.id, unitName: u.name, route: '/subject' }); }}
                        onMouseEnter={() => {
                          const id = u.id;
                          if (!id) return;
                          if (loggedIn && subjectKey) { getPublicResources({ subject: subjectKey, unitId: id }).catch(() => {}); }
                          if (loggedIn) { getSkillsByUnit({ unitId: id }).catch(() => {}); }
                          getSkillQuestQuizForUnit(id).catch(() => {});
                        }}
                        className={`w-full text-left px-4 py-3 rounded-xl border shadow-sm ${activeUnitId === u.id ? 'bg-ink/10 border-ink/30 text-ink ring-1 ring-ink/20' : 'bg-white border-slate-200 text-ink hover:bg-ink/5 hover:border-ink/20'}`}
                      >{u.name}</button>
                    </li>
                  ))}
                </ul>
              </div>
              <div className="mt-3 rounded-xl bg-white border border-ink/10 shadow-sm p-4">
                <div className="text-sm text-ink/60">Quiz — {activeUnitName || 'Unit'}</div>
                <div className="mt-2">
                  {unitQuiz ? (
                    <Link to={`/quiz/${unitQuiz.id}`} state={{ from: currentPath(location) }} className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold">Start Quiz</Link>
                  ) : (
                    <span className="text-xs text-ink/60">No quiz found for this unit</span>
                  )}
                </div>
              </div>
            </aside>

            {/* Main: Resource Grid */}
            <main className="md:col-span-2">
              <div className="rounded-xl bg-white border border-ink/10 shadow-sm p-4">
                <div className="flex items-center justify-between">
                  <div className="font-semibold">Resources — {activeUnitName || 'Unit'}</div>
                  {resourcesLoading && <AppLoadingScreen variant="section" />}
                </div>
                {!loggedIn && (
                  <div className="mt-2 text-sm text-ink/60">Login to access the resources.</div>
                )}
                {loggedIn && resources.length === 0 && !resourcesLoading && (
                  <div className="mt-2 text-sm text-ink/60">No resources yet for this unit.</div>
                )}
                {loggedIn && resources.length > 0 && (
                  <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {resources.map((r, idx) => (
                      <div key={r.id || idx} className="group relative rounded-2xl bg-white border border-ink/10 p-4 shadow-md hover:shadow-lg hover:-translate-y-0.5 transition-all duration-300 ease-in-out overflow-hidden">
                        <div className="absolute inset-0 bg-gradient-to-br from-mint/5 to-lavender/5 transform rotate-12 scale-150 opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                        {r.imageUrl ? (
                          <img src={r.imageUrl} alt={r.title} className="w-full h-32 object-cover rounded-md" loading="lazy" />
                        ) : (
                          <div className="w-full h-32 rounded-md bg-ink/5 flex items-center justify-center">
                            <img src="/icons/data.svg" alt="resource" className="w-10 h-10 opacity-50" />
                          </div>
                        )}
                        <div className="mt-3 flex items-center justify-between">
                          <div className="text-sm font-bold text-ink line-clamp-2">{r.title}</div>
                          <span className="text-[10px] px-2 py-1 rounded bg-ink/10 text-ink/70 border">{(r.tags || []).find(t => t.startsWith('subtype:'))?.replace('subtype:', '') || r.type}</span>
                        </div>
                        {typeof r.rating === 'number' && (
                          <div className="mt-2 flex items-center gap-1">
                            {Array.from({ length: 5 }).map((_, i) => (
                              <IoStarOutline key={i} className={`text-sm ${i < Math.round(r.rating) ? 'text-amber-500' : 'text-ink/30'}`} aria-hidden />
                            ))}
                          </div>
                        )}
                        <div className="mt-3 flex items-center justify-between relative z-10">
                          <a href={toViewUrl(r.url)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} className="px-3 py-1 rounded-full bg-mint text-white text-xs font-semibold shadow-md hover:bg-mint-dark transition">Open</a>
                          <span className="text-xs text-ink/60 break-all max-w-[12rem]">{(() => { try { return new URL(normalizeUrl(r.url)).hostname; } catch { return ''; } })()}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="mt-6 rounded-xl bg-white border border-ink/10 shadow-sm p-4">
                <div className="flex items-center justify-between">
                  <div className="font-semibold">Topics — {activeUnitName || 'Unit'}</div>
                  {skillsLoading && <AppLoadingScreen variant="section" />}
                </div>
                {!loggedIn && (
                  <div className="mt-2 text-sm text-ink/60">Login to view topics.</div>
                )}
                {loggedIn && skillsError && (
                  <div className="mt-2 text-sm text-red-600">{skillsError}</div>
                )}
                {loggedIn && !skillsLoading && skills.length === 0 && (
                  <div className="mt-2 text-sm text-ink/60">No topics yet for this unit.</div>
                )}
                {loggedIn && skills.length > 0 && (
                  <ul className="mt-3 space-y-2">
                    {skills.map((t) => (
                      <li key={t.id} className="flex items-center justify-between px-3 py-2 rounded-md border border-ink/10 bg-milk">
                        <div className="flex items-center gap-2">
                          <span className="inline-block w-2 h-2 rounded-full bg-ink/70" aria-hidden="true" />
                          <span className="text-sm font-medium text-ink">{t.name}</span>
                        </div>
                        {t.resources?.videoUrl && (
                          <button type="button" className="text-sm px-3 py-2 rounded-full bg-primary text-white font-medium" onClick={() => { setVideoTitle(t.name); setVideoUrl(t.resources.videoUrl); setVideoOpen(true); }}>
                            Watch
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </main>
            {videoOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" role="dialog" aria-modal="true">
                <div className="bg-white rounded-xl shadow-xl w-[95vw] max-w-3xl overflow-hidden">
                  <div className="flex items-center justify-between p-3 border-b">
                    <div className="font-semibold text-ink">{videoTitle}</div>
                    <button type="button" className="px-3 py-1 rounded border" onClick={() => setVideoOpen(false)}>Close</button>
                  </div>
                  <div className="p-3">
                    {/\.mp4($|\?)/i.test(normalizeUrl(videoUrl)) ? (
                      <video src={normalizeUrl(videoUrl)} controls playsInline className="w-full h-[60vh] bg-black" crossOrigin="anonymous" />
                    ) : (
                      <div className="relative w-full" style={{ paddingTop: '56.25%' }}>
                        <iframe
                          src={toEmbedUrl(videoUrl)}
                          title={videoTitle}
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                          allowFullScreen
                          className="absolute inset-0 w-full h-full rounded"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
        </>
        )}
      </div>
    </section>
  );
}
  const normalizeUrl = (raw) => {
    try {
      const u = new URL(raw);
      return u.href;
    } catch {
      const trimmed = String(raw || '').trim();
      if (!trimmed) return '';
      const hasScheme = /^https?:\/\//i.test(trimmed);
      return hasScheme ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;
    }
  };
  const toEmbedUrl = (raw) => {
    const url = normalizeUrl(raw);
    try {
      const u = new URL(url);
      const host = u.hostname.toLowerCase();
      if (host.includes('youtube.com')) {
        const v = u.searchParams.get('v');
        // Prefer privacy-friendly nocookie domain for better compatibility
        if (v) return `https://www.youtube-nocookie.com/embed/${v}`;
        if (u.pathname.startsWith('/shorts/')) {
          const id = u.pathname.split('/').filter(Boolean)[1];
          if (id) return `https://www.youtube-nocookie.com/embed/${id}`;
        }
        if (u.pathname.startsWith('/embed/')) return url;
      }
      if (host === 'youtu.be') {
        const id = u.pathname.replace('/', '');
        if (id) return `https://www.youtube-nocookie.com/embed/${id}`;
      }
      if (host.includes('vimeo.com')) {
        const id = u.pathname.split('/').filter(Boolean).pop();
        if (id) return `https://player.vimeo.com/video/${id}`;
      }
      return url;
    } catch {
      return url;
    }
  };
  const toViewUrl = (raw) => {
    // Google Docs / Drive / Slides open as our PDF, never Google's page (#1045).
    if (googleFileRef(normalizeUrl(raw))) return safeResourceHref(normalizeUrl(raw));
    const url = normalizeUrl(raw);
    try {
      const u = new URL(url);
      const host = u.hostname.toLowerCase();
      if (host.includes('docs.google.com')) {
        const p = u.pathname;
        const m = p.match(/^\/presentation\/d\/([^/]+)/);
        if (m) {
          const id = m[1];
          return `https://docs.google.com/presentation/d/${id}/preview`;
        }
        const m2 = p.match(/^\/([a-zA-Z]+)\/d\/([^/]+)/);
        if (m2) {
          const kind = m2[1];
          const id = m2[2];
          return `https://docs.google.com/${kind}/d/${id}/preview`;
        }
      }
      if (host.includes('drive.google.com')) {
        const path = u.pathname;
        if (path.startsWith('/file/d/')) {
          const parts = path.split('/');
          const idx = parts.indexOf('d');
          if (idx !== -1 && parts[idx + 1]) {
            const id = parts[idx + 1];
            return `https://drive.google.com/file/d/${id}/preview`;
          }
        }
        if (path === '/open' && u.searchParams.get('id')) {
          const id = u.searchParams.get('id');
          return `https://drive.google.com/file/d/${id}/preview`;
        }
      }
      return url;
    } catch {
      return url;
    }
  };
