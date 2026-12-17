import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoGitCompareOutline, IoTrashOutline } from 'react-icons/io5';
import { adaptLesson } from '../api';
import { Button, Dialog, Field } from '../kit';
import { errorText } from '../lib';
import { studioPath } from '../shell/nav';
import s from '../styles/studio.module.css';
import type { ClassView, LessonSummary } from '../types';
import d from './LessonDialogs.module.css';

/*
 * Dialogs for a lesson's actions, shared by the My Lessons table and the lesson page (#1303), so
 * both offer the same Adapt and Delete steps.
 */

/** Slide 23: pick another class; the AI re-plans the lesson for that class's profile. */
export function AdaptDialog({
  lesson,
  classes,
  onClose,
  onAdapted,
}: {
  lesson: LessonSummary | null;
  classes: ClassView[];
  onClose: () => void;
  onAdapted: (adapted: LessonSummary) => void;
}) {
  const options = classes.filter((item) => item.id !== lesson?.classId);
  const [classId, setClassId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setClassId('');
    setError('');
    setBusy(false);
  }, [lesson]);

  const adapt = async () => {
    if (!lesson) return;
    if (!classId) {
      setError('Choose the class to adapt it for.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onAdapted(await adaptLesson(lesson.id, classId));
    } catch (err) {
      setError(errorText(err, 'We could not adapt this lesson. Please try again.'));
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Adapt for another class"
      open={Boolean(lesson)}
      onClose={busy ? () => undefined : onClose}
      icon={<IoGitCompareOutline aria-hidden="true" />}
      footer={
        options.length ? (
          <>
            <Button variant="ghost" onClick={onClose} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={adapt} disabled={busy}>
              {busy ? 'Adapting…' : 'Adapt lesson'}
            </Button>
          </>
        ) : (
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
        )
      }
    >
      {options.length ? (
        <>
          <p className={d.text}>
            The AI re-plans <strong>{lesson?.title}</strong> for the class you choose, using its profile: attainment, learning needs,
            support groups and lesson length. You get a new draft to review; this lesson stays as it is.
          </p>
          <Field label="Adapt it for" htmlFor="ls-adapt-class" error={error}>
            <select id="ls-adapt-class" className={s.select} value={classId} onChange={(e) => setClassId(e.target.value)} disabled={busy}>
              <option value="">Choose a class</option>
              {options.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {[item.subject, item.yearGroup].filter(Boolean).join(', ')}
                </option>
              ))}
            </select>
          </Field>
          {busy ? (
            <p className={d.text} role="status">
              Adapting the lesson for the class. This usually takes under a minute.
            </p>
          ) : null}
        </>
      ) : (
        <p className={d.text}>
          You need another class to adapt this lesson for. <Link to={studioPath('classes/new')}>Add a class</Link> first.
        </p>
      )}
    </Dialog>
  );
}

/** Confirm a lesson's deletion; archiving is offered as the gentler choice. */
export function DeleteLessonDialog({
  lesson,
  busy,
  onCancel,
  onConfirm,
}: {
  lesson: Pick<LessonSummary, 'title'> | null;
  busy: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      title="Delete this lesson?"
      open={Boolean(lesson)}
      onClose={() => (busy ? undefined : onCancel())}
      icon={<IoTrashOutline aria-hidden="true" />}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button variant="danger" onClick={onConfirm} disabled={busy}>
            {busy ? 'Deleting…' : 'Delete lesson'}
          </Button>
        </>
      }
    >
      <p className={d.text}>
        <strong>{lesson?.title}</strong> and its plan are deleted for good. This cannot be undone. To keep it out of the way instead,
        archive it.
      </p>
    </Dialog>
  );
}
