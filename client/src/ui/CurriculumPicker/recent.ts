import type { CurriculumLabels, CurriculumValue } from '../../core/curriculum';

// v3: entries now keep the subject and topic names apart, so a re-pick cannot double the label.
export const RECENT_STORAGE_KEY = 'rl.curriculumPicker.recent.v3';

/** Scoped per signed-in learner so a parent session on the same browser does not leak into a child (#509). */
export function recentStorageKey(learnerId?: string | null): string {
  const id = learnerId?.trim();
  return id ? `${RECENT_STORAGE_KEY}.${id}` : `${RECENT_STORAGE_KEY}.anonymous`;
}
// Two. It is a shortcut back to what you were just doing, not a history page — five chips wrapped
// onto three lines and pushed the rest of the form down the screen (#272).
const MAX_RECENT = 2;

export type RecentSelection = CurriculumValue & {
  /** What the chip shows: "Maths · Adding fractions". */
  label: string;
  subject?: string;
  topic?: string;
};

function canUseStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

export function readRecent(learnerId?: string | null): RecentSelection[] {
  if (!canUseStorage()) return [];
  try {
    const raw = localStorage.getItem(recentStorageKey(learnerId));
    const parsed = raw ? JSON.parse(raw) as RecentSelection[] : [];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_RECENT) : [];
  } catch {
    return [];
  }
}

export function rememberRecent(
  value: CurriculumValue,
  labels: CurriculumLabels,
  learnerId?: string | null,
): RecentSelection[] {
  if (value.topicId == null) return readRecent(learnerId);
  const label = [labels.subject, labels.topic].filter(Boolean).join(' · ') || `Topic ${value.topicId}`;
  const next: RecentSelection = {
    ...value,
    weakAreas: false,
    label,
    subject: labels.subject,
    topic: labels.topic,
  };
  const rest = readRecent(learnerId).filter((item) => item.topicId !== value.topicId);
  const list = [next, ...rest].slice(0, MAX_RECENT);
  if (canUseStorage()) {
    try {
      localStorage.setItem(recentStorageKey(learnerId), JSON.stringify(list));
    } catch {
      return list;
    }
  }
  return list;
}
