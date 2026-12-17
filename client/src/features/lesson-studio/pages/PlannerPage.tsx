import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  IoAddOutline,
  IoArrowBack,
  IoArrowForward,
  IoBookOutline,
  IoCheckmark,
  IoCheckmarkCircle,
  IoCloudDoneOutline,
  IoEyeOutline,
  IoSaveOutline,
  IoPeopleOutline,
  IoSparklesOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { createFetchLoader, type CurriculumOption } from '../../../core/curriculum';
import { cx } from '../../../ui/cx';
import { createLesson, generateLesson, getClass, getLesson, listClasses, shapeLesson, suggestGoals } from '../api';
import { FormatPicker } from '../components/FormatPicker';
import { LessonPageActions } from '../components/LessonPageActions';
import { LessonTemplateView } from '../components/LessonTemplateView';
import { MicButton } from '../components/MicButton';
import { PickOrType } from '../components/PickOrType';
import { PlanReview } from '../components/PlanReview';
import { TeachView } from '../components/TeachView';
import { TimedText } from '../components/TimedText';
import { useAutosave } from '../hooks/useAutosave';
import { useLessonProgress } from '../hooks/useLessonProgress';
import { AiSuggested, Button, Card, Empty, Field, LinkButton, Loading, Notice, PageHeader, StatusChip, ToggleChips } from '../kit';
import { ATTAINMENT_LABELS, HUB_CURRICULUM, appendSpoken, errorText } from '../lib';
import {
  ASSESSMENT_OPTIONS,
  BREAKDOWN_OPTIONS,
  DIFFERENTIATION_OPTIONS,
  MAX_PART_WORDS,
  PHASE_LABELS,
  PLANNER_STEPS,
  RESOURCE_OPTIONS,
  addSection,
  breakdownOf,
  goalProblem,
  shapeProblem,
  timingNote,
} from '../plannerLib';
import { studioPath } from '../shell/nav';
import { useStudio } from '../shell/studioState';
import s from '../styles/studio.module.css';
import { SubjectTile } from '../subjects';
import { dayLabel } from '../timetableGrid';
import type { ClassView, LessonPatch, LessonPlan, LessonView, PlanSection, StandardRef } from '../types';
import w from './ClassWizard.module.css';
import p from './Planner.module.css';

const loader = createFetchLoader();

/** Hub units and topics for a UK class: subject by name, then its units, then a unit's topics. */
function useHubTopics(cls: ClassView | null, enabled: boolean, unitId: number | null) {
  const [units, setUnits] = useState<CurriculumOption<number>[]>([]);
  const [topics, setTopics] = useState<CurriculumOption<number>[]>([]);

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

  useEffect(() => {
    setTopics([]);
    if (!unitId) return undefined;
    const controller = new AbortController();
    loader
      .listTopics(unitId, controller.signal)
      .then((rows) => setTopics(rows))
      .catch(() => setTopics([]));
    return () => controller.abort();
  }, [unitId]);

  return { units, topics };
}

function Stepper({ step, reached, onStep }: { step: number; reached: number; onStep: (step: number) => void }) {
  return (
    <ol className={w.stepper} aria-label="Steps">
      {PLANNER_STEPS.map((label, index) => (
        <li key={label} className={cx(w.step, index === step && w.stepOn, index < step && w.stepDone)} aria-current={index === step ? 'step' : undefined}>
          {index <= reached && index !== step ? (
            <button type="button" className={p.stepLink} onClick={() => onStep(index)}>
              <span className={w.stepNumber} aria-hidden="true">{index < step ? <IoCheckmark /> : index + 1}</span>
              {label}
            </button>
          ) : (
            <>
              <span className={w.stepNumber} aria-hidden="true">{index < step ? <IoCheckmark /> : index + 1}</span>
              {label}
            </>
          )}
        </li>
      ))}
    </ol>
  );
}

/**
 * How much the AI writes for a main part, and in what timed chunks (#1269): the tester asked
 * for the main 40 minutes in detail, broken into 5- or 10-minute chunks, like their Repton plan.
 */
function SectionDetail({ section, index, onChange }: { section: PlanSection; index: number; onChange: (patch: Partial<PlanSection>) => void }) {
  return (
    <fieldset className={p.detail}>
      <legend className={p.detailLegend}>Detail for this part</legend>
      <div className={p.detailFields}>
        <Field label="Length (words)" htmlFor={`ls-sec-words-${index}`} hint={`Leave blank for the full detail this part needs, or set a target up to ${MAX_PART_WORDS.toLocaleString('en-GB')}.`}>
          <input
            id={`ls-sec-words-${index}`}
            className={s.input}
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_PART_WORDS}
            step={100}
            placeholder="Full detail"
            value={section.words || ''}
            onChange={(e) => onChange({ words: Math.max(0, Math.min(MAX_PART_WORDS, Number(e.target.value) || 0)) })}
          />
        </Field>
        <Field label="Timed breakdown" htmlFor={`ls-sec-break-${index}`} hint="One line per chunk: what you do and what pupils do.">
          <select id={`ls-sec-break-${index}`} className={s.select} value={breakdownOf(section)} onChange={(e) => onChange({ breakdown: e.target.value as PlanSection['breakdown'] })}>
            {BREAKDOWN_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
        </Field>
      </div>
    </fieldset>
  );
}

function SaveState({ state, error }: { state: string; error: string }) {
  if (state === 'error') return <span className={cx(p.saveState, p.saveError)} role="status">{error}</span>;
  if (state === 'saving') return <span className={p.saveState} role="status">Saving…</span>;
  if (state === 'saved') return <span className={p.saveState} role="status"><IoCloudDoneOutline aria-hidden="true" /> All changes saved</span>;
  return null;
}

/** `/lesson-studio/plan?classId=&slotId=&date=`: pick a class (or arrive with one) and start a draft. */
export function PlannerStartPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const [classes, setClasses] = useState<ClassView[] | null>(null);
  const [error, setError] = useState('');
  const [starting, setStarting] = useState(false);

  const start = useCallback(
    async (classId: string) => {
      setStarting(true);
      setError('');
      try {
        const lesson = await createLesson({ classId, slotId: params.get('slotId') ?? '', date: params.get('date') ?? '' });
        navigate(studioPath(`lessons/${lesson.id}/plan`), { replace: true });
      } catch (err) {
        setError(errorText(err, 'We could not start the lesson.'));
        setStarting(false);
      }
    },
    [navigate, params],
  );

  const preset = params.get('classId');
  useEffect(() => {
    if (preset) void start(preset);
    else listClasses().then(setClasses).catch((err: unknown) => setError(errorText(err, 'We could not load your classes.')));
  }, [preset, start]);

  if (preset || starting) return error ? <Notice tone="error">{error}</Notice> : <Loading label="Starting your lesson" lines={4} />;

  return (
    <>
      <PageHeader icon={<IoSparklesOutline />} eyebrow="Lesson Planner" title="Plan a lesson" subtitle="Choose the class. Everything you set up for it is used to personalise the lesson." />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {!classes ? (
        <Loading label="Loading your classes" />
      ) : classes.length === 0 ? (
        <Card>
          <Empty
            icon={<IoPeopleOutline aria-hidden="true" />}
            title="Add a class first"
            action={<LinkButton to={studioPath('classes/new')} variant="primary" icon={<IoAddOutline aria-hidden="true" />}>Add a class</LinkButton>}
          >
            Lessons are planned for a class, so its subject, year group and learning needs shape every plan.
          </Empty>
        </Card>
      ) : (
        <Card title="Which class is this lesson for?">
          <ul className={p.classPick}>
            {classes.map((item) => (
              <li key={item.id}>
                <button type="button" className={p.classButton} onClick={() => void start(item.id)}>
                  <SubjectTile subject={item.subject} />
                  <span>
                    <strong>{item.name}</strong>
                    <span>{[item.subject, item.yearGroup].filter(Boolean).join(' · ')}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

/** `/lesson-studio/lessons/:id/plan`: the three steps, saved as the teacher goes. */
export function PlannerPage() {
  const { id = '' } = useParams();
  const { profile } = useStudio();
  const [lesson, setLesson] = useState<LessonView | null>(null);
  const [cls, setCls] = useState<ClassView | null>(null);
  const [classes, setClasses] = useState<ClassView[]>([]);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'goals' | 'shape' | 'generate'>('');
  const [goals, setGoals] = useState<string[]>([]);
  const [standards, setStandards] = useState<StandardRef[]>([]);
  const [unitId, setUnitId] = useState<number | null>(null);
  const [search] = useSearchParams();
  const [teaching, setTeaching] = useState(() => search.get('teach') === '1');
  const [viewing, setViewing] = useState(false);
  const [draftNote, setDraftNote] = useState('');

  const autosave = useAutosave(id, useCallback((saved: LessonView) => setLesson((current) => (current ? { ...saved, ...pickLocal(current) } : saved)), []));

  useEffect(() => {
    getLesson(id)
      .then((loaded) => {
        setLesson(loaded);
        setUnitId(loaded.hubUnitId ?? null);
        setStep(Math.min(2, Math.max(0, loaded.step - 1)));
      })
      .catch((err: unknown) => setError(errorText(err, 'We could not load that lesson.')));
    listClasses().then(setClasses).catch(() => setClasses([]));
  }, [id]);

  const classId = lesson?.classId ?? '';
  useEffect(() => {
    if (!classId) return;
    getClass(classId).then(setCls).catch(() => setCls(null));
  }, [classId]);

  useLessonProgress(lesson, setLesson);

  // A new step starts at its top, not wherever the last one was scrolled to.
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }, [step]);

  const hub = useMemo(() => {
    const name = cls?.curriculumName || profile?.curriculumName || '';
    return name === HUB_CURRICULUM;
  }, [cls, profile]);
  const { units, topics } = useHubTopics(cls, hub, unitId);

  if (!lesson) return error ? <Notice tone="error">{error}</Notice> : <Loading label="Loading lesson" lines={6} />;

  /** Local change now, saved a moment later. */
  const update = (patch: LessonPatch) => {
    setLesson((current) => (current ? ({ ...current, ...patch } as LessonView) : current));
    autosave.queue(patch);
  };

  const run = async (what: 'goals' | 'shape' | 'generate', job: () => Promise<void>, fallback: string) => {
    setBusy(what);
    setError('');
    try {
      await autosave.flush();
      await job();
    } catch (err) {
      setError(errorText(err, fallback));
    } finally {
      setBusy('');
    }
  };

  const go = (next: number) => {
    const problem = next > 0 ? goalProblem(lesson) : '';
    if (next > step && problem) {
      setError(problem);
      return;
    }
    setError('');
    setStep(next);
    if (next + 1 > lesson.step) update({ step: next + 1 });
  };

  const askGoals = () =>
    run(
      'goals',
      async () => {
        const reply = await suggestGoals(lesson.id, lesson.goal);
        setGoals(reply.goals);
        setStandards(reply.standards);
      },
      'We could not get suggestions just now. You can still write your own goal.',
    );

  const shape = () => {
    const problem = shapeProblem(lesson.sections, lesson.duration);
    if (problem) {
      setError(problem);
      return;
    }
    void run('shape', async () => setLesson(await shapeLesson(lesson.id)), 'We could not shape the lesson just now. Your work is saved; try again.');
  };

  const create = () =>
    run(
      'generate',
      async () => {
        setLesson(await generateLesson(lesson.id));
        setStep(2);
      },
      'We could not start creating the lesson. Your work is saved; try again.',
    );

  const setSection = (index: number, patch: Partial<PlanSection>) => update({ sections: lesson.sections.map((item, at) => (at === index ? { ...item, ...patch } : item)) });

  const when = lesson.date ? `For ${dayLabel(lesson.date, true)}` : '';
  const timing = timingNote(lesson.sections, lesson.duration);

  return (
    <>
      <PageHeader
        icon={<IoSparklesOutline />}
        eyebrow="Lesson Planner"
        title={lesson.plan?.overview.title || lesson.topic || 'Plan a lesson'}
        subtitle={[lesson.className, when].filter(Boolean).join(' · ') || 'Three quick steps, saved as you go.'}
        actions={<SaveState state={autosave.state} error={autosave.error} />}
      />
      <div ref={top} className={p.anchor} />
      <Stepper step={step} reached={Math.max(lesson.step - 1, lesson.plan ? 2 : 0)} onStep={go} />
      {error ? <div className={w.gap}><Notice tone="error">{error}</Notice></div> : null}

      {step === 0 ? (
        <div className={p.columns}>
          <div className={p.stack}>
            <Card title="Topic and learning goal">
              <div className={s.formGrid}>
                <Field
                  label="Unit"
                  htmlFor="ls-plan-unit"
                  hint={units.length ? 'From the curriculum, or type your own and press Enter.' : 'Optional. Type the unit or project this lesson is part of.'}
                >
                  <PickOrType
                    id="ls-plan-unit"
                    value={lesson.unit}
                    options={units.map((unit) => ({ value: String(unit.id), label: unit.name }))}
                    placeholder={units.length ? 'Choose or type a unit' : 'Type a unit'}
                    onPick={(option) => {
                      const id = Number(option.value);
                      if (id === unitId) return;
                      setUnitId(id);
                      // A curriculum topic belongs to its unit; a topic the teacher typed stays.
                      update({ unit: option.label, hubUnitId: id, ...(lesson.hubTopicId ? { topic: '', hubTopicId: null } : {}) });
                    }}
                    onType={(text) => {
                      setUnitId(null);
                      update({ unit: text, hubUnitId: null, ...(lesson.hubTopicId ? { topic: '', hubTopicId: null } : {}) });
                    }}
                  />
                </Field>
                <Field
                  label="Topic"
                  htmlFor="ls-plan-topic"
                  required
                  hint={topics.length ? 'From the unit, or type your own and press Enter.' : 'Type the topic, then press Enter.'}
                >
                  <PickOrType
                    id="ls-plan-topic"
                    value={lesson.topic}
                    options={topics.map((topic) => ({ value: String(topic.id), label: topic.name }))}
                    placeholder={topics.length ? 'Choose or type a topic' : 'Type a topic'}
                    onPick={(option) => update({ topic: option.label, hubTopicId: Number(option.value) })}
                    onType={(text) => update({ topic: text, hubTopicId: null })}
                  />
                </Field>
                <Field label="Lesson length (minutes)" htmlFor="ls-plan-duration" hint="From the class; change it for this lesson.">
                  <input id="ls-plan-duration" className={s.input} type="number" min={20} max={180} step={5} value={lesson.duration} onChange={(e) => update({ duration: Number(e.target.value) })} />
                </Field>
              </div>

              <div className={cx(s.field, w.gapTop)}>
                <label className={s.label} htmlFor="ls-plan-goal">Learning goal <span aria-hidden="true">*</span></label>
                <textarea id="ls-plan-goal" className={s.textarea} rows={3} maxLength={400} value={lesson.goal} onChange={(e) => update({ goal: e.target.value })} placeholder="What will pupils understand or be able to do by the end?" />
                <div className={p.goalRow}>
                  <MicButton onText={(text) => update({ goal: appendSpoken(lesson.goal, text) })} />
                  <Button variant="soft" small disabled={busy === 'goals' || !lesson.topic.trim()} onClick={askGoals} icon={<IoSparklesOutline aria-hidden="true" />}>
                    {busy === 'goals' ? 'Thinking…' : lesson.goal.trim() ? 'Improve my goal' : 'Get a suggestion'}
                  </Button>
                  {!lesson.topic.trim() ? <span className={s.hint}>Add the topic first.</span> : null}
                </div>
              </div>
              {goals.length ? (
                <ul className={p.suggestions} aria-label="Suggested learning goals">
                  {goals.map((goal) => (
                    <li key={goal} className={p.suggestion}>
                      <span>{goal}</span>
                      <Button variant={lesson.goal === goal ? 'primary' : 'outline'} small onClick={() => update({ goal })} icon={lesson.goal === goal ? <IoCheckmarkCircle aria-hidden="true" /> : undefined}>
                        {lesson.goal === goal ? 'Chosen' : 'Use this'}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </Card>

            <Card title="Curriculum standards">
              <Field label="Your standards (optional)" htmlFor="ls-plan-standards" hint="Paste the standards your school or framework uses. They always come before anything the AI suggests.">
                <textarea id="ls-plan-standards" className={s.textarea} rows={3} maxLength={2000} value={lesson.standards} onChange={(e) => update({ standards: e.target.value })} />
              </Field>
              {standards.length ? (
                <div className={w.gapTop}>
                  <AiSuggested />
                  {standards.map((standard) => {
                    const line = [standard.code, standard.text].filter(Boolean).join(' ');
                    const added = lesson.standards.includes(line);
                    return (
                      <div key={line} className={p.standard}>
                        <span>{standard.code ? <span className={p.standardCode}>{standard.code}</span> : null}{standard.text}</span>
                        <Button variant="ghost" small disabled={added} onClick={() => update({ standards: [lesson.standards, line].filter(Boolean).join('\n') })}>
                          {added ? 'Added' : 'I’ve checked it — add'}
                        </Button>
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </Card>

            <Card title="What you’ll get">
              <FormatPicker
                legend="Choose the file you want at the end"
                value={lesson.outputFormat ?? 'docx'}
                onChange={(outputFormat) => update({ outputFormat })}
              />
              <p className={cx(s.hint, w.gapTop)}>
                You can change it any time, and download the lesson in another format from <em>Download</em> too. Not sure? Read the{' '}
                <Link to={studioPath('guide')}>LessonStudio guide</Link>.
              </p>
            </Card>
          </div>

          <Card title="Class">
            <div className={p.classSummary}>
              <SubjectTile subject={cls?.subject ?? lesson.subject} />
              <div>
                <strong>{cls?.name ?? lesson.className}</strong>
                <p>{[cls?.subject ?? lesson.subject, cls?.yearGroup, cls?.curriculumName].filter(Boolean).join(' · ')}</p>
              </div>
            </div>
            {cls ? (
              <ul className={p.facts} aria-label="From the class profile">
                {cls.attainment ? <li className={p.fact}>{ATTAINMENT_LABELS[cls.attainment]}</li> : null}
                {cls.needs.map((need) => <li key={need} className={p.fact}>{need}</li>)}
                {cls.pupilCount ? <li className={p.fact}>{cls.pupilCount} pupils</li> : null}
              </ul>
            ) : null}
            {classes.length > 1 && !lesson.slotId ? (
              <div className={w.gapTop}>
                <Field label="Change class" htmlFor="ls-plan-class">
                  <select id="ls-plan-class" className={s.select} value={lesson.classId} onChange={(e) => update({ classId: e.target.value })}>
                    {classes.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </Field>
              </div>
            ) : null}
          </Card>
        </div>
      ) : null}

      {step === 1 ? (
        <div className={p.columns}>
          <div className={p.stack}>
            <Card title="Lesson structure">
              <ol className={p.sections}>
                {lesson.sections.map((section, index) => (
                  <li key={index} className={cx(p.section, section.phase === 'starter' && p.sectionStarter, section.phase === 'plenary' && p.sectionPlenary)}>
                    <div className={p.sectionHead}>
                      <span className={p.phase}>{PHASE_LABELS[section.phase]}</span>
                      <span>
                        <label className={s.srOnly} htmlFor={`ls-sec-title-${index}`}>Part title</label>
                        <input id={`ls-sec-title-${index}`} className={s.input} maxLength={80} value={section.title} onChange={(e) => setSection(index, { title: e.target.value })} />
                      </span>
                      <span className={p.minutes}>
                        <label className={s.srOnly} htmlFor={`ls-sec-min-${index}`}>{section.title} minutes</label>
                        <input id={`ls-sec-min-${index}`} className={s.input} type="number" min={0} max={180} value={section.minutes} onChange={(e) => setSection(index, { minutes: Number(e.target.value) })} />
                        min
                      </span>
                      <Button variant="ghost" small disabled={lesson.sections.length <= 1} aria-label={`Remove ${section.title || PHASE_LABELS[section.phase]}`} onClick={() => update({ sections: lesson.sections.filter((_, at) => at !== index) })} icon={<IoTrashOutline aria-hidden="true" />} />
                    </div>
                    <label className={s.srOnly} htmlFor={`ls-sec-notes-${index}`}>Your ideas for {section.title}</label>
                    <textarea id={`ls-sec-notes-${index}`} className={s.textarea} rows={2} maxLength={1500} value={section.teacherNotes} onChange={(e) => setSection(index, { teacherNotes: e.target.value })} placeholder="Your activity ideas, or leave it for the AI to suggest." />
                    <MicButton onText={(text) => setSection(index, { teacherNotes: appendSpoken(section.teacherNotes, text) })} />
                    {section.phase === 'main' ? <SectionDetail section={section} index={index} onChange={(patch) => setSection(index, patch)} /> : null}
                  </li>
                ))}
              </ol>
              <div className={p.goalRow}>
                <Button variant="outline" small icon={<IoAddOutline aria-hidden="true" />} onClick={() => update({ sections: addSection(lesson.sections) })}>Add an activity</Button>
              </div>
              <p className={cx(p.timing, timing && p.timingOff)} role="status">{timing || `Fills the ${lesson.duration}-minute lesson.`}</p>
            </Card>
            <Card title="Resources, support and checks">
              <div className={p.chipGroups}>
                <div>
                  <p className={s.label}>Resources you have</p>
                  <ToggleChips label="Resources" options={[...new Set([...RESOURCE_OPTIONS, ...lesson.resources])]} value={lesson.resources} onChange={(next) => update({ resources: next })} />
                </div>
                <div>
                  <p className={s.label}>Differentiation</p>
                  <ToggleChips label="Differentiation" options={[...new Set([...DIFFERENTIATION_OPTIONS, ...lesson.differentiation])]} value={lesson.differentiation} onChange={(next) => update({ differentiation: next })} />
                </div>
                <div>
                  <p className={s.label}>Assessment</p>
                  <ToggleChips label="Assessment" options={[...new Set([...ASSESSMENT_OPTIONS, ...lesson.assessment])]} value={lesson.assessment} onChange={(next) => update({ assessment: next })} />
                  <p className={s.hint}>Checking understanding is built into every part, even without a formal assessment.</p>
                </div>
                <Field label="Anything else? (optional)" htmlFor="ls-plan-instructions" hint="For example: a practical lesson, or revisit last week's misconception.">
                  <textarea id="ls-plan-instructions" className={s.textarea} rows={2} maxLength={2000} value={lesson.instructions} onChange={(e) => update({ instructions: e.target.value })} />
                </Field>
                <MicButton onText={(text) => update({ instructions: appendSpoken(lesson.instructions, text) })} label="Dictate instructions" />
              </div>
            </Card>
          </div>

          <Card title="Your lesson, shaped" icon={<IoSparklesOutline aria-hidden="true" />}>
            {!lesson.shape ? (
              <>
                <p className={s.hint}>The AI builds on what you wrote, fills empty parts, sets realistic timings and adds a check for understanding to each part.</p>
                <div className={p.goalRow}>
                  <Button variant="primary" disabled={busy === 'shape'} onClick={shape} icon={<IoSparklesOutline aria-hidden="true" />}>
                    {busy === 'shape' ? 'Shaping…' : 'Shape my lesson'}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <ol className={p.shaped}>
                  {lesson.shape.sections.map((part, index) => (
                    <li key={`${part.phase}-${index}`} className={p.shapedPart}>
                      <span className={p.shapedTime}>{part.minutes} min</span>
                      <div>
                        <p className={p.shapedTitle}>{part.title}</p>
                        <TimedText className={p.shapedText} text={part.activity} />
                        {part.checkForUnderstanding ? <p className={p.check}>Check: {part.checkForUnderstanding}</p> : null}
                      </div>
                    </li>
                  ))}
                </ol>
                {lesson.shape.improvements.length ? (
                  <>
                    <p className={p.subhead}>Suggestions to strengthen it</p>
                    <ul className={p.tips}>{lesson.shape.improvements.map((tip) => <li key={tip}>{tip}</li>)}</ul>
                  </>
                ) : null}
                {lesson.shape.keyVocabulary.length ? (
                  <>
                    <p className={p.subhead}>Key vocabulary</p>
                    <p className={p.shapedText}>{lesson.shape.keyVocabulary.join(', ')}</p>
                  </>
                ) : null}
                <div className={p.goalRow}>
                  <Button variant="ghost" small disabled={busy === 'shape'} onClick={shape}>{busy === 'shape' ? 'Shaping…' : 'Shape again'}</Button>
                </div>
              </>
            )}
          </Card>
        </div>
      ) : null}

      {step === 2 ? (
        lesson.generation.state === 'running' ? (
          <Card>
            <div className={p.progress} role="status" aria-live="polite">
              <IoSparklesOutline aria-hidden="true" />
              <strong>{lesson.generation.message || 'Creating your lesson'}</strong>
              <progress className={p.bar} max={100} value={lesson.generation.percent} aria-label="Progress" />
              <p>Writing the lesson, then checking accuracy, timings and fit for {lesson.className || 'your class'}. This usually takes under a minute.</p>
            </div>
          </Card>
        ) : teaching && lesson.plan ? (
          <TeachView
            lesson={lesson}
            onClose={() => setTeaching(false)}
            onTaught={() => {
              update({ status: 'taught' });
              setTeaching(false);
            }}
          />
        ) : lesson.plan ? (
          <>
            <div className={cx(p.reviewHead, w.gap)}>
              <div>
                <StatusChip status={lesson.status} />
                <p className={p.reviewMeta}>{[lesson.className, `${lesson.duration} min`, when].filter(Boolean).join(' · ')}</p>
              </div>
              <div className={p.reviewActions}>
                <Button variant="outline" icon={<IoEyeOutline aria-hidden="true" />} onClick={() => setViewing(true)}>Template view</Button>
                <Button
                  variant="outline"
                  icon={<IoSaveOutline aria-hidden="true" />}
                  onClick={async () => {
                    setDraftNote('');
                    if (await autosave.flush()) setDraftNote('Draft saved. Find it any time in My Lessons.');
                  }}
                >
                  {lesson.status === 'draft' ? 'Save draft' : 'Save'}
                </Button>
                <LessonPageActions
                  lesson={lesson}
                  classes={classes}
                  flush={autosave.flush}
                  onUpdate={update}
                  onReflected={(row) => setLesson((current) => (current ? { ...current, status: row.status, evaluated: row.evaluated, evaluation: row.evaluation } : current))}
                  onMessage={setDraftNote}
                  onError={setError}
                />
                {lesson.status === 'draft' ? (
                  <Button variant="primary" icon={<IoCheckmarkCircle aria-hidden="true" />} onClick={() => update({ status: 'ready' })}>Mark ready to teach</Button>
                ) : null}
              </div>
            </div>
            {draftNote ? <Notice>{draftNote}</Notice> : null}
            <PlanReview lesson={lesson} onLesson={setLesson} onPlan={(plan: LessonPlan) => update({ plan })} />
            <LessonTemplateView lesson={viewing ? { id: lesson.id, title: lesson.title || 'Untitled lesson', date: lesson.date } : null} onClose={() => setViewing(false)} />
          </>
        ) : (
          <Card>
            <Empty
              icon={<IoBookOutline aria-hidden="true" />}
              title={lesson.generation.state === 'failed' ? 'The lesson was not created' : 'Ready to create your lesson'}
              action={
                lesson.shape ? (
                  <Button variant="primary" disabled={busy === 'generate'} onClick={create} icon={<IoSparklesOutline aria-hidden="true" />}>
                    {busy === 'generate' ? 'Starting…' : lesson.generation.state === 'failed' ? 'Try again' : 'Create my lesson'}
                  </Button>
                ) : (
                  <Button variant="outline" onClick={() => go(1)}>Shape the lesson first</Button>
                )
              }
            >
              {lesson.generation.error || 'Your class, goal and lesson shape are saved. The AI writes the full lesson and checks it before you see it.'}
            </Empty>
          </Card>
        )
      ) : null}

      <div className={p.footer}>
        {step > 0 && !teaching ? (
          <Button variant="outline" icon={<IoArrowBack aria-hidden="true" />} onClick={() => go(step - 1)}>Back</Button>
        ) : null}
        <span className={p.spacer} />
        {step === 0 ? (
          <Button variant="primary" trailing={<IoArrowForward aria-hidden="true" />} onClick={() => go(1)}>Next: Shape the Lesson</Button>
        ) : null}
        {step === 1 ? (
          lesson.shape ? (
            <Button variant="primary" disabled={busy === 'generate'} trailing={<IoArrowForward aria-hidden="true" />} onClick={create}>
              {busy === 'generate' ? 'Starting…' : lesson.plan ? 'Create the lesson again' : 'Next: Create my lesson'}
            </Button>
          ) : null
        ) : null}
        {step === 1 && lesson.plan ? (
          <Button variant="outline" onClick={() => go(2)}>Review my lesson</Button>
        ) : null}
      </div>
    </>
  );
}

/** Fields the teacher may still be typing in: the server's copy must not overwrite them mid-word. */
function pickLocal(current: LessonView): Partial<LessonView> {
  const { topic, goal, standards, sections, resources, differentiation, assessment, instructions, duration, hubTopicId } = current;
  return { topic, goal, standards, sections, resources, differentiation, assessment, instructions, duration, hubTopicId };
}
