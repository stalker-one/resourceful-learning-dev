import type { PublicGame } from '../types';
import styles from './WordQuest.module.css';

export function KnowledgeCore({ game }: { game: PublicGame }) {
  return (
    <div className={styles.core} aria-label="Knowledge Core">
      <p>{`Knowledge Core · ${game.attemptsLeft} left`}</p>
      <div className={styles.pips} aria-hidden>
        {Array.from({ length: game.attemptsMax }, (_, index) => (
          <span
            key={index}
            className={`${styles.pip} ${index < game.attemptsLeft ? styles.pipOn : ''}`}
          />
        ))}
      </div>
    </div>
  );
}
