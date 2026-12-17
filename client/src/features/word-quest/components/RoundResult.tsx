import type { RoundResult } from '../types';
import styles from './WordQuest.module.css';

export function RoundResultBanner({
  result,
  lastRound,
  onNext,
}: {
  result: RoundResult;
  lastRound: boolean;
  onNext: () => void;
}) {
  return (
    <article className={styles.banner}>
      <p>{result.won ? 'Nice work' : 'The word was'}</p>
      <h2>{result.term}</h2>
      <p>{result.definition}</p>
      <p>{result.won ? `+${result.xpEarned} XP` : 'No XP this round'}</p>
      <button type="button" className={styles.primary} onClick={onNext}>
        {lastRound ? 'See results' : 'Next word'}
      </button>
    </article>
  );
}
