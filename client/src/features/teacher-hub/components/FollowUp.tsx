import { useQuery } from '@tanstack/react-query';
import { IoCheckmarkCircle, IoEllipseOutline, IoOpenOutline, IoTimeOutline } from 'react-icons/io5';
import { Drawer, cx } from '../../../ui';
import { getHomeworkDetail, getStudentHomework, type HomeworkOutcome } from '../api';
import { dueLabel, TYPE_LABEL } from '../homework';
import styles from './FollowUp.module.css';

function minutesLabel(total: number): string {
  const n = Math.max(0, Math.round(total));
  if (n < 60) return `${n} min`;
  return `${Math.floor(n / 60)} h ${n % 60} min`;
}

function when(iso: string | null): string {
  return iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : '';
}

/** What the platform recorded for a type of task, so "no result" is not read as "did nothing". */
const NO_RESULT: Record<string, string> = {
  'past-paper': 'Marks are kept on the student’s device',
  worksheet: 'Ticked off when done',
  custom: 'Ticked off when done',
  'skills-quest': 'No quiz taken yet',
  flashcards: 'Not reviewed yet',
};

function Outcome({ outcome, type }: { outcome: HomeworkOutcome; type: string }) {
  return (
    <span className={styles.outcome}>
      <span className={cx(styles.status, outcome.done ? styles.done : styles.todo)}>
        {outcome.done ? <IoCheckmarkCircle aria-hidden /> : <IoEllipseOutline aria-hidden />}
        {outcome.done ? `Done${outcome.doneAt ? ` · ${when(outcome.doneAt)}` : ''}` : 'Not done yet'}
      </span>
      <span className={outcome.result ? styles.result : styles.noResult}>{outcome.result ?? NO_RESULT[type] ?? ''}</span>
    </span>
  );
}

/**
 * One homework task (#1192): what it was, and every student it was set for — done or not, their
 * result, and how long they have spent learning this week. Click a name for their whole record.
 */
export function HomeworkDetailDrawer({
  homeworkId,
  onClose,
  onOpenStudent,
}: {
  homeworkId: string;
  onClose: () => void;
  onOpenStudent: (studentId: string) => void;
}) {
  const detail = useQuery({ queryKey: ['teacher', 'homework', homeworkId], queryFn: () => getHomeworkDetail(homeworkId), enabled: Boolean(homeworkId) });
  const hw = detail.data?.homework;
  const due = hw ? dueLabel(hw.dueAt) : null;
  return (
    <Drawer
      open={Boolean(homeworkId)}
      onClose={onClose}
      title={hw ? `${TYPE_LABEL[hw.type]}: ${hw.title}` : 'Homework'}
      description={hw ? [hw.classroomName, due ? `Due ${due.date}${due.relative ? ` (${due.relative})` : ''}` : ''].filter(Boolean).join(' · ') : undefined}
    >
      {detail.isLoading ? <p className={styles.note}>Loading…</p> : null}
      {detail.isError ? <p className={styles.note}>This homework could not be loaded.</p> : null}
      {hw && detail.data ? (
        <div className={styles.body}>
          <div className={styles.summary}>
            <strong>
              {hw.progress?.completed ?? 0} of {hw.progress?.total ?? detail.data.students.length}
            </strong>{' '}
            done
            {hw.href ? (
              <a className={styles.openTask} href={hw.href} target="_blank" rel="noopener noreferrer">
                <IoOpenOutline aria-hidden /> Open the task
              </a>
            ) : null}
          </div>
          {hw.instructions ? <p className={styles.instructions}>{hw.instructions}</p> : null}
          <h3 className={styles.heading}>Set for {detail.data.students.length} {detail.data.students.length === 1 ? 'student' : 'students'}</h3>
          <ul className={styles.list} aria-label="Students set this homework">
            {detail.data.students.map((s) => (
              <li key={s.id} className={styles.row}>
                <button type="button" className={styles.name} onClick={() => onOpenStudent(s.id)}>
                  {s.name}
                </button>
                <Outcome outcome={s} type={hw.type} />
                <span className={styles.time}>
                  <IoTimeOutline aria-hidden /> {minutesLabel(s.minutesThisWeek)} this week
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Drawer>
  );
}

/** One student's homework in a class (#1192), with results and this week's study time. */
export function StudentHomeworkSection({
  classroomId,
  studentId,
  onOpenHomework,
}: {
  classroomId: string;
  studentId: string;
  onOpenHomework?: (homeworkId: string) => void;
}) {
  const data = useQuery({
    queryKey: ['teacher', 'classrooms', classroomId, 'students', studentId],
    queryFn: () => getStudentHomework(classroomId, studentId),
    enabled: Boolean(classroomId && studentId),
  });
  if (data.isLoading) return <p className={styles.note}>Loading their homework…</p>;
  if (data.isError || !data.data) return <p className={styles.note}>Their homework could not be loaded.</p>;
  const { student, homework } = data.data;
  const done = homework.filter((h) => h.done).length;
  return (
    <div className={styles.body}>
      <div className={styles.stats}>
        <span>
          <strong>{minutesLabel(student.minutesThisWeek)}</strong> learning this week
        </span>
        <span>
          <strong>
            {done} / {homework.length}
          </strong>{' '}
          homework done
        </span>
        {student.lastActiveAt ? (
          <span>
            Last active <strong>{when(student.lastActiveAt)}</strong>
          </span>
        ) : null}
      </div>
      <h3 className={styles.heading}>Homework set</h3>
      {homework.length === 0 ? <p className={styles.note}>No homework set for them in this class yet.</p> : null}
      <ul className={styles.list} aria-label="Homework set for this student">
        {homework.map((h) => {
          const due = dueLabel(h.dueAt);
          return (
            <li key={h.id} className={styles.row}>
              <button type="button" className={styles.name} onClick={() => onOpenHomework?.(h.id)}>
                {TYPE_LABEL[h.type]}: {h.title}
              </button>
              <Outcome outcome={h} type={h.type} />
              <span className={styles.time}>Due {due.date}</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
