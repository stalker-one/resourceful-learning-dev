import { useState, type FormEvent } from 'react';
import { IoCalendarOutline } from 'react-icons/io5';
import { createSlot, updateSlot } from '../api';
import { Button, Dialog, Field, LinkButton, Notice } from '../kit';
import { errorText } from '../lib';
import { studioPath } from '../shell/nav';
import s from '../styles/studio.module.css';
import { DEFAULT_SCHOOL_DAYS, KIND_LABELS, SLOT_KINDS, clockOf, dayName, dayPeriods, endAfterMove, minutesOf, type LessonPeriod } from '../timetableGrid';
import type { ClassView, DayLayout, SlotInput, SlotKind, SlotRepeat, SlotView } from '../types';
import d from './SlotDialog.module.css';

type Props = {
  /** The slot being edited, or null to add one. */
  slot: SlotView | null;
  /** Where a new slot starts out; a period picked on the grid brings its end and label (#1268). */
  start: { day: number; time: string; end?: string; period?: string };
  classes: ClassView[];
  /** The school day, for its periods and its days (#1268). */
  layout?: DayLayout | null;
  defaultDuration: number;
  onClose: () => void;
  onSaved: (slot: SlotView) => void;
};

const plus = (time: string, minutes: number) => clockOf(minutesOf(time) + minutes);


function freshSlot(start: Props['start'], classes: ClassView[], duration: number): SlotInput {
  const first = classes[0];
  return {
    kind: 'lesson',
    title: '',
    classId: first?.id ?? '',
    subject: first?.subject ?? '',
    room: '',
    period: start.period ?? '',
    day: start.day,
    repeat: 'weekly',
    start: start.time,
    end: start.end ?? plus(start.time, first?.duration ?? duration),
    from: '',
    until: '',
  };
}

const toInput = ({ id: _id, className: _name, ...input }: SlotView): SlotInput => input;

/**
 * Add or edit one weekly block: a lesson for a class, or planning, lunch, a meeting (slide 25).
 * Mount it only while open: its form starts from the props each time it mounts.
 */
export function SlotDialog({ slot, start, classes, layout = null, defaultDuration, onClose, onSaved }: Props) {
  const [form, setForm] = useState<SlotInput>(() => (slot ? toInput(slot) : freshSlot(start, classes, defaultDuration)));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);


  const update = <K extends keyof SlotInput>(key: K, value: SlotInput[K]) => setForm((current) => ({ ...current, [key]: value }));

  const periods = layout ? dayPeriods(layout, form.day).filter((period): period is LessonPeriod => period.kind === 'lesson') : [];
  const schoolDays = (layout?.days ?? DEFAULT_SCHOOL_DAYS).map((day) => dayName(day).slice(0, 3)).join(', ');

  const chooseClass = (id: string) => {
    const chosen = classes.find((item) => item.id === id);
    // A block in a set period keeps the period's times; otherwise it takes the class's lesson length.
    const inPeriod = periods.some((period) => period.label === form.period && period.start === form.start);
    setForm((current) => ({
      ...current,
      classId: id,
      subject: chosen?.subject ?? current.subject,
      end: chosen && !inPeriod ? plus(current.start, chosen.duration) : current.end,
    }));
  };

  const choosePeriod = (label: string) => {
    const period = periods.find((item) => item.label === label);
    setForm((current) => (period ? { ...current, period: period.label, start: period.start, end: period.end } : { ...current, period: label }));
  };

  const moveStart = (start: string) => {
    const lesson = classes.find((item) => item.id === form.classId);
    setForm((current) => ({ ...current, start, end: endAfterMove(current, start, lesson?.duration ?? defaultDuration) }));
  };

  const chooseKind = (kind: SlotKind) => {
    setForm((current) => ({
      ...current,
      kind,
      classId: kind === 'lesson' ? current.classId || classes[0]?.id || '' : '',
      title: kind === 'lesson' ? '' : current.title,
    }));
  };

  const problem = (): string => {
    if (form.kind === 'lesson' && !form.classId) return 'Choose the class this lesson is for.';
    if (!form.start || !form.end) return 'Give a start and end time.';
    if (form.end <= form.start) return 'The block must end after it starts.';
    if (form.from && form.until && form.until < form.from) return 'The last date is before the first.';
    return '';
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const found = problem();
    setError(found);
    if (found) return;
    setSaving(true);
    const body: SlotInput = { ...form, title: form.kind === 'lesson' ? '' : form.title.trim() || KIND_LABELS[form.kind] };
    try {
      onSaved(slot ? await updateSlot(slot.id, body) : await createSlot(body));
    } catch (err) {
      setError(errorText(err, 'We could not save that block.'));
      setSaving(false);
    }
  };

  const lessonWithoutClasses = form.kind === 'lesson' && classes.length === 0;

  return (
    <Dialog
      title={slot ? 'Edit timetable block' : 'Add to timetable'}
      icon={<IoCalendarOutline />}
      open
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="ls-slot-form" disabled={saving || lessonWithoutClasses}>
            {saving ? 'Saving…' : slot ? 'Save changes' : 'Add to timetable'}
          </Button>
        </>
      }
    >
      <form id="ls-slot-form" onSubmit={submit} noValidate className={d.form}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className={s.formGrid}>
          <Field label="Type" htmlFor="ls-slot-kind">
            <select id="ls-slot-kind" className={s.select} value={form.kind} onChange={(e) => chooseKind(e.target.value as SlotKind)}>
              {SLOT_KINDS.map((kind) => (
                <option key={kind} value={kind}>{KIND_LABELS[kind]}</option>
              ))}
            </select>
          </Field>
          {form.kind === 'lesson' ? (
            <Field label="Class" htmlFor="ls-slot-class" required>
              {classes.length ? (
                <select id="ls-slot-class" className={s.select} value={form.classId} onChange={(e) => chooseClass(e.target.value)}>
                  {classes.map((item) => (
                    <option key={item.id} value={item.id}>{item.name}</option>
                  ))}
                </select>
              ) : (
                <span id="ls-slot-class" className={d.missing}>
                  No classes yet.{' '}
                  <LinkButton to={studioPath('classes/new')} variant="ghost" small>Add a class</LinkButton>
                </span>
              )}
            </Field>
          ) : (
            <Field label="Name" htmlFor="ls-slot-title" hint={`Shown on the timetable, for example ${form.kind === 'meeting' ? 'Staff briefing' : KIND_LABELS[form.kind]}.`}>
              <input id="ls-slot-title" className={s.input} maxLength={60} placeholder={KIND_LABELS[form.kind]} value={form.title} onChange={(e) => update('title', e.target.value)} />
            </Field>
          )}
          {form.kind === 'lesson' ? (
            <Field label="Subject" htmlFor="ls-slot-subject" hint="From the class; change it for a lesson of another subject.">
              <input id="ls-slot-subject" className={s.input} maxLength={80} value={form.subject} onChange={(e) => update('subject', e.target.value)} />
            </Field>
          ) : null}
          <Field label="Room" htmlFor="ls-slot-room">
            <input id="ls-slot-room" className={s.input} maxLength={40} value={form.room} onChange={(e) => update('room', e.target.value)} />
          </Field>
          <Field label="Repeats" htmlFor="ls-slot-repeat" hint={form.repeat === 'daily' ? `On each school day: ${schoolDays}.` : undefined}>
            <select id="ls-slot-repeat" className={s.select} value={form.repeat} onChange={(e) => update('repeat', e.target.value as SlotRepeat)}>
              <option value="weekly">Every {dayName(form.day)}</option>
              <option value="daily">Every school day</option>
            </select>
          </Field>
          {form.repeat === 'weekly' ? (
            <Field label="Day" htmlFor="ls-slot-day">
              <select id="ls-slot-day" className={s.select} value={form.day} onChange={(e) => update('day', Number(e.target.value))}>
                {[1, 2, 3, 4, 5, 6, 7].map((day) => (
                  <option key={day} value={day}>{dayName(day)}</option>
                ))}
              </select>
            </Field>
          ) : null}
          {periods.length ? (
            <Field label="Period" htmlFor="ls-slot-period" hint="Choosing a period fills in its times.">
              <select id="ls-slot-period" className={s.select} value={form.period} onChange={(e) => choosePeriod(e.target.value)}>
                <option value="">Not a set period</option>
                {form.period && !periods.some((period) => period.label === form.period) ? <option value={form.period}>{form.period}</option> : null}
                {periods.map((period) => (
                  <option key={period.label} value={period.label}>{period.label} · {period.start}–{period.end}</option>
                ))}
              </select>
            </Field>
          ) : (
            <Field label="Period" htmlFor="ls-slot-period" hint="Optional, for example P2.">
              <input id="ls-slot-period" className={s.input} maxLength={20} value={form.period} onChange={(e) => update('period', e.target.value)} />
            </Field>
          )}
          <Field label="Starts" htmlFor="ls-slot-start">
            <input id="ls-slot-start" className={s.input} type="time" step={300} value={form.start} onChange={(e) => moveStart(e.target.value)} />
          </Field>
          <Field label="Ends" htmlFor="ls-slot-end" hint="Moves with the start time; change it for a longer or shorter block.">
            <input id="ls-slot-end" className={s.input} type="time" step={300} value={form.end} onChange={(e) => update('end', e.target.value)} />
          </Field>
        </div>
        <details className={d.dates} open={Boolean(form.from || form.until)}>
          <summary>Repeats {form.repeat === 'daily' ? 'every school day' : `every ${dayName(form.day)}`}. Limit it to a term?</summary>
          <div className={s.formGrid}>
            <Field label="First date" htmlFor="ls-slot-from">
              <input id="ls-slot-from" className={s.input} type="date" value={form.from} onChange={(e) => update('from', e.target.value)} />
            </Field>
            <Field label="Last date" htmlFor="ls-slot-until">
              <input id="ls-slot-until" className={s.input} type="date" value={form.until} onChange={(e) => update('until', e.target.value)} />
            </Field>
          </div>
        </details>
      </form>
    </Dialog>
  );
}
