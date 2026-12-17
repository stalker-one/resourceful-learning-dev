import { IoAdd } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { DAY_SHORT, dayMonth, daysFrom, durationLabel, longDay, plural, timeRange, weekdayIndex, within } from '../dates';
import { subjectLook } from '../subjects';
import type { Exam, ExamPlan, RevisionItem } from '../types';
import styles from './Planner.module.css';

type Props = {
  plan: ExamPlan;
  /** Mondays to draw, oldest first. */
  weeks: string[];
  /** All the plan's weeks, so "Week 3" is the third of the plan and not of the month. */
  planWeeks: string[];
  /** YYYY-MM when only one month is on show; days of its neighbours are left blank. */
  month?: string;
  today: string;
  revision: Record<string, RevisionItem[]>;
  onOpenDay: (date: string) => void;
  onOpenWeek: (monday: string) => void;
  onAddExam: (date: string) => void;
  onOpenExam: (exam: Exam) => void;
};

function ExamCard({ exam, onOpen }: { exam: Exam; onOpen: () => void }) {
  const look = subjectLook(exam.subject);
  return (
    <button type="button" className={cx(styles.examCard, styles[`tone-${look.tone}`])} onClick={onOpen}>
      <span className={styles.examBadge}>Exam</span>
      <span className={styles.examName}>
        <span aria-hidden>{look.emoji}</span>
        <strong>{exam.subject}</strong>
      </span>
      {exam.paper ? <span className={styles.examPaper}>{exam.paper}</span> : null}
      {exam.topic || exam.unitName ? <span className={styles.examPaper}>{exam.topic || exam.unitName}</span> : null}
      <span className={styles.examTime}>
        {timeRange(exam.startTime, exam.durationMinutes)}
        <span className={styles.examLength}>{durationLabel(exam.durationMinutes)}</span>
      </span>
    </button>
  );
}

/** Weeks down, days across: the "All weeks" and "Month" views. */
export function MonthGrid({ plan, weeks, planWeeks, month, today, revision, onOpenDay, onOpenWeek, onAddExam, onOpenExam }: Props) {
  return (
    <div className={styles.gridScroll} role="region" aria-label="Exam timetable" tabIndex={0}>
      <table className={styles.month}>
        <thead>
          <tr>
            <th scope="col" className={styles.weekHead}>
              <span className={styles.srOnly}>Week</span>
            </th>
            {DAY_SHORT.map((day) => (
              <th key={day} scope="col">
                {day}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeks.map((monday) => (
            <tr key={monday}>
              <th scope="row" className={styles.weekCell}>
                <button type="button" onClick={() => onOpenWeek(monday)} aria-label={`Open week ${planWeeks.indexOf(monday) + 1}`}>
                  Week {planWeeks.indexOf(monday) + 1} <span aria-hidden>→</span>
                </button>
              </th>
              {daysFrom(monday, 7).map((date) => {
                if (!within(plan, date) || (month && !date.startsWith(month))) {
                  return <td key={date} className={styles.outside} />;
                }
                const exams = plan.exams.filter((exam) => exam.date === date);
                const sessions = revision[date] ?? [];
                return (
                  <td
                    key={date}
                    className={cx(styles.dayCell, weekdayIndex(date) > 4 && styles.weekend, date === today && styles.today)}
                  >
                    <div className={styles.dayHead}>
                      <button type="button" className={styles.dayOpen} onClick={() => onOpenDay(date)} aria-label={`Open ${longDay(date)}`}>
                        {dayMonth(date)}
                      </button>
                      <button type="button" className={styles.plus} onClick={() => onAddExam(date)} aria-label={`Add an exam on ${longDay(date)}`}>
                        <IoAdd aria-hidden />
                      </button>
                    </div>
                    {exams.map((exam) => (
                      <ExamCard key={exam.id} exam={exam} onOpen={() => onOpenExam(exam)} />
                    ))}
                    {sessions.length > 0 ? (
                      <button type="button" className={styles.revisionPill} onClick={() => onOpenDay(date)}>
                        {plural(sessions.length, 'revision session')}
                      </button>
                    ) : null}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
