const CUSTOM_SUBJECTS_KEY = 'rl_past_paper_custom_subjects';

/** Optional display/icon hints for common subjects (not a closed list). */
export const PAST_PAPER_SUBJECT_META = {
  maths: { label: 'Maths', iconColor: 'text-sky-500' },
  biology: { label: 'Biology', iconColor: 'text-emerald-500' },
  chemistry: { label: 'Chemistry', iconColor: 'text-violet-500' },
  physics: { label: 'Physics', iconColor: 'text-sky-400' },
  english: { label: 'English', iconColor: 'text-rose-500' },
  'english-language': { label: 'English Language', iconColor: 'text-rose-500' },
  'english-literature': { label: 'English Literature', iconColor: 'text-rose-600' },
  science: { label: 'Science', iconColor: 'text-emerald-500' },
  geography: { label: 'Geography', iconColor: 'text-teal-500' },
  history: { label: 'History', iconColor: 'text-amber-600' },
};

export function normalizePastPaperSubjectKey(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function pastPaperSubjectLabel(key) {
  const normalized = normalizePastPaperSubjectKey(key);
  if (PAST_PAPER_SUBJECT_META[normalized]?.label) return PAST_PAPER_SUBJECT_META[normalized].label;
  if (!normalized) return '';
  return normalized
    .split('-')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

function readCustomSubjects() {
  try {
    const raw = localStorage.getItem(CUSTOM_SUBJECTS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeCustomSubjects(list) {
  try {
    localStorage.setItem(CUSTOM_SUBJECTS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

/** Remember a past-papers-only subject (not Content Manager). */
export function rememberPastPaperSubject(nameOrKey) {
  const key = normalizePastPaperSubjectKey(nameOrKey);
  if (!key) return null;
  const name = String(nameOrKey || '').trim() || pastPaperSubjectLabel(key);
  const list = readCustomSubjects();
  const next = [
    { key, name },
    ...list.filter((s) => normalizePastPaperSubjectKey(s.key || s.name) !== key),
  ].slice(0, 80);
  writeCustomSubjects(next);
  return { key, name, subjectId: '', isCustom: true };
}

/** Rename a custom past-paper subject. Returns the updated entry or null. */
export function updatePastPaperSubject(oldKeyOrName, newNameOrKey) {
  const oldKey = normalizePastPaperSubjectKey(oldKeyOrName);
  const nextKey = normalizePastPaperSubjectKey(newNameOrKey);
  const nextName = String(newNameOrKey || '').trim() || pastPaperSubjectLabel(nextKey);
  if (!oldKey || !nextKey) return null;

  const list = readCustomSubjects();
  const existing = list.find((s) => normalizePastPaperSubjectKey(s.key || s.name) === oldKey);
  if (!existing) return null;

  const clash = list.some(
    (s) => normalizePastPaperSubjectKey(s.key || s.name) === nextKey
      && normalizePastPaperSubjectKey(s.key || s.name) !== oldKey
  );
  if (clash) return null;

  const next = list.map((s) => {
    if (normalizePastPaperSubjectKey(s.key || s.name) !== oldKey) return s;
    return { key: nextKey, name: nextName };
  });
  writeCustomSubjects(next);
  return { key: nextKey, name: nextName, subjectId: '', isCustom: true };
}

/** Remove a custom past-paper subject from the local list. */
export function deletePastPaperSubject(keyOrName) {
  const key = normalizePastPaperSubjectKey(keyOrName);
  if (!key) return false;
  const list = readCustomSubjects();
  const next = list.filter((s) => normalizePastPaperSubjectKey(s.key || s.name) !== key);
  if (next.length === list.length) return false;
  writeCustomSubjects(next);
  return true;
}

export function getCustomPastPaperSubjects() {
  return readCustomSubjects()
    .map((s) => {
      if (!s) return null;
      const key = normalizePastPaperSubjectKey(s.key || s.name);
      if (!key) return null;
      return {
        key,
        name: s.name || pastPaperSubjectLabel(key),
        subjectId: '',
        isCustom: true,
      };
    })
    .filter(Boolean);
}

/**
 * Merge grade subjects + admin-created custom subjects + subjects already used on papers.
 * No hardcoded past-paper-only subjects.
 */
export function mergePastPaperSubjectOptions(gradeSubjects = [], paperSubjects = []) {
  const map = new Map();

  const add = (entry) => {
    if (!entry || typeof entry !== 'object') return;
    const key = normalizePastPaperSubjectKey(entry.key || entry.name);
    if (!key) return;
    const prev = map.get(key);
    if (prev?.subjectId) return;
    const subjectId = String(entry.subjectId || entry._id || entry.id || '');
    map.set(key, {
      key,
      name: entry.name || prev?.name || pastPaperSubjectLabel(key) || key,
      subjectId: subjectId || prev?.subjectId || '',
      isCustom: Boolean(entry.isCustom) || Boolean(prev?.isCustom),
    });
  };

  (Array.isArray(gradeSubjects) ? gradeSubjects : []).forEach((s) => {
    if (!s) return;
    add({
      key: s.key || s.name,
      name: s.name || s.key,
      subjectId: s._id || s.id || '',
    });
  });

  getCustomPastPaperSubjects().forEach(add);

  (Array.isArray(paperSubjects) ? paperSubjects : []).forEach((raw) => {
    if (!raw) return;
    if (typeof raw === 'string') add({ key: raw, name: pastPaperSubjectLabel(raw) });
    else add(raw);
  });

  return Array.from(map.values()).sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

const CUSTOM_PAPERS_KEY = 'rl_past_paper_custom_papers';
const CUSTOM_BOARDS_KEY = 'rl_past_paper_custom_boards';
export const DEFAULT_PAST_PAPER_NUMBERS = ['Paper 1', 'Paper 2', 'Paper 3'];
export const DEFAULT_PAST_PAPER_BOARDS = ['General', 'AQA', 'Edexcel', 'OCR', 'WJEC', 'CIE', 'SATs'];

function normalizePaperLabel(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

function readCustomPapers() {
  try {
    const raw = localStorage.getItem(CUSTOM_PAPERS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeCustomPapers(list) {
  try {
    localStorage.setItem(CUSTOM_PAPERS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export function rememberPastPaperNumber(label) {
  const name = normalizePaperLabel(label);
  if (!name) return null;
  const list = readCustomPapers().map(normalizePaperLabel).filter(Boolean);
  const next = [name, ...list.filter((p) => p.toLowerCase() !== name.toLowerCase())].slice(0, 80);
  writeCustomPapers(next);
  return name;
}

export function getCustomPastPaperNumbers() {
  return readCustomPapers().map(normalizePaperLabel).filter(Boolean);
}

/** Defaults + custom + labels already used on papers. */
export function mergePastPaperNumberOptions(usedOnPapers = []) {
  const seen = new Set();
  const out = [];
  const add = (raw) => {
    const name = normalizePaperLabel(raw);
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(name);
  };
  DEFAULT_PAST_PAPER_NUMBERS.forEach(add);
  getCustomPastPaperNumbers().forEach(add);
  (Array.isArray(usedOnPapers) ? usedOnPapers : []).forEach(add);
  return out;
}

function normalizeBoardLabel(value) {
  return String(value || '').trim().replace(/\s+/g, ' ');
}

function readCustomBoards() {
  try {
    const raw = localStorage.getItem(CUSTOM_BOARDS_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeCustomBoards(list) {
  try {
    localStorage.setItem(CUSTOM_BOARDS_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
}

export function rememberPastPaperBoard(label) {
  const name = normalizeBoardLabel(label);
  if (!name) return null;
  const list = readCustomBoards().map(normalizeBoardLabel).filter(Boolean);
  const next = [name, ...list.filter((b) => b.toLowerCase() !== name.toLowerCase())].slice(0, 80);
  writeCustomBoards(next);
  return name;
}

export function getCustomPastPaperBoards() {
  return readCustomBoards().map(normalizeBoardLabel).filter(Boolean);
}

/** Defaults + custom + boards already used on papers. */
export function mergePastPaperBoardOptions(usedOnPapers = []) {
  const seen = new Set();
  const out = [];
  const add = (raw) => {
    const name = normalizeBoardLabel(raw);
    if (!name) return;
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(name);
  };
  DEFAULT_PAST_PAPER_BOARDS.forEach(add);
  getCustomPastPaperBoards().forEach(add);
  (Array.isArray(usedOnPapers) ? usedOnPapers : []).forEach(add);
  return out;
}
