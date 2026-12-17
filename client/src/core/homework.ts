/**
 * Homework set for the signed-in student, from both places a teacher can set it.
 *
 * In `core` because two features show it on a calendar: the profile's Revision Planner and My Exam
 * Planner (#1149). Features do not import each other.
 */
import { apiRequest } from './api';

/** The UK calendar day an instant falls on, as YYYY-MM-DD (`en-CA` writes dates that way). */
function dateKeyLondon(at: Date): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}

export type HomeworkKind = 'worksheet' | 'past-paper' | 'skills-quest' | 'flashcards' | 'custom';

export type AssignedHomework = {
  id: string;
  title: string;
  subject: string;
  topic: string;
  dueDate: string | null;
  minutes: number;
  message: string | null;
  /** What it is (#934): a worksheet, a past paper or a Skills Quest topic. */
  kind: HomeworkKind;
  /** Where it is done: the worksheet, the paper's PDF or the Skill Quest topic. */
  href: string;
  /** Finished: a quest progressed in Skill Quest, a paper ticked off. Worksheets are not tracked. */
  done: boolean;
  /** Set by a teacher through the homework flow, so the student can tick it off (#1049). */
  canTick?: boolean;
};

export const HOMEWORK_KIND_LABEL: Record<HomeworkKind, string> = {
  worksheet: 'Worksheet',
  'past-paper': 'Past paper',
  'skills-quest': 'Skills Quest',
  flashcards: 'Flashcards',
  custom: 'Task',
};

type SetHomework = {
  id: string;
  type: HomeworkKind;
  /** The worksheet, paper, topic or pack it points at (#1049). */
  resourceId?: string;
  title: string;
  tags: string[];
  href: string;
  dueAt: string | null;
  done: boolean;
};

type AssignedList = {
  items: Array<{
    id: string;
    title: string | null;
    subtitle: string | null;
    meta: { topic?: string } | null;
    lengthMinutes: number;
    assignments: Array<{ dueAt: string | null; message: string | null }>;
  }>;
};

export function dueDateKey(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return /^\d{4}-\d{2}-\d{2}/.test(iso) ? iso.slice(0, 10) : null;
  }
  return dateKeyLondon(parsed);
}

export function mapAssignedHomework(items: AssignedList['items']): AssignedHomework[] {
  return (items || []).map((item) => {
    const assignment = item.assignments?.[0];
    const title = item.title || 'Worksheet';
    const subject = (item.subtitle || '').split('·')[0]?.trim() || 'Homework';
    return {
      id: item.id,
      title,
      subject,
      topic: item.meta?.topic || title,
      dueDate: dueDateKey(assignment?.dueAt),
      minutes: Number(item.lengthMinutes) > 0 ? Number(item.lengthMinutes) : 20,
      message: assignment?.message ?? null,
      kind: 'worksheet' as const,
      href: `/worksheets/${encodeURIComponent(item.id)}`,
      done: false,
    };
  });
}

/** Past papers and Skills Quest topics a teacher set (#934). */
export function mapSetHomework(items: SetHomework[]): AssignedHomework[] {
  return (items || []).map((item) => ({
    id: item.id,
    title: item.title,
    subject: item.tags?.[0] || 'Homework',
    topic: item.title,
    dueDate: dueDateKey(item.dueAt),
    minutes: item.type === 'past-paper' ? 60 : item.type === 'flashcards' ? 10 : 20,
    message: null,
    kind: item.type,
    href: item.href,
    done: Boolean(item.done),
    // A quest ticks itself once it is played.
    canTick: item.type !== 'skills-quest',
  }));
}

/** Tick a past paper off (or back on); the teacher's progress counts it. */
export async function setHomeworkDone(id: string, done: boolean): Promise<void> {
  await apiRequest(`/api/homework/${encodeURIComponent(id)}/done`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ done }),
  });
}

export async function listAssignedHomework(): Promise<AssignedHomework[]> {
  // Two sources, one list: worksheets set the old way, and past papers / quests (#934). Either
  // failing leaves the other.
  const [worksheets, set] = await Promise.all([
    apiRequest<AssignedList>('/api/worksheets?scope=assigned&limit=50')
      .then((data) => mapAssignedHomework(data.items || []))
      .catch(() => [] as AssignedHomework[]),
    apiRequest<{ homework?: SetHomework[] }>('/api/homework/mine')
      .then((data) => mapSetHomework(data.homework || []))
      .catch(() => [] as AssignedHomework[]),
  ]);
  // A worksheet set through the Assign Homework flow (#1049) is in both lists: keep the set one,
  // which carries the teacher's title, due date and done tick.
  const setSheets = new Set(set.filter((h) => h.kind === 'worksheet').map((h) => h.href));
  return [...set, ...worksheets.filter((w) => !setSheets.has(w.href))];
}

export function homeworkByDate(items: AssignedHomework[]): Record<string, AssignedHomework[]> {
  const map: Record<string, AssignedHomework[]> = {};
  for (const item of items) {
    if (!item.dueDate) continue;
    if (!map[item.dueDate]) map[item.dueDate] = [];
    map[item.dueDate].push(item);
  }
  return map;
}
