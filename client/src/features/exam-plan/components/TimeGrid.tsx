import type { CSSProperties } from 'react';
import { IoAdd, IoCheckmarkCircle } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { clock, dayMonth, DAY_SHORT, durationLabel, longDay, timeRange, toTime, weekdayIndex, within } from '../dates';
import { subjectLook } from '../subjects';
import { gridHours, placeBlocks } from '../timeGrid';
import type { Exam, ExamPlan, RevisionItem } from '../types';
import styles from './Planner.module.css';

type Entry =
  | { kind: 'exam'; key: string; startTime: string; durationMinutes: number; exam: Exam }
  | { kind: 'revision'; key: string; startTime: string; durationMinutes: number; item: RevisionItem };

type Props = {
  plan: ExamPlan;
  /** Seven days for the week view, one for the day view. */
  days: string[];
  today: string;
  revision: Record<string, RevisionItem[]>;
  onOpenDay: (date: string) => void;
  onAddExam: (date: string) => void;
  onAddRevision: (date: string, time: string) => void;
  onOpenExam: (exam: Exam) => void;
  onOpenRevision: (item: RevisionItem) => void;
};

function Block({ entry, style, onOpen }: { entry: Entry; style?: CSSProperties; onOpen: () => void }) {
  const exam = entry.kind === 'exam' ? entry.exam : null;
  const item = entry.kind === 'revision' ? entry.item : null;
  const subject = exam?.subject ?? item?.subject ?? '';
  const detail = exam ? [exam.paper, exam.topic || exam.unitName].filter(Boolean).join(' · ') : item?.title;
  const look = subjectLook(subject);
  return (
    <button
      type="button"
      className={cx(styles.block, styles[`tone-${look.tone}`], exam ? styles.examBlock : styles.revisionBlock, item?.done && styles.blockDone)}
      style={style}
      onClick={onOpen}
    >
      <span className={styles.blockTitle}>
        <span aria-hidden>{look.emoji}</span>
        <strong>{subject}</strong>
        {exam ? <span className={styles.blockBadge}>Exam</span> : null}
        {item?.done ? <IoCheckmarkCircle aria-label="Done" /> : null}
      </span>
      {detail ? <span className={styles.blockDetail}>{detail}</span> : null}
      {entry.startTime ? (
        <span className={styles.blockTime}>
          {timeRange(entry.startTime, entry.durationMinutes)} <span>{durationLabel(entry.durationMinutes)}</span>
        </span>
      ) : null}
    </button>
  );
}

/** Hours down, days across: the "Week" and "Day" views. */
export function TimeGrid({ plan, days, today, revision, onOpenDay, onAddExam, onAddRevision, onOpenExam, onOpenRevision }: Props) {
  const single = days.length === 1;

  const columns = days.map((date) => {
    const exams: Entry[] = plan.exams
      .filter((exam) => exam.date === date)
      .map((exam) => ({ kind: 'exam', key: exam.id, startTime: exam.startTime, durationMinutes: exam.durationMinutes, exam }));
    const sessions: Entry[] = (revision[date] ?? []).map((item) => ({
      kind: 'revision',
      key: item.key,
      startTime: item.startTime,
      durationMinutes: item.durationMinutes,
      item,
    }));
    const entries = [...exams, ...sessions];
    return {
      date,
      inside: within(plan, date),
      timed: entries.filter((entry) => entry.startTime),
      untimed: entries.filter((entry) => !entry.startTime),
    };
  });

  const hours = gridHours(columns.flatMap((column) => column.timed));
  const firstMinute = (hours[0] ?? 0) * 60;
  const hasUntimed = columns.some((column) => column.untimed.length > 0);
  const open = (entry: Entry) => (entry.kind === 'exam' ? onOpenExam(entry.exam) : onOpenRevision(entry.item));

  return (
    <div className={styles.gridScroll} role="region" aria-label={single ? 'Hourly planner' : 'Week timetable'} tabIndex={0}>
      <div className={cx(styles.time, single && styles.timeSingle)} style={{ '--days': days.length, '--hours': hours.length } as CSSProperties}>
        <div className={styles.timeHead}>Time</div>
        {columns.map(({ date, inside }) => (
          <div key={date} className={cx(styles.columnHead, date === today && styles.today)}>
            {inside && !single ? (
              <button type="button" className={styles.columnOpen} onClick={() => onOpenDay(date)} aria-label={`Open ${longDay(date)}`}>
                {DAY_SHORT[weekdayIndex(date)]}, {dayMonth(date)}
              </button>
            ) : (
              <span>
                {DAY_SHORT[weekdayIndex(date)]}, {dayMonth(date)}
              </span>
            )}
            {inside ? (
              <button type="button" className={styles.plus} onClick={() => onAddExam(date)} aria-label={`Add an exam on ${longDay(date)}`}>
                <IoAdd aria-hidden />
              </button>
            ) : null}
          </div>
        ))}

        {hasUntimed ? (
          <>
            <div className={styles.anyTime}>Any time</div>
            {columns.map(({ date, untimed }) => (
              <div key={date} className={styles.anyTimeCell}>
                {untimed.map((entry) => (
                  <Block key={entry.key} entry={entry} onOpen={() => open(entry)} />
                ))}
              </div>
            ))}
          </>
        ) : null}

        <div className={styles.hourLabels}>
          {hours.map((hour) => (
            <div key={hour}>{clock(hour * 60)}</div>
          ))}
        </div>
        {columns.map(({ date, inside, timed }) => (
          <div key={date} className={cx(styles.column, !inside && styles.outside)}>
            {single
              ? hours.map((hour) => (
                  <button
                    key={hour}
                    type="button"
                    className={styles.slot}
                    onClick={() => onAddRevision(date, toTime(hour * 60))}
                    aria-label={`Add revision at ${clock(hour * 60)}`}
                  >
                    <span aria-hidden>+ Add revision</span>
                  </button>
                ))
              : null}
            {placeBlocks(timed).map(({ item: entry, start, end, lane, lanes }) => (
              <Block
                key={entry.key}
                entry={entry}
                onOpen={() => open(entry)}
                style={{ '--start': (start - firstMinute) / 60, '--length': (end - start) / 60, '--lane': lane, '--lanes': lanes } as CSSProperties}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
