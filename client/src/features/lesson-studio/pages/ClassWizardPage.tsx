import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  IoAddOutline,
  IoArrowBack,
  IoArrowForward,
  IoCheckmark,
  IoPeopleOutline,
  IoSparklesOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import { useNavigate, useParams } from 'react-router-dom';
import { createFetchLoader, type CurriculumOption } from '../../../core/curriculum';
import { cx } from '../../../ui/cx';
import { createClass, getClass, organiseClass, updateClass } from '../api';
import { MicButton } from '../components/MicButton';
import { PickOrType } from '../components/PickOrType';
import { WholeNumberInput } from '../components/WholeNumberInput';
import { AiSuggested, Button, Card, Field, Loading, Notice, PageHeader, ToggleChips } from '../kit';
import {
  ATTAINMENT_LABELS,
  ATTAINMENTS,
  NEED_OPTIONS,
  appendSpoken,
  applySuggestions,
  classProblems,
  emptyClass,
  errorText,
  parsePupilList,
  suggestionLabel,
} from '../lib';
import { studioPath } from '../shell/nav';
import { useStudio } from '../shell/studioState';
import s from '../styles/studio.module.css';
import type { ClassInput, ClassSuggestion } from '../types';
import w from './ClassWizard.module.css';

const STEPS = ['Class details', 'Learning profile', 'Individual support'] as const;

const loader = createFetchLoader();

/** Hub key stages and their years, for UK classes. */
function useHubYears(enabled: boolean) {
  const [years, setYears] = useState<Array<CurriculumOption<string> & { keyStage: string }>>([]);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    loader
      .listKeyStages(controller.signal)
      .then((stages) =>
        Promise.all(
          stages.map((stage) =>
            loader.listYears(stage.id, controller.signal).then((rows) => rows.map((row) => ({ ...row, keyStage: stage.id }))),
          ),
        ),
      )
      .then((rows) => setYears(rows.flat()))
      .catch(() => setYears([]));
    return () => controller.abort();
  }, [enabled]);
  return years;
}

function useHubSubjects(enabled: boolean, keyStage: string, yearGroup: string) {
  const [subjects, setSubjects] = useState<string[]>([]);
  useEffect(() => {
    if (!enabled || !keyStage) {
      setSubjects([]);
      return;
    }
    const controller = new AbortController();
    loader
      .listSubjects({ keyStage, yearGroup: yearGroup || undefined }, controller.signal)
      .then((rows) => setSubjects([...new Set(rows.map((row) => row.name))]))
      .catch(() => setSubjects([]));
    return () => controller.abort();
  }, [enabled, keyStage, yearGroup]);
  return subjects;
}

function Stepper({ step }: { step: number }) {
  return (
    <ol className={w.stepper} aria-label="Steps">
      {STEPS.map((label, index) => (
        <li key={label} className={cx(w.step, index === step && w.stepOn, index < step && w.stepDone)} aria-current={index === step ? 'step' : undefined}>
          <span className={w.stepNumber} aria-hidden="true">{index < step ? <IoCheckmark /> : index + 1}</span>
          <span>{label}</span>
        </li>
      ))}
    </ol>
  );
}

/** Slide 31b: the teacher's words, sorted by AI into fields they tick before anything is used. */
function DescribeClass({ form, onApply }: { form: ClassInput; onApply: (picked: ClassSuggestion[]) => void }) {
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [suggestions, setSuggestions] = useState<ClassSuggestion[] | null>(null);
  const [picked, setPicked] = useState<boolean[]>([]);

  const organise = async () => {
    setBusy(true);
    setError('');
    try {
      const result = await organiseClass({ notes, subject: form.subject, yearGroup: form.yearGroup, needOptions: NEED_OPTIONS });
      setSuggestions(result);
      setPicked(result.map(() => true));
    } catch (err) {
      setError(errorText(err, 'We could not organise your notes. Please try again.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card title="Describe your class" icon={<IoSparklesOutline aria-hidden="true" />} className={w.describe}>
      <p className={w.lead}>
        Type or say what you know about the class. AI organises what you say into the profile for you to check. It does not
        invent pupil characteristics, diagnoses or attainment levels.
      </p>
      <Field label="Your notes" htmlFor="ls-describe" hint="Refer to pupils by code or initials, never by name.">
        <textarea id="ls-describe" className={s.textarea} rows={4} maxLength={4000} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className={w.row}>
        <MicButton onText={(text) => setNotes((current) => appendSpoken(current, text))} />
        <Button variant="soft" disabled={busy || notes.trim().length < 3} onClick={organise} icon={<IoSparklesOutline aria-hidden="true" />}>
          {busy ? 'Organising…' : 'Organise my notes'}
        </Button>
      </div>
      {error ? <Notice tone="error">{error}</Notice> : null}
      {suggestions && suggestions.length === 0 ? (
        <Notice>Nothing in those notes fits the profile yet. Try saying what the class has covered, or which pupils need support.</Notice>
      ) : null}
      {suggestions && suggestions.length > 0 ? (
        <div className={w.review}>
          <table className={cx(w.table, w.reviewTable)}>
            <caption>Tick what is right, then add it to the profile</caption>
            <thead>
              <tr>
                <th scope="col">Use</th>
                <th scope="col">Field</th>
                <th scope="col">Suggestion</th>
                <th scope="col">From your notes</th>
              </tr>
            </thead>
            <tbody>
              {suggestions.map((item, index) => (
                <tr key={`${item.field}-${item.value}-${index}`}>
                  <td>
                    <input
                      type="checkbox"
                      aria-label={`Use ${suggestionLabel(item.field)}: ${item.value}`}
                      checked={picked[index] ?? false}
                      onChange={(e) => setPicked((current) => current.map((value, i) => (i === index ? e.target.checked : value)))}
                    />
                  </td>
                  <td>{suggestionLabel(item.field)}</td>
                  <td>
                    <strong>{item.field === 'attainment' ? ATTAINMENT_LABELS[item.value as keyof typeof ATTAINMENT_LABELS] ?? item.value : item.value}</strong>
                    {item.detail ? <span className={w.detail}>{item.detail}</span> : null}
                    {item.pupilCodes.length > 0 ? <span className={w.detail}>Pupils: {item.pupilCodes.join(', ')}</span> : null}
                  </td>
                  <td className={w.quote}>“{item.quote}”</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className={w.row}>
            <AiSuggested>Organised by AI from your notes, check before adding</AiSuggested>
            <Button
              onClick={() => {
                onApply(suggestions.filter((_, index) => picked[index]));
                setSuggestions(null);
                setNotes('');
              }}
              disabled={!picked.some(Boolean)}
              icon={<IoCheckmark aria-hidden="true" />}
            >
              Add ticked to profile
            </Button>
          </div>
        </div>
      ) : null}
    </Card>
  );
}

export function ClassWizardPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const { profile } = useStudio();
  const [form, setForm] = useState<ClassInput | null>(null);
  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [codeDraft, setCodeDraft] = useState('');
  const [pasted, setPasted] = useState('');
  const [pasteNote, setPasteNote] = useState('');
  const [customNeed, setCustomNeed] = useState('');

  const hub = (form?.curriculumName ?? profile?.curriculumName) === profile?.curriculumName && profile?.curriculumKind === 'hub';
  const years = useHubYears(hub);
  const subjects = useHubSubjects(hub, form?.keyStage ?? '', form?.yearGroup ?? '');

  // Load a saved class once per id: reloading on every change put the saved class back over
  // the teacher's edits, so a need or a field could never be changed (#1318).
  useEffect(() => {
    if (!id) return undefined;
    let live = true;
    getClass(id)
      .then((item) => {
        if (!live) return;
        const { id: _id, archived: _archived, createdAt: _c, updatedAt: _u, ...input } = item;
        setForm(input);
      })
      .catch((err: unknown) => live && setError(errorText(err, 'We could not load that class.')));
    return () => {
      live = false;
    };
  }, [id]);

  useEffect(() => {
    if (!id && profile && !form) setForm(emptyClass(profile));
  }, [id, profile, form]);

  const needChoices = useMemo(() => [...new Set([...NEED_OPTIONS, ...(form?.needs ?? [])])], [form?.needs]);

  if (!form) return error ? <Notice tone="error">{error}</Notice> : <Loading label="Loading class" lines={6} />;

  const update = <K extends keyof ClassInput>(key: K, value: ClassInput[K]) => setForm((current) => (current ? { ...current, [key]: value } : current));

  const stepProblem = (index: number): string => classProblems(form).find((problem) => problem.step === index)?.message ?? '';

  const next = () => {
    const problem = stepProblem(step);
    setError(problem);
    if (!problem) setStep((value) => Math.min(value + 1, STEPS.length - 1));
  };

  const addCode = (raw: string) => {
    const { codes, rejected } = parsePupilList(raw);
    const known = new Set(form.pupils.map((pupil) => pupil.code.toUpperCase()));
    const fresh = codes.filter((code) => !known.has(code.toUpperCase()));
    update('pupils', [...form.pupils, ...fresh.map((code) => ({ code, groups: [], note: '' }))]);
    return { added: fresh.length, rejected };
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const problem = classProblems(form)[0];
    if (problem) {
      setStep(problem.step);
      setError(problem.message);
      return;
    }
    setSaving(true);
    setError('');
    try {
      const saved = id ? await updateClass(id, form) : await createClass(form);
      navigate(studioPath(`classes/${saved.id}`));
    } catch (err) {
      setError(errorText(err, 'We could not save the class.'));
      setSaving(false);
    }
  };

  const yearOptions = years.length > 0 && hub;

  return (
    <form onSubmit={submit} noValidate>
      <PageHeader
        icon={<IoPeopleOutline />}
        eyebrow="Class Profiles"
        title={editing ? `Edit ${form.name || 'class'}` : 'Add a class'}
        subtitle="Set up once. Every lesson you plan for this class is personalised to it."
      />
      <Stepper step={step} />
      {error ? <div className={w.gap}><Notice tone="error">{error}</Notice></div> : null}

      {step === 0 ? (
        <Card title="Class details">
          <div className={s.formGrid}>
            <Field label="Class name" htmlFor="ls-class-name" required hint="For example 9B Maths or Year 4 Oak.">
              <input id="ls-class-name" className={s.input} maxLength={60} value={form.name} onChange={(e) => update('name', e.target.value)} />
            </Field>
            <Field label="Curriculum" htmlFor="ls-class-curriculum" hint="From your teaching profile.">
              <input id="ls-class-curriculum" className={s.input} value={form.curriculumName} readOnly />
            </Field>
            <Field label="Year group" htmlFor="ls-class-year">
              {yearOptions ? (
                <select
                  id="ls-class-year"
                  className={s.select}
                  value={form.yearGroup}
                  onChange={(e) => {
                    const year = years.find((row) => row.id === e.target.value);
                    setForm({ ...form, yearGroup: e.target.value, keyStage: (year?.keyStage ?? '') as ClassInput['keyStage'] });
                  }}
                >
                  <option value="">Choose a year group</option>
                  {years.map((year) => (
                    <option key={`${year.keyStage}-${year.id}`} value={year.id}>{year.name}</option>
                  ))}
                </select>
              ) : (
                <input id="ls-class-year" className={s.input} maxLength={40} value={form.yearGroup} onChange={(e) => update('yearGroup', e.target.value)} />
              )}
            </Field>
            <Field
              label="Subject"
              htmlFor="ls-class-subject"
              required
              hint={subjects.length ? 'Choose one, or type your own and press Enter.' : 'Type the subject, for example Art.'}
            >
              <PickOrType
                id="ls-class-subject"
                value={form.subject}
                options={subjects.map((name) => ({ value: name, label: name }))}
                onPick={(option) => update('subject', option.label)}
                onType={(text) => update('subject', text)}
                placeholder={subjects.length ? 'Choose or type a subject' : 'Type a subject'}
                maxLength={80}
              />
            </Field>
            <Field label="Number of pupils" htmlFor="ls-class-pupils">
              <WholeNumberInput id="ls-class-pupils" className={s.input} placeholder="For example 28" value={form.pupilCount || null} onValue={(value) => update('pupilCount', value ?? 0)} />
            </Field>
            <Field label="Typical lesson length (minutes)" htmlFor="ls-class-duration" hint="Prefilled from your teaching profile.">
              <WholeNumberInput id="ls-class-duration" className={s.input} placeholder="For example 60" value={form.duration || null} onValue={(value) => update('duration', value ?? 0)} />
            </Field>
          </div>
        </Card>
      ) : null}

      {step === 1 ? (
        <div className={w.columns}>
          <Card title="Learning profile">
            <p className={s.label} id="ls-attainment-label">Overall attainment</p>
            <div className={w.attainment} role="radiogroup" aria-labelledby="ls-attainment-label">
              {ATTAINMENTS.map((key) => (
                <label key={key} className={w.attainmentCard}>
                  <input type="radio" name="ls-attainment" checked={form.attainment === key} onChange={() => update('attainment', key)} />
                  <strong>{ATTAINMENT_LABELS[key]}</strong>
                </label>
              ))}
            </div>
            <div className={w.gapTop}>
              <p className={s.label} aria-hidden="true">Needs within the class</p>
              <ToggleChips label="Learning needs in this class" options={needChoices} value={form.needs} onChange={(next) => update('needs', next)} />
              <div className={w.row}>
                <input
                  className={s.input}
                  aria-label="Add another learning need"
                  placeholder="Add another need"
                  maxLength={40}
                  value={customNeed}
                  onChange={(e) => setCustomNeed(e.target.value)}
                />
                <Button
                  variant="outline"
                  small
                  disabled={!customNeed.trim()}
                  onClick={() => {
                    update('needs', [...new Set([...form.needs, customNeed.trim()])]);
                    setCustomNeed('');
                  }}
                >
                  Add
                </Button>
              </div>
            </div>
            <div className={w.gapTop}>
              <Field label="What has the class already learned?" htmlFor="ls-prior" hint="Topics covered, skills secure, where they got to.">
                <textarea id="ls-prior" className={s.textarea} rows={4} maxLength={1000} value={form.priorLearning} onChange={(e) => update('priorLearning', e.target.value)} />
              </Field>
              <MicButton onText={(text) => update('priorLearning', appendSpoken(form.priorLearning, text))} />
            </div>
          </Card>
          <DescribeClass form={form} onApply={(picked) => setForm(applySuggestions(form, picked))} />
        </div>
      ) : null}

      {step === 2 ? (
        <div className={w.columns}>
          <Card title="Support groups">
            <p className={w.lead}>Groups you already support in a particular way, and how.</p>
            <ul className={w.groups}>
              {form.supportGroups.map((group, index) => (
                <li key={index} className={w.groupRow}>
                  <input
                    className={s.input}
                    aria-label={`Group ${index + 1} name`}
                    placeholder="Group name, for example EAL"
                    maxLength={40}
                    value={group.name}
                    onChange={(e) => update('supportGroups', form.supportGroups.map((g, i) => (i === index ? { ...g, name: e.target.value } : g)))}
                  />
                  <input
                    className={s.input}
                    aria-label={`Group ${index + 1} support`}
                    placeholder="How you support them"
                    maxLength={300}
                    value={group.strategy}
                    onChange={(e) => update('supportGroups', form.supportGroups.map((g, i) => (i === index ? { ...g, strategy: e.target.value } : g)))}
                  />
                  <Button
                    variant="ghost"
                    small
                    aria-label={`Remove group ${group.name || index + 1}`}
                    onClick={() => update('supportGroups', form.supportGroups.filter((_, i) => i !== index))}
                    icon={<IoTrashOutline aria-hidden="true" />}
                  />
                </li>
              ))}
            </ul>
            <Button
              variant="outline"
              small
              disabled={form.supportGroups.length >= 12}
              onClick={() => update('supportGroups', [...form.supportGroups, { name: '', strategy: '' }])}
              icon={<IoAddOutline aria-hidden="true" />}
            >
              Add a group
            </Button>
          </Card>

          <Card title="Pupils">
            <p className={w.lead}>Add pupils by code or initials only. Names are never stored.</p>
            <div className={w.row}>
              <input
                className={s.input}
                aria-label="Pupil code"
                placeholder="For example A7 or JS"
                maxLength={12}
                value={codeDraft}
                onChange={(e) => setCodeDraft(e.target.value)}
              />
              <Button
                variant="outline"
                small
                disabled={!codeDraft.trim()}
                onClick={() => {
                  const { rejected } = addCode(codeDraft);
                  setPasteNote(rejected.length ? `${rejected.join(', ')} is not a code. Use letters and digits without spaces.` : '');
                  setCodeDraft('');
                }}
              >
                Add pupil
              </Button>
            </div>
            <details className={w.paste}>
              <summary>Paste or import a pupil list</summary>
              <Field label="One code per line, or separated by commas" htmlFor="ls-paste">
                <textarea id="ls-paste" className={s.textarea} rows={3} value={pasted} onChange={(e) => setPasted(e.target.value)} />
              </Field>
              <Button
                variant="soft"
                small
                disabled={!pasted.trim()}
                onClick={() => {
                  const { added, rejected } = addCode(pasted);
                  setPasteNote(
                    `${added} pupil${added === 1 ? '' : 's'} added.${rejected.length ? ` Skipped ${rejected.length} that looked like names or were too long.` : ''}`,
                  );
                  setPasted('');
                }}
              >
                Add these pupils
              </Button>
            </details>
            {pasteNote ? <p className={w.lead} role="status">{pasteNote}</p> : null}
            {form.pupils.length > 0 ? (
              <table className={w.table}>
                <thead>
                  <tr>
                    <th scope="col">Code</th>
                    <th scope="col">Groups</th>
                    <th scope="col">Note</th>
                    <th scope="col"><span className={s.srOnly}>Remove</span></th>
                  </tr>
                </thead>
                <tbody>
                  {form.pupils.map((pupil, index) => (
                    <tr key={pupil.code}>
                      <td><strong>{pupil.code}</strong></td>
                      <td>
                        {form.supportGroups.filter((group) => group.name.trim()).map((group) => (
                          <label key={group.name} className={w.groupTick}>
                            <input
                              type="checkbox"
                              checked={pupil.groups.includes(group.name)}
                              onChange={(e) =>
                                update(
                                  'pupils',
                                  form.pupils.map((p, i) =>
                                    i === index
                                      ? { ...p, groups: e.target.checked ? [...p.groups, group.name] : p.groups.filter((name) => name !== group.name) }
                                      : p,
                                  ),
                                )
                              }
                            />
                            {group.name}
                          </label>
                        ))}
                      </td>
                      <td>
                        <input
                          className={s.input}
                          aria-label={`Note for ${pupil.code}`}
                          maxLength={200}
                          value={pupil.note}
                          onChange={(e) => update('pupils', form.pupils.map((p, i) => (i === index ? { ...p, note: e.target.value } : p)))}
                        />
                      </td>
                      <td>
                        <Button
                          variant="ghost"
                          small
                          aria-label={`Remove ${pupil.code}`}
                          onClick={() => update('pupils', form.pupils.filter((_, i) => i !== index))}
                          icon={<IoTrashOutline aria-hidden="true" />}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </Card>
        </div>
      ) : null}

      <div className={w.footer}>
        {step > 0 ? (
          <Button variant="outline" onClick={() => setStep(step - 1)} icon={<IoArrowBack aria-hidden="true" />}>
            Back
          </Button>
        ) : (
          <Button variant="ghost" onClick={() => navigate(id ? studioPath(`classes/${id}`) : studioPath('classes'))}>
            Cancel
          </Button>
        )}
        <span className={w.spacer} />
        {step < STEPS.length - 1 ? (
          <>
            {editing || step > 0 ? (
              <Button variant="outline" type="submit" disabled={saving}>
                {saving ? 'Saving…' : 'Save class'}
              </Button>
            ) : null}
            <Button onClick={next} trailing={<IoArrowForward aria-hidden="true" />}>
              Next: {STEPS[step + 1]}
            </Button>
          </>
        ) : (
          <Button type="submit" disabled={saving} icon={<IoCheckmark aria-hidden="true" />}>
            {saving ? 'Saving…' : 'Save class'}
          </Button>
        )}
      </div>
    </form>
  );
}

export default ClassWizardPage;
