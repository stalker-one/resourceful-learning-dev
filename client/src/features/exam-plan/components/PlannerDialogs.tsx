import { useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '../../../ui/Button/Button';
import { Input } from '../../../ui/Input/Input';
import { Modal } from '../../../ui/Modal/Modal';
import { Select } from '../../../ui/Select/Select';
import { addDays, durationLabel, toMinutes } from '../dates';
import { KEY_STAGES, keyStageLabel, learnerKeyStage } from '../curriculum';
import type { Exam, ExamInput, ExamPlan, PlanInput, RevisionInput, RevisionItem } from '../types';
import { HubTopicFields, type HubTopic } from './HubTopicFields';
import styles from './Planner.module.css';

/** The server's limit, so the form can say so before it is asked. */
const MAX_PLAN_DAYS = 182;
const EXAM_LENGTHS = [30, 45, 60, 75, 90, 105, 120, 135, 150, 165, 180];
const REVISION_LENGTHS = [15, 20, 30, 45, 60, 90, 120];

function lengthOptions(lengths: number[], current: number) {
  return [...new Set([...lengths, current])]
    .filter((minutes) => minutes > 0)
    .sort((a, b) => a - b)
    .map((minutes) => ({ value: String(minutes), label: durationLabel(minutes) }));
}

/**
 * The key stage a form offers subjects for: the plan's, so every device agrees, else what this
 * device knows. When neither says, the form asks and `save` keeps the answer on the plan (#1159).
 */
function usePlanKeyStage(plan: ExamPlan, onKeyStage: (keyStage: string) => Promise<unknown>) {
  const [known] = useState(() => plan.keyStage || learnerKeyStage());
  const [keyStage, setKeyStage] = useState(known);
  return {
    fields: { keyStage, onKeyStage: known ? undefined : setKeyStage },
    // Not worth failing the exam or session over: it is asked for again next time.
    save: () => (!known && keyStage ? onKeyStage(keyStage).catch(() => undefined) : undefined),
  };
}

/** "The whole unit" is saved as the unit's name, so it is read back as no topic. */
const hubTopic = (saved?: { subject: string; unitName?: string; topic?: string }): HubTopic => ({
  subject: saved?.subject ?? '',
  unitName: saved?.unitName ?? '',
  topic: saved?.topic && saved.topic !== saved.unitName ? saved.topic : '',
});

type FormDialogProps = {
  title: string;
  saveLabel: string;
  onClose: () => void;
  /** Resolves when saved; a rejection is shown and the dialog stays open. */
  onSave: () => Promise<unknown> | void;
  /** A reason the form cannot be saved yet. */
  validate?: () => string;
  /** Left of Save, beside Cancel. */
  extra?: ReactNode;
  danger?: boolean;
  size?: 'sm' | 'md';
  children: ReactNode;
};

function FormDialog({ title, saveLabel, onClose, onSave, validate, extra, danger, size = 'sm', children }: FormDialogProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = validate?.() ?? '';
    setError(problem);
    if (problem) return;
    setBusy(true);
    try {
      await onSave();
      onClose();
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'That did not save. Please try again.');
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} title={title} size={size} className={styles.dialog}>
      <form className={styles.form} onSubmit={submit} noValidate>
        {children}
        {error ? (
          <p className={styles.formError} role="alert">
            {error}
          </p>
        ) : null}
        <div className={styles.formActions}>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          {extra}
          <Button type="submit" variant={danger ? 'danger' : 'primary'} className={styles.save} loading={busy}>
            {saveLabel}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function PlanDialog({ plan, onClose, onSave }: { plan?: ExamPlan; onClose: () => void; onSave: (input: PlanInput) => Promise<unknown> }) {
  const [name, setName] = useState(plan?.name ?? '');
  const [startDate, setStart] = useState(plan?.startDate ?? '');
  const [endDate, setEnd] = useState(plan?.endDate ?? '');
  const [keyStage, setKeyStage] = useState(() => plan?.keyStage || learnerKeyStage());

  const validate = () => {
    if (!name.trim()) return 'Give your plan a name.';
    if (!startDate || !endDate) return 'Choose the dates of your first and last exam.';
    if (endDate < startDate) return 'Your last exam cannot be before your first.';
    if (endDate > addDays(startDate, MAX_PLAN_DAYS - 1)) return 'A plan can cover up to 26 weeks.';
    return '';
  };

  return (
    <FormDialog
      title={plan ? 'Edit exam plan' : 'Create exam plan'}
      saveLabel="Save plan"
      onClose={onClose}
      validate={validate}
      onSave={() => onSave({ name: name.trim(), startDate, endDate, ...(keyStage ? { keyStage } : {}) })}
    >
      <Input label="Plan name" placeholder="e.g. January Mocks" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} />
      <Input label="First exam date" type="date" value={startDate} onChange={(e) => setStart(e.target.value)} />
      <Input label="Last exam date" type="date" min={startDate || undefined} value={endDate} onChange={(e) => setEnd(e.target.value)} />
      {plan ? (
        <Select
          label="Key stage"
          hint="Which subjects this plan offers"
          placeholder="Choose a key stage"
          options={KEY_STAGES.map((id) => ({ value: id, label: keyStageLabel(id) }))}
          value={keyStage}
          onChange={(e) => setKeyStage(e.target.value)}
        />
      ) : null}
    </FormDialog>
  );
}

export function ExamDialog({
  plan,
  exam,
  date: initialDate,
  onClose,
  onKeyStage,
  onSave,
  onDelete,
}: {
  plan: ExamPlan;
  exam?: Exam;
  date: string;
  onClose: () => void;
  onKeyStage: (keyStage: string) => Promise<unknown>;
  onSave: (input: ExamInput) => Promise<unknown>;
  onDelete?: () => Promise<unknown>;
}) {
  const [what, setWhat] = useState<HubTopic>(() => hubTopic(exam));
  const stage = usePlanKeyStage(plan, onKeyStage);
  const [paper, setPaper] = useState(exam?.paper ?? '');
  const [date, setDate] = useState(exam?.date ?? initialDate);
  const [startTime, setTime] = useState(exam?.startTime ?? '09:00');
  const [duration, setDuration] = useState(exam?.durationMinutes ?? 90);
  const [deleteError, setDeleteError] = useState('');

  const validate = () => {
    if (!what.subject) return 'Choose a subject.';
    if (!date || date < plan.startDate || date > plan.endDate) return 'Pick a day between the first and last exam of this plan.';
    if (!Number.isFinite(toMinutes(startTime))) return 'Choose a start time.';
    if (toMinutes(startTime) + duration > 24 * 60) return 'An exam has to finish the same day.';
    return '';
  };

  const remove = async () => {
    try {
      await onDelete?.();
      onClose();
    } catch {
      setDeleteError('That exam was not deleted. Please try again.');
    }
  };

  return (
    <FormDialog
      title={exam ? 'Edit exam' : 'Add exam'}
      saveLabel="Save exam"
      onClose={onClose}
      validate={validate}
      size="md"
      onSave={async () => {
        await onSave({ ...what, paper: paper.trim(), date, startTime, durationMinutes: duration });
        await stage.save();
      }}
      extra={
        exam && onDelete ? (
          <button type="button" className={styles.remove} onClick={() => void remove()}>
            Delete exam
          </button>
        ) : null
      }
    >
      <HubTopicFields purpose="exam" value={what} onChange={setWhat} {...stage.fields} />
      <Input label="Paper" placeholder="e.g. Paper 1 - Non-calculator" maxLength={120} value={paper} onChange={(e) => setPaper(e.target.value)} />
      <div className={styles.formWhen}>
        <Input label="Exam date" type="date" min={plan.startDate} max={plan.endDate} value={date} onChange={(e) => setDate(e.target.value)} />
        <Input label="Start time" type="time" value={startTime} onChange={(e) => setTime(e.target.value)} />
        <Select
          label="How long"
          options={lengthOptions(EXAM_LENGTHS, duration)}
          value={String(duration)}
          onChange={(e) => setDuration(Number(e.target.value))}
        />
      </div>
      {deleteError ? (
        <p className={styles.formError} role="alert">
          {deleteError}
        </p>
      ) : null}
    </FormDialog>
  );
}

export function RevisionDialog({
  plan,
  item,
  date: initialDate,
  time: initialTime,
  onClose,
  onKeyStage,
  onSave,
  onDelete,
  onToggleDone,
}: {
  plan: ExamPlan;
  item?: RevisionItem;
  date: string;
  time: string;
  onClose: () => void;
  onKeyStage: (keyStage: string) => Promise<unknown>;
  onSave: (input: RevisionInput) => void;
  onDelete?: () => void;
  onToggleDone?: () => void;
}) {
  const [what, setWhat] = useState<HubTopic>(() => hubTopic(item));
  const [date, setDate] = useState(item?.date ?? initialDate);
  const [time, setTime] = useState(item ? item.startTime : initialTime);
  const [duration, setDuration] = useState(item?.durationMinutes ?? 60);
  const stage = usePlanKeyStage(plan, onKeyStage);

  const validate = () => {
    if (!what.subject) return 'Choose a subject.';
    if (!date || date < plan.startDate || date > plan.endDate) return 'Pick a day between the first and last exam of this plan.';
    if (time && toMinutes(time) + duration > 24 * 60) return 'A session has to finish the same day.';
    return '';
  };

  const finish = (act?: () => void) => () => {
    act?.();
    onClose();
  };

  return (
    <FormDialog
      title={item ? 'Edit revision' : 'Add revision'}
      saveLabel="Save revision"
      onClose={onClose}
      validate={validate}
      size="md"
      onSave={async () => {
        const when = { date, time, duration };
        onSave(item?.linked ? when : { ...when, subject: what.subject, unitName: what.unitName, topic: what.topic.trim() || what.unitName });
        await stage.save();
      }}
      extra={
        item ? (
          <button type="button" className={styles.remove} onClick={finish(onDelete)}>
            Delete
          </button>
        ) : null
      }
    >
      {item?.linked ? (
        <p className={styles.formText}>
          <strong>{item.subject}</strong>: {item.title}
        </p>
      ) : (
        <HubTopicFields
          purpose="revision"
          value={what}
          onChange={setWhat}
          {...stage.fields}
        />
      )}
      <div className={styles.formWhen}>
        <Input label="Date" type="date" min={plan.startDate} max={plan.endDate} value={date} onChange={(e) => setDate(e.target.value)} />
        <Input label="Start time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        <Select
          label="How long"
          options={lengthOptions(REVISION_LENGTHS, duration)}
          value={String(duration)}
          onChange={(e) => setDuration(Number(e.target.value))}
        />
      </div>
      {item ? (
        <button type="button" className={styles.doneToggle} onClick={finish(onToggleDone)}>
          {item.done ? 'Mark as not done' : 'Mark as done'} {item.done ? null : <span aria-hidden>🎉</span>}
        </button>
      ) : null}
      <p className={styles.formHint}>This is shared with your Revision Planner.</p>
    </FormDialog>
  );
}

export function DeletePlanDialog({ plan, onClose, onDelete }: { plan: ExamPlan; onClose: () => void; onDelete: () => Promise<unknown> }) {
  return (
    <FormDialog title="Delete exam plan" saveLabel="Delete plan" danger onClose={onClose} onSave={onDelete}>
      <p className={styles.formText}>
        Delete <strong>{plan.name}</strong> and its exams? This cannot be undone. Your revision stays on your Revision Planner.
      </p>
    </FormDialog>
  );
}
