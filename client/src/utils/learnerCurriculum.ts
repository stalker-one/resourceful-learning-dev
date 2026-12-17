import { getProfile, getLastActivity, updateProfile } from './profile.js';
import { KEY_STAGE_IDS, inferKeyStageIdFromGradeName, isEyfsKeyStage } from './keyStages.js';

export type KeyStageGradeTree = {
  id?: string;
  name?: string;
  key?: string;
  grades?: { id?: string; name?: string; key?: string }[];
};

export type LearningFocusId = 'maths' | 'english' | 'science' | 'exams' | 'explore';

export type LearnerCurriculum = {
  keyStage?: string;
  yearGroupName?: string;
  learningFocus?: LearningFocusId;
  onboardingComplete?: boolean;
};

export const LEARNING_FOCUS_OPTIONS: { id: LearningFocusId; title: string; description: string }[] = [
  { id: 'maths', title: 'Maths', description: 'Numbers, problem-solving and confidence with calculations.' },
  { id: 'english', title: 'English', description: 'Reading, writing and vocabulary.' },
  { id: 'science', title: 'Science', description: 'How the world works — biology, chemistry and physics.' },
  { id: 'exams', title: 'Exam revision', description: 'GCSE-style practice and getting exam-ready.' },
  { id: 'explore', title: 'Explore everything', description: 'A mix of subjects — I will pick as I go.' },
];

export function readLearnerCurriculum(): LearnerCurriculum {
  const prof = getProfile() || {};
  return {
    keyStage: prof.keyStage ? String(prof.keyStage) : undefined,
    yearGroupName: prof.yearGroupName ? String(prof.yearGroupName) : undefined,
    learningFocus: prof.learningFocus as LearningFocusId | undefined,
    onboardingComplete: Boolean(prof.onboardingComplete),
  };
}

/** Hub-style year label for leaderboards and tool defaults. */
export function learnerYearLabel(): string {
  const stored = readLearnerCurriculum().yearGroupName;
  if (stored) return stored;
  const prof = getProfile() || {};
  if (prof.yearGroupName) return String(prof.yearGroupName);
  if (prof.gradeName) return String(prof.gradeName);
  const store = prof.unitProgress || {};
  for (const byS of Object.values(store)) {
    for (const units of Object.values(byS || {})) {
      for (const rec of Object.values(units || {})) {
        if ((rec as { gradeName?: string })?.gradeName) {
          return String((rec as { gradeName?: string }).gradeName);
        }
      }
    }
  }
  return '';
}

export function hasLearnerYearStored(): boolean {
  return Boolean(readLearnerCurriculum().yearGroupName);
}

export function needsLearnerOnboarding(): boolean {
  const cur = readLearnerCurriculum();
  if (cur.onboardingComplete) return false;
  if (cur.yearGroupName && cur.keyStage) return false;
  return true;
}

/** Wipe year / focus / onboarding flags so a new student account always sees `/onboarding` (#776). */
export function resetLearnerCurriculum(): LearnerCurriculum {
  updateProfile({
    keyStage: '',
    yearGroupName: '',
    learningFocus: '',
    onboardingComplete: false,
  });
  try {
    window.dispatchEvent(new CustomEvent('profile:curriculum', { detail: readLearnerCurriculum() }));
  } catch {
    /* ignore */
  }
  return readLearnerCurriculum();
}

function keyStageIdFromLabel(label: string): string {
  const compact = String(label || '').toLowerCase().replace(/[\s_-]+/g, '');
  if (compact.includes('ks3')) return KEY_STAGE_IDS.ks3;
  if (compact.includes('ks2')) return KEY_STAGE_IDS.ks2;
  if (compact.includes('ks1')) return KEY_STAGE_IDS.ks1;
  if (compact.includes('gcse') || compact.includes('ks4')) return KEY_STAGE_IDS.gcse;
  if (compact.includes('alevel') || compact.includes('alevels')) return KEY_STAGE_IDS.alevel;
  if (compact.includes('eyfs') || compact.includes('earlyyears')) return KEY_STAGE_IDS.eyfs;
  return '';
}

/** Signed-in students land on Skill Quest for their year instead of the marketing home. */
export function isMongoGradeId(value: string): boolean {
  return /^[a-f0-9]{24}$/i.test(String(value || '').trim());
}

/** 1–13 from "Year 9", "Y9" or "9". */
export function yearNumberFromLabel(label: string): number | null {
  const text = String(label || '').trim().toLowerCase();
  const match = text.match(/year\s*(\d{1,2})/) || text.match(/\by\s*(\d{1,2})\b/) || text.match(/^(\d{1,2})$/);
  if (!match) return null;
  const year = parseInt(match[1], 10);
  return year >= 1 && year <= 13 ? year : null;
}

/** Nursery / Reception — not numbered years, so they never share Year-N matching. */
export function earlyYearsToken(label: string): 'nursery' | 'reception' | null {
  const text = String(label || '').trim().toLowerCase();
  if (/\bnursery\b/.test(text)) return 'nursery';
  if (/\breception\b/.test(text)) return 'reception';
  return null;
}

export function isEarlyYearsYearLabel(label: string): boolean {
  return earlyYearsToken(label) != null;
}

export function gradeMatchesYear(gradeName: string, yearLabel: string): boolean {
  const name = String(gradeName || '').trim().toLowerCase();
  const year = String(yearLabel || '').trim().toLowerCase();
  if (!name || !year) return false;
  if (name === year) return true;
  const leftEy = earlyYearsToken(name);
  const rightEy = earlyYearsToken(year);
  if (leftEy && rightEy) return leftEy === rightEy;
  const left = yearNumberFromLabel(name);
  const right = yearNumberFromLabel(year);
  return left != null && left === right;
}

export function flattenKeyStageGrades(
  keyStages: KeyStageGradeTree[],
): { id: string; name: string; keyStageId: string; keyStageName: string }[] {
  const out: { id: string; name: string; keyStageId: string; keyStageName: string }[] = [];
  (Array.isArray(keyStages) ? keyStages : []).forEach((ks) => {
    (Array.isArray(ks.grades) ? ks.grades : []).forEach((grade) => {
      if (!grade?.id) return;
      out.push({
        id: String(grade.id),
        name: String(grade.name || ''),
        keyStageId: String(ks.id || ''),
        keyStageName: String(ks.name || ''),
      });
    });
  });
  return out;
}

/**
 * Map a hub year label (Nursery, Year 8, …) to a CMS grade id from `/api/key-stages` (#798).
 */
export function resolveGradeIdFromKeyStages(
  keyStages: KeyStageGradeTree[],
  yearName: string,
  keyStageHint = '',
): string {
  const grades = flattenKeyStageGrades(keyStages);
  if (!grades.length) return '';
  const year = String(yearName || '').trim();
  const byYear = year
    ? grades.find((grade) => gradeMatchesYear(grade.name, year))
    : undefined;
  if (byYear?.id) return byYear.id;

  const hint = String(keyStageHint || '').trim();
  const eyfsHint = /eyfs|early/i.test(hint) || hint === KEY_STAGE_IDS.eyfs;
  if (!isEarlyYearsYearLabel(year) && !eyfsHint) {
    return pickLearnerGradeId(
      grades.map((grade) => ({ id: grade.id, name: grade.name })),
      { yearName: year },
    );
  }

  const token = earlyYearsToken(year);
  const eyfsGrades = grades.filter((grade) => {
    if (isEyfsKeyStage({ id: grade.keyStageId, name: grade.keyStageName, key: '' })) return true;
    const blob = `${grade.keyStageName} ${grade.name}`.toLowerCase();
    return /\beyfs\b|early/.test(blob) || earlyYearsToken(grade.name) != null;
  });
  if (token) {
    const match = eyfsGrades.find((grade) => earlyYearsToken(grade.name) === token);
    if (match?.id) return match.id;
  }
  return eyfsGrades[0]?.id || '';
}

/**
 * The grade the learner should see: their year first, then a stored id, then Year 7.
 * Early-years labels never fall through to Year 7 (#791); soft-match EYFS grades (#798).
 */
export function pickLearnerGradeId(
  grades: { id: string; name?: string; keyStage?: string }[],
  hints: { yearName?: string; preferredIds?: string[]; keyStageHint?: string } = {},
): string {
  if (!grades.length) return '';
  const yearName = String(hints.yearName || '').trim();
  const byYear = yearName
    ? grades.find((grade) => gradeMatchesYear(String(grade.name || ''), yearName))
    : undefined;
  if (byYear?.id) return byYear.id;
  const preferred = (hints.preferredIds || []).map((id) => String(id || '').trim()).filter(Boolean);
  const byId = grades.find((grade) => preferred.includes(grade.id));
  if (byId?.id && (!yearName || gradeMatchesYear(String(byId.name || ''), yearName))) return byId.id;
  if (isEarlyYearsYearLabel(yearName)) {
    const token = earlyYearsToken(yearName);
    const eyfsSoft = grades.find((grade) => {
      const name = String(grade.name || '');
      const stage = String(grade.keyStage || '');
      if (token && earlyYearsToken(name) === token) return true;
      return /\beyfs\b|early/i.test(stage) || earlyYearsToken(name) != null;
    });
    return eyfsSoft?.id || '';
  }
  const year7 = grades.find((grade) => gradeMatchesYear(String(grade.name || ''), 'Year 7'));
  return year7?.id || grades[0]?.id || '';
}

export function studentYearLandingPath(): string {
  const prof = getProfile() || {};
  const cur = readLearnerCurriculum();
  const yearLabel = String(cur.yearGroupName || prof.yearGroupName || prof.gradeName || '').trim();
  const storedGradeId = String(prof.yearGroup || getLastActivity()?.gradeId || '').trim();
  const mongoGrade = isMongoGradeId(storedGradeId) ? storedGradeId : '';

  const keyStageId =
    keyStageIdFromLabel(String(cur.keyStage || prof.keyStage || ''))
    || inferKeyStageIdFromGradeName(yearLabel);

  const params = new URLSearchParams();
  if (mongoGrade) params.set('grade', mongoGrade);
  if (keyStageId) params.set('keyStage', keyStageId);
  if (yearLabel) params.set('year', yearLabel);
  const qs = params.toString();
  return qs ? `/skill-quest?${qs}#skill-quest` : '/skill-quest#skill-quest';
}

/**
 * After a parent opens a child's session, drop leftover year ids from this browser and store
 * the year the parent set on that child. Skill Quest otherwise falls back to Year 7.
 */
export function applyLinkedChildCurriculum(yearGroup: string, keyStage = '') {
  const yearGroupName = String(yearGroup || '').trim();
  const stage = String(keyStage || '').trim();
  const last = getLastActivity() || {};
  updateProfile({
    yearGroup: '',
    lastActivity: { ...last, gradeId: '', keyStageId: '' },
  });
  if (!yearGroupName) return readLearnerCurriculum();
  return saveLearnerCurriculum({
    yearGroupName,
    keyStage: stage,
    markOnboardingComplete: true,
  });
}

export function saveLearnerCurriculum(patch: LearnerCurriculum & { markOnboardingComplete?: boolean }) {
  const yearGroupName = patch.yearGroupName !== undefined
    ? String(patch.yearGroupName || '').trim()
    : undefined;
  // Nursery / Reception always belong under EYFS — keep key stage aligned when the year is early years.
  let keyStage = patch.keyStage !== undefined ? String(patch.keyStage || '').trim() : undefined;
  const yearForStage = yearGroupName !== undefined
    ? yearGroupName
    : String(readLearnerCurriculum().yearGroupName || '').trim();
  if (
    isEarlyYearsYearLabel(yearForStage)
    && (keyStage !== undefined || patch.yearGroupName !== undefined)
  ) {
    const candidate = keyStage !== undefined
      ? keyStage
      : String(readLearnerCurriculum().keyStage || '').trim();
    const eyfsish = /eyfs|early/i.test(candidate) || candidate === KEY_STAGE_IDS.eyfs;
    keyStage = eyfsish && candidate ? candidate : 'EYFS';
  }

  const next = updateProfile({
    ...(keyStage !== undefined ? { keyStage } : {}),
    ...(yearGroupName !== undefined ? { yearGroupName } : {}),
    ...(patch.learningFocus !== undefined ? { learningFocus: patch.learningFocus } : {}),
    ...(patch.markOnboardingComplete || patch.onboardingComplete
      ? { onboardingComplete: true }
      : {}),
  });
  try {
    window.dispatchEvent(new CustomEvent('profile:curriculum', { detail: readLearnerCurriculum() }));
  } catch {
    /* ignore */
  }
  return next;
}
