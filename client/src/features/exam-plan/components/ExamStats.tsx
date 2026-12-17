import { useId, type CSSProperties, type ReactNode } from 'react';
import { IoBookOutline, IoCalendarOutline, IoCheckmarkCircleOutline, IoStopwatchOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { clock, durationLabel, shortDay, toMinutes } from '../dates';
import { cheer, closeness, countdown, percent, type PlanProgress } from '../progress';
import styles from './ExamStats.module.css';

function Bar({ label, value }: { label: string; value: number }) {
  return (
    <span className={styles.bar} role="progressbar" aria-label={label} aria-valuenow={value} aria-valuemin={0} aria-valuemax={100}>
      <span style={{ '--value': `${value}%` } as CSSProperties} />
    </span>
  );
}

function Tile({ tone, icon, label, value, note, bar, barLabel }: {
  tone: string;
  icon: ReactNode;
  label: string;
  value: string;
  /** Said to a screen reader and on hover; the card itself stays to a label and a number. */
  note: string;
  bar: number;
  barLabel: string;
}) {
  return (
    <li className={cx(styles.tile, styles[tone])} title={note}>
      <span className={styles.icon} aria-hidden>
        {icon}
      </span>
      <div className={styles.body}>
        <span className={styles.label}>{label}</span>
        <strong className={styles.value}>{value}</strong>
        <span className={styles.srOnly}>{note}</span>
        <Bar label={barLabel} value={bar} />
      </div>
    </li>
  );
}

/** Where they are: the countdown, the exams, the revision. The part that makes it theirs. */
export function ExamStats({ progress, examCount }: { progress: PlanProgress; examCount: number }) {
  const titleId = useId();
  const { nextExam, daysLeft, examsDone, sessions, sessionsDone, minutes, minutesDone } = progress;
  const today = nextExam && daysLeft === 0;

  return (
    <section className={styles.stats} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.cheer}>
        <span aria-hidden>{!nextExam && examsDone > 0 ? '🎉' : today ? '💪' : '⭐'}</span> {cheer(progress)}
      </h2>
      <ul className={styles.tiles}>
        <Tile
          tone="blue"
          icon={<IoCalendarOutline />}
          label={nextExam ? `Next exam - ${nextExam.subject}` : 'Next exam'}
          value={nextExam ? countdown(daysLeft) : examsDone > 0 ? 'All done!' : 'None yet'}
          note={nextExam ? `${shortDay(nextExam.date)}, ${clock(toMinutes(nextExam.startTime))}` : examsDone > 0 ? 'Enjoy the rest' : 'Press Add exam'}
          bar={nextExam ? closeness(daysLeft) : examsDone > 0 ? 100 : 0}
          barLabel="How close your next exam is"
        />
        <Tile
          tone="violet"
          icon={<IoCheckmarkCircleOutline />}
          label="Exams finished"
          value={`${examsDone} of ${examCount}`}
          note={examCount - examsDone > 0 ? `${examCount - examsDone} to go` : examCount > 0 ? 'Every one' : 'Nothing planned'}
          bar={percent(examsDone, examCount)}
          barLabel="Exams finished"
        />
        <Tile
          tone="green"
          icon={<IoBookOutline />}
          label="Revision done"
          value={`${sessionsDone} of ${sessions}`}
          note={sessions > 0 ? `${percent(sessionsDone, sessions)}% complete` : 'No sessions yet'}
          bar={percent(sessionsDone, sessions)}
          barLabel="Revision done"
        />
        <Tile
          tone="red"
          icon={<IoStopwatchOutline />}
          label="Time revised"
          value={durationLabel(minutesDone)}
          note={`of ${durationLabel(minutes)} planned`}
          bar={percent(minutesDone, minutes)}
          barLabel="Time revised"
        />
      </ul>
    </section>
  );
}
