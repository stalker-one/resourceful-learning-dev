import { Link } from 'react-router-dom';
import type { GameSummary as Summary } from '../types';
import styles from './WordQuest.module.css';

export function GameSummary({ summary }: { summary: Summary }) {
  return (
    <article className={styles.summary}>
      <h2>Quest complete</h2>
      <p>{`${summary.score}/${summary.total} words`}</p>
      <p>{`+${summary.xpEarned} XP`}</p>
      <p>{`Streak ${summary.streak}`}</p>
      <div className={styles.nav}>
        <Link className={styles.primary} to="/word-quest">Play again</Link>
        <Link className={styles.secondary} to="/test-me">Test me on these words</Link>
      </div>
    </article>
  );
}
