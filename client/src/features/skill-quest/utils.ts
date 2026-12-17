import {
  IoBook,
  IoCalculator,
  IoChatbubbles,
  IoColorPalette,
  IoDesktop,
  IoFlask,
  IoFlash,
  IoGlobe,
  IoLeaf,
  IoSchoolOutline,
  IoTime,
} from 'react-icons/io5';
import type { IconType } from 'react-icons';
import { resolveAssetUrl } from '../../utils/api.js';
import type { SkillQuestSkill, SkillQuestSubject, SkillQuestUnit } from './types';

/**
 * Split unit skills into learning topics vs the final-challenge topic (#806).
 * When a dedicated unit quiz exists, every skill counts toward N/N — do not peel the last one.
 * Without a unit quiz, the last skill remains the legacy Final Test topic.
 */
export function partitionUnitTopics(
  skills: SkillQuestSkill[] | null | undefined,
  hasUnitQuiz: boolean,
): { learningTopics: SkillQuestSkill[]; finalTestTopic: SkillQuestSkill | null } {
  const list = Array.isArray(skills) ? skills : [];
  if (!list.length) return { learningTopics: [], finalTestTopic: null };
  if (hasUnitQuiz) {
    return { learningTopics: list, finalTestTopic: null };
  }
  if (list.length === 1) {
    return { learningTopics: [], finalTestTopic: list[0] };
  }
  return {
    learningTopics: list.slice(0, -1),
    finalTestTopic: list[list.length - 1],
  };
}

export const canonicalSubject = (name?: string, key?: string) => {
  const n = String(name || '').toLowerCase();
  const k = String(key || '').toLowerCase();
  if (n.includes('math')) return { key: 'maths', name: 'Maths' };
  if (n.includes('english')) return { key: 'english', name: 'English' };
  if (n.includes('science') && !(/biology|chemistry|physics/).test(n)) return { key: 'science', name: 'Science' };
  return { key: k || n || 'other', name: name || key || 'Subject' };
};

/**
 * Skill Quest English Coming soon gate (#782 / #815 / #847 / #907).
 *
 * **Open everywhere (#912).** English is selectable on every year and every key stage — the same
 * as Maths and Science. The old year-gated Coming soon badge also flickered on KS switch: briefly
 * disagreeing `keyStage` / `gradeName` flipped English between soon and open. Keeping this helper
 * (always false) means call sites stay honest without reintroducing that gate.
 */
export function isEnglishComingSoon(
  _subject?: { name?: string; key?: string } | null,
  _keyStage?: string | { id?: string; name?: string; key?: string } | null,
  _gradeName?: string,
): boolean {
  return false;
}

/**
 * Prefer URL / last-activity subject over the first open card so Back keeps English (#847).
 * Subject id/key beat unit id, so a stale Maths unit hint cannot steal the restore.
 */
export function pickSubjectToRestore(
  deduped: SkillQuestSubject[],
  hints: {
    urlSubjectId?: string;
    currentSubjectId?: string;
    lastSubjectId?: string;
    lastSubjectKey?: string;
    lastUnitId?: string;
    prefSubjectIds?: string[];
  },
  isOpen: (subject: SkillQuestSubject) => boolean,
): SkillQuestSubject | null {
  const list = Array.isArray(deduped) ? deduped : [];
  if (!list.length) return null;
  const prefs = Array.isArray(hints.prefSubjectIds) ? hints.prefSubjectIds : [];
  const candidates: Array<SkillQuestSubject | null | undefined> = [
    findSubjectInList(list, { subjectId: hints.urlSubjectId }),
    hints.currentSubjectId ? list.find((s) => s.id === hints.currentSubjectId) : null,
    findSubjectInList(list, {
      subjectId: hints.lastSubjectId,
      subjectKey: hints.lastSubjectKey,
    }),
    findSubjectInList(list, { unitId: hints.lastUnitId }),
    ...prefs.map((id) => list.find((s) => s.id === id)),
    ...list,
  ];
  return candidates.find((s): s is SkillQuestSubject => s != null && isOpen(s)) || null;
}

export const dedupeAndOrderSubjects = (list: SkillQuestSubject[] | undefined) => {
  const map = new Map<string, SkillQuestSubject>();
  (Array.isArray(list) ? list : []).forEach((s) => {
    const c = canonicalSubject(s.name, s.key);
    if (!map.has(c.key)) {
      map.set(c.key, { id: s.id, key: c.key, name: c.name, imageUrl: s.imageUrl || '', unitObjs: Array.isArray(s.unitObjs) ? s.unitObjs.slice() : [] });
    } else {
      const prev = map.get(c.key);
      if (!prev) return;
      if (!prev.imageUrl && s.imageUrl) prev.imageUrl = s.imageUrl;
      const seen = new Set((prev.unitObjs || []).map((u) => u.id));
      (Array.isArray(s.unitObjs) ? s.unitObjs : []).forEach((u) => {
        if (u.id && !seen.has(u.id)) prev.unitObjs?.push(u);
      });
    }
  });
  const orderedKeys = ['maths', 'english', 'science'];
  return Array.from(map.values()).sort((a, b) => {
    const ai = orderedKeys.indexOf(a.key || '');
    const bi = orderedKeys.indexOf(b.key || '');
    if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
};

export const dedupeUnits = (units: SkillQuestUnit[] | undefined) => {
  const seen = new Set<string>();
  const arr: SkillQuestUnit[] = [];
  (Array.isArray(units) ? units : []).forEach((u) => {
    if (u?.id && !seen.has(u.id)) {
      seen.add(u.id);
      arr.push(u);
    }
  });
  const unitNumber = (name?: string) => {
    const m = String(name || '').match(/(\d+)/);
    return m ? parseInt(m[1], 10) : Number.POSITIVE_INFINITY;
  };
  arr.sort((a, b) => {
    const na = unitNumber(a.name);
    const nb = unitNumber(b.name);
    if (Number.isFinite(na) || Number.isFinite(nb)) {
      if (na !== nb) return na - nb;
    }
    return String(a.name || '').localeCompare(String(b.name || ''));
  });
  return arr;
};

/**
 * Prefer URL / current / last-activity unit over the first unit so Back keeps unit 4/5 (#800).
 */
export function pickUnitToRestore<T extends { id: string; name?: string }>(
  units: T[],
  hints: { urlUnitId?: string; currentUnitId?: string; lastUnitId?: string } = {},
): T | null {
  if (!units.length) return null;
  const url = String(hints.urlUnitId || '').trim();
  const current = String(hints.currentUnitId || '').trim();
  const last = String(hints.lastUnitId || '').trim();
  return (
    (url ? units.find((unit) => unit.id === url) : undefined)
    || (current ? units.find((unit) => unit.id === current) : undefined)
    || (last ? units.find((unit) => unit.id === last) : undefined)
    || units[0]
    || null
  );
}

export function findSubjectInList(
  deduped: SkillQuestSubject[],
  { subjectId, subjectKey, unitId }: { subjectId?: string; subjectKey?: string; unitId?: string } = {},
) {
  if (subjectId) {
    const byId = deduped.find((s) => s.id === subjectId);
    if (byId) return byId;
  }
  if (unitId) {
    const byUnit = deduped.find((s) =>
      dedupeUnits(s.unitObjs).some((u) => u.id === unitId),
    );
    if (byUnit) return byUnit;
  }
  if (subjectKey) {
    const key = String(subjectKey).toLowerCase();
    const byKey = deduped.find(
      (s) => s.key === key || String(s.name || '').toLowerCase() === key,
    );
    if (byKey) return byKey;
  }
  return null;
}

export type SubjectTheme = {
  match: (n: string, k: string) => boolean;
  Icon: IconType;
  gradient: string;
  border: string;
  ring: string;
  shadow: string;
  hoverBorder: string;
  btn: string;
  footer: string;
  doodle: string;
};

export const SUBJECT_THEMES: SubjectTheme[] = [
  {
    match: (n, k) => k === 'maths' || n.includes('math'),
    Icon: IoCalculator,
    gradient: 'from-sky-400 via-blue-500 to-indigo-600',
    border: 'border-blue-400',
    ring: 'ring-blue-400/35',
    shadow: 'shadow-blue-300/50',
    hoverBorder: 'hover:border-blue-300',
    btn: 'bg-blue-500 group-hover:bg-blue-600',
    footer: 'from-blue-50 to-white',
    doodle: 'maths',
  },
  {
    match: (n, k) => k === 'english' || n.includes('english'),
    Icon: IoBook,
    gradient: 'from-rose-400 via-pink-500 to-fuchsia-600',
    border: 'border-rose-400',
    ring: 'ring-rose-400/35',
    shadow: 'shadow-rose-300/50',
    hoverBorder: 'hover:border-rose-300',
    btn: 'bg-rose-500 group-hover:bg-rose-600',
    footer: 'from-rose-50 to-white',
    doodle: 'english',
  },
  {
    match: (n) => n.includes('biology'),
    Icon: IoLeaf,
    gradient: 'from-lime-400 via-green-500 to-emerald-600',
    border: 'border-green-400',
    ring: 'ring-green-400/35',
    shadow: 'shadow-green-300/50',
    hoverBorder: 'hover:border-green-300',
    btn: 'bg-green-500 group-hover:bg-green-600',
    footer: 'from-green-50 to-white',
    doodle: 'biology',
  },
  {
    match: (n) => n.includes('chemistry'),
    Icon: IoFlask,
    gradient: 'from-violet-400 via-purple-500 to-fuchsia-600',
    border: 'border-violet-400',
    ring: 'ring-violet-400/35',
    shadow: 'shadow-violet-300/50',
    hoverBorder: 'hover:border-violet-300',
    btn: 'bg-violet-500 group-hover:bg-violet-600',
    footer: 'from-violet-50 to-white',
    doodle: 'chemistry',
  },
  {
    match: (n) => n.includes('physics'),
    Icon: IoFlash,
    gradient: 'from-amber-400 via-orange-500 to-yellow-600',
    border: 'border-amber-400',
    ring: 'ring-amber-400/35',
    shadow: 'shadow-amber-300/50',
    hoverBorder: 'hover:border-amber-300',
    btn: 'bg-amber-500 group-hover:bg-amber-600',
    footer: 'from-amber-50 to-white',
    doodle: 'physics',
  },
  {
    match: (n, k) => k === 'science' || n.includes('science'),
    Icon: IoFlask,
    gradient: 'from-emerald-400 via-teal-500 to-cyan-600',
    border: 'border-emerald-400',
    ring: 'ring-emerald-400/35',
    shadow: 'shadow-emerald-300/50',
    hoverBorder: 'hover:border-emerald-300',
    btn: 'bg-emerald-500 group-hover:bg-emerald-600',
    footer: 'from-emerald-50 to-white',
    doodle: 'science',
  },
  {
    match: (n) => n.includes('geograph'),
    Icon: IoGlobe,
    gradient: 'from-cyan-400 via-sky-500 to-teal-600',
    border: 'border-cyan-400',
    ring: 'ring-cyan-400/35',
    shadow: 'shadow-cyan-300/50',
    hoverBorder: 'hover:border-cyan-300',
    btn: 'bg-cyan-500 group-hover:bg-cyan-600',
    footer: 'from-cyan-50 to-white',
    doodle: 'science',
  },
  {
    match: (n) => n.includes('history'),
    Icon: IoTime,
    gradient: 'from-orange-400 via-amber-500 to-rose-500',
    border: 'border-orange-400',
    ring: 'ring-orange-400/35',
    shadow: 'shadow-orange-300/50',
    hoverBorder: 'hover:border-orange-300',
    btn: 'bg-orange-500 group-hover:bg-orange-600',
    footer: 'from-orange-50 to-white',
    doodle: 'english',
  },
  {
    match: (n) => n.includes('ict') || n.includes('comput'),
    Icon: IoDesktop,
    gradient: 'from-blue-400 via-indigo-500 to-slate-700',
    border: 'border-indigo-400',
    ring: 'ring-indigo-400/35',
    shadow: 'shadow-indigo-300/50',
    hoverBorder: 'hover:border-indigo-300',
    btn: 'bg-indigo-500 group-hover:bg-indigo-600',
    footer: 'from-indigo-50 to-white',
    doodle: 'maths',
  },
  {
    match: (n) => n.includes('language') || n.includes('french') || n.includes('spanish'),
    Icon: IoChatbubbles,
    gradient: 'from-fuchsia-400 via-purple-500 to-indigo-500',
    border: 'border-fuchsia-400',
    ring: 'ring-fuchsia-400/35',
    shadow: 'shadow-fuchsia-300/50',
    hoverBorder: 'hover:border-fuchsia-300',
    btn: 'bg-fuchsia-500 group-hover:bg-fuchsia-600',
    footer: 'from-fuchsia-50 to-white',
    doodle: 'english',
  },
  {
    match: (n) => n.includes('art'),
    Icon: IoColorPalette,
    gradient: 'from-pink-400 via-orange-400 to-yellow-400',
    border: 'border-pink-400',
    ring: 'ring-pink-400/35',
    shadow: 'shadow-pink-300/50',
    hoverBorder: 'hover:border-pink-300',
    btn: 'bg-pink-500 group-hover:bg-pink-600',
    footer: 'from-pink-50 to-white',
    doodle: 'english',
  },
];

export const FALLBACK_THEME: Omit<SubjectTheme, 'match'> = {
  Icon: IoSchoolOutline,
  gradient: 'from-slate-400 via-slate-500 to-slate-600',
  border: 'border-slate-400',
  ring: 'ring-slate-400/35',
  shadow: 'shadow-slate-300/50',
  hoverBorder: 'hover:border-slate-300',
  btn: 'bg-slate-500 group-hover:bg-slate-600',
  footer: 'from-slate-50 to-white',
  doodle: 'maths',
};

export function getSubjectTheme(subject: SkillQuestSubject | null | undefined) {
  const name = String(subject?.name || '').toLowerCase();
  const key = String(subject?.key || '').toLowerCase();
  return SUBJECT_THEMES.find((t) => t.match(name, key)) || FALLBACK_THEME;
}

export function year7BannerPath(subject: SkillQuestSubject | null | undefined, gradeName?: string) {
  if (!String(gradeName || '').toLowerCase().includes('year 7')) return '';
  const nameLower = String(subject?.name || '').toLowerCase();
  const baseDir = '/images/year-7-banners/';
  if (subject?.key === 'maths') return `${baseDir}year7-maths.png`;
  if (subject?.key === 'english') return `${baseDir}year7-english.png`;
  if (nameLower.includes('biology') || (subject?.key === 'science' && !nameLower.includes('physics') && !nameLower.includes('chemistry'))) {
    return `${baseDir}year7-biology.png`;
  }
  if (nameLower.includes('physics')) return `${baseDir}year7-physics.png`;
  if (nameLower.includes('chemistry')) return `${baseDir}year7-chemistry.png`;
  return '';
}

export function subjectBannerPath(subject: SkillQuestSubject | null | undefined, gradeName?: string) {
  const uploaded = resolveAssetUrl(subject?.imageUrl || '');
  if (uploaded) return uploaded;
  return year7BannerPath(subject, gradeName);
}

export function topicListState({
  loading,
  error,
  skills,
}: {
  loading?: boolean;
  error?: string;
  skills?: SkillQuestSkillLike[];
}) {
  // Keep showing the current topics while a refresh is in flight (#914). Swapping to the
  // loading skeleton on every KS/unit fetch is what made the panel flicker.
  if (loading && (!skills || skills.length === 0)) return 'loading' as const;
  if (error && (!skills || skills.length === 0)) return 'error' as const;
  if (!skills || skills.length === 0) return 'empty' as const;
  return 'ready' as const;
}

type SkillQuestSkillLike = { id?: string };
