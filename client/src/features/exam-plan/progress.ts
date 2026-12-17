import { plural, toMinutes } from './dates';
import type { Exam, ExamPlan, RevisionItem } from './types';

export type Now = { date: string; minutes: number };

/** The UK clock: the day, and minutes past midnight. */
export function londonNow(at = new Date()): Now {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(at);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

const finished = (exam: Exam, now: Now) =>
  exam.date < now.date || (exam.date === now.date && toMinutes(exam.startTime) + exam.durationMinutes <= now.minutes);

export type PlanProgress = {
  nextExam: Exam | null;
  /** Whole days until it; 0 is today. */
  daysLeft: number;
  examsDone: number;
  sessions: number;
  sessionsDone: number;
  minutes: number;
  minutesDone: number;
};

export function planProgress(plan: ExamPlan, revision: RevisionItem[], now: Now): PlanProgress {
  const nextExam = plan.exams.find((exam) => !finished(exam, now)) ?? null;
  const done = revision.filter((item) => item.done);
  const total = (items: RevisionItem[]) => items.reduce((sum, item) => sum + item.durationMinutes, 0);
  return {
    nextExam,
    daysLeft: nextExam ? Math.round((Date.parse(`${nextExam.date}T00:00:00Z`) - Date.parse(`${now.date}T00:00:00Z`)) / 86_400_000) : 0,
    examsDone: plan.exams.filter((exam) => finished(exam, now)).length,
    sessions: revision.length,
    sessionsDone: done.length,
    minutes: total(revision),
    minutesDone: total(done),
  };
}

export function countdown(days: number): string {
  if (days <= 0) return 'Today!';
  if (days === 1) return 'Tomorrow';
  return plural(days, 'day');
}

/** How far into the last forty days before an exam: 0 further off than that, 100 on the day. */
export const closeness = (days: number) => percent(Math.max(0, 40 - Math.max(0, days)), 40);

export const percent = (part: number, whole: number) => (whole > 0 ? Math.round((part / whole) * 100) : 0);

/** One line of encouragement, about where they actually are. */
export function cheer({ nextExam, daysLeft, sessions, sessionsDone, examsDone }: PlanProgress): string {
  if (!nextExam) return examsDone > 0 ? 'Every exam is done. Well done, you did it!' : 'Add your first exam and the countdown starts.';
  if (daysLeft === 0) return `It is exam day for ${nextExam.subject}. Take a breath, you have got this!`;
  if (sessions === 0) return 'Add your first revision session and watch your progress grow.';
  if (sessionsDone === sessions) return 'All your planned revision is done. Brilliant work!';
  if (sessionsDone === 0) return 'Ready when you are. Start with one short session.';
  return percent(sessionsDone, sessions) >= 50 ? 'At least halfway there. Keep it up!' : 'Great start. Little and often wins.';
}
