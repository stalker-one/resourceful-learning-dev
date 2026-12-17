import type { TeacherWorksheet } from './api';

/**
 * Class homework as the teacher sees it (#935). The shape is the draft contract in #934; until the
 * server ships it, the list is rebuilt from worksheet assignments (`fromWorksheets`) and only
 * worksheets can be set.
 */

export type HomeworkType = 'worksheet' | 'past-paper' | 'skills-quest' | 'flashcards' | 'custom';

/** What kind of task it is (#1049). */
export type TaskType = 'learn' | 'practice' | 'quiz' | 'revision';

export type HomeworkItem = {
  id: string;
  type: HomeworkType;
  resourceId: string;
  title: string;
  tags: string[];
  /** Set by the Assign Homework flow (#1049); absent on older items. */
  instructions?: string;
  taskType?: TaskType;
  assignedTo: { kind: 'class' | 'students'; count: number };
  assignedAt: string;
  dueAt: string | null;
  /** `null` while completion is not tracked (worksheet fallback). */
  progress: { completed: number; total: number } | null;
};

export type HomeworkStatus = 'completed' | 'due-soon' | 'active' | 'overdue';

export type HomeworkFilter = 'all' | 'active' | 'due-soon' | 'overdue' | 'completed';

export const TYPE_LABEL: Record<HomeworkType, string> = {
  worksheet: 'Worksheet',
  'past-paper': 'Past Paper',
  'skills-quest': 'Skills Quest',
  flashcards: 'Flashcards',
  custom: 'Custom',
};

/** One student's homework in a class (#1049): set, and finished. */
export type StudentTally = { id: string; assigned: number; done: number };

const DAY = 24 * 60 * 60 * 1000;
/** "Due soon" means due within this many days. */
const DUE_SOON_DAYS = 3;

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** Whole calendar days from today to the due date: 0 today, 1 tomorrow, -1 yesterday. */
export function daysUntil(dueAt: string, now = new Date()): number {
  return Math.round((startOfDay(new Date(dueAt)) - startOfDay(now)) / DAY);
}

export function statusOf(item: HomeworkItem, now = new Date()): HomeworkStatus {
  const { progress, dueAt } = item;
  if (progress && progress.total > 0 && progress.completed >= progress.total) return 'completed';
  if (!dueAt) return 'active';
  const days = daysUntil(dueAt, now);
  if (days < 0) return 'overdue';
  if (days <= DUE_SOON_DAYS) return 'due-soon';
  return 'active';
}

/**
 * Which filter tabs an item counts under. Active is everything not yet finished by everyone, so
 * due-soon and overdue work stays active until it is done (#1192).
 */
export function matchesFilter(item: HomeworkItem, filter: HomeworkFilter, now = new Date()): boolean {
  if (filter === 'all') return true;
  const status = statusOf(item, now);
  if (filter === 'active') return status !== 'completed';
  return status === filter;
}

/** Tasks set through Assign Homework have a record to open; old worksheet assignments do not. */
export function canOpen(item: HomeworkItem): boolean {
  return item.progress !== null && !item.id.startsWith('worksheet-');
}

export function dueLabel(dueAt: string | null, now = new Date()): { date: string; relative: string } {
  if (!dueAt) return { date: 'No due date', relative: '' };
  const date = new Date(dueAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const days = daysUntil(dueAt, now);
  if (days === 0) return { date, relative: 'Today' };
  if (days === 1) return { date, relative: 'Tomorrow' };
  if (days > 1) return { date, relative: `In ${days} days` };
  if (days === -1) return { date, relative: 'Overdue by 1 day' };
  return { date, relative: `Overdue by ${-days} days` };
}

/** `YYYY-MM-DD` in local time, for date inputs and the Tomorrow / Next week shortcuts. */
export function dateInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

/** Fallback list until #934: one row per worksheet set for anyone in this class. */
export function fromWorksheets(sheets: TeacherWorksheet[], studentIds: string[]): HomeworkItem[] {
  const inClass = new Set(studentIds);
  const items: HomeworkItem[] = [];
  for (const sheet of sheets) {
    const rows = sheet.assignments.filter((row) => inClass.has(row.studentId));
    if (rows.length === 0) continue;
    const dues = rows.map((row) => row.dueAt).filter((d): d is string => Boolean(d)).sort();
    const assignedAt = rows.map((row) => row.assignedAt).sort().at(-1) ?? new Date().toISOString();
    items.push({
      id: sheet.id,
      type: 'worksheet',
      resourceId: sheet.id,
      title: sheet.title || 'Untitled worksheet',
      tags: sheet.subtitle ? [sheet.subtitle] : [],
      assignedTo: { kind: rows.length === studentIds.length ? 'class' : 'students', count: rows.length },
      assignedAt,
      dueAt: dues[0] ?? null,
      progress: null,
    });
  }
  return items.sort((a, b) => b.assignedAt.localeCompare(a.assignedAt));
}

/** Reception to Year 6 (EYFS, KS1, KS2): science is one subject there, not three (#1192). */
function isPrimary(d: { keyStage?: string; yearGroup?: string }): boolean {
  const stage = (d.keyStage || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (/^(eyfs|ks1|ks2|keystage1|keystage2)$/.test(stage)) return true;
  const year = /(\d+)/.exec(d.yearGroup || '');
  return /reception|nursery/i.test(d.yearGroup || '') || (year ? Number(year[1]) <= 6 : false);
}

/** The subject a teacher would name: primary Biology, Chemistry and Physics are Science. */
export function packSubject(d: { subject?: string; keyStage?: string; yearGroup?: string }): string {
  const subject = (d.subject || '').trim();
  if (!subject || !isPrimary(d)) return subject;
  if (/biolog|chemi|physic|science/i.test(subject)) return 'Science';
  if (/^math/i.test(subject)) return 'Maths';
  if (/^english/i.test(subject)) return 'English';
  return subject;
}
