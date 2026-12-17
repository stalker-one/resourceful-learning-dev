import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { IoArrowBack, IoCloudUploadOutline, IoDocumentAttachOutline, IoDownloadOutline, IoEyeOutline, IoLayersOutline, IoSparklesOutline, IoTrashOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import {
  downloadSample,
  getTemplate,
  listLessons,
  listTemplates,
  patchTemplate,
  removeExample,
  sampleTemplate,
  setDefaultTemplate,
  uploadExample,
  uploadTemplate,
} from '../api';
import { AiSuggested, Button, Card, Field, LinkButton, Loading, Notice, PageHeader } from '../kit';
import { errorText } from '../lib';
import { studioPath } from '../shell/nav';
import s from '../styles/studio.module.css';
import {
  editSlot,
  FIELD_OPTIONS,
  fieldLabel,
  KIND_LABELS,
  MODE_LABELS,
  reviewRows,
  ROLE_LABELS,
  slotEdits,
  templateFilename,
  whereOf,
} from '../templatesLib';
import type { LessonSummary, SampleFill, SlotMode, SlotRole, TemplateSlot, TemplateView } from '../types';
import t from './Templates.module.css';

type Step = 'upload' | 'review' | 'sample' | 'save';

const STEPS: Array<{ key: Step; label: string }> = [
  { key: 'upload', label: 'Upload' },
  { key: 'review', label: 'Check the parts' },
  { key: 'sample', label: 'See a sample' },
  { key: 'save', label: 'Save & reuse' },
];

const MAX_BYTES = 10 * 1024 * 1024;

function Steps({ step }: { step: Step }) {
  const at = STEPS.findIndex((item) => item.key === step);
  return (
    <ol className={t.steps} aria-label="Steps">
      {STEPS.map((item, index) => (
        <li key={item.key} className={cx(t.step, index < at && t.stepDone, index === at && t.stepNow)} aria-current={index === at ? 'step' : undefined}>
          <span className={t.stepNumber} aria-hidden="true">
            {index + 1}
          </span>
          {item.label}
        </li>
      ))}
    </ol>
  );
}

/** Slide 37: the file goes to the AI, which finds the parts a lesson fills. */
function UploadStep({ onUploaded }: { onUploaded: (template: TemplateView) => void }) {
  const inputId = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/\.(docx|pptx)$/i.test(file.name)) {
      setError('Upload a Word (.docx) or PowerPoint (.pptx) file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('The file is too large (max 10 MB).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onUploaded(await uploadTemplate(file));
    } catch (err) {
      setError(errorText(err, 'We could not read that file. Please try again.'));
      setBusy(false);
    }
  };

  return (
    <Card title="Upload your template" icon={<IoCloudUploadOutline />}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {busy ? (
        <div className={t.reading} role="status">
          <span className={s.spin} aria-hidden="true" />
          <p>
            <strong>Reading your template…</strong>
            The AI is finding the headings, labels and boxes your lessons fill. This usually takes under a minute.
          </p>
        </div>
      ) : (
        <label className={t.drop} htmlFor={inputId}>
          <IoCloudUploadOutline aria-hidden="true" />
          <strong>Choose a Word or PowerPoint file</strong>
          <span>.docx or .pptx, up to 10 MB. A blank template or a finished lesson both work.</span>
          <input id={inputId} className={s.srOnly} type="file" accept=".docx,.pptx" onChange={choose} aria-label="Template file" />
        </label>
      )}
      <ul className={t.points}>
        <li>Your logos, fonts, colours, tables and pictures stay exactly as they are.</li>
        <li>Fixed text such as routines, prayers and links is kept; only the lesson’s own parts are written.</li>
        <li>You check what the AI found before anything is filled.</li>
      </ul>
    </Card>
  );
}

/**
 * An example plan (#1262): a lesson the school already filled in with this template. The AI
 * matches how much each section says, and how, without copying its content.
 */
function ExampleCard({ template, onChange }: { template: TemplateView; onChange: (template: TemplateView) => void }) {
  const inputId = useId();
  const fileInput = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const example = template.example;

  const choose = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/\.(docx|pptx)$/i.test(file.name)) {
      setError('Upload a Word (.docx) or PowerPoint (.pptx) file.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('The file is too large (max 10 MB).');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onChange(await uploadExample(template.id, file));
    } catch (err) {
      setError(errorText(err, 'We could not read that example. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      onChange(await removeExample(template.id));
    } catch (err) {
      setError(errorText(err, 'We could not remove the example.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Example plan (optional)" icon={<IoDocumentAttachOutline />}>
      <p className={t.hint}>
        Add a lesson your school already planned in this template, filled in to the standard you expect. The AI matches how much each section says and how it is set out, then writes
        your lesson in its place. It never copies the example’s content.
      </p>
      <input ref={fileInput} id={inputId} className={s.srOnly} type="file" accept=".docx,.pptx" onChange={choose} disabled={busy} aria-label="Example plan file" />
      {error ? <Notice tone="error">{error}</Notice> : null}
      {busy ? (
        <p className={t.reading} role="status">
          <span className={s.spin} aria-hidden="true" />
          Reading the example…
        </p>
      ) : null}
      {example && !busy ? (
        <div className={t.example}>
          <p className={t.exampleName}>
            <strong>{example.filename || 'Example plan'}</strong>
            <span>
              {KIND_LABELS[example.kind]} · {example.chars.toLocaleString('en-GB')} characters read
              {example.truncated ? ' · the AI is given the first part' : ''}
            </span>
          </p>
          <pre className={t.exampleText} aria-label="The start of the example">
            {example.excerpt}
            {example.chars > example.excerpt.length ? '…' : ''}
          </pre>
          <div className={t.cardActions}>
            <Button small variant="outline" icon={<IoCloudUploadOutline />} onClick={() => fileInput.current?.click()}>
              Replace
            </Button>
            <Button small variant="ghost" icon={<IoTrashOutline />} onClick={remove}>
              Remove example
            </Button>
          </div>
        </div>
      ) : null}
      {!example && !busy ? (
        <label className={t.drop} htmlFor={inputId}>
          <IoDocumentAttachOutline aria-hidden="true" />
          <strong>Add an example plan</strong>
          <span>A filled-in .docx or .pptx, up to 10 MB.</span>
        </label>
      ) : null}
    </Card>
  );
}

function SlotRowEditor({ slot, repeats, readOnly, onChange }: { slot: TemplateSlot; repeats: number; readOnly: boolean; onChange: (change: Partial<TemplateSlot>) => void }) {
  const base = useId();
  const original = slot.original.trim();
  return (
    <li className={cx(t.slot, slot.role === 'fixed' && t.slotFixed)}>
      <div className={t.slotText}>
        <span className={t.slotWhere}>
          {whereOf(slot)}
          {repeats > 1 ? ` · on ${repeats} slides` : ''}
          {slot.context && !slot.slide ? ` · ${slot.context}` : ''}
        </span>
        <span className={original ? t.slotOriginal : t.slotEmpty}>{original ? (original.length > 180 ? `${original.slice(0, 180)}…` : original) : 'Empty box'}</span>
        {slot.needsConfirmation ? <span className={cx(s.chip, s.chipNeeds, t.check)}>Check</span> : null}
      </div>
      <div className={t.slotControls}>
        <label className={t.control} htmlFor={`${base}-role`}>
          <span>What to do</span>
          <select
            id={`${base}-role`}
            className={s.select}
            value={slot.role}
            disabled={readOnly}
            aria-label={`What to do with ${slot.label || original.slice(0, 40) || whereOf(slot)}`}
            onChange={(event) => onChange({ role: event.target.value as SlotRole, field: event.target.value === 'field' ? (slot.field ?? 'other') : slot.field })}
          >
            {(Object.keys(ROLE_LABELS) as SlotRole[]).map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </select>
        </label>
        {slot.role === 'field' ? (
          <>
            <label className={t.control} htmlFor={`${base}-field`}>
              <span>Fill with</span>
              <select
                id={`${base}-field`}
                className={s.select}
                value={slot.field ?? 'other'}
                disabled={readOnly}
                onChange={(event) => onChange({ field: event.target.value, label: fieldLabel(event.target.value) })}
              >
                {FIELD_OPTIONS.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className={t.control} htmlFor={`${base}-mode`}>
              <span>How</span>
              <select id={`${base}-mode`} className={s.select} value={slot.mode} disabled={readOnly} onChange={(event) => onChange({ mode: event.target.value as SlotMode })}>
                {(Object.keys(MODE_LABELS) as SlotMode[]).map((mode) => (
                  <option key={mode} value={mode}>
                    {MODE_LABELS[mode]}
                  </option>
                ))}
              </select>
            </label>
          </>
        ) : null}
      </div>
    </li>
  );
}

/** Slide 38: what the AI found, part by part, for the teacher to confirm or correct. */
function ReviewStep({
  template,
  slots,
  readOnly,
  busy,
  onChange,
  onNext,
}: {
  template: TemplateView;
  slots: TemplateSlot[];
  readOnly: boolean;
  busy: boolean;
  onChange: (slots: TemplateSlot[]) => void;
  onNext: () => void;
}) {
  const [showFixed, setShowFixed] = useState(false);
  const rows = useMemo(() => reviewRows(slots, showFixed), [slots, showFixed]);
  const fields = reviewRows(slots, false).filter((slot) => slot.role === 'field').length;
  const toCheck = reviewRows(slots, true).filter((slot) => slot.role !== 'fixed' && slot.needsConfirmation).length;
  const toggleId = useId();

  return (
    <Card
      title="Check what we found"
      icon={<IoSparklesOutline />}
      action={
        <label className={t.toggle} htmlFor={toggleId}>
          <input id={toggleId} type="checkbox" checked={showFixed} onChange={(event) => setShowFixed(event.target.checked)} />
          Show text that stays as it is
        </label>
      }
    >
      {template.summary ? <p className={t.summary}>{template.summary}</p> : null}
      <p className={t.counts}>
        <strong>{fields}</strong> {fields === 1 ? 'part' : 'parts'} to fill
        {toCheck ? (
          <>
            {' · '}
            <strong>{toCheck}</strong> to check
          </>
        ) : null}
        {template.slideCount ? ` · ${template.slideCount} slides` : ''}
      </p>
      {readOnly ? <Notice>Your school shares this template. You can use it and see a sample, but only its owner can change it.</Notice> : null}
      {rows.length ? (
        <ul className={t.slots} aria-label="Template parts">
          {rows.map((row) => (
            <SlotRowEditor key={row.id} slot={row} repeats={row.repeats} readOnly={readOnly} onChange={(change) => onChange(editSlot(slots, row.id, change))} />
          ))}
        </ul>
      ) : (
        <p className={t.hint}>Nothing here is filled yet. Show the text that stays as it is and choose the parts a lesson should fill.</p>
      )}
      <div className={t.footer}>
        <Button onClick={onNext} disabled={busy || fields === 0} icon={<IoEyeOutline />}>
          {busy ? 'Saving…' : 'See a sample'}
        </Button>
      </div>
    </Card>
  );
}

/** Slide 39: the template filled from one of the teacher's lessons, beside what it said before. */
function SampleStep({
  template,
  lessons,
  readOnly,
  onBack,
  onNext,
}: {
  template: TemplateView;
  lessons: LessonSummary[];
  readOnly: boolean;
  onBack: () => void;
  onNext: () => void;
}) {
  const [lessonId, setLessonId] = useState('');
  const [sample, setSample] = useState<SampleFill | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const pickId = useId();
  const byId = useMemo(() => new Map(template.slots.map((slot) => [slot.id, slot])), [template.slots]);

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      setSample(await sampleTemplate(template.id, lessonId || undefined));
    } catch (err) {
      setError(errorText(err, 'We could not fill the sample. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    if (!sample) return;
    setError('');
    try {
      await downloadSample(template.id, sample, templateFilename(`${template.name} sample`, template.kind));
    } catch (err) {
      setError(errorText(err, 'We could not download the sample.'));
    }
  };

  const shown = (sample?.values ?? []).filter((value) => value.text.trim());

  return (
    <Card title="See a sample" icon={<IoEyeOutline />}>
      <div className={t.sampleBar}>
        <Field label="Fill it with" htmlFor={pickId} className={t.samplePick}>
          <select id={pickId} className={s.select} value={lessonId} onChange={(event) => setLessonId(event.target.value)} disabled={busy}>
            <option value="">{lessons.length ? 'My latest lesson' : 'A sample lesson'}</option>
            {lessons.map((lesson) => (
              <option key={lesson.id} value={lesson.id}>
                {lesson.title} · {lesson.className}
              </option>
            ))}
          </select>
        </Field>
        <Button onClick={generate} disabled={busy} icon={<IoSparklesOutline />}>
          {busy ? 'Filling…' : sample ? 'Fill again' : 'Generate sample'}
        </Button>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {busy ? (
        <p className={t.hint} role="status">
          Writing the lesson into your template. This usually takes under a minute.
        </p>
      ) : null}
      {sample ? (
        <>
          <p className={t.hint}>
            Filled from <strong>{sample.lesson ? sample.lesson.title : 'a sample lesson'}</strong>. The file keeps your layout; only these parts change.
          </p>
          {sample.issues.length ? (
            <Notice>
              <ul className={t.issues}>
                {sample.issues.map((issue) => (
                  <li key={issue}>{issue}</li>
                ))}
              </ul>
            </Notice>
          ) : null}
          <div className={t.compare} role="table" aria-label="Original and sample">
            <div className={t.compareHead} role="row">
              <span role="columnheader">Part</span>
              <span role="columnheader">Original</span>
              <span role="columnheader">Sample</span>
            </div>
            {shown.map((value) => {
              const slot = byId.get(value.id.startsWith('copy') ? value.id.slice(value.id.indexOf(':') + 1) : value.id);
              return (
                <div key={value.id} className={t.compareRow} role="row">
                  <span role="cell" className={t.comparePart}>
                    {slot?.label || fieldLabel(slot?.field) || value.id}
                    {slot?.slide ? <small> · Slide {slot.slide}</small> : null}
                    {value.id.startsWith('copy') ? <small> · extra slide</small> : null}
                  </span>
                  <span role="cell" className={t.compareOld}>
                    {slot?.original.trim() || '—'}
                  </span>
                  <span role="cell" className={t.compareNew}>
                    {value.text}
                    {value.aiSuggested ? <AiSuggested /> : null}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      ) : null}
      <div className={t.footer}>
        {!readOnly ? (
          <Button variant="ghost" onClick={onBack} icon={<IoArrowBack />}>
            Back to the parts
          </Button>
        ) : null}
        <span className={t.footerSpacer} />
        {sample ? (
          <Button variant="outline" onClick={download} icon={<IoDownloadOutline />}>
            Download sample
          </Button>
        ) : null}
        {!readOnly ? (
          <Button onClick={onNext} disabled={!sample}>
            Continue
          </Button>
        ) : null}
      </div>
    </Card>
  );
}

function SaveStep({ template, canShare, onSaved }: { template: TemplateView; canShare: boolean; onSaved: (message: string) => void }) {
  const [name, setName] = useState(template.name);
  const [makeDefault, setMakeDefault] = useState(true);
  const [share, setShare] = useState(template.scope === 'school');
  const [schoolDefault, setSchoolDefault] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const nameId = useId();

  const save = async () => {
    if (!name.trim()) {
      setError('Give the template a name.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      await patchTemplate(template.id, { name: name.trim(), status: 'ready', ...(canShare ? { scope: share ? 'school' : 'mine' } : {}) });
      if (makeDefault) await setDefaultTemplate(template.id, 'me');
      if (canShare && share && schoolDefault) await setDefaultTemplate(template.id, 'school');
      const what = template.kind === 'pptx' ? 'your slides' : 'your lessons';
      onSaved(makeDefault ? `“${name.trim()}” is saved and ${what} now download in it.` : `“${name.trim()}” is saved.`);
    } catch (err) {
      setError(errorText(err, 'We could not save the template.'));
      setBusy(false);
    }
  };

  return (
    <Card title="Save & reuse" icon={<IoLayersOutline />}>
      {error ? <Notice tone="error">{error}</Notice> : null}
      <Field label="Template name" htmlFor={nameId} required>
        <input id={nameId} className={s.input} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
      </Field>
      <div className={t.options}>
        <label className={t.toggle}>
          <input type="checkbox" checked={makeDefault} onChange={(event) => setMakeDefault(event.target.checked)} />
          {template.kind === 'pptx' ? 'Use it whenever I download slides' : 'Use it whenever I download a lesson'}
        </label>
        {canShare ? (
          <>
            <label className={t.toggle}>
              <input type="checkbox" checked={share} onChange={(event) => setShare(event.target.checked)} />
              Share it with the teachers in my school
            </label>
            {share ? (
              <label className={t.toggle}>
                <input type="checkbox" checked={schoolDefault} onChange={(event) => setSchoolDefault(event.target.checked)} />
                Make it my school’s default
              </label>
            ) : null}
          </>
        ) : null}
      </div>
      <div className={t.footer}>
        <span className={t.footerSpacer} />
        <Button onClick={save} disabled={busy}>
          {busy ? 'Saving…' : 'Save template'}
        </Button>
      </div>
    </Card>
  );
}

/** Upload, check, sample and save a school's template (slides 37–39); `/templates/:id` reopens one. */
export function TemplateEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>(id ? 'review' : 'upload');
  const [template, setTemplate] = useState<TemplateView | null>(null);
  const [slots, setSlots] = useState<TemplateSlot[]>([]);
  const [lessons, setLessons] = useState<LessonSummary[]>([]);
  const [canShare, setCanShare] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    Promise.all([listLessons({ view: 'all' }), listTemplates()])
      .then(([rows, list]) => {
        if (!live) return;
        setLessons(rows.filter((lesson) => lesson.hasPlan && !lesson.archived));
        setCanShare(list.canManageSchool);
      })
      .catch(() => undefined);
    if (id) {
      getTemplate(id)
        .then((found) => {
          if (!live) return;
          setTemplate(found);
          setSlots(found.slots);
          if (!found.mine) setStep('sample');
        })
        .catch((err: unknown) => {
          if (live) setError(errorText(err, 'We could not open this template.'));
        });
    }
    return () => {
      live = false;
    };
  }, [id]);

  const readOnly = Boolean(template && !template.mine);

  const toSample = async () => {
    if (!template) return;
    const edits = slotEdits(template.slots, slots);
    setBusy(true);
    setError('');
    try {
      if (edits.length) {
        const saved = await patchTemplate(template.id, { slots: edits });
        setTemplate(saved);
        setSlots(saved.slots);
      }
      setStep('sample');
    } catch (err) {
      setError(errorText(err, 'We could not save your changes.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        icon={<IoLayersOutline />}
        eyebrow="Templates"
        title={template ? template.name : 'Upload my template'}
        subtitle={
          template
            ? `${KIND_LABELS[template.kind]} template${template.status === 'ready' ? '' : ' · not saved yet'}`
            : 'Use your school’s own lesson plan or slides. LessonStudio fills them from your lessons and keeps your formatting.'
        }
        actions={
          <LinkButton variant="ghost" to={studioPath('templates')} icon={<IoArrowBack />}>
            All templates
          </LinkButton>
        }
      />
      {readOnly ? null : <Steps step={step} />}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {step === 'upload' ? (
        <UploadStep
          onUploaded={(made) => {
            setTemplate(made);
            setSlots(made.slots);
            setStep('review');
          }}
        />
      ) : null}
      {step !== 'upload' && !template && !error ? <Loading label="Loading template" /> : null}
      {template && step === 'review' ? <ReviewStep template={template} slots={slots} readOnly={readOnly} busy={busy} onChange={setSlots} onNext={toSample} /> : null}
      {template && step === 'sample' ? (
        <SampleStep template={template} lessons={lessons} readOnly={readOnly} onBack={() => setStep('review')} onNext={() => setStep('save')} />
      ) : null}
      {template && step === 'save' ? (
        <SaveStep template={template} canShare={canShare} onSaved={(message) => navigate(studioPath('templates'), { state: { message } })} />
      ) : null}
      {template && !readOnly && (step === 'review' || step === 'sample') ? <ExampleCard template={template} onChange={setTemplate} /> : null}
    </>
  );
}
