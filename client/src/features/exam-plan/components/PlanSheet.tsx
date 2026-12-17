import { useEffect, useMemo, useState } from 'react';
import { IoAdd, IoArrowBack, IoArrowForward } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import {
  addDays,
  clamp,
  daysFrom,
  longDay,
  mondayOf,
  monthLabel,
  monthsOf,
  plural,
  rangeLabel,
  shortDay,
  weeksOf,
} from '../dates';
import type { Exam, ExamPlan, PlannerView, RevisionItem } from '../types';
import { MonthGrid } from './MonthGrid';
import { TimeGrid } from './TimeGrid';
import styles from './Planner.module.css';

const VIEWS: { id: PlannerView; label: string }[] = [
  { id: 'all', label: 'All weeks' },
  { id: 'month', label: 'Month' },
  { id: 'week', label: 'Week' },
  { id: 'day', label: 'Day' },
];

const HINTS: Record<PlannerView, string> = {
  all: 'Choose a date to open your daily revision planner.',
  month: 'Choose a date to open your daily revision planner.',
  week: 'Plan your revision around your exams.',
  day: 'Make today count! Choose a free time to add revision.',
};

const RINGS = Array.from({ length: 12 }, (_, index) => index);

type Props = {
  plan: ExamPlan;
  today: string;
  revision: RevisionItem[];
  onEditPlan: () => void;
  onDeletePlan: () => void;
  onAddExam: (date: string) => void;
  onOpenExam: (exam: Exam) => void;
  onAddRevision: (date: string, time: string) => void;
  onOpenRevision: (item: RevisionItem) => void;
};

/** One plan, on its ring-bound sheet: what it is, how to look at it, and the timetable. */
export function PlanSheet({ plan, today, revision, onEditPlan, onDeletePlan, onAddExam, onOpenExam, onAddRevision, onOpenRevision }: Props) {
  const [view, setView] = useState<PlannerView>('month');
  /** The timetable the day view goes back to. */
  const [timetable, setTimetable] = useState<PlannerView>('month');
  const [cursor, setCursor] = useState(() => clamp(plan, today));
  const [printing, setPrinting] = useState(false);

  // Moving a plan's dates can leave the day on show outside it.
  const day = clamp(plan, cursor);
  const weeks = useMemo(() => weeksOf(plan), [plan]);
  const months = useMemo(() => monthsOf(plan), [plan]);
  const week = mondayOf(day);
  const month = day.slice(0, 7);

  const byDay = useMemo(() => {
    const map: Record<string, RevisionItem[]> = {};
    revision.forEach((item) => {
      (map[item.date] ??= []).push(item);
    });
    return map;
  }, [revision]);

  // Print is the whole plan on paper, whichever view is on screen.
  useEffect(() => {
    if (!printing) return undefined;
    const finish = () => setPrinting(false);
    document.body.dataset.printing = 'exam-plan';
    window.addEventListener('afterprint', finish);
    window.print();
    return () => {
      window.removeEventListener('afterprint', finish);
      delete document.body.dataset.printing;
    };
  }, [printing]);

  const show = (next: PlannerView) => {
    if (next !== 'day') setTimetable(next);
    setView(next);
  };
  const openDay = (date: string) => {
    setCursor(date);
    show('day');
  };
  const openWeek = (monday: string) => {
    setCursor(clamp(plan, monday));
    show('week');
  };

  const shown = printing ? 'all' : view;
  const steps: Record<PlannerView, { label: string; back: string; next: string; prev?: string; after?: string }> = {
    all: { label: `${plural(weeks.length, 'week')} at a glance`, back: '', next: '' },
    month: {
      label: monthLabel(month),
      back: 'Previous month',
      next: 'Next month',
      prev: months[months.indexOf(month) - 1] && `${months[months.indexOf(month) - 1]}-01`,
      after: months[months.indexOf(month) + 1] && `${months[months.indexOf(month) + 1]}-01`,
    },
    week: {
      label: `Week ${weeks.indexOf(week) + 1} of ${weeks.length}`,
      back: 'Previous week',
      next: 'Next week',
      prev: weeks[weeks.indexOf(week) - 1],
      after: weeks[weeks.indexOf(week) + 1],
    },
    day: {
      label: shortDay(day),
      back: 'Previous day',
      next: 'Next day',
      prev: day > plan.startDate ? addDays(day, -1) : undefined,
      after: day < plan.endDate ? addDays(day, 1) : undefined,
    },
  };
  const step = steps[shown];
  const go = (date?: string) => date && setCursor(clamp(plan, date));

  const monthWeeks = weeks.filter((monday) => daysFrom(monday, 7).some((date) => date.startsWith(month) && date >= plan.startDate && date <= plan.endDate));
  const dayExams = plan.exams.filter((exam) => exam.date === day).length;
  const daySessions = byDay[day]?.length ?? 0;

  return (
    <section className={styles.sheet} aria-labelledby="exam-plan-title" data-print-sheet>
      <div className={styles.rings} aria-hidden>
        {RINGS.map((ring) => (
          <span key={ring} />
        ))}
      </div>

      <div className={styles.sheetHead}>
        <div>
          <p className={styles.kicker}>
            My exam plan <span aria-hidden>🎯</span>
          </p>
          <h2 id="exam-plan-title" className={styles.planName}>
            {plan.name}
          </h2>
          <p className={styles.planMeta}>
            {rangeLabel(plan)} · {plural(plan.exams.length, 'exam')}
          </p>
        </div>
        <div className={styles.planActions}>
          <button type="button" className={cx(styles.btn, styles.btnPeach)} onClick={onEditPlan}>
            Edit plan
          </button>
          <button type="button" className={cx(styles.btn, styles.btnLavender)} onClick={() => setPrinting(true)}>
            Print plan
          </button>
          <button type="button" className={cx(styles.btn, styles.btnPink)} onClick={onDeletePlan}>
            Delete plan
          </button>
          <button type="button" className={cx(styles.btn, styles.btnBlue)} onClick={() => onAddExam(day)}>
            <IoAdd aria-hidden /> Add exam
          </button>
        </div>
      </div>

      <div className={styles.toolbar}>
        <div className={styles.views} role="group" aria-label="Timetable view">
          {VIEWS.map(({ id, label }) => (
            <button key={id} type="button" className={cx(styles.view, styles[`view-${id}`])} aria-pressed={shown === id} onClick={() => show(id)}>
              {label}
            </button>
          ))}
        </div>
        <div className={styles.stepper}>
          {step.back ? (
            <button type="button" className={styles.arrow} disabled={!step.prev} onClick={() => go(step.prev)} aria-label={step.back}>
              <IoArrowBack aria-hidden />
            </button>
          ) : null}
          <strong aria-live="polite">{step.label}</strong>
          {step.next ? (
            <button type="button" className={styles.arrow} disabled={!step.after} onClick={() => go(step.after)} aria-label={step.next}>
              <IoArrowForward aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      <p className={styles.hint}>{HINTS[shown]}</p>
      <p className={styles.legend}>
        <span className={styles.keyExam} aria-hidden /> Exam
        <span className={styles.keyRevision} aria-hidden /> Revision
      </p>

      {shown === 'all' || shown === 'month' ? (
        <>
          <MonthGrid
            plan={plan}
            weeks={shown === 'all' ? weeks : monthWeeks}
            planWeeks={weeks}
            month={shown === 'month' ? month : undefined}
            today={today}
            revision={byDay}
            onOpenDay={openDay}
            onOpenWeek={openWeek}
            onAddExam={onAddExam}
            onOpenExam={onOpenExam}
          />
          <p className={styles.gridNote}>Click any date to open its hourly planner. Click + to add an exam.</p>
        </>
      ) : null}

      {shown === 'day' ? (
        <div className={styles.dayBar}>
          <button type="button" className={styles.backBtn} onClick={() => show(timetable)}>
            <IoArrowBack aria-hidden /> Back to timetable
          </button>
          <div className={styles.dayTitle}>
            <h3>{longDay(day)}</h3>
            <p>
              {plural(dayExams, 'exam')} · {plural(daySessions, 'revision session')}
            </p>
          </div>
          <button type="button" className={cx(styles.btn, styles.btnTeal)} onClick={() => onAddRevision(day, '16:00')}>
            <IoAdd aria-hidden /> Add revision
          </button>
        </div>
      ) : null}

      {shown === 'week' || shown === 'day' ? (
        <TimeGrid
          plan={plan}
          days={shown === 'week' ? daysFrom(week, 7) : [day]}
          today={today}
          revision={byDay}
          onOpenDay={openDay}
          onAddExam={onAddExam}
          onAddRevision={onAddRevision}
          onOpenExam={onOpenExam}
          onOpenRevision={onOpenRevision}
        />
      ) : null}
    </section>
  );
}
