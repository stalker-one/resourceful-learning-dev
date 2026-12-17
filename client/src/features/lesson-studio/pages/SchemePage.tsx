import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { IoArchiveOutline, IoArrowBack, IoCheckmarkCircleOutline, IoCloudDownloadOutline, IoCreateOutline, IoLibraryOutline, IoRefreshOutline, IoSparklesOutline, IoTrashOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { deleteScheme, generateScheme, getScheme, patchScheme, planSchemeLesson, regenerateWeek } from '../api';
import { SchemeDownloadDialog } from '../components/SchemeDownloadDialog';
import { Button, Card, Dialog, Field, LinkButton, Loading, Notice, PageHeader, StatusChip } from '../kit';
import { errorText } from '../lib';
import { layoutName, progressText, shortDate, weekStarts } from '../schemesLib';
import { studioPath } from '../shell/nav';
import s from '../styles/studio.module.css';
import type { SchemeColumn, SchemeView, SchemeWeek } from '../types';
import c from './Schemes.module.css';

/** The longest a week's column may be (#1320): room for the most words a teacher may ask for. */
const MAX_CELL = 2400;

type Draft = { unit: string; topic: string; objective: string; lessons: string; assessment: string; support: string; cells: string[] };

const headingKey = (heading: string) => heading.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** The week's text under one of the teacher's own headings. */
const cellText = (week: SchemeWeek, heading: string): string => week.cells?.find((cell) => headingKey(cell.heading) === headingKey(heading))?.text ?? '';

/** The headings of the teacher's own, in the table's order. */
const ownHeadings = (columns: SchemeColumn[]): SchemeColumn[] => columns.filter((column) => column.field === null);

const draftOf = (week: SchemeWeek, columns: SchemeColumn[]): Draft => ({
  unit: week.unit,
  topic: week.topic,
  objective: week.objective,
  lessons: week.lessons.join('\n'),
  assessment: week.assessment,
  support: week.support,
  cells: ownHeadings(columns).map((column) => cellText(week, column.heading)),
});

function EditWeek({ week, columns, onClose, onSave }: { week: SchemeWeek | null; columns: SchemeColumn[]; onClose: () => void; onSave: (week: SchemeWeek, draft: Draft) => Promise<void> }) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setDraft(week ? draftOf(week, columns) : null);
    setError('');
  }, [week, columns]);
  if (!week || !draft) return null;
  const set = (key: Exclude<keyof Draft, 'cells'>) => (event: { target: { value: string } }) => setDraft({ ...draft, [key]: event.target.value });
  const save = async () => {
    if (!draft.lessons.split('\n').some((line) => line.trim())) {
      setError('Keep at least one lesson.');
      return;
    }
    setBusy(true);
    try {
      await onSave(week, draft);
    } catch (err) {
      setError(errorText(err, 'We could not save the week.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      wide
      open
      title={`Edit week ${week.number}`}
      icon={<IoCreateOutline />}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={save} disabled={busy}>
            {busy ? 'Saving…' : 'Save week'}
          </Button>
        </>
      }
    >
      <div className={c.editGrid}>
        {error ? <Notice tone="error">{error}</Notice> : null}
        <div className={s.formGrid}>
          <Field label="Unit" htmlFor="ls-week-unit">
            <input id="ls-week-unit" className={s.input} maxLength={160} value={draft.unit} onChange={set('unit')} />
          </Field>
          <Field label="Focus" htmlFor="ls-week-topic">
            <input id="ls-week-topic" className={s.input} maxLength={MAX_CELL} value={draft.topic} onChange={set('topic')} />
          </Field>
        </div>
        <Field label="Objective" htmlFor="ls-week-objective">
          <textarea id="ls-week-objective" className={s.textarea} rows={2} maxLength={MAX_CELL} value={draft.objective} onChange={set('objective')} />
        </Field>
        <Field label="Lessons" htmlFor="ls-week-lessons" hint="One lesson per line.">
          <textarea id="ls-week-lessons" className={s.textarea} rows={4} value={draft.lessons} onChange={set('lessons')} />
        </Field>
        <Field label="Assessment" htmlFor="ls-week-assessment">
          <input id="ls-week-assessment" className={s.input} maxLength={MAX_CELL} value={draft.assessment} onChange={set('assessment')} />
        </Field>
        <Field label="Support and adaptations" htmlFor="ls-week-support">
          <textarea id="ls-week-support" className={s.textarea} rows={2} maxLength={MAX_CELL} value={draft.support} onChange={set('support')} />
        </Field>
        {ownHeadings(columns).map((column, index) => (
          <Field key={column.heading} label={column.heading} htmlFor={`ls-week-cell-${index}`} hint={column.words ? `About ${column.words} words.` : undefined}>
            <textarea
              id={`ls-week-cell-${index}`}
              className={s.textarea}
              rows={3}
              maxLength={MAX_CELL}
              value={draft.cells[index] ?? ''}
              onChange={(event) => setDraft({ ...draft, cells: draft.cells.map((text, i) => (i === index ? event.target.value : text)) })}
            />
          </Field>
        ))}
      </div>
    </Dialog>
  );
}

function RegenerateWeek({ week, onClose, onRun }: { week: SchemeWeek | null; onClose: () => void; onRun: (week: SchemeWeek, instruction: string) => Promise<void> }) {
  const [instruction, setInstruction] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    setInstruction('');
    setError('');
  }, [week]);
  if (!week) return null;
  const run = async () => {
    setBusy(true);
    try {
      await onRun(week, instruction.trim());
    } catch (err) {
      setError(errorText(err, 'The AI could not rewrite the week this time.'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog
      open
      title={`Regenerate week ${week.number}`}
      icon={<IoRefreshOutline />}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={run} disabled={busy} icon={<IoSparklesOutline />}>
            {busy ? 'Rewriting…' : 'Regenerate'}
          </Button>
        </>
      }
    >
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Field label="What should change?" htmlFor="ls-week-instruction" hint="Optional, for example “more practical work” or “add a retrieval quiz”.">
        <textarea id="ls-week-instruction" className={s.textarea} rows={3} maxLength={400} value={instruction} onChange={(event) => setInstruction(event.target.value)} />
      </Field>
      <p className={c.muted}>The other weeks stay as they are. Lessons already planned from this week stay in My Lessons.</p>
    </Dialog>
  );
}

/** One scheme (slide 22): the AI's weeks, each editable, regenerable and plannable as lessons. */
export function SchemePage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const [scheme, setScheme] = useState<SchemeView | null>(null);
  const [error, setError] = useState((location.state as { error?: string } | null)?.error ?? '');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [editing, setEditing] = useState<SchemeWeek | null>(null);
  const [rewriting, setRewriting] = useState<SchemeWeek | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let live = true;
    getScheme(id)
      .then((view) => live && setScheme(view))
      .catch((err: unknown) => live && setError(errorText(err, 'We could not load this scheme.')));
    return () => {
      live = false;
    };
  }, [id]);

  if (!scheme) {
    return error ? (
      <>
        <Notice tone="error">{error}</Notice>
        <LinkButton variant="ghost" to={studioPath('my-schemes')} icon={<IoArrowBack />}>
          My Schemes of Learning
        </LinkButton>
      </>
    ) : (
      <Loading label="Loading scheme" lines={5} />
    );
  }

  const act = async (key: string, run: () => Promise<SchemeView>, done = '') => {
    setBusy(key);
    setError('');
    setMessage('');
    try {
      setScheme(await run());
      setMessage(done);
    } catch (err) {
      setError(errorText(err, 'Something went wrong. Please try again.'));
    } finally {
      setBusy('');
    }
  };

  const generate = () => act('generate', () => generateScheme(id), 'The weeks are planned. Edit or regenerate any week.');

  const saveWeek = async (week: SchemeWeek, draft: Draft) => {
    const lessons = draft.lessons
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 7);
    setScheme(
      await patchScheme(id, {
        week: {
          number: week.number,
          unit: draft.unit.trim(),
          topic: draft.topic.trim(),
          objective: draft.objective.trim(),
          lessons,
          assessment: draft.assessment.trim(),
          support: draft.support.trim(),
          ...(scheme.columns.length ? { cells: ownHeadings(scheme.columns).map((column, index) => ({ heading: column.heading, text: (draft.cells[index] ?? '').trim() })) } : {}),
        },
      }),
    );
    setEditing(null);
    setMessage(`Week ${week.number} saved.`);
  };

  const rewrite = async (week: SchemeWeek, instruction: string) => {
    setScheme(await regenerateWeek(id, week.number, instruction));
    setRewriting(null);
    setMessage(`Week ${week.number} rewritten.`);
  };

  const planLesson = async (week: SchemeWeek, index: number) => {
    const planned = week.planned[index];
    if (planned) {
      navigate(studioPath(`lessons/${planned.id}/plan`));
      return;
    }
    setBusy(`plan-${week.number}-${index}`);
    setError('');
    try {
      const made = await planSchemeLesson(id, week.number, index);
      navigate(studioPath(`lessons/${made.lesson.id}/plan`));
    } catch (err) {
      setError(errorText(err, 'We could not start that lesson.'));
      setBusy('');
    }
  };

  // The teacher's own headings (#1320), after the week; a table without lessons still lists them.
  const shown: SchemeColumn[] = scheme.columns.length
    ? [
        ...scheme.columns.filter((column) => column.field !== 'week' && column.field !== 'dates'),
        ...(scheme.columns.some((column) => column.field === 'lessons') ? [] : [{ heading: 'Lessons', field: 'lessons' as const, words: 0 }]),
      ]
    : [];

  const standardChips = (week: SchemeWeek) =>
    week.standards.length ? (
      <span className={c.standards}>
        {week.standards.map((item) => (
          <span key={`${item.code}-${item.text}`} className={cx(c.standard, item.aiSuggested && c.standardAi)} title={item.aiSuggested ? `${item.text}. AI-suggested: check against your framework.` : item.text}>
            {item.code || item.text}
            {item.aiSuggested ? ' · AI-suggested' : ''}
          </span>
        ))}
      </span>
    ) : null;

  const lessonList = (week: SchemeWeek) => (
    <ol className={c.lessons} aria-label={`Week ${week.number} lessons`}>
      {week.lessons.map((lesson, index) => {
        const planned = week.planned[index];
        return (
          <li key={`${index}-${lesson}`} className={c.lesson}>
            <span>{lesson}</span>
            {planned ? (
              <Link to={studioPath(`lessons/${planned.id}/plan`)} aria-label={`Open ${lesson}`}>
                <StatusChip status={planned.status} short />
              </Link>
            ) : (
              <Button small variant="soft" disabled={Boolean(busy)} onClick={() => planLesson(week, index)} aria-label={`Plan lesson: ${lesson}`}>
                {busy === `plan-${week.number}-${index}` ? 'Starting…' : 'Plan lesson'}
              </Button>
            )}
          </li>
        );
      })}
    </ol>
  );

  const cellFor = (week: SchemeWeek, column: SchemeColumn) => {
    switch (column.field) {
      case 'unit':
        return week.unit;
      case 'topic':
        return <strong>{week.topic || 'Not planned'}</strong>;
      case 'objective':
        return week.objective;
      case 'lessons':
        return lessonList(week);
      case 'assessment':
        return week.assessment;
      case 'support':
        return week.support;
      case 'standards':
        return standardChips(week);
      default:
        return <span className={c.ownCell}>{cellText(week, column.heading)}</span>;
    }
  };

  const remove = async () => {
    try {
      await deleteScheme(id);
      navigate(studioPath('my-schemes'));
    } catch (err) {
      setError(errorText(err, 'We could not delete the scheme.'));
      setDeleting(false);
    }
  };

  const facts = [scheme.className, scheme.yearGroup, layoutName(scheme.layout), `${scheme.weekCount} weeks × ${scheme.lessonsPerWeek} lessons`].filter(Boolean).join(' · ');

  return (
    <>
      <PageHeader
        icon={<IoLibraryOutline />}
        eyebrow="Scheme of Learning"
        title={scheme.title}
        subtitle={facts}
        actions={
          <>
            <LinkButton variant="ghost" to={studioPath('my-schemes')} icon={<IoArrowBack />}>
              My Schemes of Learning
            </LinkButton>
            {scheme.generated ? (
              <Button variant="outline" onClick={() => setDownloading(true)} icon={<IoCloudDownloadOutline />}>
                Download
              </Button>
            ) : null}
          </>
        }
      />
      {error ? <Notice tone="error">{error}</Notice> : null}
      <p className={message ? c.message : s.srOnly} role="status">
        {message}
      </p>

      {!scheme.generated ? (
        <Card title="Generate the weeks" icon={<IoSparklesOutline />}>
          <p className={c.muted}>The AI plans every week for {scheme.className || 'this class'} from its class profile and the units you chose.</p>
          <div className={c.footer}>
            <Button onClick={generate} disabled={busy === 'generate'} icon={<IoSparklesOutline />}>
              {busy === 'generate' ? 'Planning the weeks…' : 'Generate weeks'}
            </Button>
          </div>
        </Card>
      ) : (
        <Card
          title="Weeks"
          action={
            <span className={c.unitAdd}>
              <span className={c.muted}>{progressText(scheme.plannedLessons, scheme.totalLessons)}</span>
              {scheme.status === 'ready' ? (
                <span className={cx(s.chip, s.chipReady)}>Ready</span>
              ) : (
                <Button small variant="outline" icon={<IoCheckmarkCircleOutline />} disabled={Boolean(busy)} onClick={() => act('ready', () => patchScheme(id, { status: 'ready' }), 'Marked as ready.')}>
                  Mark as ready
                </Button>
              )}
            </span>
          }
        >
          {scheme.overview ? <p className={c.overview}>{scheme.overview}</p> : null}
          <div className={c.tableWrap}>
            <table className={c.table}>
              <caption className={s.srOnly}>Weeks of {scheme.title}</caption>
              <thead>
                <tr>
                  <th scope="col">Week</th>
                  {shown.length ? (
                    shown.map((column) => (
                      <th key={column.heading} scope="col">
                        {column.heading}
                      </th>
                    ))
                  ) : (
                    <>
                      <th scope="col">Unit and focus</th>
                      <th scope="col">Objective</th>
                      <th scope="col">Lessons</th>
                      <th scope="col">Assessment</th>
                    </>
                  )}
                  <th scope="col">
                    <span className={s.srOnly}>Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {scheme.weeks.map((week) => {
                  const starts = weekStarts(scheme.startDate, week.number);
                  return (
                    <tr key={week.number}>
                      <th scope="row" className={c.weekCell}>
                        Week {week.number}
                        {starts ? <small>w/c {shortDate(starts)}</small> : null}
                      </th>
                      {shown.length ? (
                        shown.map((column) => <td key={column.heading}>{cellFor(week, column)}</td>)
                      ) : (
                        <>
                          <td>
                            <span className={c.unitName}>{week.unit}</span>
                            <strong>{week.topic || 'Not planned'}</strong>
                            {week.support ? <p className={c.support}>{week.support}</p> : null}
                          </td>
                          <td>
                            {week.objective}
                            {standardChips(week)}
                          </td>
                          <td>{lessonList(week)}</td>
                          <td>{week.assessment}</td>
                        </>
                      )}
                      <td>
                        <span className={c.actions}>
                          <Button small variant="ghost" icon={<IoCreateOutline />} onClick={() => setEditing(week)} aria-label={`Edit week ${week.number}`}>
                            Edit
                          </Button>
                          <Button small variant="ghost" icon={<IoRefreshOutline />} onClick={() => setRewriting(week)} aria-label={`Regenerate week ${week.number}`}>
                            Regenerate
                          </Button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className={c.muted}>Standards marked AI-suggested are the AI’s match: check them against your framework. Your own standards always come first.</p>
        </Card>
      )}

      <Card title="Scheme">
        <div className={c.footer}>
          {scheme.generated ? (
            <Button variant="ghost" icon={<IoSparklesOutline />} disabled={Boolean(busy)} onClick={generate}>
              {busy === 'generate' ? 'Planning the weeks…' : 'Regenerate all weeks'}
            </Button>
          ) : null}
          <Button
            variant="ghost"
            icon={<IoArchiveOutline />}
            disabled={Boolean(busy)}
            onClick={() => act('archive', () => patchScheme(id, { archived: !scheme.archived }), scheme.archived ? 'Restored.' : 'Archived. You can find it under Archived.')}
          >
            {scheme.archived ? 'Restore' : 'Archive'}
          </Button>
          <Button variant="ghost" icon={<IoTrashOutline />} onClick={() => setDeleting(true)}>
            Delete
          </Button>
        </div>
      </Card>

      <EditWeek week={editing} columns={scheme.columns} onClose={() => setEditing(null)} onSave={saveWeek} />
      <RegenerateWeek week={rewriting} onClose={() => setRewriting(null)} onRun={rewrite} />
      <Dialog
        open={deleting}
        title="Delete this scheme?"
        onClose={() => setDeleting(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleting(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={remove}>
              Delete scheme
            </Button>
          </>
        }
      >
        <p className={c.muted}>“{scheme.title}” is deleted. Lessons you planned from it stay in My Lessons.</p>
      </Dialog>
      {downloading ? (
        <SchemeDownloadDialog
          schemeId={id}
          title={scheme.title}
          templateId={scheme.solTemplateId}
          onClose={() => setDownloading(false)}
          onDone={(done) => {
            setDownloading(false);
            setMessage(done);
          }}
        />
      ) : null}
    </>
  );
}
