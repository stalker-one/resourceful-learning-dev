/**
 * Everything on a day of the Revision Planner, in one list (#1130): the student's own sessions
 * (Skill Quest topics and past papers among them), homework a teacher set, and exams from
 * My Exam Planner. Kept pure so what counts as a task — and as done — is tested on its own.
 */

import type { ExamPlanSession } from './examPlanSessions';
import { HOMEWORK_KIND_LABEL, type AssignedHomework } from './homework';

export type PlannerEntrySource = 'plan' | 'homework' | 'exam-plan';

export type PlannerPlan = {
  id: string;
  date: string;
  time?: string;
  type?: string;
  subject?: string;
  topic?: string;
  activity?: string;
  unitName?: string;
  duration?: number;
  completed?: boolean;
  pastPaperId?: string;
  topicId?: string;
  unitId?: string;
};

export type PlannerEntry = {
  key: string;
  source: PlannerEntrySource;
  date: string;
  time: string;
  subject: string;
  title: string;
  detail: string;
  minutes: number;
  done: boolean;
  /** Whether the student can tick it here (a Skill Quest homework ticks itself once played). */
  canTick: boolean;
  plan?: PlannerPlan;
  homework?: AssignedHomework;
  exam?: ExamPlanSession;
};

export function planTitle(p: PlannerPlan): string {
  if (p.pastPaperId || /exam/i.test(p.activity ?? '')) return p.topic || 'Exam Paper';
  if (p.type === 'skillquest') return p.topic && p.topic !== p.subject ? p.topic : `Skill Quest ${p.subject ?? ''}`.trim();
  return p.topic || p.subject || 'Revision';
}

function planDetail(p: PlannerPlan): string {
  if (p.pastPaperId) return 'Past paper';
  if (p.type === 'skillquest') return ['Skill Quest', p.unitName].filter(Boolean).join(' · ');
  return p.activity || 'Revision';
}

export function entryFromPlan(p: PlannerPlan): PlannerEntry {
  return {
    key: `plan-${p.id}`,
    source: 'plan',
    date: p.date,
    time: p.time || '',
    subject: p.subject || 'Revision',
    title: planTitle(p),
    detail: planDetail(p),
    minutes: Number(p.duration) || 30,
    done: Boolean(p.completed),
    canTick: true,
    plan: p,
  };
}

export function entryFromHomework(h: AssignedHomework): PlannerEntry {
  return {
    key: `hw-${h.kind}-${h.id}`,
    source: 'homework',
    date: h.dueDate || '',
    time: '',
    subject: h.subject,
    title: h.title,
    detail: `Homework · ${HOMEWORK_KIND_LABEL[h.kind] ?? 'Task'}`,
    minutes: h.minutes,
    done: h.done,
    canTick: Boolean(h.canTick),
    homework: h,
  };
}

export function entryFromExam(s: ExamPlanSession): PlannerEntry {
  return {
    key: `exam-${s.planId}-${s.sessionId}`,
    source: 'exam-plan',
    date: s.date,
    time: s.time,
    subject: s.subject,
    title: s.title,
    detail: 'My Exam Planner',
    minutes: s.minutes,
    done: s.done,
    canTick: false,
    exam: s,
  };
}

export function plannerEntriesByDate(
  plans: PlannerPlan[],
  homework: AssignedHomework[],
  examSessions: ExamPlanSession[] = [],
): Record<string, PlannerEntry[]> {
  const map: Record<string, PlannerEntry[]> = {};
  const add = (entry: PlannerEntry) => {
    if (!entry.date) return;
    (map[entry.date] ??= []).push(entry);
  };
  homework.forEach((h) => add(entryFromHomework(h)));
  examSessions.forEach((s) => add(entryFromExam(s)));
  plans.forEach((p) => add(entryFromPlan(p)));
  // Timed sessions in time order; homework (no time) keeps its place first.
  Object.values(map).forEach((list) =>
    list.sort((a, b) => (a.time && b.time ? a.time.localeCompare(b.time) : 0)),
  );
  return map;
}

export type PlannerTally = { tasks: number; done: number; minutes: number; doneMinutes: number };

/** Study to do and done. An exam is on the calendar but is not a task to tick. */
export function tally(entries: PlannerEntry[]): PlannerTally {
  return entries.filter((entry) => entry.source !== 'exam-plan').reduce<PlannerTally>(
    (sum, entry) => ({
      tasks: sum.tasks + 1,
      done: sum.done + (entry.done ? 1 : 0),
      minutes: sum.minutes + entry.minutes,
      doneMinutes: sum.doneMinutes + (entry.done ? entry.minutes : 0),
    }),
    { tasks: 0, done: 0, minutes: 0, doneMinutes: 0 },
  );
}
