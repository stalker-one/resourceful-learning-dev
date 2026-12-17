import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSession } from '../../core/session';
import {
  applyCascade,
  applyWeakArea,
  createFetchLoader,
  EXAM_BOARDS,
  mergeLearnerDefaults,
  showsExamBoard,
} from '../../core/curriculum';
import type {
  CurriculumLabels,
  CurriculumLoader,
  CurriculumOption,
  CurriculumTopicOption,
  CurriculumValue,
  LearnerDefaults,
  WeakArea,
} from '../../core/curriculum';
import { ChoiceGroup } from './ChoiceGroup';
import { BackToUnits, CardGrid, SubjectGrid, TopicCard, UnitCard } from '../CurriculumCards';
import styles from './CurriculumPicker.module.css';
import { rememberRecent, readRecent, type RecentSelection } from './recent';

export type CurriculumPickerProps = {
  value: CurriculumValue;
  labels?: CurriculumLabels;
  onChange: (value: CurriculumValue, labels: CurriculumLabels) => void;
  loader?: CurriculumLoader;
  learnerDefaults?: LearnerDefaults;
  weakAreas?: WeakArea[];
  disabled?: boolean;
  /**
   * Subjects this viewer's plan does not cover (#562). Decided by the page — the design system
   * does not read subscriptions — and forwarded to the subject grid.
   */
  subjectLock?: { locked?: (subject: CurriculumOption<number>) => boolean; lockedHint?: string };
  /**
   * What the page needs from this picker and has not got — "Choose a topic to carry on" (#981).
   *
   * Shown against the first level that is still unanswered rather than at the top, because the
   * picker is five decisions tall and a message at the top of it is no closer to the control than
   * a card at the bottom of the page was. The page owns the wording; the picker owns where it
   * lands.
   */
  error?: ReactNode;
  /**
   * The two shortcuts above the pickers: the weak-areas switch and the free-text search (#1008).
   *
   * On by default, because the tools that have a learner's history behind them want both. A page
   * may turn them off: on a form whose whole job is "pick a topic", the switch spends its life
   * disabled saying "No weak areas yet", and the search box duplicates the pickers an inch below
   * it. Two dead controls at the top of a form are worse than no controls.
   */
  shortcuts?: boolean;
};

const defaultLoader = createFetchLoader();

function matches(name: string, query: string): boolean {
  return name.toLowerCase().includes(query.trim().toLowerCase());
}

export function CurriculumPicker({
  value,
  labels = {},
  onChange,
  loader = defaultLoader,
  learnerDefaults,
  weakAreas = [],
  shortcuts = true,
  disabled,
  subjectLock,
  error,
}: CurriculumPickerProps) {
  const [keyStages, setKeyStages] = useState<CurriculumOption<string>[]>([]);
  const [years, setYears] = useState<CurriculumOption<string>[]>([]);
  const [subjects, setSubjects] = useState<CurriculumOption<number>[]>([]);
  const [units, setUnits] = useState<CurriculumOption<number>[]>([]);
  const [topics, setTopics] = useState<CurriculumTopicOption[]>([]);
  const [loading, setLoading] = useState('key stages');
  const [loaded, setLoaded] = useState({ years: false, subjects: false, units: false, topics: false });
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const { user } = useSession();
  const learnerId = user?.id ?? null;
  const [recent, setRecent] = useState<RecentSelection[]>(() => readRecent(learnerId));
  const defaultsApplied = useRef(false);

  useEffect(() => {
    setRecent(readRecent(learnerId));
  }, [learnerId]);

  const emit = (next: CurriculumValue, extraLabels: CurriculumLabels = {}) => {
    const mergedLabels = { ...labels, ...extraLabels };
    if (next.topicId != null) {
      setRecent(rememberRecent(next, mergedLabels, learnerId));
    }
    onChange(next, mergedLabels);
  };

  useEffect(() => {
    if (defaultsApplied.current) return;
    defaultsApplied.current = true;
    const merged = mergeLearnerDefaults(value, learnerDefaults);
    if (
      merged.keyStage !== value.keyStage
      || merged.yearGroup !== value.yearGroup
      || merged.subjectId !== value.subjectId
    ) {
      onChange(merged, {
        ...labels,
        keyStage: merged.keyStage,
        yearGroup: merged.yearGroup,
      });
    }
  }, [labels, learnerDefaults, onChange, value]);

  useEffect(() => {
    const ac = new AbortController();
    setLoading('key stages');
    setLoadError('');
    loader.listKeyStages(ac.signal)
      .then((items) => { setKeyStages(items); setLoading(''); })
      .catch((err: unknown) => {
        if (ac.signal.aborted) return;
        setLoadError(err instanceof Error ? err.message : 'Could not load curriculum.');
        setLoading('');
      });
    return () => ac.abort();
  }, [loader]);

  useEffect(() => {
    const ac = new AbortController();
    setYears([]);
    setLoaded((current) => ({ ...current, years: false, subjects: false, units: false, topics: false }));
    if (!value.keyStage) return undefined;
    setLoading('years');
    loader.listYears(value.keyStage, ac.signal)
      .then((items) => { if (!ac.signal.aborted) { setYears(items); setLoaded((current) => ({ ...current, years: true })); setLoading(''); } })
      .catch(() => { if (!ac.signal.aborted) { setLoaded((current) => ({ ...current, years: true })); setLoading(''); } });
    return () => ac.abort();
  }, [loader, value.keyStage]);

  useEffect(() => {
    const ac = new AbortController();
    setSubjects([]);
    setLoaded((current) => ({ ...current, subjects: false, units: false, topics: false }));
    if (!value.yearGroup) return undefined;
    setLoading('subjects');
    loader.listSubjects({ keyStage: value.keyStage, yearGroup: value.yearGroup }, ac.signal)
      .then((items) => { if (!ac.signal.aborted) { setSubjects(items); setLoaded((current) => ({ ...current, subjects: true })); setLoading(''); } })
      .catch(() => { if (!ac.signal.aborted) { setLoaded((current) => ({ ...current, subjects: true })); setLoading(''); } });
    return () => ac.abort();
  }, [loader, value.keyStage, value.yearGroup]);

  useEffect(() => {
    const ac = new AbortController();
    setUnits([]);
    setLoaded((current) => ({ ...current, units: false, topics: false }));
    if (value.subjectId == null) return undefined;
    setLoading('units');
    loader.listUnits({
      subjectId: value.subjectId,
      keyStage: value.keyStage,
      yearGroup: value.yearGroup,
    }, ac.signal)
      .then((items) => { if (!ac.signal.aborted) { setUnits(items); setLoaded((current) => ({ ...current, units: true })); setLoading(''); } })
      .catch(() => { if (!ac.signal.aborted) { setLoaded((current) => ({ ...current, units: true })); setLoading(''); } });
    return () => ac.abort();
  }, [loader, value.keyStage, value.subjectId, value.yearGroup]);

  useEffect(() => {
    const ac = new AbortController();
    setTopics([]);
    setLoaded((current) => ({ ...current, topics: false }));
    if (value.unitId == null) return undefined;
    setLoading('topics');
    loader.listTopics(value.unitId, ac.signal)
      .then((items) => { if (!ac.signal.aborted) { setTopics(items); setLoaded((current) => ({ ...current, topics: true })); setLoading(''); } })
      .catch(() => { if (!ac.signal.aborted) { setLoaded((current) => ({ ...current, topics: true })); setLoading(''); } });
    return () => ac.abort();
  }, [loader, value.unitId]);

  const skills = useMemo(() => {
    const topic = topics.find((item) => item.id === value.topicId);
    return (topic?.skills ?? []).map((name) => ({ id: name, name }));
  }, [topics, value.topicId]);

  const filter = (items: CurriculumOption<string | number>[]) => (
    search.trim() ? items.filter((item) => matches(item.name, search)) : items
  );

  const pick = <K extends keyof CurriculumValue>(
    field: K,
    option: CurriculumOption<string | number>,
    labelKey: keyof CurriculumLabels,
  ) => {
    emit(applyCascade(value, field, option.id as CurriculumValue[K]), {
      [labelKey]: option.name,
    });
  };

  /** Step back out of a unit, to the units of the subject it belongs to. */
  const leaveUnit = () => {
    const next = { ...value };
    delete next.unitId;
    delete next.topicId;
    emit(next, { unit: undefined, topic: undefined });
  };

  const toggleWeakAreas = () => {
    if (!weakAreas.length) return;
    if (value.weakAreas) {
      emit({ ...value, weakAreas: false });
      return;
    }
    const area = weakAreas[0];
    emit(applyWeakArea(area), {
      keyStage: area.keyStage,
      yearGroup: area.yearGroup,
      subject: area.label,
      topic: area.label,
      skill: area.skill,
      examBoard: area.examBoard,
    });
  };

  /** The first decision still to make. The page's message is shown against this one. */
  const missing = !value.keyStage
    ? 'keyStage'
    : !value.yearGroup
      ? 'yearGroup'
      : value.subjectId == null
        ? 'subject'
        : 'topic';

  const flag = (level: string) =>
    error && missing === level ? (
      <p className={styles.invalid} role="alert">
        {error}
      </p>
    ) : null;

  return (
    <section className={styles.root} aria-label="Curriculum picker">
      {shortcuts && (
        <div className={styles.toolbar}>
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(value.weakAreas)}
            disabled={disabled || weakAreas.length === 0}
            className={`${styles.switch} ${value.weakAreas ? styles.switchOn : ''}`}
            onClick={toggleWeakAreas}
          >
            Use my weak areas
          </button>
          {weakAreas.length === 0 && (
            <p className={styles.hint}>No weak areas yet — keep practising to unlock this shortcut.</p>
          )}
        </div>
      )}

      {recent.length > 0 && (
        <div className={styles.field}>
          <p className={styles.legend}>Recently used</p>
          <div className={styles.group}>
            {recent.map((item) => (
              <button
                key={`${item.topicId}-${item.label}`}
                type="button"
                className={styles.recent}
                disabled={disabled}
                onClick={() => emit({ ...item, weakAreas: false }, {
                  keyStage: item.keyStage,
                  yearGroup: item.yearGroup,
                  subject: item.subject ?? item.label,
                  topic: item.topic ?? item.label,
                })}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {shortcuts && (
        <label className={styles.search}>
          <span className={styles.srOnly}>Search subjects, units and topics</span>
          <input
            type="search"
            value={search}
            disabled={disabled}
            placeholder="Search subjects, units or topics"
            onChange={(event) => setSearch(event.target.value)}
          />
        </label>
      )}

      {loadError && (
        <p className={styles.error} role="alert">{loadError}</p>
      )}
      {loading && (
        <p className={styles.status} role="status">{`Loading ${loading}…`}</p>
      )}

      {keyStages.length === 0 && !loading && !loadError && (
        <p className={styles.empty}>Curriculum is not available yet.</p>
      )}

      {/* A pair of one-word decisions, so they sit as a pair rather than as two tile groups
          stacked down a third of the form (#320). */}
      {flag('keyStage')}
      {flag('yearGroup')}
      <div className={styles.stageRow}>
        <ChoiceGroup
          label="Key stage"
          options={keyStages}
          value={value.keyStage}
          disabled={disabled}
          asSelect
          onChange={(option) => pick('keyStage', option, 'keyStage')}
        />
        <ChoiceGroup
          label="Year"
          options={filter(years) as CurriculumOption<string>[]}
          value={value.yearGroup}
          disabled={disabled || years.length === 0}
          asSelect
          placeholder={value.keyStage ? 'Choose a year' : 'Choose a key stage first'}
          onChange={(option) => pick('yearGroup', option, 'yearGroup')}
        />
      </div>

      {value.keyStage && loaded.years && years.length === 0 && (
        <p className={styles.empty}>No years for this key stage.</p>
      )}

      {value.yearGroup && loaded.subjects && subjects.length === 0 && (
        <p className={styles.empty}>No subjects for this year.</p>
      )}
      {flag('subject')}
      {subjects.length > 0 && (
        <SubjectGrid
          legend="Subject"
          subjects={filter(subjects) as CurriculumOption<number>[]}
          value={value.subjectId}
          disabled={disabled}
          locked={subjectLock?.locked}
          lockedHint={subjectLock?.lockedHint}
          onPick={(subject) => pick('subjectId', subject, 'subject')}
        />
      )}

      {/* Units and topics are one step, not two dropdowns (#327). Pick a unit to step into it,
          pick a topic to choose it, and a link brings you back out. This is the drill-down the
          Worksheet Builder uses: a year can hold 25 units and 170 topics, and two long lists
          side by side said nothing about which topic sat inside which unit. */}
      {value.subjectId != null && loaded.units && units.length === 0 && (
        <p className={styles.empty}>No units for this subject yet.</p>
      )}
      {flag('topic')}
      {units.length > 0 && value.unitId == null && (
        <div>
          <p className={styles.legend}>Unit</p>
          <CardGrid label="Unit">
            {(filter(units) as CurriculumOption<number>[]).map((unit) => (
              <UnitCard key={unit.id} name={unit.name} onClick={() => pick('unitId', unit, 'unit')} />
            ))}
          </CardGrid>
        </div>
      )}

      {value.unitId != null && (
        <div>
          <BackToUnits
            label={labels.subject ? `Back to all of ${labels.subject}` : 'Back to units'}
            onClick={leaveUnit}
          />
          {loaded.topics && topics.length === 0 ? (
            <p className={styles.empty}>No topics for this unit yet.</p>
          ) : (
            <CardGrid label="Topic">
              {(filter(topics) as CurriculumOption<number>[]).map((topic) => (
                <TopicCard
                  key={topic.id}
                  name={topic.name}
                  unit={labels.unit}
                  selected={value.topicId === topic.id}
                  onClick={() => pick('topicId', topic, 'topic')}
                />
              ))}
            </CardGrid>
          )}
        </div>
      )}

      {skills.length > 0 && (
        <ChoiceGroup
          label="Skill"
          options={skills}
          value={value.skill}
          disabled={disabled}
          onChange={(option) => pick('skill', option, 'skill')}
        />
      )}

      {showsExamBoard(value.keyStage) && (
        <ChoiceGroup
          label="Exam board"
          options={EXAM_BOARDS.map((board) => ({ id: board, name: board }))}
          value={value.examBoard}
          disabled={disabled}
          onChange={(option) => pick('examBoard', option, 'examBoard')}
        />
      )}
    </section>
  );
}
