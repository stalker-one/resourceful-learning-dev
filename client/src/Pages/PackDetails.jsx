import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { authMe, getStudyPack, getStudyPackProgress, getSkillQuestSubjects, getStudyPacks } from '../utils/api.js';
import { useSubjectClaim } from '../core/features';
import { currentPath } from '../utils/navigation.js';
import { AppLoadingScreen } from '../components/AppLoadingScreen';
import ReportMistake from '../components/ReportMistake.jsx';
import { safeResourceHref } from '../utils/googleFiles';
import SubscriptionGuard from '../components/SubscriptionGuard.jsx';

function extFromUrl(url = '') {
  try {
    const u = new URL(url, window.location.origin);
    const parts = u.pathname.split('.');
    return parts.length > 1 ? parts.pop().toLowerCase() : '';
  } catch { return ''; }
}

function getYouTubeId(url = '') {
  try {
    if (!url) return '';
    const u = new URL(url, 'https://example.com');
    const host = (u.hostname || '').replace('www.', '');
    if (host.includes('youtube.com')) {
      if (u.pathname.startsWith('/watch')) return u.searchParams.get('v') || '';
      if (u.pathname.startsWith('/embed/')) return u.pathname.split('/')[2] || '';
      if (u.pathname.startsWith('/shorts/')) return u.pathname.split('/')[2] || '';
    }
    if (host.includes('youtu.be')) {
      const parts = u.pathname.split('/').filter(Boolean);
      return parts[0] || '';
    }
    return '';
  } catch {
    // Fallback simple patterns
    const m = (url || '').match(/(?:youtu\.be\/|v=|embed\/|shorts\/)([A-Za-z0-9_-]{6,})/);
    return m ? m[1] : '';
  }
}

function normalizeSubjectKey(subjectObj) {
  const raw = ((subjectObj?.key) || (subjectObj?.name) || '').trim().toLowerCase();
  if (raw.includes('math')) return 'maths';
  if (raw.includes('eng')) return 'english';
  if (raw.includes('sci')) return 'science';
  return raw;
}

function mistakeTypeForResource(r = {}) {
  const t = String(r.type || '').toLowerCase();
  const subtype = (Array.isArray(r.tags)
    ? r.tags.find((tag) => tag.startsWith('subtype:'))
    : ''
  )?.replace('subtype:', '') || '';
  if (t === 'worksheet' || subtype === 'worksheet') return 'worksheet';
  if (t === 'video' || subtype === 'youtube_video' || subtype === 'video') return 'video';
  if (t === 'powerpoint' || subtype === 'google_slide' || subtype === 'past_paper') return 'powerpoint';
  return 'other';
}

function PackDetailsContent() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const nextPath = location?.pathname + (location?.search || '');
  const [pack, setPack] = useState(null);
  const [progress, setProgress] = useState(null);
  const [loggedIn, setLoggedIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [activeUnitId, setActiveUnitId] = useState('');
  const [search, setSearch] = useState('');
  const [subjects, setSubjects] = useState([]);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [activeSubjectId, setActiveSubjectId] = useState('');
  // Prefetched packs for this grade to enable instant subject switching
  const [subjectPackMap, setSubjectPackMap] = useState(new Map());
  const [gradePacksLoading, setGradePacksLoading] = useState(false);
  const [subjectNotice, setSubjectNotice] = useState('');
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizError, setQuizError] = useState('');
  const [resourceTypeFilter, setResourceTypeFilter] = useState('');
  // A pack is bought content for one subject, and the guard above learns which from here (#562).
  const claimSubject = useSubjectClaim();

  useEffect(() => {
    const init = async () => {
      setLoading(true); setError('');
      try {
        const me = await authMe().catch(() => ({ loggedIn: false }));
        setLoggedIn(!!me?.loggedIn);
        const p = await getStudyPack(id);
        // The pack knows its subject; the guard above does not until now (#562).
        claimSubject(normalizeSubjectKey(p?.subject));
        setPack(p);
        setActiveSubjectId(p?.subject?.id || '');
        const firstUnitId = Array.isArray(p?.units) && p.units.length ? p.units[0].id : '';
        setActiveUnitId(firstUnitId);
        if (me?.loggedIn) {
          try { setProgress(await getStudyPackProgress(id)); } catch { setProgress(null); }
        }
      } catch (err) {
        setError('Failed to load pack');
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [claimSubject, id]);

  // Load subjects for this grade from backend (no dummy subjects)
  useEffect(() => {
    const gradeId = pack?.grade?.id;
    if (!gradeId) return;
    let cancelled = false;
    const run = async () => {
      try {
        setSubjectsLoading(true);
        const rows = await getSkillQuestSubjects(gradeId);
        const list = Array.isArray(rows?.subjects) ? rows.subjects.slice() : (Array.isArray(rows) ? rows.slice() : []);
        list.sort((a, b) => (a?.name || '').localeCompare(b?.name || ''));
        if (!cancelled) setSubjects(list);
      } catch (e) {
        if (!cancelled) setSubjects([]);
        console.error('Failed to load subjects', e);
      } finally {
        if (!cancelled) setSubjectsLoading(false);
      }
    };
    run();
    return () => { cancelled = true; };
  }, [pack?.grade?.id]);

  // Prefetch all packs for this grade once, build fast subject->pack map
  useEffect(() => {
    const gradeId = pack?.grade?.id;
    if (!gradeId) return;
    let cancelled = false;
    const run = async () => {
      try {
        setGradePacksLoading(true);
        const rows = await getStudyPacks(gradeId, '');
        const list = Array.isArray(rows) ? rows : [];
        const map = new Map();
        list.forEach(p => { const sid = p?.subject?.id; if (sid && p?.id) map.set(sid, p); });
        if (!cancelled) setSubjectPackMap(map);
      } catch (e) {
        if (!cancelled) setSubjectPackMap(new Map());
        console.error('Failed to prefetch grade packs', e);
      } finally {
        if (!cancelled) setGradePacksLoading(false);
      }
    };
    run();
    return () => { cancelled = true; };
  }, [pack?.grade?.id]);

  const selectedUnit = useMemo(() => (Array.isArray(pack?.units) ? pack.units : []).find(u => u.id === activeUnitId) || null, [pack, activeUnitId]);
  const unitKey = useMemo(() => selectedUnit ? (selectedUnit.key || selectedUnit.name || '') : '', [selectedUnit]);
  const subjectKey = useMemo(() => normalizeSubjectKey(pack?.subject || {}), [pack?.subject]);

  const visibleResources = useMemo(() => {
    const all = Array.isArray(pack?.resources) ? pack.resources : [];
    let rows = unitKey ? all.filter(r => (
      (r.unit || '') === unitKey || (r.unit || '') === (selectedUnit?.name || '')
    )) : all;
    if (search) {
      const q = search.toLowerCase();
      rows = rows.filter(r => (r.title || '').toLowerCase().includes(q));
    }
    return rows;
  }, [pack, unitKey, selectedUnit, search]);

  const filteredResources = useMemo(() => {
    if (!resourceTypeFilter) return [];
    const keyMap = { powerpoints: 'powerpoint', videos: 'video', pastpapers: 'past_paper', qna: 'qna', flashcards: 'flashcards', mindmaps: 'mindmap', links: 'link' };
    const m = keyMap[resourceTypeFilter] || resourceTypeFilter;
    return visibleResources.filter(r => ((r.type || '').toLowerCase() === m) || ((r.tags || []).includes(`subtype:${m}`)));
  }, [visibleResources, resourceTypeFilter]);

  const hasResources = useMemo(() => (Array.isArray(visibleResources) && visibleResources.length > 0), [visibleResources]);

  const progressMap = useMemo(() => {
    const rows = Array.isArray(progress?.quizzes) ? progress.quizzes : [];
    const map = new Map();
    rows.forEach(q => map.set(q.quizId, q));
    return map;
  }, [progress]);

  const topicCount = useMemo(() => Array.isArray(pack?.topics) ? pack.topics.length : 0, [pack]);

  const handleSubjectClick = (subjectId) => {
    if (!pack?.grade?.id || !subjectId) return;
    // If already on this subject's pack, do nothing
    if (subjectId === pack?.subject?.id) { setActiveSubjectId(subjectId); return; }
    // Navigate instantly using prefetched map; show notice if none
    const next = subjectPackMap.get(subjectId);
    if (next?.id) {
      setActiveSubjectId(subjectId);
      navigate(`/packs/${next.id}`);
    } else {
      // Fallback: if prefetch hasn't completed, query once
      if (gradePacksLoading) {
        setSubjectNotice('Loading subject packs…');
        return;
      }
      (async () => {
        try {
          const rows = await getStudyPacks(pack.grade.id, subjectId);
          const found = Array.isArray(rows) && rows.length ? rows[0] : null;
          if (found?.id) {
            setActiveSubjectId(subjectId);
            navigate(`/packs/${found.id}`);
          } else {
            setActiveSubjectId(subjectId);
            setSubjectNotice('No pack available for this subject yet.');
            setTimeout(() => setSubjectNotice(''), 3000);
          }
        } catch (e) {
          console.error('Failed to navigate to subject pack', e);
          setSubjectNotice('Unable to load this subject right now.');
          setTimeout(() => setSubjectNotice(''), 3000);
        }
      })();
    }
  };

  // Open unit quiz when user clicks the Quiz tile
  const handleOpenQuiz = async () => {
    if (!activeUnitId) return;
    if (!loggedIn) { navigate(`/login?next=${encodeURIComponent(location.pathname + (location.search || ''))}`); return; }
    setQuizError(''); setQuizLoading(true);
    try {
      const unitName = (selectedUnit?.name || unitKey || '').toLowerCase();
      const inline = Array.isArray(pack?.quizzes) ? pack.quizzes : [];
      const unitMatch = inline.find(q => (q?.unit || '').toLowerCase() === unitName);
      const quizId = (unitMatch?.id || unitMatch?._id) || '';
      if (quizId) {
        navigate(`/quiz/${quizId}`, { state: { from: currentPath(location) } });
      } else {
        setQuizError('No quiz attached to this pack for this unit.');
      }
    } catch (e) {
      setQuizError('Unable to open quiz right now.');
    } finally {
      setQuizLoading(false);
    }
  };

  // Thumbnail selection for resources
  const thumbFor = (r) => {
    const ext = extFromUrl(r.url);
    if (['png','jpg','jpeg','gif','webp'].includes(ext)) return r.url;
    if (r.thumbnailUrl) return r.thumbnailUrl;
    return '';
  };

  return (
    <section className="relative min-h-screen bg-gradient-to-b from-secondary/20 via-secondary/10 to-milk pb-20">
      <div className="absolute top-0 left-0 w-full h-full bg-[url('/images/fun-patterns.svg')] bg-repeat opacity-5"></div>

      <div className="relative z-10">
        {/* Hero Header */}
        <div className="pt-24 sm:pt-28 pb-8 sm:pb-10">
          <div className="max-w-6xl mx-auto px-4 text-center">
            {pack?.grade?.name && (
              <div className="inline-flex items-center justify-center px-3 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-200">
                {pack.grade.name}
              </div>
            )}
            <h1 className="mt-3 text-3xl md:text-4xl font-bold text-ink">
              Welcome to the {pack?.grade?.name ? pack.grade.name.replace(/Year/i, 'Year') : 'Learning'} Hub
            </h1>
            <p className="mt-2 text-ink/70">
              Worksheets, quizzes, and activities to kickstart your journey — simple, visual, and ready to use.
            </p>
            {/* Search bar */}
            <div className="mt-5 max-w-2xl mx-auto">
              <div className="flex items-center gap-2 bg-white border border-ink/10 rounded-full shadow-sm px-3 py-2">
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={`Search ${pack?.grade?.name || ''} Maths, English, or Science…`}
                  className="flex-1 px-3 py-2 outline-none text-ink placeholder:text-ink/50"
                />
                <button className="px-4 py-2 rounded-full bg-primary text-white text-sm font-semibold hover:bg-primary/90">Search</button>
              </div>
            </div>
            {/* Subject chips (from backend) */}
            <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
              {subjectsLoading && (
                <span className="px-3 py-1 rounded-full text-sm border bg-white border-ink/10 text-ink/60">Loading…</span>
              )}
              {!subjectsLoading && subjects.map(s => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => handleSubjectClick(s.id)}
                  className={`px-3 py-1 rounded-full text-sm border ${activeSubjectId === s.id ? 'bg-primary/10 border-primary/30 text-primary' : 'bg-white border-ink/10 text-ink/80'}`}
                >
                  {s.name}
                </button>
              ))}
            </div>
            {subjectNotice && (
              <div className="mt-2 text-center text-sm text-ink/60">{subjectNotice}</div>
            )}
          </div>
        </div>

        {/* Main content */}
        <div className="max-w-6xl mx-auto px-4">
          {loading && <AppLoadingScreen variant="section" />}
          {error && <div className="text-red-600">{error}</div>}
          {!loading && pack && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              {/* Left sidebar: Units */}
              <aside className="md:col-span-3">
                <div className="rounded-xl bg-white border border-ink/10 shadow-sm">
                  <div className="px-4 py-3 border-b border-ink/10 flex items-center gap-3">
                    <div className="flex-shrink-0 w-8 h-8 rounded-full bg-secondary text-white flex items-center justify-center text-sm font-bold">{pack.grade?.name?.match(/\d+/)?.[0] || ''}</div>
                    <div>
                      <div className="text-sm font-semibold">{pack.grade?.name} {pack.subject?.name?.toLowerCase()}</div>
                      <div className="text-xs text-ink/60">{Array.isArray(pack?.units) ? pack.units.length : 0} units · {topicCount} topics</div>
                    </div>
                  </div>
                  <ul className="p-4 space-y-2">
                    {(Array.isArray(pack.units) ? pack.units : []).map((u, idx) => (
                      <li
                        key={u.id}
                        onClick={() => setActiveUnitId(u.id)}
                        className={`px-3 py-2 rounded-lg cursor-pointer border transition flex items-start gap-3 text-sm ${activeUnitId === u.id ? 'bg-ink/10 border-ink/30' : 'bg-white hover:bg-ink/5 border-slate-200 hover:border-ink/20'}`}
                      >
                        <div className="flex-shrink-0 w-6 h-6 rounded-full bg-ink/10 text-ink/70 flex items-center justify-center text-xs">{idx+1}</div>
                        <div>
                          <div className="text-xs text-ink/60">Unit {idx+1}</div>
                          <div className="font-medium text-ink">{u.name}</div>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>

              {/* Right: Resources grid */}
              <main className="md:col-span-9">
                <div className="flex items-center justify-between">
                  <h2 className="text-xl font-semibold">{pack.grade?.name?.replace(/Year /i, 'Y')} {pack.subject?.name}</h2>
                </div>
                {!hasResources && (
                  <div className="mt-3 text-sm text-ink/60">No resources yet for this unit.</div>
                )}
                {hasResources && (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {visibleResources.map(r => (
                      <div key={r.id} className="rounded-xl overflow-hidden bg-white border border-slate-200 shadow-sm">
                        <div className="relative w-full pt-[60%] bg-ink/5">
                          {thumbFor(r) ? (
                            <img src={thumbFor(r)} alt={r.title} className="absolute inset-0 w-full h-full object-cover" />
                          ) : (
                            <div className="absolute inset-0 flex items-center justify-center text-ink/40">
                              <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4-4 4 4m0 0l4-4 4 4M4 8h16"></path></svg>
                            </div>
                          )}
                        </div>
                        <div className="p-4">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-sm font-medium text-ink line-clamp-2 pr-3">{r.title}</div>
                            {loggedIn ? (
                              <a href={safeResourceHref(r.url, { name: r.title })} target="_blank" rel="noreferrer" className="px-3 py-1 rounded-full bg-primary text-white text-xs font-semibold hover:bg-primary/90 shrink-0">Open</a>
                            ) : (
                              <Link to={`/login?next=${encodeURIComponent(nextPath)}`} className="px-3 py-1 rounded-full bg-secondary text-white text-xs font-semibold hover:bg-secondary/90 shrink-0">Login</Link>
                            )}
                          </div>
                          {loggedIn && (
                            <div className="mt-2">
                              <ReportMistake
                                contentType={mistakeTypeForResource(r)}
                                contentTitle={r.title}
                                contentUrl={r.url}
                                resourceId={r.id || r._id || ''}
                                subject={pack?.subject?.name || subjectKey}
                              />
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Tiles section below resources */}
                <div className="mt-6 mb-16 sm:mb-24 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {[
                    { key: 'powerpoints', label: 'Powerpoints', color: 'bg-blue-100' },
                    { key: 'quiz', label: 'Quiz', color: 'bg-amber-100' },
                    { key: 'pastpapers', label: 'Past papers', color: 'bg-green-100' },
                    { key: 'qna', label: 'QnA', color: 'bg-violet-100' },
                    { key: 'videos', label: 'Videos', color: 'bg-rose-100' },
                    { key: 'flashcards', label: 'Flashcards', color: 'bg-cyan-100' },
                    { key: 'mindmaps', label: 'Mindmaps', color: 'bg-orange-100' },
                    { key: 'links', label: 'Links', color: 'bg-sky-100' },
                  ].map(tile => (
                    <button
                      key={tile.key}
                      type="button"
                      onClick={() => tile.key === 'quiz' ? handleOpenQuiz() : setResourceTypeFilter(prev => (prev === tile.key ? '' : tile.key))}
                      className={`h-24 rounded-xl ${tile.color} border border-ink/10 shadow-sm flex items-center justify-center text-sm font-semibold transition hover:shadow-md`}
                    >
                      <div className="text-ink/80">{tile.label}</div>
                    </button>
                  ))}
                </div>
                {!!resourceTypeFilter && (
                  <div className="-mt-12 mb-6 flex items-center justify-between text-xs">
                    <span className="px-2 py-1 rounded bg-ink/5 border">Filtered: {resourceTypeFilter}</span>
                    <button type="button" className="px-2 py-1 rounded border" onClick={() => setResourceTypeFilter('')}>Clear</button>
                  </div>
                )}
                {!!resourceTypeFilter && (
                  <div className="mt-4">
                    {filteredResources.length ? (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredResources.map(r => (
                          <div key={r.id || r._id} className="rounded-xl overflow-hidden bg-white border border-slate-200 shadow-sm">
                            <div className="relative w-full pt-[60%] bg-ink/5">
                              {thumbFor(r) ? (
                                <img src={thumbFor(r)} alt={r.title} className="absolute inset-0 w-full h-full object-cover" />
                              ) : (
                                <div className="absolute inset-0 flex items-center justify-center text-ink/40">
                                  <svg className="w-10 h-10" fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 16l4-4 4 4m0 0l4-4 4 4M4 8h16"></path></svg>
                                </div>
                              )}
                            </div>
                            <div className="p-4">
                              <div className="flex items-center justify-between gap-2">
                                <div className="text-sm font-medium text-ink line-clamp-2 pr-3">{r.title}</div>
                                {loggedIn ? (
                                  <a href={safeResourceHref(r.url, { name: r.title })} target="_blank" rel="noreferrer" className="px-3 py-1 rounded-full bg-primary text-white text-xs font-semibold hover:bg-primary/90 shrink-0">Open</a>
                                ) : (
                                  <Link to={`/login?next=${encodeURIComponent(nextPath)}`} className="px-3 py-1 rounded-full bg-secondary text-white text-xs font-semibold hover:bg-secondary/90 shrink-0">Login</Link>
                                )}
                              </div>
                              {loggedIn && (
                                <div className="mt-2">
                                  <ReportMistake
                                    contentType={mistakeTypeForResource(r)}
                                    contentTitle={r.title}
                                    contentUrl={r.url}
                                    resourceId={r.id || r._id || ''}
                                    subject={pack?.subject?.name || subjectKey}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="text-sm text-ink/60">No items in this category for the current unit.</div>
                    )}
                  </div>
                )}
                {quizError && <div className="mt-2 text-sm text-red-600">{quizError}</div>}
              </main>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

export default function PackDetails() {
  return (
    <SubscriptionGuard>
      <PackDetailsContent />
    </SubscriptionGuard>
  );
}
