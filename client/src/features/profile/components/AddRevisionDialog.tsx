import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  IoArrowForward,
  IoBook,
  IoCalendarOutline,
  IoCheckmark,
  IoChevronForward,
  IoClose,
  IoDocumentText,
  IoExtensionPuzzle,
  IoHome,
  IoLayers,
  IoLockClosed,
  IoPencil,
  IoRocket,
  IoSearchOutline,
  IoTimeOutline,
  IoTrophy,
} from 'react-icons/io5';
import { useSubscription } from '../../../components/SubscriptionGuard.jsx';
import { cx } from '../../../ui/cx';
import { getPublicKeyStages, getPublicPastPapers, getSkillQuestSubjects, getSkillsByUnit } from '../../../utils/api.js';
import { getGradesForKeyStage, getKeyStageId, getKeyStageLabel, sortKeyStages } from '../../../utils/keyStages.js';
import { addRevisionPlan, updateProfile } from '../../../utils/profile.js';
import type { AssignedHomework } from '../homework';
import { fmtTime } from '../utils';
import styles from './AddRevision.module.css';

type Kind = 'skillquest' | 'exam' | 'homework' | 'other';
type Step = 'choose' | 'details' | 'schedule';
type Mode = 'Learn' | 'Practice' | 'Quiz';

type Paper = {
  id: string;
  title?: string;
  subject?: string;
  subjectName?: string;
  yearSeries?: string;
  series?: string;
  examYear?: number;
  board?: string;
  paperNumber?: string;
  paperType?: string;
  tier?: string;
  examPaperUrl?: string;
  markSchemeUrl?: string;
  gradeId?: string;
  keyStageId?: string;
};

const STEPS: { id: Step; label: string }[] = [
  { id: 'choose', label: 'Choose' },
  { id: 'details', label: 'Details' },
  { id: 'schedule', label: 'Schedule' },
];

const DURATIONS = [15, 20, 30, 45, 60, 90];
const SUBJECTS = ['Maths', 'English', 'Science', 'Biology', 'Chemistry', 'Physics', 'History', 'Geography', 'Languages', 'Other'];
const OTHER_TYPES = ['Revision', 'Notes', 'Reading', 'Practice'];
const MODES: { id: Mode; label: string; Icon: typeof IoBook; tone: string }[] = [
  { id: 'Learn', label: 'Learn', Icon: IoBook, tone: styles.modeLearn },
  { id: 'Practice', label: 'Practise', Icon: IoPencil, tone: styles.modePractise },
  { id: 'Quiz', label: 'Quiz', Icon: IoTrophy, tone: styles.modeQuiz },
];

function todayKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function longDate(key: string): string {
  const d = new Date(`${key}T12:00:00`);
  return Number.isNaN(d.getTime()) ? key : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

function paperTitle(p: Paper): string {
  const subject = p.subjectName || (p.subject ? p.subject.charAt(0).toUpperCase() + p.subject.slice(1) : '');
  const heading = p.yearSeries || [p.series, p.examYear].filter(Boolean).join(' ');
  return p.title?.trim() || [subject, heading, p.paperNumber].filter(Boolean).join(' · ') || 'Past paper';
}

type Props = {
  open: boolean;
  initialDate?: string;
  initialGradeId?: string;
  /** Opened from a past paper: straight to scheduling that paper. */
  initialPastPaper?: Paper | null;
  homework?: AssignedHomework[];
  onClose: () => void;
  onSaved?: (entry: unknown) => void;
};

/**
 * Add a revision plan (#1069): what (a Skill Quest topic, exam practice, set homework or anything
 * else), the details, then when — three short steps instead of one long form.
 */
export function AddRevisionDialog({ open, initialDate, initialGradeId = '', initialPastPaper = null, homework = [], onClose, onSaved }: Props) {
  const { hasAccess, loading: accessLoading } = useSubscription() as { hasAccess: boolean; loading: boolean };
  const [step, setStep] = useState<Step>('choose');
  const [kind, setKind] = useState<Kind>('skillquest');

  // Skill Quest
  const [stages, setStages] = useState<any[]>([]);
  const [stageId, setStageId] = useState('');
  const [gradeId, setGradeId] = useState('');
  const [subjects, setSubjects] = useState<any[]>([]);
  const [subjectId, setSubjectId] = useState('');
  const [unitId, setUnitId] = useState('');
  const [topics, setTopics] = useState<any[]>([]);
  const [topicId, setTopicId] = useState('');

  // Exam / homework / other
  const [papers, setPapers] = useState<Paper[]>([]);
  const [paperQuery, setPaperQuery] = useState('');
  const [paper, setPaper] = useState<Paper | null>(null);
  const [homeworkId, setHomeworkId] = useState('');
  const [other, setOther] = useState({ name: '', subject: '', type: 'Revision', notes: '' });

  // Schedule
  const [date, setDate] = useState(initialDate || todayKey());
  const [time, setTime] = useState('16:00');
  const [duration, setDuration] = useState(30);
  const [mode, setMode] = useState<Mode>('Learn');

  useEffect(() => {
    if (!open) return;
    setDate(initialDate || todayKey());
    if (initialPastPaper) {
      setKind('exam');
      setPaper(initialPastPaper);
      setDuration(60);
      setMode('Practice');
      setStep('schedule');
    } else {
      setStep('choose');
    }
  }, [open, initialDate, initialPastPaper]);

  // Key stages and the student's own year.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    getPublicKeyStages()
      .then((rows: any[]) => {
        if (cancelled) return;
        const list = sortKeyStages(Array.isArray(rows) ? rows : []);
        setStages(list);
        let ks = '';
        for (const s of list) {
          if (getGradesForKeyStage(list, getKeyStageId(s)).some((g: any) => String(g.id || g._id) === String(initialGradeId))) {
            ks = getKeyStageId(s);
            break;
          }
        }
        if (!ks && list.length) ks = getKeyStageId(list.find((s: any) => !getKeyStageLabel(s).comingSoon) || list[0]);
        setStageId(ks);
        const grades = getGradesForKeyStage(list, ks);
        const match = grades.find((g: any) => String(g.id || g._id) === String(initialGradeId)) || grades[0];
        setGradeId(match ? String(match.id || match._id) : '');
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [open, initialGradeId]);

  useEffect(() => {
    if (!open || !gradeId) {
      setSubjects([]);
      return;
    }
    let cancelled = false;
    getSkillQuestSubjects(gradeId)
      .then((res: any) => {
        if (cancelled) return;
        const list = Array.isArray(res?.subjects) ? res.subjects : [];
        setSubjects(list);
        setSubjectId(list[0]?.id || '');
        setUnitId(list[0]?.unitObjs?.[0]?.id || '');
        setTopicId('');
      })
      .catch(() => !cancelled && setSubjects([]));
    return () => {
      cancelled = true;
    };
  }, [open, gradeId]);

  useEffect(() => {
    if (!open || !subjectId || !unitId) {
      setTopics([]);
      return;
    }
    let cancelled = false;
    getSkillsByUnit({ subjectId, unitId })
      .then((res: any) => {
        if (cancelled) return;
        const list = Array.isArray(res?.skills) ? res.skills : [];
        setTopics(list);
        setTopicId(list[0]?.id || '');
      })
      .catch(() => !cancelled && setTopics([]));
    return () => {
      cancelled = true;
    };
  }, [open, subjectId, unitId]);

  useEffect(() => {
    if (!open || kind !== 'exam' || papers.length) return;
    getPublicPastPapers()
      .then((rows: any) => setPapers(Array.isArray(rows) ? rows : Array.isArray(rows?.papers) ? rows.papers : []))
      .catch(() => setPapers([]));
  }, [open, kind, papers.length]);

  const grades = useMemo(() => getGradesForKeyStage(stages, stageId) as any[], [stages, stageId]);
  const subject = subjects.find((s) => s.id === subjectId);
  const units: any[] = subject?.unitObjs ?? [];
  const unit = units.find((u) => u.id === unitId);
  const topic = topics.find((t) => t.id === topicId);
  const hw = homework.find((h) => `${h.kind}-${h.id}` === homeworkId);
  const shownPapers = useMemo(() => {
    const n = paperQuery.trim().toLowerCase();
    return papers.filter((p) => !n || paperTitle(p).toLowerCase().includes(n) || String(p.board || '').toLowerCase().includes(n)).slice(0, 30);
  }, [papers, paperQuery]);

  const detailsReady =
    kind === 'skillquest' ? Boolean(subjectId && unitId && topicId) : kind === 'exam' ? Boolean(paper) : kind === 'homework' ? Boolean(hw) : Boolean(other.name.trim());

  function choose(next: Kind) {
    setKind(next);
    if (next === 'exam') {
      setDuration(60);
      setMode('Practice');
    }
  }

  function save() {
    const base = { date, time, duration, activity: mode as string, gradeId, keyStageId: stageId };
    let plan: Record<string, unknown>;
    if (kind === 'skillquest') {
      plan = {
        ...base,
        type: 'skillquest',
        subject: subject?.name || '',
        subjectId,
        unitId,
        unitName: unit?.name || '',
        topic: topic?.name || topic?.title || '',
        topicId,
        gradeName: grades.find((g) => String(g.id || g._id) === gradeId)?.name || '',
      };
    } else if (kind === 'exam' && paper) {
      plan = {
        ...base,
        type: 'other',
        activity: 'Exam Practice',
        subject: paper.subjectName || (paper.subject ? paper.subject.charAt(0).toUpperCase() + paper.subject.slice(1) : 'Exam'),
        topic: paperTitle(paper),
        notes: [paper.examPaperUrl ? `Exam paper: ${paper.examPaperUrl}` : '', paper.markSchemeUrl ? `Mark scheme: ${paper.markSchemeUrl}` : ''].filter(Boolean).join('\n'),
        pastPaperId: paper.id,
      };
    } else if (kind === 'homework' && hw) {
      plan = { ...base, type: 'other', activity: 'Homework', subject: hw.subject || 'Homework', topic: hw.title, notes: hw.message || '' };
    } else {
      plan = {
        ...base,
        type: 'other',
        activity: other.type === 'Revision' ? mode : other.type,
        subject: other.subject || 'Other',
        topic: other.name.trim(),
        notes: other.notes.trim(),
      };
    }
    if (kind === 'skillquest' && gradeId) updateProfile({ yearGroup: gradeId });
    const entry = addRevisionPlan(plan);
    onSaved?.(entry);
    onClose();
  }

  if (!open) return null;

  const stepIndex = STEPS.findIndex((s) => s.id === step);
  const what =
    kind === 'skillquest' ? topic?.name || 'Skill Quest' : kind === 'exam' ? (paper ? paperTitle(paper) : 'Exam practice') : kind === 'homework' ? hw?.title || 'Homework' : other.name || 'Revision';

  return (
    <div className={styles.backdrop} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={styles.panel} role="dialog" aria-modal="true" aria-labelledby="add-revision-title">
        <div className={styles.top}>
          <ol className={styles.stepper} aria-label="Steps">
            {STEPS.map((s, i) => (
              <li key={s.id} className={cx(styles.step, i === stepIndex && styles.stepOn, i < stepIndex && styles.stepDone)} aria-current={i === stepIndex ? 'step' : undefined}>
                <span className={styles.dot}>{i < stepIndex ? <IoCheckmark aria-hidden /> : i + 1}</span>
                <span className={styles.stepLabel}>{s.label}</span>
              </li>
            ))}
          </ol>
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">
            <IoClose aria-hidden />
          </button>
        </div>

        {accessLoading ? (
          <p className={styles.note}>Checking your account…</p>
        ) : !hasAccess ? (
          <div className={styles.locked}>
            <span className={styles.lockedIcon} aria-hidden>
              <IoLockClosed />
            </span>
            <h2 id="add-revision-title" className={styles.h2}>
              Revision planner is a premium feature
            </h2>
            <p className={styles.lede}>Upgrade to a paid plan to schedule revision and track your study calendar.</p>
            <Link to="/pricing" onClick={onClose} className={styles.primary}>
              View plans &amp; pricing <IoArrowForward aria-hidden />
            </Link>
          </div>
        ) : (
          <>
            {step === 'choose' && (
              <>
                <h2 id="add-revision-title" className={styles.h2}>Add a revision plan</h2>
                <p className={styles.lede}>What would you like to add?</p>
                <div className={styles.kinds} role="radiogroup" aria-label="What to add">
                  {(
                    [
                      { id: 'skillquest', label: 'Skill Quest', hint: 'Revise a specific unit or topic', Icon: IoRocket, tone: styles.toneViolet },
                      { id: 'exam', label: 'Exam Practice', hint: 'Past papers & exam questions', Icon: IoDocumentText, tone: styles.toneBlue },
                      { id: 'homework', label: 'Homework', hint: 'Tasks set by your teacher', Icon: IoHome, tone: styles.toneViolet },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      role="radio"
                      aria-checked={kind === o.id}
                      className={cx(styles.kind, kind === o.id && styles.kindOn)}
                      onClick={() => choose(o.id)}
                    >
                      {kind === o.id ? (
                        <span className={styles.kindTick} aria-hidden>
                          <IoCheckmark />
                        </span>
                      ) : null}
                      <span className={cx(styles.kindIcon, o.tone)} aria-hidden>
                        <o.Icon />
                      </span>
                      <strong>{o.label}</strong>
                      <span>{o.hint}</span>
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  role="radio"
                  aria-checked={kind === 'other'}
                  className={cx(styles.otherRow, kind === 'other' && styles.kindOn)}
                  onClick={() => choose('other')}
                >
                  <span className={cx(styles.kindIconSm, styles.toneViolet)} aria-hidden>
                    <IoPencil />
                  </span>
                  <span className={styles.otherCopy}>
                    <strong>Other Revision</strong>
                    <span>Notes, revision, reading or anything else</span>
                  </span>
                  <IoChevronForward aria-hidden />
                </button>
              </>
            )}

            {step === 'details' && kind === 'skillquest' && (
              <>
                <h2 id="add-revision-title" className={styles.h2}>Add a Skill Quest revision</h2>
                <p className={styles.lede}>Choose what you want to study.</p>
                <div className={styles.field}>
                  <span>Key Stage</span>
                  <div className={styles.chips}>
                    {stages.map((s) => {
                      const label = getKeyStageLabel(s);
                      const id = getKeyStageId(s);
                      return (
                        <button
                          key={id}
                          type="button"
                          disabled={label.comingSoon}
                          aria-pressed={stageId === id}
                          className={cx(styles.chip, stageId === id && styles.chipOn)}
                          onClick={() => {
                            setStageId(id);
                            const g = getGradesForKeyStage(stages, id)[0];
                            setGradeId(g ? String(g.id || g._id) : '');
                          }}
                        >
                          {label.short}
                        </button>
                      );
                    })}
                  </div>
                </div>
                {grades.length > 1 ? (
                  <div className={styles.field}>
                    <span>Year</span>
                    <div className={styles.chips}>
                      {grades.map((g) => {
                        const id = String(g.id || g._id);
                        return (
                          <button key={id} type="button" aria-pressed={gradeId === id} className={cx(styles.chip, gradeId === id && styles.chipOn)} onClick={() => setGradeId(id)}>
                            {g.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : null}
                <div className={styles.twoCols}>
                  <label className={styles.field}>
                    <span>Subject</span>
                    <span className={styles.selectWrap}>
                      <IoLayers aria-hidden />
                      <select
                        value={subjectId}
                        onChange={(e) => {
                          setSubjectId(e.target.value);
                          const s = subjects.find((x) => x.id === e.target.value);
                          setUnitId(s?.unitObjs?.[0]?.id || '');
                        }}
                      >
                        {subjects.length === 0 ? <option value="">No subjects</option> : null}
                        {subjects.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.name}
                          </option>
                        ))}
                      </select>
                    </span>
                  </label>
                  <label className={styles.field}>
                    <span>Unit</span>
                    <span className={styles.selectWrap}>
                      <IoBook aria-hidden />
                      <select value={unitId} onChange={(e) => setUnitId(e.target.value)}>
                        {units.length === 0 ? <option value="">No units</option> : null}
                        {units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </span>
                  </label>
                </div>
                <label className={styles.field}>
                  <span>Topic / Sub-topic</span>
                  <span className={styles.selectWrap}>
                    <IoExtensionPuzzle aria-hidden />
                    <select value={topicId} onChange={(e) => setTopicId(e.target.value)}>
                      {topics.length === 0 ? <option value="">No topics</option> : null}
                      {topics.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name || t.title}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
                {topic ? (
                  <div className={styles.summary}>
                    <IoBook aria-hidden />
                    <span>
                      <strong>
                        {unit?.name} — {topic.name || topic.title}
                      </strong>
                      <span>Learn · Practise · Quiz</span>
                    </span>
                  </div>
                ) : null}
              </>
            )}

            {step === 'details' && kind === 'exam' && (
              <>
                <h2 id="add-revision-title" className={styles.h2}>Add exam practice</h2>
                <p className={styles.lede}>Choose a past paper to practise.</p>
                <label className={styles.search}>
                  <IoSearchOutline aria-hidden />
                  <input type="search" value={paperQuery} placeholder="Search past papers…" aria-label="Search past papers" onChange={(e) => setPaperQuery(e.target.value)} />
                </label>
                <ul className={styles.options}>
                  {shownPapers.length === 0 ? <li className={styles.note}>No past papers found.</li> : null}
                  {shownPapers.map((p) => (
                    <li key={p.id}>
                      <button type="button" className={cx(styles.option, paper?.id === p.id && styles.optionOn)} aria-pressed={paper?.id === p.id} onClick={() => setPaper(p)}>
                        <span className={cx(styles.kindIconSm, styles.toneBlue)} aria-hidden>
                          <IoDocumentText />
                        </span>
                        <span>
                          <strong>{paperTitle(p)}</strong>
                          <span>{[p.board, p.tier, p.paperType].filter(Boolean).join(' · ') || 'Past paper'}</span>
                        </span>
                        {paper?.id === p.id ? <IoCheckmark aria-hidden /> : null}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}

            {step === 'details' && kind === 'homework' && (
              <>
                <h2 id="add-revision-title" className={styles.h2}>Plan your homework</h2>
                <p className={styles.lede}>Pick a task your teacher set.</p>
                {homework.length === 0 ? (
                  <p className={styles.note}>No homework set right now.</p>
                ) : (
                  <ul className={styles.options}>
                    {homework.map((h) => {
                      const id = `${h.kind}-${h.id}`;
                      return (
                        <li key={id}>
                          <button type="button" className={cx(styles.option, homeworkId === id && styles.optionOn)} aria-pressed={homeworkId === id} onClick={() => setHomeworkId(id)}>
                            <span className={cx(styles.kindIconSm, styles.toneViolet)} aria-hidden>
                              <IoHome />
                            </span>
                            <span>
                              <strong>{h.title}</strong>
                              <span>
                                {h.subject}
                                {h.dueDate ? ` · Due ${longDate(h.dueDate)}` : ''}
                              </span>
                            </span>
                            {homeworkId === id ? <IoCheckmark aria-hidden /> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </>
            )}

            {step === 'details' && kind === 'other' && (
              <>
                <h2 id="add-revision-title" className={styles.h2}>Add other revision</h2>
                <p className={styles.lede}>Tell us what you&apos;ll be working on.</p>
                <label className={styles.field}>
                  <span>
                    Revision name <b className={styles.req}>*</b>
                  </span>
                  <span className={styles.selectWrap}>
                    <IoPencil aria-hidden />
                    <input value={other.name} maxLength={80} placeholder="e.g. Macbeth essay" onChange={(e) => setOther({ ...other, name: e.target.value })} />
                  </span>
                </label>
                <div className={styles.twoCols}>
                  <label className={styles.field}>
                    <span>
                      Subject <i>(optional)</i>
                    </span>
                    <span className={styles.selectWrap}>
                      <IoBook aria-hidden />
                      <select value={other.subject} onChange={(e) => setOther({ ...other, subject: e.target.value })}>
                        <option value="">Choose a subject</option>
                        {SUBJECTS.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </span>
                  </label>
                  <label className={styles.field}>
                    <span>Type</span>
                    <span className={styles.selectWrap}>
                      <IoLayers aria-hidden />
                      <select value={other.type} onChange={(e) => setOther({ ...other, type: e.target.value })}>
                        {OTHER_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </span>
                  </label>
                </div>
                <label className={styles.field}>
                  <span>
                    Notes <i>(optional)</i>
                  </span>
                  <textarea rows={3} maxLength={500} value={other.notes} placeholder="e.g. Plan and practise a Grade 9 essay." onChange={(e) => setOther({ ...other, notes: e.target.value })} />
                </label>
              </>
            )}

            {step === 'schedule' && (
              <>
                <h2 id="add-revision-title" className={styles.h2}>When will you revise?</h2>
                <p className={styles.lede}>Set the date, time and duration.</p>
                <div className={styles.twoCols}>
                  <label className={styles.field}>
                    <span>Date</span>
                    <span className={styles.selectWrap}>
                      <IoCalendarOutline aria-hidden />
                      <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                    </span>
                  </label>
                  <label className={styles.field}>
                    <span>Duration</span>
                    <span className={styles.selectWrap}>
                      <IoTimeOutline aria-hidden />
                      <select value={duration} onChange={(e) => setDuration(Number(e.target.value))}>
                        {DURATIONS.map((m) => (
                          <option key={m} value={m}>
                            {m} minutes
                          </option>
                        ))}
                      </select>
                    </span>
                  </label>
                  <label className={styles.field}>
                    <span>Time</span>
                    <span className={styles.selectWrap}>
                      <IoTimeOutline aria-hidden />
                      <input type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                    </span>
                  </label>
                  <div className={styles.field}>
                    <span>Study mode</span>
                    <div className={styles.modes} role="radiogroup" aria-label="Study mode">
                      {MODES.map((m) => (
                        <button key={m.id} type="button" role="radio" aria-checked={mode === m.id} className={cx(styles.mode, m.tone, mode === m.id && styles.modeOn)} onClick={() => setMode(m.id)}>
                          <m.Icon aria-hidden /> {m.label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className={styles.summary}>
                  <IoCalendarOutline aria-hidden />
                  <span>
                    <strong>
                      Revision plan: {longDate(date)}, {fmtTime(time)} ({duration} min) · {mode === 'Practice' ? 'Practise' : mode}
                    </strong>
                    <span>{what}</span>
                  </span>
                </div>
              </>
            )}

            <div className={styles.footer}>
              {step === 'choose' ? (
                <button type="button" className={styles.ghost} onClick={onClose}>
                  Cancel
                </button>
              ) : (
                <button
                  type="button"
                  className={styles.ghost}
                  onClick={() => setStep(step === 'schedule' && !initialPastPaper ? 'details' : 'choose')}
                >
                  Back
                </button>
              )}
              {step === 'choose' ? (
                <button type="button" className={styles.primary} onClick={() => setStep('details')}>
                  Next <IoArrowForward aria-hidden />
                </button>
              ) : step === 'details' ? (
                <button type="button" className={styles.primary} disabled={!detailsReady} onClick={() => setStep('schedule')}>
                  Next <IoArrowForward aria-hidden />
                </button>
              ) : (
                <button type="button" className={styles.primary} disabled={!date || !time} onClick={save}>
                  Add Plan <IoCheckmark aria-hidden />
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
