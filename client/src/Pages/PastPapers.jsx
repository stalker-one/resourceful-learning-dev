import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { safeResourceHref } from '../utils/googleFiles';
import { Link, useSearchParams } from 'react-router-dom';
import PastPaperCompleteButton from '../components/PastPaperCompleteButton.jsx';
import PastPaperScoreModal from '../components/PastPaperScoreModal.jsx';
import {
  IoArrowForward,
  IoBulbOutline,
  IoCalendarOutline,
  IoCheckmarkCircle,
  IoChevronDown,
  IoDocumentTextOutline,
  IoLogoYoutube,
  IoAdd,
} from 'react-icons/io5';
import { AppLoadingScreen } from '../components/AppLoadingScreen';
import { AddRevisionDialog } from '../features/profile/components/AddRevisionDialog';
import { getPublicKeyStages, getPublicPastPapers } from '../utils/api.js';
import {
  clearPastPaperResult,
  getPastPaperResults,
  savePastPaperResult,
} from '../utils/profile.js';
import {
  findKeyStage,
  getGradesForKeyStage,
  getKeyStageId,
  getKeyStageLabel,
  isAlevelKeyStage,
  isGcseKeyStage,
  isKs4OnlyKeyStage,
  KEY_STAGE_IDS,
  sortKeyStages,
} from '../utils/keyStages.js';
import {
  comparePapersNewestFirst,
  comparePapersOldestFirst,
  parseYearSeries,
  sortYearSeriesLabels,
} from '../utils/pastPaperSort.js';
import { PAST_PAPER_SUBJECT_META, pastPaperSubjectLabel } from '../utils/pastPaperSubjects.js';

const SUBJECT_META = PAST_PAPER_SUBJECT_META;

const PAGE_SIZE = 8;

function SubjectIcon({ name, className = 'w-7 h-7' }) {
  const common = { className, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: '1.8', strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  switch (name) {
    case 'maths':
      return (
        <svg {...common}>
          <rect x="4" y="3" width="16" height="18" rx="2" />
          <path d="M8 7h8M8 11h8M8 15h3M15 15h1M8 18h3M15 18h1" />
        </svg>
      );
    case 'biology':
      return (
        <svg {...common}>
          <path d="M12 21c4-4 7-7.5 7-11.2A7 7 0 0012 3a7 7 0 00-7 6.8C5 13.5 8 17 12 21z" />
          <path d="M12 11c1.2-1.4 2-2.6 2-3.6A2 2 0 0012 5" />
        </svg>
      );
    case 'chemistry':
      return (
        <svg {...common}>
          <path d="M9 3h6M10 3v5L6.4 16.2A3.4 3.4 0 009.5 21h5a3.4 3.4 0 003.1-4.8L14 8V3" />
          <path d="M8.5 14h7" />
        </svg>
      );
    case 'physics':
      return (
        <svg {...common}>
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(60 12 12)" />
          <ellipse cx="12" cy="12" rx="9" ry="4" transform="rotate(-60 12 12)" />
          <ellipse cx="12" cy="12" rx="9" ry="4" />
          <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'english':
    case 'english-language':
    case 'english-literature':
      return (
        <svg {...common}>
          <path d="M4 5.5A2.5 2.5 0 016.5 3H12v16H6.5A2.5 2.5 0 014 16.5v-11z" />
          <path d="M20 5.5A2.5 2.5 0 0017.5 3H12v16h5.5A2.5 2.5 0 0020 16.5v-11z" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <path d="M4 5h16v14H4z" />
          <path d="M8 9h8M8 13h5" />
        </svg>
      );
  }
}

function SelectField({ label, value, onChange, options, placeholder }) {
  const list = Array.isArray(options) ? options.filter((opt) => opt != null && opt !== '') : [];
  return (
    <label className="block">
      <span className="text-xs font-semibold text-ink/60 uppercase tracking-wide">{label}</span>
      <div className="relative mt-1">
        <select
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          className="w-full appearance-none rounded-xl border border-sky-100 bg-white px-3 py-2.5 pr-9 text-sm text-ink shadow-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
        >
          <option value="">{placeholder || `All ${label}`}</option>
          {list.map((opt, index) => {
            const isObj = typeof opt === 'object';
            const val = isObj ? String(opt.value ?? opt.id ?? '') : String(opt);
            const text = isObj ? String(opt.label ?? opt.name ?? opt.value ?? '') : String(opt);
            if (!val) return null;
            return <option key={`${val}-${index}`} value={val}>{text || val}</option>;
          })}
        </select>
        <IoChevronDown className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink/40" />
      </div>
    </label>
  );
}

function PaperAction({ href, label, sublabel, icon: Icon, tone = 'blue', onClick, iconOnly = false }) {
  if (!href && !onClick) return null;
  const tones = {
    blue: 'bg-[#eaf4ff] text-[#2f7de1] hover:bg-[#dcebff]',
    green: 'bg-[#e8f8ef] text-[#1f9d57] hover:bg-[#d6f3e3]',
    red: 'bg-[#fdecec] text-[#e11d48] hover:bg-[#fbdada]',
  };
  if (iconOnly) {
    const iconClass = `inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition ${tones[tone] || tones.blue}`;
    return (
      <button type="button" onClick={onClick} className={iconClass} aria-label={label} title={label}>
        <Icon className="text-xl" aria-hidden />
      </button>
    );
  }
  const className = `inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-semibold transition ${tones[tone] || tones.blue}`;
  const content = (
    <>
      <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/80">
        <Icon className="text-[18px]" />
      </span>
      <span className="leading-tight text-left">
        {label}
        {sublabel ? <span className="block text-[10px] font-medium opacity-80">{sublabel}</span> : null}
      </span>
    </>
  );
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={className}>
        {content}
      </button>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
      {content}
    </a>
  );
}

function subjectLabel(key) {
  return pastPaperSubjectLabel(key);
}

/**
 * The past-paper library (#574, #592, #885).
 *
 * Browse and open papers without login or a plan — the listing page and
 * `GET /api/past-papers` are a free funnel. Completing a paper and its score stay in the
 * learner's local profile (guests are sent to login for that action only).
 */
export default function PastPapers() {
  const [params, setParams] = useSearchParams();
  const [keyStages, setKeyStages] = useState([]);
  const [papers, setPapers] = useState([]);
  const [filterOptions, setFilterOptions] = useState({ boards: [], tiers: [], papers: [], yearSeries: [], subjects: [], grades: [] });
  const [loading, setLoading] = useState(true);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
  const [sortOrder, setSortOrder] = useState('newest');
  const [plannerOpen, setPlannerOpen] = useState(false);
  const [plannerPaper, setPlannerPaper] = useState(null);
  const [paperResults, setPaperResults] = useState(() => getPastPaperResults());
  const [scorePaper, setScorePaper] = useState(null);
  const [scoreMode, setScoreMode] = useState('complete');
  // Marks belong to one account: if another signs in while the page is open, show theirs (#1073).
  useEffect(() => {
    const onOwner = () => setPaperResults(getPastPaperResults());
    window.addEventListener('profile:owner', onOwner);
    return () => window.removeEventListener('profile:owner', onOwner);
  }, []);
  const paramsRef = useRef(params);
  paramsRef.current = params;

  const keyStageId = params.get('keyStage') || '';
  const gradeId = params.get('grade') || '';
  const subjectParam = params.get('subject');
  const subject = subjectParam ? subjectParam.toLowerCase() : '';
  const board = params.get('board') || '';
  const tier = params.get('tier') || '';
  const paperNumber = params.get('paper') || '';
  const yearSeries = params.get('yearSeries') || '';

  const pastPaperStages = useMemo(() => {
    const fromApi = sortKeyStages(keyStages).filter(
      (ks) => (isGcseKeyStage(ks) || isAlevelKeyStage(ks)) && !isKs4OnlyKeyStage(ks)
    );
    const hasGcse = fromApi.some((ks) => isGcseKeyStage(ks));
    const hasAlevel = fromApi.some((ks) => isAlevelKeyStage(ks));
    const extra = [];
    if (!hasGcse) extra.push({ id: KEY_STAGE_IDS.gcse, name: 'GCSE', key: 'gcse' });
    if (!hasAlevel) extra.push({ id: KEY_STAGE_IDS.alevel, name: 'A Level', key: 'alevel' });
    return [...fromApi, ...extra];
  }, [keyStages]);

  const selectedKeyStage = useMemo(
    () => findKeyStage(pastPaperStages, keyStageId)
      || pastPaperStages.find((ks) => isGcseKeyStage(ks))
      || pastPaperStages[0]
      || null,
    [pastPaperStages, keyStageId]
  );
  const resolvedKeyStageId = selectedKeyStage ? getKeyStageId(selectedKeyStage) : keyStageId;
  const stageLabel = getKeyStageLabel(selectedKeyStage);
  const pageTitle = stageLabel.short && stageLabel.short !== 'Stage'
    ? `${stageLabel.short} Past Papers`
    : 'Past Papers';

  const gradeOptions = useMemo(
    () => getGradesForKeyStage(keyStages, resolvedKeyStageId),
    [keyStages, resolvedKeyStageId]
  );

  const subjectTabs = useMemo(() => {
    const fromData = Array.isArray(filterOptions.subjects) ? filterOptions.subjects : [];
    // Only show real subjects that exist for this stage — never fake FALLBACK tabs that yield 0 results.
    const keys = fromData.length ? fromData : [];
    return keys.map((key) => ({
      key,
      label: subjectLabel(key),
      iconColor: SUBJECT_META[key]?.iconColor || 'text-primary',
    }));
  }, [filterOptions.subjects]);

  const parsedYearSeries = useMemo(() => parseYearSeries(yearSeries), [yearSeries]);

  useEffect(() => {
    document.title = `${pageTitle} | Resourceful Learning`;
    return () => {
      document.title = 'Resourceful Learning';
    };
  }, [pageTitle]);

  const matchesSubject = (paperSubject, wanted) => {
    const have = String(paperSubject || '').toLowerCase();
    const need = String(wanted || '').toLowerCase();
    if (!need) return true;
    if (!have) return false;
    return have === need || have.startsWith(`${need}-`) || have.startsWith(`${need} `);
  };

  const loadData = useCallback(async () => {
    if (!resolvedKeyStageId) return;
    setLoading(true);
    try {
      // Load ALL public papers for this key stage first (ignore subject/board/etc).
      // Then filter in the UI so subject tabs always match real data.
      const stageRows = await getPublicPastPapers({ keyStageId: resolvedKeyStageId });
      const allRows = Array.isArray(stageRows) ? stageRows : [];

      const availableSubjects = [...new Set(
        allRows.map((r) => String(r.subject || '').toLowerCase()).filter(Boolean)
      )];

      let activeSubject = subject;
      if (availableSubjects.length) {
        const exact = availableSubjects.includes(activeSubject);
        const prefix = availableSubjects.find(
          (s) => activeSubject && (s === activeSubject || s.startsWith(`${activeSubject}-`))
        );
        if (!activeSubject || (!exact && !prefix)) {
          activeSubject = availableSubjects.includes('maths') ? 'maths' : availableSubjects[0];
        } else if (!exact && prefix) {
          activeSubject = prefix;
        }
      } else {
        activeSubject = '';
      }

      if (activeSubject && activeSubject !== subject) {
        const next = new URLSearchParams(paramsRef.current);
        next.set('subject', activeSubject);
        // Drop stale grade filter that can hide every paper.
        next.delete('grade');
        setParams(next, { replace: true });
        return;
      }

      let rows = allRows;
      if (gradeId) {
        const byGrade = rows.filter((r) => String(r.gradeId || '') === String(gradeId));
        // Stale grade in the URL (e.g. from another stage) can hide every paper.
        if (!byGrade.length && rows.length) {
          const next = new URLSearchParams(paramsRef.current);
          next.delete('grade');
          setParams(next, { replace: true });
          return;
        }
        rows = byGrade;
      }
      if (activeSubject) rows = rows.filter((r) => matchesSubject(r.subject, activeSubject));
      if (board) rows = rows.filter((r) => String(r.board || '') === String(board));
      if (tier) rows = rows.filter((r) => String(r.tier || '') === String(tier));
      if (paperNumber) rows = rows.filter((r) => String(r.paperNumber || '') === String(paperNumber));
      if (parsedYearSeries.series || parsedYearSeries.examYear) {
        rows = rows.filter((r) => {
          const seriesOk = parsedYearSeries.series
            ? String(r.series || '').toLowerCase() === String(parsedYearSeries.series).toLowerCase()
            : true;
          const yearOk = parsedYearSeries.examYear
            ? String(r.examYear || r.year || '') === String(parsedYearSeries.examYear)
            : true;
          return seriesOk && yearOk;
        });
      }

      const scopedForFilters = activeSubject
        ? allRows.filter((r) => matchesSubject(r.subject, activeSubject))
        : allRows;

      const uniq = (arr) => [...new Set(arr.filter((v) => v != null && v !== '').map((v) => String(v)))];

      setPapers(rows);
      setFilterOptions({
        boards: uniq(scopedForFilters.map((r) => r.board)).sort((a, b) => a.localeCompare(b)),
        tiers: uniq(scopedForFilters.map((r) => r.tier)).sort((a, b) => a.localeCompare(b)),
        papers: uniq(scopedForFilters.map((r) => r.paperNumber)).sort((a, b) => a.localeCompare(b)),
        yearSeries: sortYearSeriesLabels(scopedForFilters.map((r) => r.yearSeries).filter(Boolean)),
        grades: [],
        subjects: availableSubjects,
      });
    } catch {
      setPapers([]);
      setFilterOptions({ boards: [], tiers: [], papers: [], yearSeries: [], subjects: [], grades: [] });
    } finally {
      setLoading(false);
      setVisibleCount(PAGE_SIZE);
    }
  }, [
    resolvedKeyStageId,
    subject,
    gradeId,
    board,
    tier,
    paperNumber,
    parsedYearSeries.series,
    parsedYearSeries.examYear,
    setParams,
  ]);

  useEffect(() => {
    getPublicKeyStages()
      .then((ks) => setKeyStages(sortKeyStages(Array.isArray(ks) ? ks : [])))
      .catch(() => setKeyStages([]));
  }, []);

  useEffect(() => {
    if (!pastPaperStages.length) return;
    const current = findKeyStage(pastPaperStages, params.get('keyStage'));
    if (current) return;
    const gcse = pastPaperStages.find((ks) => isGcseKeyStage(ks));
    const defaultId = getKeyStageId(gcse) || getKeyStageId(pastPaperStages[0]) || KEY_STAGE_IDS.gcse;
    const next = new URLSearchParams(params);
    next.set('keyStage', defaultId);
    setParams(next, { replace: true });
  }, [pastPaperStages, params, setParams]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const sortedPapers = useMemo(() => {
    const list = [...papers];
    list.sort(sortOrder === 'newest' ? comparePapersNewestFirst : comparePapersOldestFirst);
    return list;
  }, [papers, sortOrder]);

  const yearSeriesOptions = useMemo(() => {
    try {
      const raw = Array.isArray(filterOptions.yearSeries) ? filterOptions.yearSeries : [];
      return sortYearSeriesLabels(raw, sortOrder !== 'oldest');
    } catch {
      return [];
    }
  }, [filterOptions.yearSeries, sortOrder]);

  // Drop stale year/series selection so the controlled <select> never holds an invalid value.
  useEffect(() => {
    if (!yearSeries) return;
    if (!yearSeriesOptions.length) return;
    if (yearSeriesOptions.includes(yearSeries)) return;
    const next = new URLSearchParams(paramsRef.current);
    next.delete('yearSeries');
    setParams(next, { replace: true });
  }, [yearSeries, yearSeriesOptions, setParams]);

  const visiblePapers = sortedPapers.slice(0, visibleCount);

  const updateParam = (key, value) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key === 'keyStage') {
      next.delete('grade');
      next.delete('board');
      next.delete('tier');
      next.delete('paper');
      next.delete('yearSeries');
      // Subject list differs by stage — clear so loadData picks the first available.
      next.delete('subject');
    }
    if (key === 'subject') {
      next.delete('board');
      next.delete('tier');
      next.delete('paper');
      next.delete('yearSeries');
    }
    if (key === 'grade') {
      next.delete('board');
      next.delete('tier');
      next.delete('paper');
      next.delete('yearSeries');
      next.delete('subject');
    }
    setParams(next);
  };

  const clearFilters = () => {
    const next = new URLSearchParams();
    next.set('keyStage', getKeyStageId(selectedKeyStage) || KEY_STAGE_IDS.gcse);
    if (subject) next.set('subject', subject);
    setParams(next);
  };

  const resultHeading = [
    board && board !== 'General' ? board : null,
    stageLabel.short && stageLabel.short !== 'Stage' ? stageLabel.short : null,
    subjectLabel(subject),
  ].filter(Boolean).join(' ');

  const resultSubheading = [
    tier ? `${tier} tier` : null,
    paperNumber || null,
    papers.find((p) => p.paperType)?.paperType || null,
  ].filter(Boolean).join(' • ');

  return (
    <div className="bg-[#e8f3fb] min-h-screen pt-[var(--site-nav-height,80px)]">
      {/*
        Art covers the band; copy flows in document order so subject pills can grow the
        section instead of overflowing under the sticky navbar (#409).
      */}
      <section className="relative overflow-hidden bg-white md:min-h-[20rem]">
        <img
          src="/images/past-paper-new-bnr.png"
          alt=""
          className="hidden md:block pointer-events-none select-none absolute inset-0 h-full w-full object-cover object-center"
        />

        <div className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
          <div className="max-w-md lg:max-w-lg md:pr-16">
            <nav className="text-sm text-primary mb-4">
              <Link to="/" className="hover:underline">Home</Link>
              <span className="mx-1.5 text-primary/50">›</span>
              <span>Resources</span>
              <span className="mx-1.5 text-primary/50">›</span>
              <span className="underline underline-offset-4 decoration-primary/40">{pageTitle}</span>
            </nav>

            <h1 className="text-[2.1rem] sm:text-5xl lg:text-[3.4rem] font-extrabold leading-[1.05] tracking-tight">
              <span className="text-[#163a73]">{stageLabel.short && stageLabel.short !== 'Stage' ? `${stageLabel.short} ` : ''}</span>
              <span className="text-[#2f7de1]">Past Papers</span>
            </h1>
            <p className="mt-4 font-['Caveat',cursive] text-[1.85rem] lg:text-[2.2rem] leading-tight font-bold text-[#4aa3e8] -rotate-2">
              Same practice.
              <br />
              A brighter{' '}
              <span className="relative inline-block">
                you.
                <span className="absolute left-0 right-0 -bottom-1 h-2 rounded-full bg-[#f6d453]" />
              </span>
            </p>

            <div className="mt-6 flex flex-wrap gap-3">
              {subjectTabs.map((s) => {
                const active = subject === s.key;
                return (
                  <button
                    key={s.key}
                    type="button"
                    onClick={() => updateParam('subject', s.key)}
                    className={`inline-flex items-center gap-2.5 rounded-xl px-4 py-2.5 text-sm font-semibold shadow-sm border transition ${
                      active
                        ? 'bg-[#2f7de1] text-white border-[#2f7de1]'
                        : 'bg-white text-[#163a73] border-sky-100 hover:border-primary/40'
                    }`}
                  >
                    <span className={active ? 'text-white' : s.iconColor}>
                      <SubjectIcon name={s.key} className="w-6 h-6" />
                    </span>
                    {s.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <div className="w-full px-4 sm:px-6 lg:px-8 py-8">
        {/* Key stage tabs */}
        <div className="mb-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-ink/50 mb-2">Key Stage</p>
          <div className="flex flex-wrap gap-2">
            {pastPaperStages.map((ks) => {
              const id = getKeyStageId(ks);
              const label = getKeyStageLabel(ks);
              const active = resolvedKeyStageId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => updateParam('keyStage', id)}
                  className={`inline-flex items-center rounded-full px-4 py-2 text-sm font-semibold border transition ${
                    active
                      ? 'bg-primary text-white border-primary shadow-sm'
                      : 'bg-white text-ink/70 border-ink/10 hover:border-primary/30'
                  }`}
                >
                  {label.short}
                  {label.desc ? <span className="hidden sm:inline font-normal opacity-80"> · {label.desc}</span> : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Year / grade within key stage */}
        {gradeOptions.length > 0 && (
          <div className="mb-6">
            <p className="text-xs font-semibold uppercase tracking-wide text-ink/50 mb-2">Year</p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => updateParam('grade', '')}
                className={`rounded-full px-3 py-1.5 text-sm font-medium border transition ${
                  !gradeId ? 'bg-ink text-white border-ink' : 'bg-white text-ink/70 border-ink/10 hover:border-primary/30'
                }`}
              >
                All years
              </button>
              {gradeOptions.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => updateParam('grade', g.id)}
                  className={`rounded-full px-3 py-1.5 text-sm font-medium border transition ${
                    gradeId === g.id ? 'bg-ink text-white border-ink' : 'bg-white text-ink/70 border-ink/10 hover:border-primary/30'
                  }`}
                >
                  {g.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="rounded-2xl border border-sky-100 bg-gradient-to-r from-sky-50/80 to-white p-4 sm:p-5 mb-8 shadow-sm">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <SelectField label="Exam Board" value={board} onChange={(v) => updateParam('board', v)} options={filterOptions.boards || []} placeholder="All boards" />
            <SelectField label="Tier" value={tier} onChange={(v) => updateParam('tier', v)} options={filterOptions.tiers || []} placeholder="All tiers" />
            <SelectField label="Paper" value={paperNumber} onChange={(v) => updateParam('paper', v)} options={filterOptions.papers || []} placeholder="All papers" />
            <SelectField label="Year / Series" value={yearSeries} onChange={(v) => updateParam('yearSeries', v)} options={yearSeriesOptions} placeholder="All sittings" />
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => loadData()}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-primary/90 transition"
            >
              Find Papers
              <IoArrowForward />
            </button>
            <button type="button" onClick={clearFilters} className="text-sm font-semibold text-ink/60 hover:text-primary">
              Clear filters
            </button>
          </div>
        </div>

        <div className="flex w-full flex-col gap-8">
          <section className="w-full min-w-0">
            <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
              <div>
                <h2 className="text-2xl font-extrabold text-[#163a73]">{resultHeading || pageTitle}</h2>
                {resultSubheading && <p className="text-sm text-slate-500 mt-1">{resultSubheading}</p>}
              </div>
              <div className="flex items-center gap-3 text-sm text-slate-500">
                <span>Showing {sortedPapers.length} result{sortedPapers.length === 1 ? '' : 's'}</span>
                <div className="relative">
                  <select
                    value={sortOrder}
                    onChange={(e) => setSortOrder(e.target.value)}
                    className="appearance-none rounded-lg border border-slate-200 bg-white pl-3 pr-8 py-1.5 text-sm text-[#163a73] font-medium"
                  >
                    <option value="newest">Newest first</option>
                    <option value="oldest">Oldest first</option>
                  </select>
                  <IoChevronDown className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-slate-400" />
                </div>
              </div>
            </div>

            {loading ? (
              <AppLoadingScreen variant="section" />
            ) : visiblePapers.length === 0 ? (
              <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center">
                <p className="font-semibold text-[#163a73]">No past papers found</p>
                <p className="text-sm text-slate-500 mt-2">
                  Try another year, subject, or key stage — or check back later as we add more papers.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {visiblePapers.map((paper) => (
                  <article key={paper.id} className="w-full min-w-0 rounded-2xl border border-slate-100 bg-white px-4 py-4 sm:px-5 shadow-[0_1px_2px_rgba(16,24,40,0.04)]">
                    <div className="flex w-full min-w-0 flex-col gap-3 lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
                      <div className="min-w-0">
                        <h3 className="text-lg font-extrabold text-[#163a73]">
                          {String(paper.yearSeries || `${paper.series || ''} ${paper.examYear || ''}`.trim() || 'Past paper')}
                        </h3>
                        <p className="text-sm text-slate-500 mt-0.5">
                          {[paper.paperNumber, paper.paperType, paper.tier].filter(Boolean).map(String).join(' • ')}
                        </p>
                      </div>
                      <div className="flex w-full min-w-0 flex-wrap items-center gap-2 lg:w-auto lg:justify-end">
                        <PaperAction href={paper.examPaperUrl ? safeResourceHref(paper.examPaperUrl) : ''} label="Exam Paper PDF" icon={IoDocumentTextOutline} tone="blue" />
                        <PaperAction href={paper.markSchemeUrl ? safeResourceHref(paper.markSchemeUrl) : ''} label="Mark Scheme PDF" icon={IoCheckmarkCircle} tone="green" />
                        <PaperAction href={paper.walkthroughUrl} label="Watch Walkthrough" sublabel="YouTube" icon={IoLogoYoutube} tone="red" />
                        <PaperAction
                          label="Add to Planner"
                          icon={IoAdd}
                          tone="blue"
                          iconOnly
                          onClick={() => {
                            setPlannerPaper(paper);
                            setPlannerOpen(true);
                          }}
                        />
                        <PastPaperCompleteButton
                          paper={paper}
                          result={paperResults[paper.id]}
                          onComplete={(next) => {
                            setScorePaper(next);
                            setScoreMode('complete');
                          }}
                          onUpdateScore={() => {
                            setScorePaper(paper);
                            setScoreMode('complete');
                          }}
                          onIncomplete={() => {
                            setPaperResults(clearPastPaperResult(paper.id));
                          }}
                        />
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            )}

            {!loading && visibleCount < sortedPapers.length && (
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                className="mt-4 w-full rounded-xl bg-[#eaf4ff] py-3 text-sm font-semibold text-[#2f7de1] hover:bg-[#dcebff] transition"
              >
                Show more papers ↓
              </button>
            )}
          </section>

          <aside className="grid w-full gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-violet-100 bg-[#f4f0fb] p-5">
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-white text-violet-500 shadow-sm">
                <IoCalendarOutline className="text-xl" />
              </div>
              <h3 className="font-extrabold text-[#163a73]">Plan your revision</h3>
              <p className="text-sm text-slate-500 mt-1 leading-relaxed">
                Add past papers to your revision planner and stay on track for your exams.
              </p>
              <button
                type="button"
                onClick={() => {
                  setPlannerPaper(null);
                  setPlannerOpen(true);
                }}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#2f7de1] bg-white px-3 py-2 text-sm font-semibold text-[#2f7de1] hover:bg-[#eaf4ff] transition"
              >
                Open Revision Planner
                <IoArrowForward />
              </button>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-white p-5">
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-500">
                <IoBulbOutline className="text-xl" />
              </div>
              <h3 className="font-extrabold text-[#163a73]">Need help after your paper?</h3>
              <p className="text-sm text-slate-500 mt-1 leading-relaxed">
                Use Skill Quest to revise the topics you struggled with.
              </p>
              <Link
                to={`/packs?keyStage=${resolvedKeyStageId}&view=skillquest`}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[#2f7de1] bg-white px-3 py-2 text-sm font-semibold text-[#2f7de1] hover:bg-[#eaf4ff] transition"
              >
                Explore Skill Quest
                <IoArrowForward />
              </Link>
            </div>
          </aside>
        </div>
      </div>

      <AddRevisionDialog
        open={plannerOpen}
        initialGradeId={gradeId || plannerPaper?.gradeId || ''}
        initialPastPaper={plannerPaper}
        onClose={() => {
          setPlannerOpen(false);
          setPlannerPaper(null);
        }}
      />

      {scorePaper ? (
        <PastPaperScoreModal
          paper={scorePaper}
          mode={scoreMode}
          initialScore={paperResults[scorePaper.id]?.score}
          initialTotal={paperResults[scorePaper.id]?.total}
          onSkip={() => {
            savePastPaperResult(scorePaper.id);
            setPaperResults(getPastPaperResults());
            setScorePaper(null);
          }}
          onSave={({ score, total }) => {
            savePastPaperResult(scorePaper.id, { score, total });
            setPaperResults(getPastPaperResults());
            setScoreMode('saved');
          }}
          onClose={() => setScorePaper(null)}
        />
      ) : null}
    </div>
  );
}
