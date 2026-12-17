import { useMemo, useState } from 'react';
import { IoAdd, IoCheckmark, IoSparkles } from 'react-icons/io5';
import { Button, Modal } from '../../../ui';
import { cx } from '../../../ui/cx';
import { dayLabel, fmtTime, subjectStyle } from '../utils';
import { planWeek, type PlannedSession } from '../weekPlan';
import styles from './PlanWeek.module.css';

const SESSION_CHOICES = [2, 3, 4, 5];
const LENGTH_CHOICES = [20, 30, 45];
const TIME_CHOICES = [
  { value: '16:30', label: 'After school' },
  { value: '18:30', label: 'Evening' },
  { value: '07:30', label: 'Before school' },
];
/** Offered when the student has no subjects of their own in the planner yet. */
const STARTER_SUBJECTS = ['Maths', 'English', 'Science'];

type Props = {
  open: boolean;
  onClose: () => void;
  weekDays: Date[];
  todayKey: string;
  plansByDate: Record<string, unknown[]>;
  /** Subjects the student already plans or has homework in, offered first. */
  knownSubjects: string[];
  onPlan: (sessions: PlannedSession[]) => void;
};

/**
 * Plan my week (#1031): three taps instead of five steps per session. The preview shows exactly
 * what will be added before anything is saved.
 */
export function PlanWeekDialog({ open, onClose, weekDays, todayKey, plansByDate, knownSubjects, onPlan }: Props) {
  const offered = useMemo(() => {
    const seen = new Set<string>();
    return [...knownSubjects, ...STARTER_SUBJECTS].filter((s) => {
      const key = s.trim().toLowerCase();
      if (!key || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [knownSubjects]);

  const [extra, setExtra] = useState<string[]>([]);
  const [draft, setDraft] = useState('');
  const [picked, setPicked] = useState<string[]>(() => offered.slice(0, 2));
  const [sessions, setSessions] = useState(3);
  const [minutes, setMinutes] = useState(30);
  const [time, setTime] = useState(TIME_CHOICES[0]!.value);

  const subjects = [...offered, ...extra];
  const preview = useMemo(
    () => planWeek({ subjects: picked, sessions, minutes, time }, weekDays, todayKey, plansByDate),
    [picked, sessions, minutes, time, weekDays, todayKey, plansByDate],
  );

  function toggle(subject: string) {
    setPicked((cur) => (cur.includes(subject) ? cur.filter((s) => s !== subject) : [...cur, subject]));
  }

  function addSubject() {
    const name = draft.trim();
    if (!name) return;
    if (!subjects.some((s) => s.toLowerCase() === name.toLowerCase())) setExtra((cur) => [...cur, name]);
    setPicked((cur) => (cur.some((s) => s.toLowerCase() === name.toLowerCase()) ? cur : [...cur, name]));
    setDraft('');
  }

  const total = preview.reduce((sum, s) => sum + s.duration, 0);

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title="Plan my week"
      description="Pick what to revise and how much. We will spread it across the rest of your week."
      footer={
        <>
          <Button variant="ghost" type="button" onClick={onClose}>
            Cancel
          </Button>
          <Button type="button" disabled={preview.length === 0} onClick={() => onPlan(preview)}>
            <IoSparkles aria-hidden /> Add {preview.length} {preview.length === 1 ? 'session' : 'sessions'}
          </Button>
        </>
      }
    >
      <div className={styles.body}>
        <fieldset className={styles.group}>
          <legend>1. What do you want to revise?</legend>
          <div className={styles.chips}>
            {subjects.map((subject) => {
              const on = picked.includes(subject);
              return (
                <button
                  key={subject}
                  type="button"
                  aria-pressed={on}
                  className={cx(styles.chip, on && styles.chipOn)}
                  onClick={() => toggle(subject)}
                >
                  {on ? <IoCheckmark aria-hidden /> : null}
                  {subject}
                </button>
              );
            })}
          </div>
          <div className={styles.addRow}>
            <input
              value={draft}
              maxLength={40}
              placeholder="Another subject…"
              aria-label="Another subject"
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addSubject();
                }
              }}
            />
            <button type="button" className={styles.addButton} onClick={addSubject} disabled={!draft.trim()}>
              <IoAdd aria-hidden /> Add
            </button>
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>2. How many sessions this week?</legend>
          <div className={styles.segment} role="radiogroup" aria-label="Sessions this week">
            {SESSION_CHOICES.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={sessions === n} className={cx(styles.option, sessions === n && styles.optionOn)} onClick={() => setSessions(n)}>
                {n}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className={styles.group}>
          <legend>3. How long, and when?</legend>
          <div className={styles.segment} role="radiogroup" aria-label="Session length">
            {LENGTH_CHOICES.map((n) => (
              <button key={n} type="button" role="radio" aria-checked={minutes === n} className={cx(styles.option, minutes === n && styles.optionOn)} onClick={() => setMinutes(n)}>
                {n} min
              </button>
            ))}
          </div>
          <div className={styles.segment} role="radiogroup" aria-label="Time of day">
            {TIME_CHOICES.map((t) => (
              <button key={t.value} type="button" role="radio" aria-checked={time === t.value} className={cx(styles.option, time === t.value && styles.optionOn)} onClick={() => setTime(t.value)}>
                {t.label}
              </button>
            ))}
          </div>
        </fieldset>

        <section className={styles.preview} aria-label="Your week">
          <p className={styles.previewHead}>
            Your week
            {preview.length ? <span>{preview.length} sessions · {total} min</span> : null}
          </p>
          {preview.length === 0 ? (
            <p className={styles.previewEmpty}>
              {picked.length ? 'There are no days left in this week — move to next week first.' : 'Pick at least one subject.'}
            </p>
          ) : (
            <ul className={styles.previewList}>
              {preview.map((s) => {
                const tone = subjectStyle(s.subject);
                return (
                  <li key={`${s.date}-${s.subject}-${s.time}`} className={cx(styles.previewItem, tone.bg, tone.border)}>
                    <span className={styles.previewDay}>{dayLabel(new Date(`${s.date}T12:00:00`))}</span>
                    <span className={cx(styles.previewSubject, tone.text)}>{s.subject}</span>
                    <span className={styles.previewMeta}>
                      {fmtTime(s.time)} · {s.duration}m
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
}
