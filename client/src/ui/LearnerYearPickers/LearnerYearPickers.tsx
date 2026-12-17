import { useEffect, useState } from 'react';
import { createFetchLoader } from '../../core/curriculum/api';
import { ensureEyfsKeyStage, yearsForKeyStage } from '../../core/curriculum/learnerStages';
import type { CurriculumOption } from '../../core/curriculum/types';
import styles from './LearnerYearPickers.module.css';

const loader = createFetchLoader();

function stageLooksEyfs(option: CurriculumOption<string>): boolean {
  const blob = `${option.id} ${option.name}`.toLowerCase();
  return /\beyfs\b/.test(blob) || blob.includes('early years') || blob.includes('early-years');
}

type Props = {
  keyStage: string;
  yearGroup: string;
  onKeyStage: (value: string) => void;
  onYearGroup: (value: string) => void;
  yearError?: string;
  keyStageError?: string;
};

export function LearnerYearPickers({
  keyStage,
  yearGroup,
  onKeyStage,
  onYearGroup,
  yearError,
  keyStageError,
}: Props) {
  const [stages, setStages] = useState<CurriculumOption<string>[]>([]);
  const [years, setYears] = useState<CurriculumOption<string>[]>([]);
  const [loadingStages, setLoadingStages] = useState(true);
  const [loadingYears, setLoadingYears] = useState(false);
  const [loadError, setLoadError] = useState('');
  /** True when the Resource Hub already listed EYFS — then years come from the API. */
  const [hubHasEyfs, setHubHasEyfs] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoadingStages(true);
    loader
      .listKeyStages()
      .then((list) => {
        // Resource Hub lists often start at KS1; keep EYFS selectable for profile / onboarding (#786).
        if (!cancelled) {
          setHubHasEyfs(list.some(stageLooksEyfs));
          setStages(ensureEyfsKeyStage(list));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setHubHasEyfs(false);
          setStages(ensureEyfsKeyStage([]));
          setLoadError('Could not load key stages. Check your connection and try again.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingStages(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!keyStage) {
      setYears([]);
      return;
    }
    let cancelled = false;
    setLoadingYears(true);
    setLoadError('');

    // Client-injected EYFS is not in the mirror → years?keyStage=EYFS 404s. Use Nursery /
    // Reception locally and only hit the API when the hub actually lists EYFS (#794).
    if (String(keyStage).toUpperCase() === 'EYFS' && !hubHasEyfs) {
      setYears(yearsForKeyStage(keyStage, []));
      setLoadingYears(false);
      return () => {
        cancelled = true;
      };
    }

    loader
      .listYears(keyStage)
      .then((list) => {
        if (!cancelled) {
          const next = yearsForKeyStage(keyStage, list);
          setYears(next);
          setLoadError('');
        }
      })
      .catch(() => {
        if (!cancelled) {
          const fallback = yearsForKeyStage(keyStage, []);
          setYears(fallback);
          // Fallbacks (EYFS Nursery/Reception) are success — do not paint a false error (#794).
          setLoadError(fallback.length ? '' : 'Could not load year groups for this key stage.');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingYears(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hubHasEyfs, keyStage]);

  return (
    <div className={styles.pickers}>
      {loadError ? <p className={styles.error}>{loadError}</p> : null}
      <label className={styles.field}>
        <span className={styles.label}>Key stage</span>
        <select
          className={styles.select}
          value={keyStage}
          disabled={loadingStages}
          onChange={(event) => {
            onKeyStage(event.target.value);
            onYearGroup('');
          }}
        >
          <option value="">{loadingStages ? 'Loading…' : 'Choose your key stage'}</option>
          {stages.map((stage) => (
            <option key={stage.id} value={stage.id}>
              {stage.name}
            </option>
          ))}
        </select>
        {keyStageError ? <p className={styles.hint}>{keyStageError}</p> : null}
      </label>
      <label className={styles.field}>
        <span className={styles.label}>Year group</span>
        <select
          className={styles.select}
          value={yearGroup}
          disabled={!keyStage || loadingYears}
          onChange={(event) => onYearGroup(event.target.value)}
        >
          <option value="">
            {!keyStage ? 'Pick a key stage first' : loadingYears ? 'Loading…' : 'Choose your year'}
          </option>
          {years.map((year) => (
            <option key={year.id} value={year.id}>
              {year.name}
            </option>
          ))}
        </select>
        {yearError ? <p className={styles.hint}>{yearError}</p> : null}
      </label>
    </div>
  );
}
