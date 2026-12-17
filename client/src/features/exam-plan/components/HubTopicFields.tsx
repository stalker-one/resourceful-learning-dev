import { useEffect, useState } from 'react';
import { createFetchLoader, type CurriculumOption } from '../../../core/curriculum';
import { Button } from '../../../ui/Button/Button';
import { Select } from '../../../ui/Select/Select';
import { KEY_STAGES, keyStageLabel } from '../curriculum';
import styles from './Planner.module.css';

/** What is revised or examined, by name: we keep words, not Resource Hub ids. */
export type HubTopic = { subject: string; unitName: string; topic: string };

type Loaded<T> = { state: 'idle' | 'loading' | 'ready' | 'error'; items: T[] };
const IDLE = { state: 'idle' as const, items: [] };

const loader = createFetchLoader();

/** One level of the curriculum. `key` names what is asked for; an empty one asks for nothing. */
function useLevel<T>(key: string, load: (signal: AbortSignal) => Promise<T[]>): Loaded<T> {
  const [answer, setAnswer] = useState<{ key: string; state: 'ready' | 'error'; items: T[] } | null>(null);

  useEffect(() => {
    if (!key) return undefined;
    const ac = new AbortController();
    load(ac.signal)
      .then((items) => !ac.signal.aborted && setAnswer({ key, state: 'ready', items: Array.isArray(items) ? items : [] }))
      .catch(() => !ac.signal.aborted && setAnswer({ key, state: 'error', items: [] }));
    return () => ac.abort();
    // `key` stands for everything `load` closes over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!key) return IDLE;
  // An answer to the last question is not an answer to this one.
  return answer?.key === key ? answer : { state: 'loading', items: [] };
}

const names = (items: CurriculumOption<string | number>[]) => [...new Set(items.map((item) => item.name))];
const option = (name: string) => ({ value: name, label: name });

/**
 * Subject, unit and topic from the Resource Hub, for the learner's own key stage (#1153, #1157).
 *
 * The hub's and nothing else (#1159): nothing is typed, and a subject it does not have is not
 * offered. One already saved with such a subject keeps it, so editing its time does not lose it.
 */
export function HubTopicFields({
  purpose,
  value,
  onChange,
  keyStage,
  onKeyStage,
}: {
  purpose: 'revision' | 'exam';
  value: HubTopic;
  onChange: (value: HubTopic) => void;
  /** The plan's key stage, as the hub names it. */
  keyStage: string;
  /** Given when nothing knows the learner's year, so the form has to ask. */
  onKeyStage?: (keyStage: string) => void;
}) {
  const [attempt, setAttempt] = useState(0);
  const [saved] = useState(value.subject);

  const subjects = useLevel(keyStage && `subjects:${keyStage}:${attempt}`, (signal) => loader.listSubjects({ keyStage }, signal));
  const hubSubject = subjects.items.find((item) => item.name === value.subject);
  const units = useLevel(hubSubject ? `units:${keyStage}:${hubSubject.id}:${attempt}` : '', (signal) =>
    loader.listUnits({ subjectId: hubSubject?.id, keyStage }, signal));
  const hubUnit = units.items.find((item) => item.name === value.unitName);
  const topics = useLevel(hubUnit ? `topics:${hubUnit.id}:${attempt}` : '', (signal) => loader.listTopics(hubUnit?.id, signal));

  const fromHub = names(subjects.items);
  const subjectOptions = [...fromHub, ...(saved && !fromHub.includes(saved) ? [saved] : [])].map(option);
  const failed = [subjects, units, topics].some((level) => level.state === 'error');
  const empty = subjects.state === 'ready' && fromHub.length === 0;
  const unitNames = names(units.items);
  const topicNames = names(topics.items);

  return (
    <>
      {onKeyStage ? (
        <Select
          label="Key stage"
          placeholder="Choose your key stage"
          options={KEY_STAGES.map((id) => ({ value: id, label: keyStageLabel(id) }))}
          value={keyStage}
          onChange={(event) => {
            onKeyStage(event.target.value);
            onChange({ subject: '', unitName: '', topic: '' });
          }}
        />
      ) : null}

      <Select
        label="Subject"
        placeholder={subjects.state === 'loading' ? 'Loading subjects…' : 'Choose a subject'}
        hint={keyStage && fromHub.length > 0 ? `${keyStageLabel(keyStage)} subjects` : undefined}
        options={subjectOptions}
        value={value.subject}
        disabled={subjectOptions.length === 0}
        onChange={(event) => onChange({ subject: event.target.value, unitName: '', topic: '' })}
      />

      {failed || empty ? (
        <div className={styles.formNotice} role="status">
          <span>{failed ? 'We could not load your subjects and topics.' : `There are no ${keyStageLabel(keyStage)} subjects yet.`}</span>
          {failed ? (
            <Button size="sm" variant="secondary" onClick={() => setAttempt((count) => count + 1)}>
              Try again
            </Button>
          ) : null}
        </div>
      ) : null}

      {hubSubject ? (
        <div className={styles.formPair}>
          <Select
            label={purpose === 'exam' ? 'Unit it covers' : 'Unit'}
            options={[
              {
                value: '',
                label:
                  units.state === 'loading'
                    ? 'Loading units…'
                    : value.topic && !value.unitName
                      ? value.topic
                      : `All of ${value.subject}`,
              },
              ...unitNames.map(option),
              ...(value.unitName && !unitNames.includes(value.unitName) ? [option(value.unitName)] : []),
            ]}
            value={value.unitName}
            onChange={(event) => onChange({ ...value, unitName: event.target.value, topic: '' })}
          />

          {value.unitName ? (
            <Select
              label={purpose === 'exam' ? 'Topic it covers' : 'Topic'}
              options={[
                { value: '', label: topics.state === 'loading' ? 'Loading topics…' : 'The whole unit' },
                ...topicNames.map(option),
                ...(value.topic && !topicNames.includes(value.topic) ? [option(value.topic)] : []),
              ]}
              value={value.topic}
              onChange={(event) => onChange({ ...value, topic: event.target.value })}
            />
          ) : null}
        </div>
      ) : null}
    </>
  );
}
