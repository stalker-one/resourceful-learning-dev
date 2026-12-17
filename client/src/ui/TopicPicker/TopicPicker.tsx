import { useEffect, useMemo, useRef, useState } from 'react';
import { createFetchLoader } from '../../core/curriculum/api';
import type {
  CurriculumLabels,
  CurriculumLoader,
  CurriculumOption,
  CurriculumTopicOption,
  CurriculumValue,
} from '../../core/curriculum/types';
import { cx } from '../index';
import { subjectTheme } from '../subjectTheme';
import styles from './TopicPicker.module.css';

/**
 * Choosing what the cards are about, on one screen (#1020).
 *
 * The shared `CurriculumPicker` is five stacked decisions and two grids of boxes — fourteen unit
 * cards and six topic cards is most of a screen to answer two questions. Worksheet Builder wants
 * that, and nothing here should change it, so this is the flashcards' own picker built on the
 * same loader rather than a sixth prop bolted onto the shared one.
 *
 * Two differences that matter:
 *
 * - **Unit and topic are dropdowns.** They are long lists of similar-sounding names, which is
 *   what a dropdown is for.
 * - **Topic is optional.** Pick a unit and stop, and the deck covers the whole unit; pick a topic
 *   and it covers only that. A learner who wants "fractions" should not have to pick one sixth of
 *   fractions.
 */

export type TopicPickerProps = {
  value: CurriculumValue;
  labels: CurriculumLabels;
  onChange: (value: CurriculumValue, labels: CurriculumLabels) => void;
  learnerDefaults?: { keyStage?: string; yearGroup?: string };
  /** Subjects this viewer's plan does not cover (#562). Decided by the page, not here. */
  locked?: (subject: CurriculumOption<number>) => boolean;
  lockedHint?: string;
  disabled?: boolean;
  error?: string;
  loader?: CurriculumLoader;
  /*
   * Whether a topic has to be chosen (#1108).
   *
   * Not a style preference — it is what the tool's backend can actually serve. Flashcards builds
   * a deck from a whole unit, so there the topic narrows and nothing more. Test Me in 5 and
   * Worksheet Builder both key their generation on a topic id, all the way down to a NOT NULL
   * column, so for them a unit alone is a request that cannot be answered.
   *
   * Saying "optional" on a field the server then rejects is worse than asking for it.
   */
  topicRequired?: boolean;
};

const defaultLoader = createFetchLoader();

/*
 * Key stages chosen without a year (#1196). KS3 is one curriculum taught over three years, and the
 * client wants it picked as one: Key stage, Subject, then every unit of all three years, grouped by
 * year because each year has its own "UNIT 1". The unit picked still says which year it is, so the
 * tools that store a year (Worksheet Builder, Test Me in 5) get one, without anyone choosing it.
 */
const YEARLESS = new Set(['KS3']);

type UnitGroup = { year?: CurriculumOption<string>; units: CurriculumOption<number>[] };

/** Everything downstream of a level, cleared when that level changes. */
function clearedBelow(level: 'keyStage' | 'year' | 'subject' | 'unit'): Partial<CurriculumValue> {
  const all = { yearGroup: undefined, subjectId: undefined, unitId: undefined, topicId: undefined };
  if (level === 'keyStage') return all;
  if (level === 'year') return { subjectId: undefined, unitId: undefined, topicId: undefined };
  if (level === 'subject') return { unitId: undefined, topicId: undefined };
  return { topicId: undefined };
}

export function TopicPicker({
  value,
  labels,
  onChange,
  learnerDefaults,
  locked,
  lockedHint,
  disabled,
  error,
  loader = defaultLoader,
  topicRequired = false,
}: TopicPickerProps) {
  const [keyStages, setKeyStages] = useState<CurriculumOption<string>[]>([]);
  const [years, setYears] = useState<CurriculumOption<string>[]>([]);
  const [subjects, setSubjects] = useState<CurriculumOption<number>[]>([]);
  const [unitGroups, setUnitGroups] = useState<UnitGroup[]>([]);
  const [topics, setTopics] = useState<CurriculumTopicOption[]>([]);
  const [loadError, setLoadError] = useState('');

  const yearless = YEARLESS.has(value.keyStage ?? '');
  // A year-less key stage's year comes from its unit, so it must not narrow the lists above it.
  const listYear = yearless ? undefined : value.yearGroup;
  const units = useMemo(() => unitGroups.flatMap((group) => group.units), [unitGroups]);

  // The learner's own year is filled in once, on first load, and never again — otherwise it
  // would undo their choice every time the list reloads.
  const seeded = useRef(false);

  /*
   * Always merged onto the *latest* value, never onto the one this closure was created with.
   *
   * The two seeding effects below can fire in the same tick, and with a captured `value` the
   * second overwrote the first: the rail showed a key stage that the select did not have.
   */
  const latest = useRef({ value, labels });
  latest.current = { value, labels };

  function emit(next: Partial<CurriculumValue>, nextLabels: Partial<CurriculumLabels>) {
    onChange(
      { ...latest.current.value, ...next },
      { ...latest.current.labels, ...nextLabels },
    );
  }

  useEffect(() => {
    const controller = new AbortController();
    loader
      .listKeyStages(controller.signal)
      .then((rows) => {
        setKeyStages(rows);
        setLoadError('');
      })
      // An abort is this effect being cleaned up, not the curriculum being down. React runs
      // effects twice in development, so treating it as a failure meant the page opened saying
      // the curriculum was unavailable while listing every key stage underneath.
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setLoadError('The curriculum is not available just now.');
      });
    return () => controller.abort();
  }, [loader]);

  useEffect(() => {
    if (!value.keyStage) {
      setYears([]);
      return undefined;
    }
    const controller = new AbortController();
    loader
      .listYears(value.keyStage, controller.signal)
      .then(setYears)
      .catch(() => setYears([]));
    return () => controller.abort();
  }, [loader, value.keyStage]);

  useEffect(() => {
    if (!value.keyStage) {
      setSubjects([]);
      return undefined;
    }
    const controller = new AbortController();
    loader
      .listSubjects({ keyStage: value.keyStage, yearGroup: listYear }, controller.signal)
      .then(setSubjects)
      .catch(() => setSubjects([]));
    return () => controller.abort();
  }, [loader, value.keyStage, listYear]);

  useEffect(() => {
    if (!value.subjectId) {
      setUnitGroups([]);
      return undefined;
    }
    const controller = new AbortController();
    const query = { subjectId: value.subjectId, keyStage: value.keyStage };
    // Every year's units, each asked for on its own so the list can say whose they are.
    const groups: Promise<UnitGroup[]> =
      yearless && years.length
        ? Promise.all(
            years.map((year) =>
              loader
                .listUnits({ ...query, yearGroup: year.id }, controller.signal)
                .then((rows) => ({ year, units: rows })),
            ),
          ).then((rows) => rows.filter((group) => group.units.length > 0))
        : loader.listUnits({ ...query, yearGroup: listYear }, controller.signal).then((rows) => [{ units: rows }]);
    groups.then(setUnitGroups).catch(() => setUnitGroups([]));
    return () => controller.abort();
  }, [loader, value.subjectId, value.keyStage, listYear, yearless, years]);

  useEffect(() => {
    if (!value.unitId) {
      setTopics([]);
      return undefined;
    }
    const controller = new AbortController();
    loader
      .listTopics(value.unitId, controller.signal)
      .then(setTopics)
      .catch(() => setTopics([]));
    return () => controller.abort();
  }, [loader, value.unitId]);

  // Start the learner where they are, once the lists can confirm those values exist.
  useEffect(() => {
    if (seeded.current || value.keyStage || !learnerDefaults?.keyStage) return;
    if (!keyStages.some((stage) => stage.id === learnerDefaults.keyStage)) return;
    seeded.current = true;
    const stage = keyStages.find((row) => row.id === learnerDefaults.keyStage)!;
    emit({ keyStage: stage.id }, { keyStage: stage.name });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyStages, learnerDefaults?.keyStage, value.keyStage]);

  useEffect(() => {
    if (yearless || value.yearGroup || !learnerDefaults?.yearGroup || !years.length) return;
    const match = years.find((row) => row.name === learnerDefaults.yearGroup);
    if (match) emit({ yearGroup: match.id }, { yearGroup: match.name });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [years, learnerDefaults?.yearGroup, value.yearGroup, yearless]);

  const unitName = useMemo(
    () => units.find((unit) => unit.id === value.unitId)?.name ?? '',
    [units, value.unitId],
  );

  /** Where the page's message lands: against the first thing still unanswered. */
  const missing = !value.keyStage
    ? 'keyStage'
    : !value.subjectId
      ? 'subject'
      : !value.unitId
        ? 'unit'
        : topicRequired && !value.topicId
          ? 'topic'
          : '';

  const message = error ? (
    <p className={styles.error} role="alert">
      {error}
    </p>
  ) : null;

  return (
    <section className={styles.root} aria-label="Curriculum picker">
      {loadError && (
        <p className={styles.error} role="alert">
          {loadError}
        </p>
      )}

      {/*
        Three panels across the top (#1055): Key Stage & Year, then Subject, then Unit & Topic.
        Left to right in the order they are answered, each in its own bordered box so a learner
        can see at a glance which decision they are on. It ran down the page as one column of
        labelled fields with the subject tiles floating in the middle of it.
      */}
      <div className={styles.panels}>
        <div className={styles.panel}>
          <p className={styles.panelTitle}>{yearless ? 'Key stage' : <>Key stage &amp; year</>}</p>
          <label className={styles.field}>
            <span className={styles.label}>Key stage</span>
            <select
              className={styles.select}
              value={value.keyStage ?? ''}
              disabled={disabled}
              onChange={(event) => {
                const stage = keyStages.find((row) => row.id === event.target.value);
                emit(
                  { ...clearedBelow('keyStage'), keyStage: stage?.id },
                  { keyStage: stage?.name, yearGroup: '', subject: '', unit: '', topic: '' },
                );
              }}
            >
              <option value="">Choose a key stage</option>
              {keyStages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
            </select>
          </label>

          {yearless ? null : (
          <label className={styles.field}>
            <span className={styles.label}>Year</span>
            <select
              className={styles.select}
              value={value.yearGroup ?? ''}
              disabled={disabled || !value.keyStage}
              onChange={(event) => {
                const year = years.find((row) => row.id === event.target.value);
                emit(
                  { ...clearedBelow('year'), yearGroup: year?.id },
                  { yearGroup: year?.name, subject: '', unit: '', topic: '' },
                );
              }}
            >
              <option value="">{value.keyStage ? 'Choose a year' : 'Choose a key stage first'}</option>
              {years.map((year) => (
                <option key={year.id} value={year.id}>
                  {year.name}
                </option>
              ))}
            </select>
          </label>
          )}
          {missing === 'keyStage' ? message : null}
        </div>

        <div className={styles.panel}>
          <p className={styles.panelTitle} id="deck-subject-label">
            Subject
          </p>
          <div className={styles.subjectGrid} role="group" aria-labelledby="deck-subject-label">
            {subjects.map((subject) => {
              const theme = subjectTheme(subject.name);
              const isLocked = locked?.(subject) ?? false;
              const on = value.subjectId === subject.id;
              return (
                <button
                  key={subject.id}
                  type="button"
                  className={cx(styles.subject, on && styles.subjectOn, isLocked && styles.locked)}
                  data-tone={theme.tone}
                  aria-pressed={on}
                  disabled={disabled || isLocked}
                  title={isLocked ? lockedHint : undefined}
                  onClick={() =>
                    emit(
                      { ...clearedBelow('subject'), ...(yearless ? { yearGroup: undefined } : {}), subjectId: subject.id },
                      { subject: subject.name, unit: '', topic: '', ...(yearless ? { yearGroup: '' } : {}) },
                    )
                  }
                >
                  <span className={styles.subjectIcon} aria-hidden>
                    <theme.Icon />
                  </span>
                  <span className={styles.subjectName}>{subject.name}</span>
                </button>
              );
            })}
            {subjects.length === 0 && (
              <p className={styles.empty}>
                {value.keyStage ? 'No subjects for that year yet.' : 'Choose a key stage to see subjects.'}
              </p>
            )}
          </div>
          {missing === 'subject' ? message : null}
        </div>

        {/* Two long lists of similar names: dropdowns, not grids of boxes. */}
        <div className={styles.panel}>
          <p className={styles.panelTitle}>Unit &amp; topic</p>
          <label className={styles.field}>
          <span className={styles.label}>Unit</span>
          <select
            className={styles.select}
            value={value.unitId ?? ''}
            disabled={disabled || !value.subjectId}
            onChange={(event) => {
              const group = unitGroups.find((row) => row.units.some((unit) => String(unit.id) === event.target.value));
              const unit = group?.units.find((row) => String(row.id) === event.target.value);
              // A year-less key stage takes its year from the unit: its group says which.
              const year = yearless ? { yearGroup: group?.year?.id } : {};
              emit(
                { ...clearedBelow('unit'), ...year, unitId: unit?.id },
                { unit: unit?.name, topic: '', ...(yearless ? { yearGroup: group?.year?.name ?? '' } : {}) },
              );
            }}
          >
            <option value="">{value.subjectId ? 'Choose a unit' : 'Choose a subject first'}</option>
            {unitGroups.map((group) =>
              group.year ? (
                <optgroup key={group.year.id} label={group.year.name}>
                  {group.units.map((unit) => (
                    <option key={unit.id} value={unit.id}>
                      {unit.name}
                    </option>
                  ))}
                </optgroup>
              ) : (
                group.units.map((unit) => (
                  <option key={unit.id} value={unit.id}>
                    {unit.name}
                  </option>
                ))
              ),
            )}
          </select>
          {missing === 'unit' ? message : null}
        </label>

        <label className={styles.field}>
          <span className={styles.label}>
            Topic{' '}
            {topicRequired ? null : <span className={styles.optional}>optional</span>}
          </span>
          <select
            className={styles.select}
            value={value.topicId ?? ''}
            disabled={disabled || !value.unitId}
            onChange={(event) => {
              const topic = topics.find((row) => String(row.id) === event.target.value);
              emit({ topicId: topic?.id }, { topic: topic?.name ?? '' });
            }}
          >
            <option value="">
              {!value.unitId
                ? 'Choose a unit first'
                : topicRequired
                  ? 'Choose a topic'
                  : `The whole unit${unitName ? `: ${unitName}` : ''}`}
            </option>
            {topics.map((topic) => (
              <option key={topic.id} value={topic.id}>
                {topic.name}
              </option>
            ))}
          </select>
          {missing === 'topic' ? message : null}
        </label>
        </div>
      </div>
    </section>
  );
}

export default TopicPicker;
