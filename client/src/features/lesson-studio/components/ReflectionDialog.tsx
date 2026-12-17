import { useEffect, useState } from 'react';
import { IoChatbubbleEllipsesOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { getLesson, saveEvaluation } from '../api';
import { NEXT_TIME, OUTCOMES } from '../evaluationsLib';
import { Button, Dialog, Field, Loading, Notice, ToggleChips } from '../kit';
import { appendSpoken, errorText } from '../lib';
import s from '../styles/studio.module.css';
import type { Evaluation, EvaluationOutcome, EvaluationRow } from '../types';
import { MicButton } from './MicButton';
import r from './ReflectionDialog.module.css';

export type ReflectionTarget = { id: string; title: string; className?: string; evaluation?: Evaluation | null };

/**
 * Quick reflection (slide 35): how far the goal was met, what to change next time, notes typed or
 * spoken, and whether the planner may use it. Without `evaluation` on the target, the lesson is
 * loaded first so an earlier reflection opens for editing.
 */
export function ReflectionDialog({ lesson, onClose, onSaved }: { lesson: ReflectionTarget | null; onClose: () => void; onSaved: (row: EvaluationRow) => void }) {
  const [loaded, setLoaded] = useState(false);
  const [outcome, setOutcome] = useState<EvaluationOutcome | ''>('');
  const [nextTime, setNextTime] = useState<string[]>([]);
  const [notes, setNotes] = useState('');
  const [useForPlanning, setUseForPlanning] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!lesson) return undefined;
    let live = true;
    const fill = (evaluation: Evaluation | null) => {
      setOutcome(evaluation?.outcome ?? '');
      setNextTime(evaluation?.nextTime ?? []);
      setNotes(evaluation?.notes ?? '');
      setUseForPlanning(evaluation?.useForPlanning ?? true);
      setLoaded(true);
    };
    setError('');
    setLoaded(false);
    if (lesson.evaluation !== undefined) fill(lesson.evaluation);
    else
      getLesson(lesson.id)
        .then((view) => live && fill(view.evaluation))
        .catch((err: unknown) => {
          if (!live) return;
          fill(null);
          setError(errorText(err, 'We could not load this lesson.'));
        });
    return () => {
      live = false;
    };
  }, [lesson]);

  if (!lesson) return null;

  const save = async () => {
    if (!outcome) {
      setError('Choose how far the goal was met.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onSaved(await saveEvaluation(lesson.id, { outcome, nextTime, notes: notes.trim(), useForPlanning }));
    } catch (err) {
      setError(errorText(err, 'We could not save your reflection.'));
    } finally {
      setBusy(false);
    }
  };

  // Chips the teacher saved earlier that are no longer offered stay visible so they can be removed.
  const options = [...NEXT_TIME, ...nextTime.filter((item) => !(NEXT_TIME as readonly string[]).includes(item))];

  return (
    <Dialog
      open
      wide
      title="Quick reflection"
      icon={<IoChatbubbleEllipsesOutline />}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy || !loaded}>
            {busy ? 'Saving…' : 'Save reflection'}
          </Button>
        </>
      }
    >
      <p className={r.lesson}>
        <strong>{lesson.title}</strong>
        {lesson.className ? <span> · {lesson.className}</span> : null}
      </p>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!loaded ? (
        <Loading label="Loading reflection" lines={3} />
      ) : (
        <div className={r.form}>
          <fieldset className={r.outcomes}>
            <legend className={s.label}>Was the learning goal achieved?</legend>
            {OUTCOMES.map((item) => (
              <label key={item.key} className={cx(r.outcome, r[item.key === 'not-assessed' ? 'notAssessed' : item.key])}>
                <input type="radio" name="ls-reflection-outcome" checked={outcome === item.key} onChange={() => setOutcome(item.key)} />
                <span>
                  <strong>{item.label}</strong>
                  <small>{item.hint}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <div>
            <p className={s.label} id="ls-next-time">
              Next time
            </p>
            <ToggleChips label="Next time" options={options} value={nextTime} onChange={setNextTime} />
          </div>
          <Field label="Notes" htmlFor="ls-reflection-notes" hint="What worked, what did not, pupils to follow up (use codes, not names).">
            <span className={r.notes}>
              <textarea id="ls-reflection-notes" className={s.textarea} rows={4} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />
              <MicButton label="Dictate notes" onText={(text) => setNotes((current) => appendSpoken(current, text))} />
            </span>
          </Field>
          <label className={r.use}>
            <input type="checkbox" checked={useForPlanning} onChange={(event) => setUseForPlanning(event.target.checked)} />
            <span>
              <strong>Use this feedback when planning future lessons</strong>
              <small>The Lesson Planner AI is told about it the next time you plan for this class.</small>
            </span>
          </label>
        </div>
      )}
    </Dialog>
  );
}
