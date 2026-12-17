import { useMemo, useState } from 'react';
import { useMutation, useQueries, useQuery } from '@tanstack/react-query';
import {
  IoAttachOutline,
  IoBookOutline,
  IoCalendarOutline,
  IoCheckmark,
  IoChevronForward,
  IoClose,
  IoDocumentText,
  IoFlash,
  IoLayers,
  IoPaperPlane,
  IoRefresh,
  IoRocket,
  IoStar,
  IoTimeOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { Modal, cx } from '../../../ui';
import { fetchClassroomRoster, type TeacherClassroom } from '../../classrooms/api';
import {
  createHomework,
  listFlashcardPacks,
  listKeyStages,
  listPastPapers,
  listQuestSubjects,
  listQuestTopics,
  listTeacherWorksheets,
  uploadHomeworkAttachment,
  type FlashcardPack,
  type PastPaperOption,
  type TeacherWorksheet,
} from '../api';
import { addDays, dateInputValue, packSubject, type HomeworkType, type TaskType } from '../homework';
import { ResourcePicker, type ResourceFilter } from './ResourcePicker';
import styles from './AssignFlow.module.css';

type Source = 'skillquest' | 'resources' | 'custom';
type ResourceKind = 'worksheet' | 'past-paper' | 'flashcards';
type Stage = 'intro' | 1 | 2 | 3;
type Picked = { id: string; title: string; detail?: string };

const STEPS = ['Choose Content', 'Task Details', 'Assign'] as const;

const TASK_TYPES: { id: TaskType; label: string; Icon: typeof IoBookOutline }[] = [
  { id: 'learn', label: 'Learn', Icon: IoBookOutline },
  { id: 'practice', label: 'Practice', Icon: IoDocumentText },
  { id: 'quiz', label: 'Quiz', Icon: IoStar },
  { id: 'revision', label: 'Revision', Icon: IoRefresh },
];

const RESOURCE_KINDS: { id: ResourceKind; label: string; hint: string; Icon: typeof IoBookOutline }[] = [
  { id: 'worksheet', label: 'Worksheet', hint: 'Your worksheets', Icon: IoDocumentText },
  { id: 'past-paper', label: 'Past Paper', hint: 'Exam papers', Icon: IoLayers },
  { id: 'flashcards', label: 'Flashcards', hint: 'Revision packs', Icon: IoFlash },
];

type Props = {
  open: boolean;
  onClose: () => void;
  classes: TeacherClassroom[];
  /** The class the flow was opened from, ticked to begin with. */
  initialClassId?: string;
  /** Students ticked in the class table: the flow starts on "Selected students only". */
  preselectedIds?: string[];
  onAssigned: (count: number, title: string) => void;
};

/**
 * Assign Homework (#1049): what to set (a SkillQuest topic, one of your resources — worksheet,
 * past paper or flashcard pack — or your own custom task), then the task details, then who gets
 * it (one or more classes; everyone, or chosen students).
 */
export function AssignHomeworkFlow({ open, onClose, classes, initialClassId, preselectedIds = [], onAssigned }: Props) {
  const [stage, setStage] = useState<Stage>('intro');
  const [source, setSource] = useState<Source>('skillquest');
  const [kind, setKind] = useState<ResourceKind>('worksheet');
  const [picked, setPicked] = useState<Picked | null>(null);
  const [custom, setCustom] = useState({ title: '', notes: '' });
  const [file, setFile] = useState<{ url: string; name: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadError, setUploadError] = useState('');

  const [title, setTitle] = useState('');
  const [instructions, setInstructions] = useState('');
  const [taskType, setTaskType] = useState<TaskType>('practice');
  const [dueDate, setDueDate] = useState(dateInputValue(addDays(new Date(), 7)));
  const [dueTime, setDueTime] = useState('16:00');

  const [classIds, setClassIds] = useState<string[]>(
    initialClassId ? [initialClassId] : classes[0] ? [classes[0].id] : [],
  );
  const [assignTo, setAssignTo] = useState<'all' | 'selected'>(preselectedIds.length ? 'selected' : 'all');
  const [chosen, setChosen] = useState<string[]>(preselectedIds);
  const [error, setError] = useState('');

  const rosters = useQueries({
    queries: classIds.map((id) => ({
      queryKey: ['teacher', 'classrooms', id, 'roster'],
      queryFn: () => fetchClassroomRoster(id),
      enabled: open && stage === 3 && assignTo === 'selected',
    })),
  });

  const type: HomeworkType = source === 'skillquest' ? 'skills-quest' : source === 'custom' ? 'custom' : kind;
  const contentReady = source === 'custom' ? Boolean(custom.title.trim()) : Boolean(picked);

  function goToDetails() {
    if (!title.trim()) {
      setTitle(source === 'custom' ? custom.title.trim() : picked ? `${picked.title} – Homework` : '');
    }
    if (source === 'custom' && !instructions.trim() && custom.notes.trim()) setInstructions(custom.notes.trim());
    setStage(2);
  }

  const assign = useMutation({
    mutationFn: () => {
      const dueAt = dueDate ? new Date(`${dueDate}T${dueTime || '23:59'}:00`).toISOString() : undefined;
      return createHomework({
        classroomIds: classIds,
        type,
        resourceId: source === 'custom' ? undefined : picked?.id,
        title: title.trim(),
        instructions: instructions.trim() || undefined,
        taskType,
        attachmentUrl: source === 'custom' ? file?.url : undefined,
        studentIds: assignTo === 'selected' ? chosen : undefined,
        dueAt,
      });
    },
    onSuccess: (result) => {
      onAssigned(result.assigned, title.trim());
      onClose();
    },
    onError: (err: Error) => setError(err.message),
  });

  async function attach(selected: File | undefined) {
    if (!selected) return;
    setUploadError('');
    setUploading(true);
    try {
      setFile(await uploadHomeworkAttachment(selected));
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'The file could not be attached');
    } finally {
      setUploading(false);
    }
  }

  const step = stage === 'intro' ? 0 : stage;
  const canAssign = classIds.length > 0 && (assignTo === 'all' || chosen.length > 0) && !assign.isPending;

  const footer =
    stage === 'intro' ? (
      <div className={styles.footer}>
        <button type="button" className={styles.ghost} onClick={onClose}>
          Cancel
        </button>
        <button type="button" className={styles.primary} onClick={() => setStage(1)}>
          Next <IoChevronForward aria-hidden />
        </button>
      </div>
    ) : stage === 1 ? (
      <div className={styles.footer}>
        <button type="button" className={styles.ghost} onClick={() => setStage('intro')}>
          Back
        </button>
        <button type="button" className={styles.primary} disabled={!contentReady} onClick={goToDetails}>
          Next <IoChevronForward aria-hidden />
        </button>
      </div>
    ) : stage === 2 ? (
      <div className={styles.footer}>
        <button type="button" className={styles.ghost} onClick={() => setStage(1)}>
          Back
        </button>
        <button type="button" className={styles.primary} disabled={!title.trim() || !dueDate} onClick={() => setStage(3)}>
          Next <IoChevronForward aria-hidden />
        </button>
      </div>
    ) : (
      <div className={styles.footer}>
        <button type="button" className={styles.ghost} onClick={() => setStage(2)}>
          Back
        </button>
        <button type="button" className={styles.primary} disabled={!canAssign} onClick={() => { setError(''); assign.mutate(); }}>
          <IoPaperPlane aria-hidden /> {assign.isPending ? 'Assigning…' : 'Assign Homework'}
        </button>
      </div>
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      className={styles.modal}
      title={
        <span className={styles.titleRow}>
          <span className={styles.titleIcon} aria-hidden>
            <IoDocumentText />
          </span>
          <span>
            <span className={styles.title}>Assign Homework</span>
            <span className={styles.subtitle}>Create and send a homework task to your class.</span>
          </span>
        </span>
      }
      footer={footer}
    >
      {stage !== 'intro' ? (
        <ol className={styles.stepper} aria-label="Steps">
          {STEPS.map((label, i) => {
            const n = i + 1;
            const done = step > n;
            const on = step === n;
            return (
              <li key={label} className={cx(styles.step, on && styles.stepOn, done && styles.stepDone)} aria-current={on ? 'step' : undefined}>
                <span className={styles.stepDot}>{done ? <IoCheckmark aria-hidden /> : n}</span>
                <span className={styles.stepLabel}>{label}</span>
              </li>
            );
          })}
        </ol>
      ) : null}

      {stage === 'intro' && (
        <div className={styles.introList} role="radiogroup" aria-label="What to set">
          {(
            [
              { id: 'skillquest', label: 'From SkillQuest', hint: 'Assign a unit or topic from the curriculum.', Icon: IoRocket, tone: styles.toneBlue },
              { id: 'resources', label: 'From your resources', hint: 'A worksheet, a past paper or a flashcard pack.', Icon: IoLayers, tone: styles.toneViolet },
              { id: 'custom', label: 'Custom Homework', hint: 'Add your own task (notes, a file, reading…).', Icon: IoDocumentText, tone: styles.toneAmber },
            ] as const
          ).map((option) => (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={source === option.id}
              className={cx(styles.introOption, source === option.id && styles.introOptionOn)}
              onClick={() => {
                setSource(option.id);
                setPicked(null);
              }}
            >
              <span className={cx(styles.introIcon, option.tone)} aria-hidden>
                <option.Icon />
              </span>
              <span className={styles.introCopy}>
                <strong>{option.label}</strong>
                <span>{option.hint}</span>
              </span>
              <span className={styles.radio} aria-hidden />
            </button>
          ))}
        </div>
      )}

      {stage === 1 && source === 'skillquest' && (
        <section className={styles.panel} aria-labelledby="flow-step-title">
          <h3 id="flow-step-title" className={styles.stepTitle}>Select from SkillQuest</h3>
          <SkillQuestPicker picked={picked} onPick={setPicked} />
        </section>
      )}

      {stage === 1 && source === 'resources' && (
        <section className={styles.panel} aria-labelledby="flow-step-title">
          <h3 id="flow-step-title" className={styles.stepTitle}>Choose a resource</h3>
          <div className={styles.kindGrid} role="radiogroup" aria-label="Resource type">
            {RESOURCE_KINDS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="radio"
                aria-checked={kind === item.id}
                className={cx(styles.kindCard, kind === item.id && styles.kindCardOn, styles[`kind-${item.id}`])}
                onClick={() => {
                  setKind(item.id);
                  setPicked(null);
                }}
              >
                <span className={styles.kindIcon} aria-hidden>
                  <item.Icon />
                </span>
                <strong>{item.label}</strong>
                <span>{item.hint}</span>
              </button>
            ))}
          </div>
          {kind === 'worksheet' && <WorksheetPicker picked={picked} onPick={setPicked} />}
          {kind === 'past-paper' && <PastPaperPicker picked={picked} onPick={setPicked} />}
          {kind === 'flashcards' && <FlashcardPicker picked={picked} onPick={setPicked} />}
          {picked ? <SelectedCard picked={picked} kind={RESOURCE_KINDS.find((k) => k.id === kind)!.label} /> : null}
        </section>
      )}

      {stage === 1 && source === 'custom' && (
        <section className={styles.panel} aria-labelledby="flow-step-title">
          <h3 id="flow-step-title" className={styles.stepTitle}>Custom homework</h3>
          <label className={styles.field}>
            <span>
              Title <span className={styles.required}>*</span>
            </span>
            <input
              value={custom.title}
              maxLength={160}
              placeholder="e.g. Read chapter 3 and make notes"
              onChange={(event) => setCustom({ ...custom, title: event.target.value })}
            />
          </label>
          <div className={styles.field}>
            <span>
              Upload <span className={styles.optional}>(optional)</span>
            </span>
            {file ? (
              <p className={styles.fileChip}>
                <IoAttachOutline aria-hidden /> {file.name}
                <button type="button" aria-label="Remove the file" onClick={() => setFile(null)}>
                  <IoClose aria-hidden />
                </button>
              </p>
            ) : (
              <label className={styles.drop}>
                <IoAttachOutline aria-hidden />
                <span>{uploading ? 'Uploading…' : 'Attach a PDF, Word, PowerPoint or picture (up to 10 MB)'}</span>
                <input
                  type="file"
                  aria-label="Attach a file"
                  accept=".pdf,.doc,.docx,.ppt,.pptx,image/png,image/jpeg,image/webp"
                  disabled={uploading}
                  onChange={(event) => void attach(event.target.files?.[0])}
                />
              </label>
            )}
            {uploadError ? <p className={styles.error}>{uploadError}</p> : null}
          </div>
          <label className={styles.field}>
            <span>
              Notes <span className={styles.optional}>(optional)</span>
            </span>
            <textarea
              rows={3}
              maxLength={2000}
              value={custom.notes}
              placeholder="Anything your students need to know."
              onChange={(event) => setCustom({ ...custom, notes: event.target.value })}
            />
          </label>
        </section>
      )}

      {stage === 2 && (
        <section className={styles.panel} aria-labelledby="flow-step-title">
          <h3 id="flow-step-title" className={styles.stepTitle}>Task details</h3>
          <label className={styles.field}>
            <span>
              Homework title <span className={styles.required}>*</span>
            </span>
            <input value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} />
          </label>
          <label className={styles.field}>
            <span>
              Instructions <span className={styles.optional}>(optional)</span>
            </span>
            <textarea
              rows={3}
              maxLength={2000}
              value={instructions}
              placeholder="E.g. Complete the worksheet and quiz."
              onChange={(event) => setInstructions(event.target.value)}
            />
          </label>
          <div className={styles.field}>
            <span>Task type</span>
            <div className={styles.taskTypes} role="radiogroup" aria-label="Task type">
              {TASK_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={taskType === t.id}
                  className={cx(styles.taskType, styles[`task-${t.id}`], taskType === t.id && styles.taskTypeOn)}
                  onClick={() => setTaskType(t.id)}
                >
                  <t.Icon aria-hidden /> {t.label}
                </button>
              ))}
            </div>
          </div>
          <div className={styles.twoCols}>
            <label className={styles.field}>
              <span>Due date</span>
              <span className={styles.iconInput}>
                <IoCalendarOutline aria-hidden />
                <input type="date" value={dueDate} min={dateInputValue(new Date())} onChange={(event) => setDueDate(event.target.value)} />
              </span>
            </label>
            <label className={styles.field}>
              <span>Due time</span>
              <span className={styles.iconInput}>
                <IoTimeOutline aria-hidden />
                <input type="time" value={dueTime} onChange={(event) => setDueTime(event.target.value)} />
              </span>
            </label>
          </div>
        </section>
      )}

      {stage === 3 && (
        <section className={styles.panel} aria-labelledby="flow-step-title">
          <h3 id="flow-step-title" className={styles.stepTitle}>Assign to students</h3>
          <div className={styles.field}>
            <span>Choose class(es)</span>
            {classes.length === 0 ? (
              <p className={styles.note}>Create a class first, then set its homework.</p>
            ) : (
              <ul className={styles.checkList}>
                {classes.map((room) => {
                  const on = classIds.includes(room.id);
                  return (
                    <li key={room.id}>
                      <label className={cx(styles.checkRow, on && styles.checkRowOn)}>
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() =>
                            setClassIds((cur) => (cur.includes(room.id) ? cur.filter((id) => id !== room.id) : [...cur, room.id]))
                          }
                        />
                        <strong>{room.name}</strong>
                        <span>({room.studentCount} {room.studentCount === 1 ? 'student' : 'students'})</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
          <div className={styles.field}>
            <span>Assign to</span>
            <div className={styles.radioList} role="radiogroup" aria-label="Assign to">
              {(
                [
                  { id: 'all', label: 'All students in selected class(es)' },
                  { id: 'selected', label: 'Selected students only' },
                ] as const
              ).map((option) => (
                <label key={option.id} className={cx(styles.radioRow, assignTo === option.id && styles.radioRowOn)}>
                  <input type="radio" name="assign-to" checked={assignTo === option.id} onChange={() => setAssignTo(option.id)} />
                  {option.label}
                </label>
              ))}
            </div>
          </div>
          {assignTo === 'selected' && (
            <div className={styles.studentPick}>
              {rosters.some((r) => r.isLoading) && <p className={styles.note}>Loading students…</p>}
              {rosters.map((r, i) => {
                const room = classes.find((c) => c.id === classIds[i]);
                const students = r.data?.students ?? [];
                if (!room || r.isLoading) return null;
                return (
                  <fieldset key={room.id} className={styles.studentGroup}>
                    <legend>{room.name}</legend>
                    {students.length === 0 ? <p className={styles.note}>No students yet.</p> : null}
                    {students.map((s) => (
                      <label key={s.id} className={styles.studentRow}>
                        <input
                          type="checkbox"
                          checked={chosen.includes(s.id)}
                          onChange={() => setChosen((cur) => (cur.includes(s.id) ? cur.filter((id) => id !== s.id) : [...cur, s.id]))}
                        />
                        {s.name}
                      </label>
                    ))}
                  </fieldset>
                );
              })}
            </div>
          )}
          {error ? (
            <p role="alert" className={styles.error}>
              {error}
            </p>
          ) : null}
        </section>
      )}
    </Modal>
  );
}

function SelectedCard({ picked, kind }: { picked: Picked; kind: string }) {
  return (
    <div className={styles.selected}>
      <span className={styles.selectedIcon} aria-hidden>
        <IoBookOutline />
      </span>
      <span>
        <span className={styles.selectedKind}>{kind}</span>
        <strong>{picked.title}</strong>
        {picked.detail ? <span className={styles.selectedDetail}>{picked.detail}</span> : null}
      </span>
      <IoCheckmark className={styles.selectedTick} aria-hidden />
    </div>
  );
}

/** Key Stage → (Year) → Subject → Unit → Topic, from the Skill Quest curriculum learners browse. */
function SkillQuestPicker({ picked, onPick }: { picked: Picked | null; onPick: (p: Picked | null) => void }) {
  const [stageId, setStageId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [subjectId, setSubjectId] = useState('');
  const [unitId, setUnitId] = useState('');

  const stages = useQuery({ queryKey: ['teacher', 'key-stages'], queryFn: listKeyStages, staleTime: 10 * 60_000 });
  const stage = (stages.data ?? []).find((s) => s.id === stageId);
  const subjects = useQuery({
    queryKey: ['teacher', 'quest-subjects', gradeId],
    queryFn: () => listQuestSubjects(gradeId),
    enabled: Boolean(gradeId),
  });
  const topics = useQuery({
    queryKey: ['teacher', 'quest-topics', subjectId, unitId],
    queryFn: () => listQuestTopics(subjectId, unitId),
    enabled: Boolean(subjectId && unitId),
  });
  const subject = (subjects.data ?? []).find((s) => s.id === subjectId);
  const unit = (subject?.unitObjs ?? []).find((u) => u.id === unitId);

  function chooseStage(id: string) {
    setStageId(id);
    const grades = (stages.data ?? []).find((s) => s.id === id)?.grades ?? [];
    setGradeId(grades.length === 1 ? grades[0]!.id : '');
    setSubjectId('');
    setUnitId('');
    onPick(null);
  }

  return (
    <div className={styles.cascade}>
      <div className={styles.field}>
        <span>Key Stage</span>
        <div className={styles.chips}>
          {stages.isLoading && <span className={styles.note}>Loading…</span>}
          {(stages.data ?? []).map((s) => (
            <button key={s.id} type="button" className={cx(styles.chip, stageId === s.id && styles.chipOn)} aria-pressed={stageId === s.id} onClick={() => chooseStage(s.id)}>
              {s.name}
            </button>
          ))}
        </div>
      </div>

      {stage && stage.grades.length > 1 && (
        <div className={styles.field}>
          <span>Year</span>
          <div className={styles.chips}>
            {stage.grades.map((g) => (
              <button
                key={g.id}
                type="button"
                className={cx(styles.chip, gradeId === g.id && styles.chipOn)}
                aria-pressed={gradeId === g.id}
                onClick={() => {
                  setGradeId(g.id);
                  setSubjectId('');
                  setUnitId('');
                  onPick(null);
                }}
              >
                {g.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {gradeId && (
        <div className={styles.field}>
          <span>Subject</span>
          <div className={styles.chips}>
            {subjects.isLoading && <span className={styles.note}>Loading…</span>}
            {!subjects.isLoading && (subjects.data ?? []).length === 0 && <span className={styles.note}>No subjects for this year yet.</span>}
            {(subjects.data ?? []).map((s) => (
              <button
                key={s.id}
                type="button"
                className={cx(styles.chip, subjectId === s.id && styles.chipOn)}
                aria-pressed={subjectId === s.id}
                onClick={() => {
                  setSubjectId(s.id);
                  setUnitId('');
                  onPick(null);
                }}
              >
                {s.name || s.key || 'Subject'}
              </button>
            ))}
          </div>
        </div>
      )}

      {subject && (
        <div className={styles.twoCols}>
          <label className={styles.field}>
            <span>Unit</span>
            <select
              value={unitId}
              onChange={(event) => {
                setUnitId(event.target.value);
                onPick(null);
              }}
            >
              <option value="">Choose a unit</option>
              {(subject.unitObjs ?? []).map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name || 'Unit'}
                </option>
              ))}
            </select>
          </label>
          <label className={styles.field}>
            <span>Topic / Sub-topic</span>
            <select
              value={picked?.id ?? ''}
              disabled={!unitId || topics.isLoading}
              onChange={(event) => {
                const topic = (topics.data ?? []).find((t) => t.id === event.target.value);
                onPick(
                  topic
                    ? { id: topic.id, title: topic.name, detail: `${unit?.name ?? ''} — ${topic.name}`.replace(/^ — /, '') }
                    : null,
                );
              }}
            >
              <option value="">{topics.isLoading ? 'Loading…' : 'Choose a topic'}</option>
              {(topics.data ?? []).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {picked ? (
        <div className={styles.selected}>
          <span className={styles.selectedIcon} aria-hidden>
            <IoBookOutline />
          </span>
          <span>
            <strong>{picked.detail || picked.title}</strong>
            <span className={styles.selectedDetail}>Video · Slides · Worksheet · Quiz</span>
          </span>
          <IoCheckmark className={styles.selectedTick} aria-hidden />
        </div>
      ) : null}
    </div>
  );
}

const capital = (value: string) => (value ? value.charAt(0).toUpperCase() + value.slice(1) : '');

/** "Maths · Year 7 · Fractions" — a worksheet's subject is the first part of its subtitle. */
const worksheetSubject = (s: TeacherWorksheet) => (s.subtitle || '').split('·')[0]?.trim() || '';

const WORKSHEET_FILTERS: ResourceFilter<TeacherWorksheet>[] = [
  { key: 'stage', label: 'Key Stage', all: 'All Key Stages', value: (s) => s.curriculum?.keyStage || '' },
  { key: 'year', label: 'Year', all: 'All Years', value: (s) => s.curriculum?.yearGroup || '' },
  { key: 'subject', label: 'Subject', all: 'All Subjects', value: worksheetSubject },
  { key: 'level', label: 'Difficulty', all: 'All Levels', value: (s) => capital(s.difficulty || '') },
];

const worksheetRow = (s: TeacherWorksheet) => ({
  title: s.title || 'Worksheet',
  meta: [s.subtitle || worksheetSubject(s), s.curriculum?.yearGroup, s.lengthMinutes ? `${s.lengthMinutes} min` : '']
    .filter(Boolean)
    .join(' · ') || 'Worksheet',
});
const worksheetText = (s: TeacherWorksheet) => `${s.title ?? ''} ${s.subtitle ?? ''} ${s.curriculum?.yearGroup ?? ''}`;

function WorksheetPicker({ picked, onPick }: { picked: Picked | null; onPick: (p: Picked) => void }) {
  const sheets = useQuery({ queryKey: ['teacher', 'worksheets'], queryFn: listTeacherWorksheets });
  const ready = useMemo(() => (sheets.data ?? []).filter((s) => s.status === 'ready'), [sheets.data]);
  return (
    <ResourcePicker
      label="worksheets"
      items={ready}
      loading={sheets.isLoading}
      error={sheets.isError}
      filters={WORKSHEET_FILTERS}
      value={picked?.id ?? ''}
      icon={IoDocumentText}
      row={worksheetRow}
      searchText={worksheetText}
      empty={
        <>
          No worksheets yet. <Link to="/worksheets/new">Create one in Worksheet Builder</Link>.
        </>
      }
      onPick={(sheet, shown) => onPick({ id: sheet.id, title: shown.title, detail: shown.meta })}
    />
  );
}

const paperSubject = (p: PastPaperOption) => capital(p.subjectName || p.subject || '');
const paperNumber = (p: PastPaperOption) => (p.paperNumber ? `Paper ${p.paperNumber}` : '');

const PAPER_FILTERS: ResourceFilter<PastPaperOption>[] = [
  { key: 'board', label: 'Exam Board', all: 'All Boards', value: (p) => p.board || '' },
  { key: 'subject', label: 'Subject', all: 'All Subjects', value: paperSubject },
  { key: 'paper', label: 'Paper', all: 'All Papers', value: paperNumber },
  { key: 'year', label: 'Year', all: 'All Years', value: (p) => p.yearSeries || '', descending: true },
];

/** "AQA · English Language · Paper 1 · June 2025", as the design lists them. */
const paperRow = (p: PastPaperOption) => ({
  title: p.title || [p.board, paperSubject(p) || 'Past paper', paperNumber(p), p.yearSeries].filter(Boolean).join(' · '),
  meta: [p.board, p.yearSeries, p.tier, p.gradeName].filter(Boolean).join(' · ') || 'Past paper',
});
const paperText = (p: PastPaperOption) => `${p.title} ${p.board} ${p.subjectName} ${p.subject} ${p.yearSeries} ${p.tier} ${p.gradeName} paper ${p.paperNumber}`;

function PastPaperPicker({ picked, onPick }: { picked: Picked | null; onPick: (p: Picked) => void }) {
  const papers = useQuery({ queryKey: ['teacher', 'past-papers'], queryFn: listPastPapers, staleTime: 5 * 60_000 });
  return (
    <ResourcePicker
      label="past papers"
      items={papers.data ?? []}
      loading={papers.isLoading}
      error={papers.isError}
      filters={PAPER_FILTERS}
      value={picked?.id ?? ''}
      icon={IoLayers}
      row={paperRow}
      searchText={paperText}
      empty="No past papers yet."
      onPick={(paper, shown) => onPick({ id: paper.id, title: shown.title, detail: shown.meta })}
    />
  );
}

const PACK_FILTERS: ResourceFilter<FlashcardPack>[] = [
  { key: 'stage', label: 'Key Stage', all: 'All Key Stages', value: (d) => d.keyStage || '' },
  { key: 'year', label: 'Year', all: 'All Years', value: (d) => d.yearGroup || '' },
  { key: 'subject', label: 'Subject', all: 'All Subjects', value: packSubject },
  { key: 'unit', label: 'Unit', all: 'All Units', value: (d) => d.unit || '' },
];

const packRow = (d: FlashcardPack) => ({
  title: d.title,
  meta: [d.yearGroup || d.keyStage, packSubject(d), d.unit, `${d.cards} cards`].filter(Boolean).join(' · '),
});
const packText = (d: FlashcardPack) => `${d.title} ${d.subject} ${d.unit} ${d.yearGroup} ${d.keyStage}`;

function FlashcardPicker({ picked, onPick }: { picked: Picked | null; onPick: (p: Picked) => void }) {
  const packs = useQuery({ queryKey: ['teacher', 'flashcard-packs'], queryFn: listFlashcardPacks, staleTime: 5 * 60_000 });
  return (
    <ResourcePicker
      label="flashcard packs"
      items={packs.data ?? []}
      loading={packs.isLoading}
      error={packs.isError}
      filters={PACK_FILTERS}
      value={picked?.id ?? ''}
      icon={IoFlash}
      row={packRow}
      searchText={packText}
      empty="No flashcard packs yet."
      onPick={(pack, shown) => onPick({ id: pack.id, title: shown.title, detail: shown.meta })}
    />
  );
}
