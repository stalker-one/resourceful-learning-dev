import type { RevisionItem } from './types';

/** A session as the Revision Planner stores it (`utils/profile.js`). */
export type StoredSession = {
  id?: string;
  date?: string;
  time?: string;
  type?: string;
  subject?: string;
  topic?: string;
  unitName?: string;
  topicId?: string;
  unitId?: string;
  activity?: string;
  duration?: number;
  completed?: boolean;
  pastPaperId?: string;
  /** Which tool planned it: `exam-plan` for this one (#1230), empty for the rest. */
  source?: string;
};

/** The `source` this tool writes on the sessions it adds to the Revision Planner. */
export const EXAM_PLAN_SOURCE = 'exam-plan';

const isDate = (value: unknown) => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ''));
const isTime = (value: unknown) => /^([01]\d|2[0-3]):[0-5]\d$/.test(String(value ?? ''));

function fromSession(session: StoredSession): RevisionItem {
  const subject = session.subject || 'Revision';
  return {
    key: `plan-${session.id}`,
    source: 'plan',
    planId: String(session.id),
    date: String(session.date),
    startTime: isTime(session.time) ? String(session.time) : '',
    durationMinutes: Number(session.duration) || 30,
    subject,
    title: session.topic && session.topic !== subject ? session.topic : session.activity || 'Revision',
    unitName: session.unitName || '',
    topic: session.topic || '',
    linked: Boolean(session.topicId || session.unitId || session.pastPaperId),
    done: Boolean(session.completed),
  };
}

/**
 * Was this session planned in My Exam Plan? New ones say so (`source`, #1230). Before the
 * marker, this tool saved `type: 'other'` with the activity `Revision`; the profile planner has
 * not written that pair since #1070, so those are still shown here.
 */
export function plannedHere(session: StoredSession): boolean {
  if (session.source) return session.source === EXAM_PLAN_SOURCE;
  return session.type === 'other' && session.activity === 'Revision';
}

/**
 * What this tool planned between two dates, by day and then by time. The profile calendar shows
 * everything else (homework, Skill Quest, its own sessions); this page does not (#1230).
 */
export function revisionBetween(sessions: StoredSession[], span: { startDate: string; endDate: string }): RevisionItem[] {
  const inside = (date: unknown) => isDate(date) && String(date) >= span.startDate && String(date) <= span.endDate;
  return sessions
    .filter((session) => session.id && inside(session.date) && plannedHere(session))
    .map(fromSession)
    .sort((a, b) => a.date.localeCompare(b.date) || a.startTime.localeCompare(b.startTime));
}
