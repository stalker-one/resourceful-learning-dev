import { useMemo, useState, type FormEvent } from 'react';
import { IoAddOutline, IoGridOutline, IoTrashOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { saveDayLayout } from '../api';
import { Button, Dialog, Field, Notice } from '../kit';
import { errorText } from '../lib';
import s from '../styles/studio.module.css';
import { BREAK_LABELS, STARTER_LAYOUT, clockOf, dayName, dayPeriods, lastLessonEnds, layoutOverrun, layoutProblem, minutesOf } from '../timetableGrid';
import type { BreakKind, DayLayout } from '../types';
import d from './DayLayoutDialog.module.css';

const DAYS = [1, 2, 3, 4, 5, 6, 7];
const MAX_BREAKS = 6;
const short = (day: number) => dayName(day).slice(0, 3);
/** A whole number as typed; the ranges are checked on save, so a field can be cleared and retyped. */
const whole = (value: string) => Math.max(0, Math.round(Number(value)) || 0);

type Props = {
  /** The saved layout, or null to start from a typical day. */
  layout: DayLayout | null;
  onClose: () => void;
  onSaved: (layout: DayLayout) => void;
};

/**
 * Timetable layout (#1268): the school day the tester asked to set up first. When the day starts
 * and ends, the school days, how many lessons and how long, whether that is the same every day,
 * and the breaks and lunch. A preview shows the day as the timetable will draw it.
 * Mount it only while open: its form starts from the props each time it mounts.
 */
export function DayLayoutDialog({ layout, onClose, onSaved }: Props) {
  const [form, setForm] = useState<DayLayout>(() => layout ?? STARTER_LAYOUT);
  const [previewDay, setPreviewDay] = useState(() => (layout ?? STARTER_LAYOUT).days[0] ?? 1);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const update = <K extends keyof DayLayout>(key: K, value: DayLayout[K]) => setForm((current) => ({ ...current, [key]: value }));

  const toggleDay = (day: number) => {
    const days = form.days.includes(day) ? form.days.filter((item) => item !== day) : [...form.days, day].sort((a, b) => a - b);
    update('days', days);
    if (!days.includes(previewDay) && days.length) setPreviewDay(days[0]);
  };

  const lessonsFor = (day: number) => form.perDay.find((item) => item.day === day)?.lessons ?? form.lessons;
  const setLessonsFor = (day: number, lessons: number) =>
    update('perDay', [...form.perDay.filter((item) => item.day !== day), { day, lessons }].sort((a, b) => a.day - b.day));

  const setBreak = (index: number, patch: Partial<DayLayout['breaks'][number]>) =>
    update('breaks', form.breaks.map((item, at) => (at === index ? { ...item, ...patch } : item)));

  const addBreak = () => {
    const last = form.breaks.at(-1);
    const start = last ? clockOf(Math.min(minutesOf(last.start) + last.minutes + 60, 23 * 60)) : '10:30';
    update('breaks', [...form.breaks, { kind: form.breaks.some((item) => item.kind === 'lunch') ? 'break' : 'lunch', start, minutes: 15 }]);
  };

  const periods = useMemo(() => dayPeriods(form, previewDay), [form, previewDay]);
  const problem = layoutProblem(form);
  const overrun = problem ? '' : layoutOverrun(form);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(problem);
    if (problem) return;
    setSaving(true);
    try {
      onSaved(await saveDayLayout({ ...form, perDay: form.pattern === 'varies' ? form.perDay.filter((item) => form.days.includes(item.day)) : [] }));
    } catch (err) {
      setError(errorText(err, 'We could not save your school day.'));
      setSaving(false);
    }
  };

  return (
    <Dialog
      title="Timetable layout"
      icon={<IoGridOutline />}
      open
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="ls-layout-form" disabled={saving}>{saving ? 'Saving…' : 'Save school day'}</Button>
        </>
      }
    >
      <form id="ls-layout-form" onSubmit={submit} noValidate className={d.form}>
        <p className={d.intro}>Set up your school day once. Your timetable then shows each lesson period, with break and lunch, ready to fill in.</p>
        {error ? <Notice tone="error">{error}</Notice> : null}

        <fieldset className={d.group}>
          <legend className={d.legend}>The school day</legend>
          <div className={s.formGrid}>
            <Field label="Day starts" htmlFor="ls-layout-start">
              <input id="ls-layout-start" className={s.input} type="time" step={300} value={form.start} onChange={(e) => update('start', e.target.value)} />
            </Field>
            <Field label="Day ends" htmlFor="ls-layout-end">
              <input id="ls-layout-end" className={s.input} type="time" step={300} value={form.end} onChange={(e) => update('end', e.target.value)} />
            </Field>
          </div>
          <div className={d.days} role="group" aria-label="School days">
            {DAYS.map((day) => (
              <button key={day} type="button" className={d.day} aria-pressed={form.days.includes(day)} onClick={() => toggleDay(day)}>
                {short(day)}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className={d.group}>
          <legend className={d.legend}>Lessons</legend>
          <div className={s.formGrid}>
            <Field label="Lessons a day" htmlFor="ls-layout-lessons">
              <input id="ls-layout-lessons" className={s.input} type="number" min={1} max={12} value={form.lessons || ''} onChange={(e) => update('lessons', whole(e.target.value))} />
            </Field>
            <Field label="Lesson length (minutes)" htmlFor="ls-layout-minutes">
              <input id="ls-layout-minutes" className={s.input} type="number" min={10} max={180} step={5} value={form.lessonMinutes || ''} onChange={(e) => update('lessonMinutes', whole(e.target.value))} />
            </Field>
          </div>
          <div className={d.pattern} role="radiogroup" aria-label="Each day">
            <label className={d.choice}>
              <input type="radio" name="ls-layout-pattern" checked={form.pattern === 'same'} onChange={() => update('pattern', 'same')} />
              The same every day
            </label>
            <label className={d.choice}>
              <input type="radio" name="ls-layout-pattern" checked={form.pattern === 'varies'} onChange={() => update('pattern', 'varies')} />
              Different on some days
            </label>
          </div>
          {form.pattern === 'varies' ? (
            <div className={d.perDay}>
              {form.days.map((day) => (
                <Field key={day} label={`${dayName(day)} lessons`} htmlFor={`ls-layout-day-${day}`}>
                  <input id={`ls-layout-day-${day}`} className={s.input} type="number" min={1} max={12} value={lessonsFor(day) || ''} onChange={(e) => setLessonsFor(day, whole(e.target.value))} />
                </Field>
              ))}
            </div>
          ) : null}
        </fieldset>

        <fieldset className={d.group}>
          <legend className={d.legend}>Breaks and lunch</legend>
          {form.breaks.length ? (
            <ul className={d.breaks}>
              {form.breaks.map((item, index) => (
                <li key={index} className={d.breakRow}>
                  <Field label="Type" htmlFor={`ls-break-kind-${index}`}>
                    <select id={`ls-break-kind-${index}`} className={s.select} value={item.kind} onChange={(e) => setBreak(index, { kind: e.target.value as BreakKind })}>
                      <option value="break">Break</option>
                      <option value="lunch">Lunch</option>
                    </select>
                  </Field>
                  <Field label="Starts" htmlFor={`ls-break-start-${index}`}>
                    <input id={`ls-break-start-${index}`} className={s.input} type="time" step={300} value={item.start} onChange={(e) => setBreak(index, { start: e.target.value })} />
                  </Field>
                  <Field label="Minutes" htmlFor={`ls-break-minutes-${index}`}>
                    <input id={`ls-break-minutes-${index}`} className={s.input} type="number" min={5} max={120} step={5} value={item.minutes || ''} onChange={(e) => setBreak(index, { minutes: whole(e.target.value) })} />
                  </Field>
                  <Button variant="ghost" small aria-label={`Remove ${BREAK_LABELS[item.kind].toLowerCase()} at ${item.start}`} onClick={() => update('breaks', form.breaks.filter((_, at) => at !== index))} icon={<IoTrashOutline aria-hidden="true" />} />
                </li>
              ))}
            </ul>
          ) : (
            <p className={d.quiet}>No breaks yet.</p>
          )}
          <Button variant="outline" small onClick={addBreak} disabled={form.breaks.length >= MAX_BREAKS} icon={<IoAddOutline aria-hidden="true" />}>
            Add a break or lunch
          </Button>
        </fieldset>

        <section className={d.preview} aria-label="Your day">
          <div className={d.previewHead}>
            <h3 className={d.previewTitle}>Your day</h3>
            {form.pattern === 'varies' && form.days.length > 1 ? (
              <div className={d.days} role="group" aria-label="Preview day">
                {form.days.map((day) => (
                  <button key={day} type="button" className={d.day} aria-pressed={day === previewDay} onClick={() => setPreviewDay(day)}>
                    {short(day)}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
          {periods.length ? (
            <ol className={d.periods}>
              {periods.map((period, index) => {
                const gap = index > 0 ? minutesOf(period.start) - minutesOf(periods[index - 1].end) : 0;
                return (
                  <li key={`${period.label}-${period.start}`} className={cx(d.period, period.kind !== 'lesson' && d.periodBreak)}>
                    {gap > 0 ? <span className={d.gap}>{gap} min free</span> : null}
                    <strong>{period.label}</strong>
                    <span>{period.start}–{period.end}</span>
                  </li>
                );
              })}
            </ol>
          ) : (
            <p className={d.quiet}>No lessons on this day.</p>
          )}
          {periods.length ? <p className={d.quiet}>Lessons end at {lastLessonEnds(form, previewDay)}; the day ends at {form.end}.</p> : null}
          {overrun ? <Notice>{overrun}</Notice> : null}
        </section>
      </form>
    </Dialog>
  );
}

