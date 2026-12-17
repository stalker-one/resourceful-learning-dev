import { useState, type ReactNode } from 'react';
import { IoCheckmark, IoCreateOutline, IoMicOutline, IoRefreshOutline, IoShieldCheckmarkOutline } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { regenerateSection } from '../api';
import { AiSuggested, Button, Card, Notice, Tabs } from '../kit';
import { errorText } from '../lib';
import { PHASE_LABELS, PLAN_TABS, fromLines, startTimes, toLines } from '../plannerLib';
import s from '../styles/studio.module.css';
import type { LessonPlan, LessonView, PlanTab } from '../types';
import { speechSupported } from '../hooks/useSpeech';
import { MicButton } from './MicButton';
import { LessonChunks } from './LessonChunks';
import { TimedText } from './TimedText';
import p from '../pages/Planner.module.css';

/** "Name — purpose" per line ↔ a list of pairs. */
const pairsToLines = <A extends string, B extends string>(items: Array<Record<A | B, string>>, a: A, b: B) =>
  items.map((item) => (item[b] ? `${item[a]} — ${item[b]}` : item[a])).join('\n');

function linesToPairs<A extends string, B extends string>(text: string, a: A, b: B): Array<Record<A | B, string>> {
  return fromLines(text).map((line) => {
    const match = line.match(/^(.*?)\s+[—–-]\s+(.*)$/) ?? line.match(/^(.*?):\s+(.*)$/);
    return { [a]: (match ? match[1] : line).trim(), [b]: (match ? match[2] : '').trim() } as Record<A | B, string>;
  });
}

function Area({ id, label, value, onChange, rows = 3, hint }: { id: string; label: string; value: string; onChange: (value: string) => void; rows?: number; hint?: string }) {
  return (
    <div className={s.field}>
      <label className={s.label} htmlFor={id}>{label}</label>
      {/* A timed main part has a line per chunk (#1269): the box opens tall enough to show them. */}
      <textarea id={id} className={s.textarea} rows={Math.max(rows, Math.min(14, value.split('\n').length + 1))} value={value} onChange={(e) => onChange(e.target.value)} />
      {hint ? <span className={s.hint}>{hint}</span> : null}
    </div>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className={p.block}>
      <h3>{title}</h3>
      {children}
    </div>
  );
}

function Bullets({ items, empty = 'None yet.' }: { items: string[]; empty?: string }) {
  if (!items.length) return <p>{empty}</p>;
  return (
    <ul className={p.list}>
      {items.map((item, index) => <li key={`${index}-${item}`}>{item}</li>)}
    </ul>
  );
}

/** The read view of one tab. */
function TabView({ tab, plan, lesson }: { tab: PlanTab; plan: LessonPlan; lesson: LessonView }) {
  const starts = startTimes(plan);
  if (tab === 'overview') {
    return (
      <>
        <Block title="Summary"><p>{plan.overview.summary || 'No summary yet.'}</p></Block>
        <div className={p.twoCols}>
          <Block title="Learning objectives"><Bullets items={plan.overview.learningObjectives} /></Block>
          <Block title="Success criteria"><Bullets items={plan.overview.successCriteria} /></Block>
        </div>
        <div className={p.twoCols}>
          <Block title="Key vocabulary"><p>{plan.overview.keyVocabulary.join(', ') || 'None yet.'}</p></Block>
          <Block title="Builds on"><p>{plan.overview.priorKnowledge || 'Not recorded.'}</p></Block>
        </div>
        <Block title="Lesson sequence">
          <ol className={p.steps}>
            {plan.sequence.map((step, index) => (
              <li key={`${step.phase}-${index}`} className={p.stepItem}>
                <div className={p.stepTime}>
                  {starts[index]}–{starts[index] + step.minutes} min
                  <span>{PHASE_LABELS[step.phase]}</span>
                </div>
                <div>
                  <p className={p.shapedTitle}>{step.title}</p>
                  <TimedText className={p.shapedText} label="Teacher" text={step.teacherDoes} />
                  <TimedText className={p.shapedText} label="Pupils" text={step.pupilsDo} />
                  {step.checkForUnderstanding ? <p className={p.check}>Check: {step.checkForUnderstanding}</p> : null}
                  <LessonChunks chunks={step.chunks} />
                </div>
              </li>
            ))}
          </ol>
        </Block>
        {plan.recommendations?.length ? (
          <Block title="Recommendations to check">
            <p className={p.hint}>The AI suggests these; they are not in your class profile or notes, so check them before you teach.</p>
            <Bullets items={plan.recommendations} />
          </Block>
        ) : null}
        {lesson.standards ? <Block title="Your curriculum standards"><p>{lesson.standards}</p></Block> : null}
        {plan.standards.length ? (
          <Block title="Curriculum links">
            <AiSuggested />
            <ul className={p.list}>
              {plan.standards.map((standard) => (
                <li key={`${standard.code}-${standard.text}`}>
                  {standard.code ? <span className={p.standardCode}>{standard.code}</span> : null}
                  {standard.text}
                </li>
              ))}
            </ul>
          </Block>
        ) : null}
      </>
    );
  }
  if (tab === 'script') {
    return (
      <ol className={p.steps}>
        {plan.teacherScript.map((step, index) => (
          <li key={`${step.phase}-${index}`} className={p.stepItem}>
            <div className={p.stepTime}>{step.minutes} min<span>{PHASE_LABELS[step.phase]}</span></div>
            <p className={p.shapedText}>{step.script}</p>
          </li>
        ))}
      </ol>
    );
  }
  if (tab === 'activities') {
    return (
      <>
        {plan.pupilActivities.map((activity, index) => (
          <Card key={`${activity.title}-${index}`} title={activity.title || `Activity ${index + 1}`}>
            <div className={p.stack}>
              <p className={p.shapedText}>{activity.instructions}</p>
              {activity.support ? <Block title="Support"><p>{activity.support}</p></Block> : null}
              {activity.challenge ? <Block title="Challenge"><p>{activity.challenge}</p></Block> : null}
            </div>
          </Card>
        ))}
      </>
    );
  }
  if (tab === 'resources') {
    return (
      <>
        <Block title="Resources">
          <ul className={p.list}>
            {plan.resources.map((item) => <li key={item.name}><strong>{item.name}</strong>{item.purpose ? ` — ${item.purpose}` : ''}</li>)}
          </ul>
        </Block>
        <div className={p.twoCols}>
          <Block title="Support"><Bullets items={plan.differentiation.support} /></Block>
          <Block title="Challenge"><Bullets items={plan.differentiation.challenge} /></Block>
        </div>
        {plan.differentiation.adaptations.length ? (
          <Block title="For the class’s learning needs">
            <ul className={p.list}>
              {plan.differentiation.adaptations.map((item) => <li key={item.need}><strong>{item.need}:</strong> {item.adaptation}</li>)}
            </ul>
          </Block>
        ) : null}
      </>
    );
  }
  return (
    <>
      <Block title="Questions and answers">
        <div>
          {plan.assessment.questions.map((item, index) => (
            <div key={`${item.question}-${index}`} className={p.question}>
              <p><strong>{index + 1}.</strong> {item.question}<span className={p.kind}>{item.kind}</span></p>
              <p className={p.answer}>Answer: {item.answer}</p>
            </div>
          ))}
        </div>
      </Block>
      <Block title="Misconceptions to watch for">
        <ul className={p.list}>
          {plan.assessment.misconceptions.map((item) => <li key={item.misconception}><strong>{item.misconception}</strong> — {item.correction}</li>)}
        </ul>
      </Block>
      <Block title="Exit ticket"><p>{plan.assessment.exitTicket || 'None yet.'}</p></Block>
    </>
  );
}

/** The edit form of one tab: it edits a copy, and Save hands the whole plan back. */
function TabEdit({ tab, plan, onSave, onCancel }: { tab: PlanTab; plan: LessonPlan; onSave: (plan: LessonPlan) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<LessonPlan>(plan);
  const set = (next: Partial<LessonPlan>) => setDraft((current) => ({ ...current, ...next }));
  const overview = draft.overview;

  let body: ReactNode = null;
  if (tab === 'overview') {
    body = (
      <>
        <div className={s.field}>
          <label className={s.label} htmlFor="ls-edit-title">Lesson title</label>
          <input id="ls-edit-title" className={s.input} maxLength={120} value={overview.title} onChange={(e) => set({ overview: { ...overview, title: e.target.value } })} />
        </div>
        <Area id="ls-edit-summary" label="Summary" value={overview.summary} onChange={(v) => set({ overview: { ...overview, summary: v } })} />
        <Area id="ls-edit-objectives" label="Learning objectives" hint="One per line." value={toLines(overview.learningObjectives)} onChange={(v) => set({ overview: { ...overview, learningObjectives: fromLines(v) } })} />
        <Area id="ls-edit-success" label="Success criteria" hint="One per line." value={toLines(overview.successCriteria)} onChange={(v) => set({ overview: { ...overview, successCriteria: fromLines(v) } })} />
        <Area id="ls-edit-vocab" label="Key vocabulary" hint="One per line." value={toLines(overview.keyVocabulary)} onChange={(v) => set({ overview: { ...overview, keyVocabulary: fromLines(v) } })} />
        {draft.sequence.map((step, index) => {
          const update = (patch: Partial<typeof step>) => set({ sequence: draft.sequence.map((item, at) => (at === index ? { ...item, ...patch } : item)) });
          return (
            <div key={`${step.phase}-${index}`} className={p.editItem}>
              <p className={p.phase}>{PHASE_LABELS[step.phase]}</p>
              <div className={p.sectionHead}>
                <label className={s.srOnly} htmlFor={`ls-seq-title-${index}`}>Title</label>
                <input id={`ls-seq-title-${index}`} className={s.input} value={step.title} onChange={(e) => update({ title: e.target.value })} />
                <span className={p.minutes}>
                  <label className={s.srOnly} htmlFor={`ls-seq-min-${index}`}>Minutes</label>
                  <input id={`ls-seq-min-${index}`} className={s.input} type="number" min={1} max={180} value={step.minutes} onChange={(e) => update({ minutes: Number(e.target.value) })} />
                  min
                </span>
              </div>
              <Area id={`ls-seq-teacher-${index}`} label="Teacher" value={step.teacherDoes} onChange={(v) => update({ teacherDoes: v })} rows={2} />
              <Area id={`ls-seq-pupils-${index}`} label="Pupils" value={step.pupilsDo} onChange={(v) => update({ pupilsDo: v })} rows={2} />
              <Area id={`ls-seq-check-${index}`} label="Check for understanding" value={step.checkForUnderstanding} onChange={(v) => update({ checkForUnderstanding: v })} rows={1} />
            </div>
          );
        })}
      </>
    );
  } else if (tab === 'script') {
    body = draft.teacherScript.map((step, index) => (
      <Area
        key={`${step.phase}-${index}`}
        id={`ls-script-${index}`}
        label={`${PHASE_LABELS[step.phase]} (${step.minutes} min)`}
        rows={5}
        value={step.script}
        onChange={(v) => set({ teacherScript: draft.teacherScript.map((item, at) => (at === index ? { ...item, script: v } : item)) })}
      />
    ));
  } else if (tab === 'activities') {
    body = draft.pupilActivities.map((activity, index) => {
      const update = (patch: Partial<typeof activity>) => set({ pupilActivities: draft.pupilActivities.map((item, at) => (at === index ? { ...item, ...patch } : item)) });
      return (
        <div key={index} className={p.editItem}>
          <div className={s.field}>
            <label className={s.label} htmlFor={`ls-act-title-${index}`}>Activity title</label>
            <input id={`ls-act-title-${index}`} className={s.input} value={activity.title} onChange={(e) => update({ title: e.target.value })} />
          </div>
          <Area id={`ls-act-instructions-${index}`} label="Instructions" value={activity.instructions} onChange={(v) => update({ instructions: v })} rows={4} />
          <Area id={`ls-act-support-${index}`} label="Support" value={activity.support} onChange={(v) => update({ support: v })} rows={2} />
          <Area id={`ls-act-challenge-${index}`} label="Challenge" value={activity.challenge} onChange={(v) => update({ challenge: v })} rows={2} />
        </div>
      );
    });
  } else if (tab === 'resources') {
    const diff = draft.differentiation;
    body = (
      <>
        <Area id="ls-edit-resources" label="Resources" hint="One per line, as “Name — what it is for”." rows={4} value={pairsToLines(draft.resources, 'name', 'purpose')} onChange={(v) => set({ resources: linesToPairs(v, 'name', 'purpose') })} />
        <Area id="ls-edit-support" label="Support" hint="One per line." value={toLines(diff.support)} onChange={(v) => set({ differentiation: { ...diff, support: fromLines(v) } })} />
        <Area id="ls-edit-challenge" label="Challenge" hint="One per line." value={toLines(diff.challenge)} onChange={(v) => set({ differentiation: { ...diff, challenge: fromLines(v) } })} />
        <Area id="ls-edit-adaptations" label="For learning needs" hint="One per line, as “Need: what you will do”." value={pairsToLines(diff.adaptations, 'need', 'adaptation')} onChange={(v) => set({ differentiation: { ...diff, adaptations: linesToPairs(v, 'need', 'adaptation') } })} />
      </>
    );
  } else {
    const assessment = draft.assessment;
    body = (
      <>
        {assessment.questions.map((item, index) => {
          const update = (patch: Partial<typeof item>) => set({ assessment: { ...assessment, questions: assessment.questions.map((q, at) => (at === index ? { ...q, ...patch } : q)) } });
          return (
            <div key={index} className={p.editItem}>
              <Area id={`ls-q-${index}`} label={`Question ${index + 1}`} value={item.question} onChange={(v) => update({ question: v })} rows={2} />
              <Area id={`ls-a-${index}`} label="Answer" value={item.answer} onChange={(v) => update({ answer: v })} rows={2} />
            </div>
          );
        })}
        <Area id="ls-edit-misconceptions" label="Misconceptions" hint="One per line, as “Misconception — how to correct it”." rows={4} value={pairsToLines(assessment.misconceptions, 'misconception', 'correction')} onChange={(v) => set({ assessment: { ...assessment, misconceptions: linesToPairs(v, 'misconception', 'correction') } })} />
        <Area id="ls-edit-exit" label="Exit ticket" value={assessment.exitTicket} onChange={(v) => set({ assessment: { ...assessment, exitTicket: v } })} rows={2} />
      </>
    );
  }

  return (
    <div className={p.editGrid}>
      {body}
      <div className={p.panelTools}>
        <Button variant="ghost" onClick={onCancel}>Cancel</Button>
        <Button variant="primary" icon={<IoCheckmark aria-hidden="true" />} onClick={() => onSave(draft)}>Save changes</Button>
      </div>
    </div>
  );
}

/** Step 3, Review & Teach (slide 21): the lesson in tabs, each one editable or rewritten alone. */
export function PlanReview({ lesson, onLesson, onPlan }: { lesson: LessonView; onLesson: (lesson: LessonView) => void; onPlan: (plan: LessonPlan) => void }) {
  const [tab, setTab] = useState<PlanTab>('overview');
  const [editing, setEditing] = useState(false);
  const [asking, setAsking] = useState(false);
  const [dictating, setDictating] = useState(false);
  const [instructions, setInstructions] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const plan = lesson.plan;
  if (!plan) return null;

  const choose = (next: PlanTab) => {
    setTab(next);
    setEditing(false);
    setAsking(false);
    setDictating(false);
    setError('');
  };

  const regenerate = async () => {
    setBusy(true);
    setError('');
    try {
      onLesson(await regenerateSection(lesson.id, tab, instructions));
      setAsking(false);
      setDictating(false);
      setInstructions('');
    } catch (err) {
      setError(errorText(err, 'We could not rewrite that section. Your lesson is unchanged.'));
    } finally {
      setBusy(false);
    }
  };

  const label = PLAN_TABS.find((item) => item.key === tab)?.label ?? '';

  return (
    <div className={p.stack}>
      {lesson.qa.length ? (
        <Card title="Checked before you saw it" icon={<IoShieldCheckmarkOutline aria-hidden="true" />}>
          <details className={p.qaDetails}>
            <summary>
              A second AI pass checked accuracy, timings and fit for your class, and made {lesson.qa.length === 1 ? '1 correction' : `${lesson.qa.length} corrections`}.
            </summary>
            <ul className={p.qa}>
              {lesson.qa.map((issue, index) => (
                <li key={index} className={cx(p.qaItem, issue.severity === 'major' && p.qaMajor)}>
                  <strong>{issue.section}:</strong> {issue.problem} <em>Corrected:</em> {issue.correction}
                </li>
              ))}
            </ul>
          </details>
        </Card>
      ) : null}
      <Card>
        <Tabs label="Lesson sections" tabs={PLAN_TABS} value={tab} onChange={choose} />
        <div className={p.panel} role="tabpanel" aria-label={label}>
          {!editing ? (
            <div className={p.panelTools}>
              <Button variant="outline" small icon={<IoCreateOutline aria-hidden="true" />} onClick={() => { setEditing(true); setAsking(false); }}>
                Edit
              </Button>
              <Button variant="soft" small icon={<IoRefreshOutline aria-hidden="true" />} onClick={() => { setAsking((value) => !value); setDictating(false); }} aria-expanded={asking}>
                Regenerate
              </Button>
              {speechSupported() ? (
                <Button
                  variant="soft"
                  small
                  icon={<IoMicOutline aria-hidden="true" />}
                  onClick={() => {
                    setAsking(true);
                    setDictating(true);
                  }}
                >
                  Dictate improvement
                </Button>
              ) : null}
            </div>
          ) : null}
          {asking && !editing ? (
            <div className={p.regenerate}>
              <label className={s.label} htmlFor="ls-regenerate">What should change in {label}? (optional)</label>
              <textarea id="ls-regenerate" className={s.textarea} rows={2} maxLength={1000} value={instructions} onChange={(e) => setInstructions(e.target.value)} placeholder="For example: harder questions, or more support for EAL pupils." />
              <div className={p.panelTools}>
                <MicButton key={dictating ? 'dictating' : 'typing'} autoStart={dictating} onText={(text) => setInstructions((current) => `${current} ${text}`.trim())} />
                <Button variant="primary" small disabled={busy} onClick={regenerate}>
                  {busy ? 'Rewriting…' : `Rewrite ${label}`}
                </Button>
              </div>
              <p className={s.hint}>Only this section changes. The rest of your lesson stays as it is.</p>
            </div>
          ) : null}
          {error ? <Notice tone="error">{error}</Notice> : null}
          {editing ? (
            <TabEdit
              tab={tab}
              plan={plan}
              onCancel={() => setEditing(false)}
              onSave={(next) => {
                onPlan(next);
                setEditing(false);
              }}
            />
          ) : (
            <TabView tab={tab} plan={plan} lesson={lesson} />
          )}
        </div>
      </Card>
    </div>
  );
}
