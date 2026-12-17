import { IoAdd, IoCheckmark } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import type { ExamPlanSession } from '../examPlanSessions';
import type { AssignedHomework } from '../homework';
import { dateKey, fmtTime, dayLabel, londonParts } from '../utils';
import { subjectLook } from './subjectIcon';
import styles from './Board.module.css';

function planTitle(p: { type?: string; subject?: string; topic?: string; activity?: string; pastPaperId?: string }): string {
  if (p.pastPaperId || /exam/i.test(p.activity ?? '')) return p.topic || 'Exam Paper';
  if (p.type === 'skillquest') return `Skill Quest ${p.subject ?? ''}`.trim();
  return p.topic || p.subject || 'Revision';
}

/**
 * The week, a column per day (#1069): each session a tinted card with its subject icon, how long it
 * is, and a ring to tick it done; teacher homework on its due day; an empty day invites a task.
 */
export function WeekGrid({
  weekDays,
  todayKey,
  plansByDate,
  homeworkByDate = {},
  examByDate = {},
  onSelectPlan,
  onSelectHomework,
  onTogglePlan,
  onAdd,
}: {
  weekDays: Date[];
  todayKey: string;
  plansByDate: Record<string, any[]>;
  homeworkByDate?: Record<string, AssignedHomework[]>;
  /** Exams from My Exam Planner (#1149). */
  examByDate?: Record<string, ExamPlanSession[]>;
  onSelectPlan: (plan: any) => void;
  onSelectHomework?: (item: AssignedHomework) => void;
  onTogglePlan?: (plan: any) => void;
  onAdd: (day: Date) => void;
}) {
  return (
    <div className={styles.gridWrap}>
      <div className={styles.grid}>
        {weekDays.map((d) => {
          const key = dateKey(d);
          const isToday = key === todayKey;
          const dayPlans = plansByDate[key] || [];
          const dayHomework = homeworkByDate[key] || [];
          const dayExam = examByDate[key] || [];
          const empty = dayPlans.length === 0 && dayHomework.length === 0 && dayExam.length === 0;
          return (
            <div key={key} className={cx(styles.day, isToday && styles.dayToday)}>
              <div className={styles.dayHead}>
                <span className={styles.dow}>{dayLabel(d)}</span>
                <span className={styles.date}>{londonParts(d).day}</span>
              </div>

              <div className={styles.dayBody}>
                {dayHomework.map((item) => {
                  const look = subjectLook({ homework: true });
                  return (
                    <button
                      key={`hw-${item.kind}-${item.id}`}
                      type="button"
                      className={cx(styles.session, styles[`tone-${look.tone}`])}
                      onClick={() => onSelectHomework?.(item)}
                    >
                      <span className={styles.sessionIcon} aria-hidden>
                        <look.Icon />
                      </span>
                      <span className={styles.sessionTitle}>{item.title}</span>
                      <span className={styles.sessionMeta}>Homework (Teacher)</span>
                      {item.done ? (
                        <span className={cx(styles.ring, styles.ringDone)} aria-label="Done">
                          <IoCheckmark aria-hidden />
                        </span>
                      ) : null}
                    </button>
                  );
                })}

                {dayExam.map((s) => {
                  const look = subjectLook({ subject: s.subject });
                  return (
                    <div key={`exam-${s.planId}-${s.sessionId}`} className={cx(styles.session, styles[`tone-${look.tone}`], s.done && styles.sessionDone)}>
                      <span className={styles.sessionIcon} aria-hidden>
                        <look.Icon />
                      </span>
                      <span className={styles.sessionTitle}>{s.title}</span>
                      <span className={styles.sessionMeta}>Exam · {s.time ? `${fmtTime(s.time)} · ` : ''}{s.minutes} min</span>
                      {s.done ? (
                        <span className={cx(styles.ring, styles.ringDone)} aria-label="Done">
                          <IoCheckmark aria-hidden />
                        </span>
                      ) : null}
                    </div>
                  );
                })}

                {dayPlans.map((p) => {
                  const look = subjectLook(p);
                  const done = Boolean(p.completed);
                  const title = planTitle(p);
                  return (
                    <div key={p.id} className={cx(styles.session, styles[`tone-${look.tone}`], done && styles.sessionDone)}>
                      <button type="button" className={styles.sessionOpen} onClick={() => onSelectPlan(p)} aria-label={`Open ${title}`}>
                        <span className={styles.sessionIcon} aria-hidden>
                          <look.Icon />
                        </span>
                        <span className={styles.sessionTitle}>{title}</span>
                        <span className={styles.sessionMeta}>{p.duration ? `${p.duration} min` : p.activity}</span>
                      </button>
                      {onTogglePlan ? (
                        <button
                          type="button"
                          className={cx(styles.ring, done && styles.ringDone)}
                          aria-pressed={done}
                          aria-label={`${done ? 'Undo' : 'Mark done'}: ${title}`}
                          onClick={() => onTogglePlan(p)}
                        >
                          {done ? <IoCheckmark aria-hidden /> : null}
                        </button>
                      ) : null}
                    </div>
                  );
                })}

                {empty ? (
                  <button type="button" className={styles.addTask} onClick={() => onAdd(d)}>
                    <IoAdd aria-hidden />
                    Add task
                  </button>
                ) : null}
              </div>

              <button type="button" onClick={() => onAdd(d)} className={styles.addDay}>
                <IoAdd aria-hidden /> Add
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
