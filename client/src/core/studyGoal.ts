/** Weekly study-time target a parent (or teacher) set for a learner, mirrored for the student planner. */

export type StudyGoalSource = 'parent' | 'teacher' | 'student';

export type StudyGoal = {
  minutes: number;
  source: StudyGoalSource;
};

const PREFIX = 'rl.study-goal.';
const MINUTES_MIN = 30;
const MINUTES_MAX = 20 * 60;

export function studyGoalKey(userId: string): string {
  return PREFIX + userId;
}

function clampMinutes(minutes: number): number | null {
  const n = Math.round(Number(minutes));
  if (!Number.isFinite(n) || n < MINUTES_MIN || n > MINUTES_MAX) return null;
  return n;
}

export function rememberStudyGoal(userId: string, minutes: number, source: StudyGoalSource): StudyGoal | null {
  if (!userId || typeof localStorage === 'undefined') return null;
  const clamped = clampMinutes(minutes);
  if (clamped == null) return null;
  if (source === 'student') {
    const existing = readStudyGoal(userId);
    if (existing && existing.source !== 'student') return existing;
  }
  const goal: StudyGoal = { minutes: clamped, source };
  try {
    localStorage.setItem(studyGoalKey(userId), JSON.stringify(goal));
  } catch {
    return null;
  }
  return goal;
}

export function readStudyGoal(userId: string): StudyGoal | null {
  if (!userId || typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(studyGoalKey(userId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StudyGoal>;
    const minutes = clampMinutes(Number(parsed.minutes));
    if (minutes == null) return null;
    const source = parsed.source;
    if (source !== 'parent' && source !== 'teacher' && source !== 'student') return null;
    return { minutes, source };
  } catch {
    return null;
  }
}
