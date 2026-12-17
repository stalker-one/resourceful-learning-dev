import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { IoAddOutline, IoArrowBack, IoArrowForward, IoCloseOutline, IoLibraryOutline, IoSparklesOutline, IoTrashOutline } from 'react-icons/io5';
import { createFetchLoader, type CurriculumOption } from '../../../core/curriculum';
import { cx } from '../../../ui/cx';
import { createScheme, generateScheme, listClasses, listSolTemplates } from '../api';
import { MicButton } from '../components/MicButton';
import { Button, Card, Field, LinkButton, Loading, Notice, PageHeader } from '../kit';
import { appendSpoken, errorText, HUB_CURRICULUM } from '../lib';
import { COLUMN_FIELDS, columnsProblem, isLayout, layoutColumns, MAX_COLUMN_WORDS, MAX_COLUMNS, SCHEME_LAYOUTS, takesWords, templateColumns, unitsFromText } from '../schemesLib';
import { studioPath } from '../shell/nav';
import { useStudio } from '../shell/studioState';
import s from '../styles/studio.module.css';
import type { ClassView, SchemeColumn, SchemeLayout, SchemeUnit, SolField, SolTemplate } from '../types';
import c from './Schemes.module.css';

const loader = createFetchLoader();

type Step = 1 | 2 | 3;

const STEP_NAMES = ['Choose a layout', 'Add details', 'Generate'];

/** The Hub's units for a UK class (subject by name, then its units), and a unit's topics on demand. */
function useHubUnits(cls: ClassView | null, enabled: boolean) {
  const [units, setUnits] = useState<CurriculumOption<number>[]>([]);
  useEffect(() => {
    setUnits([]);
    if (!enabled || !cls?.keyStage) return undefined;
    const controller = new AbortController();
    const query = { keyStage: cls.keyStage, yearGroup: cls.yearGroup || undefined };
    loader
      .listSubjects(query, controller.signal)
      .then((subjects) => {
        const subject = subjects.find((row) => row.name.toLowerCase() === cls.subject.toLowerCase());
        return subject ? loader.listUnits({ ...query, subjectId: subject.id }, controller.signal) : [];
      })
      .then((rows) => setUnits(rows))
      .catch(() => setUnits([]));
    return () => controller.abort();
  }, [cls, enabled]);
  return units;
}

function Steps({ step }: { step: Step }) {
  return (
    <ol className={c.steps} aria-label="Steps">
      {STEP_NAMES.map((name, index) => (
        <li key={name} className={cx(c.step, index + 1 < step && c.stepDone, index + 1 === step && c.stepNow)} aria-current={index + 1 === step ? 'step' : undefined}>
          <span className={c.stepNumber} aria-hidden="true">
            {index + 1}
          </span>
          {name}
        </li>
      ))}
    </ol>
  );
}

/**
 * The table's headings (#1320): the layout's own, or the teacher's, started from the layout or from
 * one of their scheme of learning templates. Each heading says what it holds and, where it makes
 * sense, about how many words a week.
 */
function Headings({
  layout,
  templates,
  source,
  columns,
  error,
  onSource,
  onChange,
}: {
  layout: SchemeLayout;
  templates: SolTemplate[];
  source: string;
  columns: SchemeColumn[];
  error?: string;
  onSource: (source: string, columns: SchemeColumn[]) => void;
  onChange: (columns: SchemeColumn[]) => void;
}) {
  const own = source !== '';
  const set = (index: number, change: Partial<SchemeColumn>) => onChange(columns.map((column, i) => (i === index ? { ...column, ...change } : column)));
  const pick = (value: string) => {
    if (value === '') onSource('', []);
    else if (value === 'own') onSource('own', layoutColumns(layout));
    else {
      const template = templates.find((item) => item.id === value);
      if (template) onSource(value, templateColumns(template));
    }
  };
  return (
    <div className={c.headings}>
      <Field label="Table headings" htmlFor="ls-scheme-headings" hint="Every school’s scheme is a little different: use your own headings, or the ones in your scheme of learning template." error={error}>
        <select id="ls-scheme-headings" className={s.select} value={source} onChange={(event) => pick(event.target.value)}>
          <option value="">LessonStudio headings for this layout</option>
          <option value="own">My own headings</option>
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              Headings from {template.name}
            </option>
          ))}
        </select>
      </Field>
      {own ? (
        <>
          <ol className={c.headingList} aria-label="Your headings">
            {columns.map((column, index) => {
              const name = column.heading.trim() || `heading ${index + 1}`;
              return (
                <li key={index} className={c.headingRow}>
                  <input className={s.input} aria-label={`Heading ${index + 1}`} maxLength={80} value={column.heading} onChange={(event) => set(index, { heading: event.target.value })} />
                  <select
                    className={s.select}
                    aria-label={`What ${name} holds`}
                    value={column.field ?? ''}
                    onChange={(event) => {
                      const field = (event.target.value || null) as SolField | null;
                      set(index, { field, words: takesWords(field) ? column.words : 0 });
                    }}
                  >
                    {COLUMN_FIELDS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {takesWords(column.field) ? (
                    <input
                      className={cx(s.input, c.words)}
                      type="number"
                      min={0}
                      max={MAX_COLUMN_WORDS}
                      placeholder="Words"
                      aria-label={`Words a week for ${name}`}
                      value={column.words || ''}
                      onChange={(event) => set(index, { words: Math.min(MAX_COLUMN_WORDS, Math.max(0, Math.round(Number(event.target.value) || 0))) })}
                    />
                  ) : (
                    <span className={c.words} aria-hidden="true" />
                  )}
                  <Button small variant="ghost" icon={<IoTrashOutline />} aria-label={`Remove ${name}`} onClick={() => onChange(columns.filter((_, i) => i !== index))} />
                </li>
              );
            })}
          </ol>
          <p className={c.muted}>Words: about how many each week should have; leave it empty for the AI to judge.</p>
          <Button small variant="outline" icon={<IoAddOutline />} disabled={columns.length >= MAX_COLUMNS} onClick={() => onChange([...columns, { heading: '', field: null, words: 0 }])}>
            Add a heading
          </Button>
        </>
      ) : null}
    </div>
  );
}

/** Plan New SOL (slide 22): a layout, then the class, units and weeks, then the AI plans it. */
export function SchemeWizardPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { profile } = useStudio();
  const asked = params.get('layout');
  const [step, setStep] = useState<Step>(isLayout(asked) ? 2 : 1);
  const [layout, setLayout] = useState<SchemeLayout>(isLayout(asked) ? asked : 'term-overview');
  const [classes, setClasses] = useState<ClassView[] | null>(null);
  const [classId, setClassId] = useState('');
  const [title, setTitle] = useState('');
  const [units, setUnits] = useState<SchemeUnit[]>([]);
  const [typed, setTyped] = useState('');
  const [ownUnits, setOwnUnits] = useState(false);
  const [unitPick, setUnitPick] = useState('');
  const [weekCount, setWeekCount] = useState(6);
  const [lessonsPerWeek, setLessonsPerWeek] = useState(2);
  const [startDate, setStartDate] = useState('');
  const [notes, setNotes] = useState('');
  const [standards, setStandards] = useState('');
  const [solTemplates, setSolTemplates] = useState<SolTemplate[]>([]);
  const [headingSource, setHeadingSource] = useState('');
  const [columns, setColumns] = useState<SchemeColumn[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'saving' | 'planning'>('');

  useEffect(() => {
    let live = true;
    listClasses('active')
      .then((rows) => {
        if (!live) return;
        setClasses(rows);
        const first = rows[0];
        if (first) setClassId(params.get('classId') && rows.some((row) => row.id === params.get('classId')) ? (params.get('classId') as string) : first.id);
      })
      .catch((err: unknown) => live && setError(errorText(err, 'We could not load your classes.')));
    return () => {
      live = false;
    };
  }, [params]);

  useEffect(() => {
    let live = true;
    listSolTemplates()
      .then((rows) => live && setSolTemplates(rows))
      .catch(() => live && setSolTemplates([]));
    return () => {
      live = false;
    };
  }, []);

  const cls = useMemo(() => classes?.find((item) => item.id === classId) ?? null, [classes, classId]);
  const hub = (cls?.curriculumName || profile?.curriculumName || '') === HUB_CURRICULUM;
  const hubUnits = useHubUnits(cls, hub && !ownUnits);
  const picking = hub && !ownUnits && hubUnits.length > 0;

  useEffect(() => {
    setUnits([]);
    setUnitPick('');
  }, [classId]);

  const addHubUnit = async () => {
    const unit = hubUnits.find((row) => String(row.id) === unitPick);
    if (!unit || units.some((row) => row.hubUnitId === unit.id)) return;
    const topics = await loader.listTopics(unit.id).catch(() => []);
    setUnits((current) => [...current, { title: unit.name, hubUnitId: unit.id, topics: topics.map((topic) => ({ title: topic.name, hubTopicId: topic.id })) }]);
    if (!title && cls) setTitle(`${cls.subject}: ${unit.name}`.slice(0, 160));
    setUnitPick('');
  };

  const toggleTopic = (unitId: number | null, topic: { title: string; hubTopicId: number | null }, all: Array<{ title: string; hubTopicId: number | null }>) => {
    setUnits((current) =>
      current.map((unit) => {
        if (unit.hubUnitId !== unitId) return unit;
        const has = unit.topics.some((row) => row.hubTopicId === topic.hubTopicId);
        return { ...unit, topics: has ? unit.topics.filter((row) => row.hubTopicId !== topic.hubTopicId) : all.filter((row) => row.hubTopicId === topic.hubTopicId || unit.topics.some((kept) => kept.hubTopicId === row.hubTopicId)) };
      }),
    );
  };

  // Every topic a Hub unit offers, kept from when it was added, so unticked ones can come back.
  const [offered, setOffered] = useState<Record<number, Array<{ title: string; hubTopicId: number | null }>>>({});
  useEffect(() => {
    setOffered((current) => {
      const next = { ...current };
      for (const unit of units) if (unit.hubUnitId && !next[unit.hubUnitId]) next[unit.hubUnitId] = unit.topics;
      return next;
    });
  }, [units]);

  const chosenUnits = picking ? units : unitsFromText(typed);

  const check = (): boolean => {
    const found: Record<string, string> = {};
    if (!classId) found.classId = 'Choose one of your classes.';
    if (!title.trim()) found.title = 'Give the scheme a title.';
    if (!chosenUnits.length) found.units = picking ? 'Add at least one unit.' : 'Type at least one unit.';
    if (weekCount < 1 || weekCount > 20) found.weekCount = 'Between 1 and 20 weeks.';
    if (lessonsPerWeek < 1 || lessonsPerWeek > 7) found.lessonsPerWeek = 'Between 1 and 7 lessons.';
    const headings = headingSource ? columnsProblem(columns) : '';
    if (headings) found.columns = headings;
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  const create = async () => {
    if (!check()) {
      setStep(2);
      return;
    }
    setError('');
    setBusy('saving');
    let id = '';
    try {
      const ownColumns = headingSource ? columns.map((column) => ({ ...column, heading: column.heading.trim() })) : [];
      const solTemplateId = solTemplates.some((item) => item.id === headingSource) ? headingSource : '';
      const made = await createScheme({ classId, title: title.trim(), layout, units: chosenUnits, weekCount, lessonsPerWeek, startDate, notes: notes.trim(), standards: standards.trim(), columns: ownColumns, solTemplateId });
      id = made.id;
      setBusy('planning');
      await generateScheme(id);
      navigate(studioPath(`schemes/${id}`));
    } catch (err) {
      if (id) {
        navigate(studioPath(`schemes/${id}`), { state: { error: errorText(err, 'The AI could not plan the weeks this time. Try Generate weeks again.') } });
        return;
      }
      setError(errorText(err, 'We could not save the scheme.'));
      setBusy('');
    }
  };

  if (!classes && !error) return <Loading label="Loading your classes" lines={4} />;

  return (
    <>
      <PageHeader
        icon={<IoLibraryOutline />}
        eyebrow="Schemes of Learning"
        title="Plan new SOL"
        actions={
          <LinkButton variant="ghost" to={studioPath('schemes')} icon={<IoArrowBack />}>
            All schemes
          </LinkButton>
        }
      />
      <Steps step={step} />
      {error ? <Notice tone="error">{error}</Notice> : null}

      {classes && !classes.length ? (
        <Notice>
          A scheme is planned for one of your classes. <Link to={studioPath('classes/new')}>Add a class</Link> first.
        </Notice>
      ) : null}

      {step === 1 ? (
        <Card title="Choose a layout">
          <fieldset className={c.choose}>
            <legend className={s.srOnly}>Layout</legend>
            {SCHEME_LAYOUTS.map((item) => (
              <label key={item.key} className={c.choice}>
                <input type="radio" name="ls-scheme-layout" checked={layout === item.key} onChange={() => setLayout(item.key)} />
                <span>
                  <strong>{item.name}</strong>
                  <small>{item.description}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <div className={c.footer}>
            <Button onClick={() => setStep(2)} trailing={<IoArrowForward />}>
              Next: add details
            </Button>
          </div>
        </Card>
      ) : null}

      {step === 2 && classes?.length ? (
        <Card title="Add details">
          <div className={s.formGrid}>
            <Field label="Class" htmlFor="ls-scheme-class" required error={errors.classId}>
              <select id="ls-scheme-class" className={s.select} value={classId} onChange={(event) => setClassId(event.target.value)}>
                {classes.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {[item.subject, item.yearGroup].filter(Boolean).join(', ')}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Title" htmlFor="ls-scheme-title" required error={errors.title}>
              <input id="ls-scheme-title" className={s.input} value={title} maxLength={160} onChange={(event) => setTitle(event.target.value)} placeholder="Number: fractions and ratio" />
            </Field>
          </div>

          {picking ? (
            <div className={c.units}>
              <Field label="Units" htmlFor="ls-scheme-unit" hint="From the Resource Hub curriculum, in teaching order." error={errors.units}>
                <span className={c.unitAdd}>
                  <select id="ls-scheme-unit" className={s.select} value={unitPick} onChange={(event) => setUnitPick(event.target.value)}>
                    <option value="">Choose a unit</option>
                    {hubUnits
                      .filter((unit) => !units.some((row) => row.hubUnitId === unit.id))
                      .map((unit) => (
                        <option key={unit.id} value={unit.id}>
                          {unit.name}
                        </option>
                      ))}
                  </select>
                  <Button variant="outline" onClick={addHubUnit} disabled={!unitPick} icon={<IoAddOutline />}>
                    Add unit
                  </Button>
                </span>
              </Field>
              {units.length ? (
                <ol className={c.unitList} aria-label="Units in the scheme">
                  {units.map((unit) => {
                    const all = unit.hubUnitId ? (offered[unit.hubUnitId] ?? unit.topics) : unit.topics;
                    return (
                      <li key={unit.hubUnitId ?? unit.title} className={c.unit}>
                        <span className={c.unitHead}>
                          <strong>{unit.title}</strong>
                          <Button small variant="ghost" icon={<IoCloseOutline />} aria-label={`Remove ${unit.title}`} onClick={() => setUnits((current) => current.filter((row) => row !== unit))} />
                        </span>
                        {all.length ? (
                          <span className={c.topics}>
                            {all.map((topic) => (
                              <label key={topic.hubTopicId ?? topic.title} className={c.topic}>
                                <input type="checkbox" checked={unit.topics.some((row) => row.hubTopicId === topic.hubTopicId)} onChange={() => toggleTopic(unit.hubUnitId, topic, all)} />
                                {topic.title}
                              </label>
                            ))}
                          </span>
                        ) : (
                          <small className={c.muted}>The AI chooses sensible topics for this unit.</small>
                        )}
                      </li>
                    );
                  })}
                </ol>
              ) : null}
            </div>
          ) : (
            <Field
              label="Units and topics"
              htmlFor="ls-scheme-units"
              required
              error={errors.units}
              hint="One unit per line, in teaching order. Add its topics after a colon, separated by semicolons: “Forces: Balanced forces; Friction”."
            >
              <textarea id="ls-scheme-units" className={s.textarea} rows={4} value={typed} onChange={(event) => setTyped(event.target.value)} />
              <MicButton label="Dictate units" onText={(text) => setTyped((current) => appendSpoken(current, text))} />
            </Field>
          )}
          {hub && hubUnits.length ? (
            <p className={c.switch}>
              <button type="button" className={c.linkButton} onClick={() => setOwnUnits((own) => !own)}>
                {ownUnits ? 'Choose units from the curriculum' : 'Type my own units'}
              </button>
            </p>
          ) : null}

          <div className={cx(s.formGrid, c.numbers)}>
            <Field label="Weeks" htmlFor="ls-scheme-weeks" required error={errors.weekCount}>
              <input id="ls-scheme-weeks" className={s.input} type="number" min={1} max={20} value={weekCount} onChange={(event) => setWeekCount(Number(event.target.value))} />
            </Field>
            <Field label="Lessons per week" htmlFor="ls-scheme-lessons" required error={errors.lessonsPerWeek}>
              <input id="ls-scheme-lessons" className={s.input} type="number" min={1} max={7} value={lessonsPerWeek} onChange={(event) => setLessonsPerWeek(Number(event.target.value))} />
            </Field>
            <Field label="First week starts" htmlFor="ls-scheme-start" hint="Optional: dates each week.">
              <input id="ls-scheme-start" className={s.input} type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
            </Field>
          </div>
          <Field label="Anything the plan should know" htmlFor="ls-scheme-notes" hint="Optional: assessment weeks, trips, priorities.">
            <textarea id="ls-scheme-notes" className={s.textarea} rows={2} maxLength={2000} value={notes} onChange={(event) => setNotes(event.target.value)} />
            <MicButton label="Dictate notes" onText={(text) => setNotes((current) => appendSpoken(current, text).slice(0, 2000))} />
          </Field>
          <Field label="Your standards" htmlFor="ls-scheme-standards" hint="Optional. Standards you or your school supply are used first; any the AI suggests are marked for you to check.">
            <textarea id="ls-scheme-standards" className={s.textarea} rows={2} maxLength={2000} value={standards} onChange={(event) => setStandards(event.target.value)} />
            <MicButton label="Dictate standards" onText={(text) => setStandards((current) => appendSpoken(current, text).slice(0, 2000))} />
          </Field>
          <Headings
            layout={layout}
            templates={solTemplates}
            source={headingSource}
            columns={columns}
            error={errors.columns}
            onSource={(source, next) => {
              setHeadingSource(source);
              setColumns(next);
            }}
            onChange={setColumns}
          />
          <div className={c.footer}>
            <Button variant="ghost" onClick={() => setStep(1)} icon={<IoArrowBack />}>
              Back
            </Button>
            <span className={c.spacer} />
            <Button onClick={() => check() && setStep(3)} trailing={<IoArrowForward />}>
              Next: generate
            </Button>
          </div>
        </Card>
      ) : null}

      {step === 3 && cls ? (
        <Card title="Generate with AI" icon={<IoSparklesOutline />}>
          <dl className={c.summary}>
            <div>
              <dt>Layout</dt>
              <dd>{SCHEME_LAYOUTS.find((item) => item.key === layout)?.name}</dd>
            </div>
            <div>
              <dt>Class</dt>
              <dd>{[cls.name, cls.subject, cls.yearGroup].filter(Boolean).join(' · ')}</dd>
            </div>
            <div>
              <dt>Title</dt>
              <dd>{title}</dd>
            </div>
            <div>
              <dt>Units</dt>
              <dd>{chosenUnits.map((unit) => unit.title).join(', ')}</dd>
            </div>
            <div>
              <dt>Headings</dt>
              <dd>{headingSource ? columns.map((column) => (column.words ? `${column.heading} (${column.words} words)` : column.heading)).join(', ') : 'LessonStudio headings'}</dd>
            </div>
            <div>
              <dt>Length</dt>
              <dd>
                {weekCount} weeks, {lessonsPerWeek} {lessonsPerWeek === 1 ? 'lesson' : 'lessons'} a week
              </dd>
            </div>
          </dl>
          <p className={c.muted}>
            The AI plans every week for {cls.name}, using its class profile (attainment, learning needs and support groups). You can then edit or regenerate any week.
          </p>
          {busy === 'planning' ? (
            <p className={c.muted} role="status">
              Planning your term. This usually takes under a minute.
            </p>
          ) : null}
          <div className={c.footer}>
            <Button variant="ghost" onClick={() => setStep(2)} disabled={Boolean(busy)} icon={<IoArrowBack />}>
              Back
            </Button>
            <span className={c.spacer} />
            <Button onClick={create} disabled={Boolean(busy)} icon={<IoSparklesOutline />}>
              {busy === 'planning' ? 'Planning the weeks…' : busy === 'saving' ? 'Saving…' : 'Generate scheme'}
            </Button>
          </div>
        </Card>
      ) : null}
    </>
  );
}
