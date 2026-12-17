import type { PublicGame } from '../types';
import styles from './WordQuest.module.css';

export function LetterTiles({ tiles }: { tiles: PublicGame['tiles'] }) {
  return (
    <div className={styles.tiles} aria-label="Word tiles">
      {tiles.map((tile, index) => (
        <span
          key={`${tile ?? 'blank'}-${index}`}
          className={`${styles.tile} ${tile && tile !== ' ' ? '' : styles.tileBlank}`}
        >
          {tile && tile !== ' ' ? tile : ''}
        </span>
      ))}
    </div>
  );
}
