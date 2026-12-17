import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createGame } from '../api';
import styles from '../components/WordQuest.module.css';
import { DIFFICULTIES, EMPTY_SETUP, MODES, type SetupState } from '../types';

export default function WordQuestSetupPage() {
  const navigate = useNavigate();
  const [setup, setSetup] = useState<SetupState>(EMPTY_SETUP);
  const [error, setError] = useState('');

  const start = async () => {
    try {
      const game = await createGame(setup);
      navigate(`/word-quest/${game.id}`);
    } catch {
      setError('Could not start a quest.');
    }
  };

  return (
    <section className={styles.sky}><div className={styles.page}>
      <h1 className={styles.title}>Word Quest</h1>
      <p className={styles.kicker}>Words today. Brighter tomorrows.</p>

      <fieldset className={styles.step}>
        <legend className={styles.legend}>Mode</legend>
        <div className={styles.chips} role="group" aria-label="Mode">
          {MODES.map((mode) => (
            <button
              key={mode.id}
              type="button"
              className={`${styles.chip} ${setup.mode === mode.id ? styles.chipOn : ''}`}
              aria-pressed={setup.mode === mode.id}
              onClick={() => setSetup((current) => ({ ...current, mode: mode.id }))}
            >
              {mode.label}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className={styles.step}>
        <legend className={styles.legend}>Difficulty</legend>
        <div className={styles.chips} role="group" aria-label="Difficulty">
          {DIFFICULTIES.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`${styles.chip} ${setup.difficulty === item.id ? styles.chipOn : ''}`}
              aria-pressed={setup.difficulty === item.id}
              onClick={() => setSetup((current) => ({ ...current, difficulty: item.id }))}
            >
              {item.label}
            </button>
          ))}
        </div>
      </fieldset>

      {error && <p className={styles.error}>{error}</p>}
      <button type="button" className={styles.primary} onClick={() => void start()}>Play</button>
    </div></section>
  );
}
