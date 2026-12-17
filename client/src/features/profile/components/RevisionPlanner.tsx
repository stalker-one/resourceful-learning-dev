import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IoAdd,
  IoArrowForward,
  IoCalendarOutline,
  IoCheckmark,
  IoCheckmarkCircle,
  IoChevronBack,
  IoChevronForward,
  IoClipboard,
  IoDocumentText,
  IoFlame,
  IoFlash,
  IoLayers,
  IoPlay,
  IoSparkles,
  IoStatsChart,
  IoSunny,
  IoTime,
  IoTrophy,
} from 'react-icons/io5';
import { useFeature } from '../../../core/features';
import type { StudyGoal } from '../../../core/studyGoal';
import { cx } from '../../../ui/cx';
import type { ExamPlanSession } from '../examPlanSessions';
import type { AssignedHomework } from '../homework';
import { tally, type PlannerEntry } from '../plannerEntries';
import { dateKey, dayLabel, londonParts } from '../utils';
import { subjectLook } from './subjectIcon';
import { WeekGrid } from './WeekGrid';
import styles from './RevisionPlanner.module.css';

/** "40m", "1h 30m", "3h 00m" — how the planner writes time. */
function fmtMins(minutes: number): string {
  const n = Math.max(0, Math.round(minutes));
  if (n < 60) return `${n}m`;
  return `${Math.floor(n / 60)}h ${String(n % 60).padStart(2, '0')}m`;
}

/** Each weekday wears its own colour on the day tiles, as in the design (#1130). */
const DAY_TONES = ['violet', 'blue', 'green', 'pink', 'orange', 'lilac', 'sky'] as const;

function lookOf(entry: PlannerEntry) {
  // Homework wears its subject's colour when it has one, the homework house when it does not.
  if (entry.homework) return subjectLook(entry.subject && entry.subject !== 'Homework' ? { subject: entry.subject } : { homework: true });
  if (entry.plan) return subjectLook(entry.plan);
  return subjectLook({ subject: entry.subject });
}

function pct(done: number, total: number): number {
  return total ? Math.round((done / total) * 100) : 0;
}

function longDate(day: Date): string {
  return day.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/London' });
}

type Props = {
  weekStats: { completed: number; sessions: number; hours: number; mins: number; doneMinutes: number; totalMins?: number };
  streakCount?: number;
  weekLabel: string;
  weekDays: Date[];
  todayKey: string;
  plansByDate: Record<string, any[]>;
  plansCount: number;
  homework?: AssignedHomework[];
  homeworkByDate: Record<string, AssignedHomework[]>;
  /** Every task per day (#1130); when absent, the plans and homework given are used. */
  entriesByDate?: Record<string, PlannerEntry[]>;
  examByDate?: Record<string, ExamPlanSession[]>;
  studyGoal: StudyGoal | null;
  onPrevWeek: () => void;
  onNextWeek: () => void;
  onToday: () => void;
  onAdd: (day: Date) => void;
  onSelectPlan: (plan: any) => void;
  onSelectHomework: (item: AssignedHomework) => void;
  onSetGoal?: (minutes: number) => void;
  onPlanWeek: () => void;
  onTogglePlan: (plan: any) => void;
  onToggleHomework?: (item: AssignedHomework) => void;
  onToggleEntry?: (entry: PlannerEntry) => void;
  onOpenEntry?: (entry: PlannerEntry) => void;
};

/**
 * The Revision Planner (#1069, colour and connections #1130): today at a glance, the week's goal,
 * tasks, completed and progress, a tile per day, and the chosen day's plan — own sessions, Skill
 * Quest topics and past papers, a teacher's homework and exams from My Exam Planner, each started and
 * ticked off in place. Week shows the whole week as columns.
 */
export function RevisionPlanner({
  weekStats,
  streakCount = 0,
  weekLabel,
  weekDays,
  todayKey,
  plansByDate,
  homeworkByDate,
  entriesByDate,
  examByDate,
  studyGoal,
  onPrevWeek,
  onNextWeek,
  onToday,
  onAdd,
  onSelectPlan,
  onSelectHomework,
  onPlanWeek,
  onTogglePlan,
  onToggleHomework,
  onToggleEntry,
  onOpenEntry,
}: Props) {
  const [view, setView] = useState<'today' | 'week'>('today');
  const [picked, setPicked] = useState(todayKey);
  const dayPlanRef = useRef<HTMLElement>(null);
  const testMe = useFeature('test-me').enabled;
  const flashcards = useFeature('flashcards').enabled;
  const examPlan = useFeature('exam-plan').enabled;

  const keys = weekDays.map(dateKey);
  const showsThisWeek = keys.includes(todayKey);
  const selectedKey = keys.includes(picked) ? picked : showsThisWeek ? todayKey : keys[0] ?? todayKey;
  const selectedDay = weekDays[keys.indexOf(selectedKey)] ?? new Date();

  const entriesOn = (key: string): PlannerEntry[] => {
    if (entriesByDate) return entriesByDate[key] ?? [];
    // Older callers: build the day from plans and homework alone.
    return [
      ...(homeworkByDate[key] ?? []).map((h) => ({
        key: `hw-${h.kind}-${h.id}`, source: 'homework' as const, date: key, time: '', subject: h.subject, title: h.title,
        detail: 'Homework', minutes: h.minutes, done: h.done, canTick: Boolean(h.canTick), homework: h,
      })),
      ...(plansByDate[key] ?? []).map((p) => ({
        key: `plan-${p.id}`, source: 'plan' as const, date: key, time: p.time || '', subject: p.subject || 'Revision',
        title: p.topic || p.subject || 'Revision', detail: p.activity || 'Revision', minutes: Number(p.duration) || 30,
        done: Boolean(p.completed), canTick: true, plan: p,
      })),
    ];
  };

  const toggle = (entry: PlannerEntry) => {
    if (onToggleEntry) onToggleEntry(entry);
    else if (entry.plan) onTogglePlan(entry.plan);
    else if (entry.homework) onToggleHomework?.(entry.homework);
  };
  const open = (entry: PlannerEntry) => {
    if (onOpenEntry) onOpenEntry(entry);
    else if (entry.plan) onSelectPlan(entry.plan);
    else if (entry.homework) onSelectHomework(entry.homework);
  };

  const today = tally(entriesOn(todayKey));
  const goalMinutes = studyGoal?.minutes ?? 0;
  const doneMinutes = weekStats.doneMinutes;
  const goalMet = goalMinutes > 0 && doneMinutes >= goalMinutes;
  const progress = pct(weekStats.completed, weekStats.sessions);

  /** Today, and its plan — what the buttons promised and never did when nothing was planned. */
  const showToday = (scroll: boolean) => {
    onToday();
    setPicked(todayKey);
    setView('today');
    if (scroll) {
      window.requestAnimationFrame(() => dayPlanRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
    }
  };

  const day = tally(entriesOn(selectedKey));
  const dayEntries = entriesOn(selectedKey);
  const isToday = selectedKey === todayKey;

  return (
    <div className={styles.planner}>
      <div className={styles.head}>
        <div className={styles.brand}>
          <span className={cx(styles.icon, styles.iconLg, styles.violet)} aria-hidden>
            <IoCalendarOutline />
          </span>
          <div>
            <h2 className={styles.title}>
              Revision Planner <IoSparkles className={styles.spark} aria-hidden />
            </h2>
            <p className={styles.lede}>
              Plan smarter. Revise consistently. <span className={styles.ledePill}>Beat your exams.</span>
            </p>
          </div>
        </div>
        <div className={styles.headActions}>
          {streakCount > 0 ? (
            <span className={styles.streak}>
              <IoFlame aria-hidden /> {streakCount}-day streak
            </span>
          ) : null}
          <button type="button" onClick={() => onAdd(selectedDay)} className={styles.btnQuiet}>
            <IoAdd aria-hidden /> Add a task
          </button>
          <button type="button" onClick={onPlanWeek} className={styles.btnPrimary}>
            <IoSparkles aria-hidden /> Plan my week
          </button>
        </div>
      </div>

      <section className={styles.today} aria-labelledby="planner-today">
        <span className={styles.todaySun} aria-hidden>
          <IoSunny />
        </span>
        <div className={styles.todayCopy}>
          <h3 id="planner-today">Today</h3>
          <p>
            {today.tasks
              ? `${today.tasks} ${today.tasks === 1 ? 'task' : 'tasks'} planned · ${fmtMins(today.minutes)} of focused revision`
              : 'Nothing planned yet. Add a task or plan your week.'}
          </p>
          {today.tasks ? (
            <span className={styles.todayBar}>
              <progress className={styles.barLight} value={today.done} max={today.tasks} aria-label={`${today.done} of ${today.tasks} completed today`} />
              <span>
                {today.done} of {today.tasks} completed {today.done === today.tasks ? <IoCheckmarkCircle aria-hidden /> : null}
              </span>
            </span>
          ) : null}
        </div>
        <IoTrophy className={styles.todayTrophy} aria-hidden />
        <button type="button" className={styles.todayBtn} onClick={() => showToday(true)}>
          View today <IoArrowForward aria-hidden />
        </button>
      </section>

      <ul className={styles.stats}>
        <li className={styles.stat}>
          <span className={cx(styles.icon, styles.violet)} aria-hidden>
            <IoTime />
          </span>
          <span className={styles.statCopy}>
            <span className={styles.statLabel}>Weekly Goal</span>
            <span className={styles.statValue}>
              {fmtMins(doneMinutes)} {goalMinutes ? <small>/ {fmtMins(goalMinutes)}</small> : null}
              {goalMet ? <IoCheckmarkCircle className={styles.statTick} aria-label="Goal met" /> : null}
            </span>
            {goalMinutes ? null : <span className={styles.statHint}>Set one in Study Target</span>}
          </span>
        </li>
        <li className={styles.stat}>
          <span className={cx(styles.icon, styles.blue)} aria-hidden>
            <IoCalendarOutline />
          </span>
          <span className={styles.statCopy}>
            <span className={styles.statLabel}>This Week</span>
            <span className={styles.statValue}>
              {weekStats.sessions} {weekStats.sessions === 1 ? 'task' : 'tasks'}
            </span>
          </span>
        </li>
        <li className={styles.stat}>
          <span className={cx(styles.icon, styles.orange)} aria-hidden>
            <IoTrophy />
          </span>
          <span className={styles.statCopy}>
            <span className={styles.statLabel}>Completed</span>
            <span className={styles.statValue}>
              {weekStats.completed} {weekStats.completed === 1 ? 'task' : 'tasks'} <small>{fmtMins(doneMinutes)}</small>
            </span>
          </span>
        </li>
        <li className={styles.stat}>
          <span className={cx(styles.icon, styles.green)} aria-hidden>
            <IoStatsChart />
          </span>
          <span className={styles.statCopy}>
            <span className={styles.statLabel}>Progress</span>
            <span className={styles.statValue}>{progress}%</span>
          </span>
        </li>
      </ul>

      <div className={styles.toolbar}>
        <div className={styles.weekNav}>
          <button type="button" onClick={onPrevWeek} className={styles.chevron} aria-label="Previous week">
            <IoChevronBack />
          </button>
          <button type="button" onClick={onNextWeek} className={styles.chevron} aria-label="Next week">
            <IoChevronForward />
          </button>
          <span className={styles.range}>
            <IoCalendarOutline aria-hidden />
            {weekLabel}
          </span>
        </div>
        <div className={styles.segment} role="group" aria-label="Show">
          <button
            type="button"
            className={cx(styles.segmentBtn, view === 'today' && styles.segmentOn)}
            aria-pressed={view === 'today'}
            onClick={() => showToday(false)}
          >
            Today
          </button>
          <button
            type="button"
            className={cx(styles.segmentBtn, view === 'week' && styles.segmentOn)}
            aria-pressed={view === 'week'}
            onClick={() => setView('week')}
          >
            Week
          </button>
        </div>
      </div>

      {view === 'week' ? (
        <WeekGrid
          weekDays={weekDays}
          todayKey={todayKey}
          plansByDate={plansByDate}
          homeworkByDate={homeworkByDate}
          examByDate={examByDate}
          onSelectPlan={onSelectPlan}
          onSelectHomework={onSelectHomework}
          onTogglePlan={onTogglePlan}
          onAdd={onAdd}
        />
      ) : (
        <>
          <ul className={styles.days} aria-label="Days this week">
            {weekDays.map((d, index) => {
              const key = keys[index]!;
              const list = entriesOn(key);
              const on = key === selectedKey;
              return (
                <li key={key}>
                  <button
                    type="button"
                    className={cx(styles.dayTile, styles[`day-${DAY_TONES[index]}`], on && styles.dayOn, key === todayKey && styles.dayToday)}
                    aria-pressed={on}
                    aria-label={`${dayLabel(d)} ${londonParts(d).day}: ${list.length} ${list.length === 1 ? 'task' : 'tasks'}`}
                    onClick={() => setPicked(key)}
                  >
                    <span className={styles.dayName}>{dayLabel(d)}</span>
                    <span className={styles.dayNum}>{londonParts(d).day}</span>
                    <span className={styles.dayCount}>
                      {list.length} {list.length === 1 ? 'task' : 'tasks'}
                    </span>
                    <span className={styles.dots} aria-hidden>
                      {list.slice(0, 4).map((entry) => (
                        <span key={entry.key} className={cx(styles.dot, styles[`tone-${lookOf(entry).tone}`])} />
                      ))}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <section ref={dayPlanRef} className={styles.dayPlan} aria-labelledby="planner-day-plan">
            <div className={styles.dayPlanHead}>
              <span className={cx(styles.icon, styles.violet)} aria-hidden>
                <IoClipboard />
              </span>
              <div className={styles.dayPlanTitle}>
                <h3 id="planner-day-plan">{isToday ? "Today's Plan" : `${dayLabel(selectedDay)}'s Plan`}</h3>
                <p>
                  {longDate(selectedDay)} · {day.tasks} {day.tasks === 1 ? 'task' : 'tasks'}
                  {day.tasks ? ` · ${fmtMins(day.minutes)} total` : ''}
                </p>
              </div>
              {day.tasks ? (
                <div className={styles.dailyGoal}>
                  <span className={cx(styles.icon, styles.iconSm, styles.orange)} aria-hidden>
                    <IoFlash />
                  </span>
                  <span className={styles.dailyCopy}>
                    <strong>Daily Goal</strong>
                    <span>
                      {day.done} of {day.tasks} completed
                    </span>
                    <progress className={styles.barGreen} value={day.done} max={day.tasks} aria-label={`${day.done} of ${day.tasks} completed`} />
                  </span>
                  <span className={styles.pctPill}>{pct(day.done, day.tasks)}%</span>
                </div>
              ) : null}
            </div>

            {dayEntries.length === 0 ? (
              <div className={styles.empty}>
                <p>Nothing planned for {isToday ? 'today' : 'this day'} yet.</p>
                <div className={styles.emptyActions}>
                  <button type="button" className={styles.btnQuiet} onClick={() => onAdd(selectedDay)}>
                    <IoAdd aria-hidden /> Add a task
                  </button>
                  <button type="button" className={styles.btnPrimary} onClick={onPlanWeek}>
                    <IoSparkles aria-hidden /> Plan my week
                  </button>
                </div>
              </div>
            ) : (
              <ul className={styles.rows}>
                {dayEntries.map((entry) => {
                  const look = lookOf(entry);
                  const tickable = entry.canTick || (entry.done && entry.source === 'plan');
                  return (
                    <li key={entry.key} className={cx(styles.row, styles[`row-${look.tone}`], entry.done && styles.rowDone)}>
                      {tickable ? (
                        <button
                          type="button"
                          className={cx(styles.tick, entry.done && styles.tickOn)}
                          aria-pressed={entry.done}
                          aria-label={`${entry.done ? 'Undo' : 'Mark done'}: ${entry.title}`}
                          onClick={() => toggle(entry)}
                        >
                          {entry.done ? <IoCheckmark aria-hidden /> : null}
                        </button>
                      ) : (
                        <span className={styles.tickSpacer} aria-hidden />
                      )}
                      <span className={cx(styles.chip, styles[`tone-${look.tone}`])}>
                        <look.Icon aria-hidden /> {entry.source === 'homework' ? 'Homework' : entry.source === 'exam-plan' ? 'Exam' : entry.subject}
                      </span>
                      <span className={styles.rowCopy}>
                        <strong>{entry.title}</strong>
                        <span>{entry.detail}</span>
                      </span>
                      <span className={styles.minutes}>
                        <IoTime aria-hidden /> {entry.minutes} min
                      </span>
                      {entry.done ? (
                        <span className={styles.doneBadge}>
                          <IoCheckmark aria-hidden /> Done
                        </span>
                      ) : (
                        <button type="button" className={styles.startBtn} onClick={() => open(entry)} aria-label={`${entry.exam ? 'View' : 'Start'} ${entry.title}`}>
                          {entry.exam ? null : <IoPlay aria-hidden />} {entry.exam ? 'View' : 'Start'}
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}

      <ul className={styles.quick} aria-label="Revise with">
        {testMe ? (
          <li>
            <Link to="/test-me" className={cx(styles.quickCard, styles.quickViolet)}>
              <IoFlash aria-hidden />
              <strong>Quick Quiz</strong>
              <span>Test yourself (5–10 min)</span>
            </Link>
          </li>
        ) : null}
        {flashcards ? (
          <li>
            <Link to="/flashcards" className={cx(styles.quickCard, styles.quickBlue)}>
              <IoLayers aria-hidden />
              <strong>Flashcards</strong>
              <span>Revise key terms</span>
            </Link>
          </li>
        ) : null}
        <li>
          <Link to="/past-papers" className={cx(styles.quickCard, styles.quickPink)}>
            <IoDocumentText aria-hidden />
            <strong>Past Papers</strong>
            <span>Practise real questions</span>
          </Link>
        </li>
        {examPlan ? (
          <li>
            <Link to="/exam-plan" className={cx(styles.quickCard, styles.quickGreen)}>
              <IoCalendarOutline aria-hidden />
              <strong>Exam Planner</strong>
              <span>Create your exam timetable</span>
            </Link>
          </li>
        ) : null}
      </ul>
    </div>
  );
}
