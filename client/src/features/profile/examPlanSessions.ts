import { apiRequest } from '../../core/api';

/**
 * Exams from My Exam Planner, on the Revision Planner's calendar (#1130, #1149).
 *
 * Read from the tool's own API rather than imported from it: features do not reach into each
 * other. Only asked for while the `exam-plan` flag is on, and an answer of "no plan yet" is simply
 * no exams.
 */
export type ExamPlanSession = {
  planId: string;
  sessionId: string;
  date: string;
  /** HH:MM */
  time: string;
  subject: string;
  title: string;
  minutes: number;
  /** The exam is over. Nobody ticks an exam off. */
  done: boolean;
};

type Plan = {
  id?: string;
  exams?: Array<{ id?: string; subject?: string; paper?: string; date?: string; startTime?: string; durationMinutes?: number }>;
};

/** The UK wall clock now, as YYYY-MM-DDTHH:MM, so it compares with an exam's own date and time. */
export function londonNow(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

function endOf(date: string, time: string, minutes: number): string {
  const [hour = 0, minute = 0] = time.split(':').map(Number);
  const end = Math.min(hour * 60 + minute + minutes, 24 * 60 - 1);
  return `${date}T${String(Math.floor(end / 60)).padStart(2, '0')}:${String(end % 60).padStart(2, '0')}`;
}

export function examSessionsFrom(plans: Plan[] | null | undefined, now = londonNow()): ExamPlanSession[] {
  return (plans ?? []).flatMap((plan) =>
    (plan.exams ?? [])
      .filter((exam) => plan.id && exam.id && /^\d{4}-\d{2}-\d{2}$/.test(String(exam.date || '')))
      .map((exam) => {
        const date = String(exam.date);
        const time = String(exam.startTime || '');
        const minutes = Number(exam.durationMinutes) || 0;
        const subject = exam.subject || 'Exam';
        return {
          planId: String(plan.id),
          sessionId: String(exam.id),
          date,
          time,
          subject,
          title: exam.paper ? `${subject} · ${exam.paper}` : subject,
          minutes,
          done: endOf(date, time, minutes) <= now,
        };
      }),
  );
}

export async function listExamPlanSessions(): Promise<ExamPlanSession[]> {
  try {
    return examSessionsFrom((await apiRequest<{ plans?: Plan[] }>('/api/exam-plans')).plans);
  } catch {
    return [];
  }
}
