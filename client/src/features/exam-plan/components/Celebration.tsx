import { useEffect, type CSSProperties } from 'react';
import styles from './Celebration.module.css';

const COLOURS = ['#2563eb', '#7c3aed', '#16a34a', '#f8d654', '#e11d48', '#0ea5e9'];
const PIECES = Array.from({ length: 36 }, (_, index) => ({
  left: `${4 + ((index * 89) % 92)}%`,
  delay: `${((index * 31) % 45) / 100}s`,
  drift: `${((index * 41) % 120) - 60}px`,
  colour: COLOURS[index % COLOURS.length],
}));

/**
 * A short burst when a revision session is ticked off.
 *
 * The words are the message and are read out; the confetti is decoration and stays still for
 * somebody who asked for less motion. Nothing here takes focus or blocks a click.
 */
export function Celebration({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onDone, 3500);
    return () => window.clearTimeout(timer);
  }, [message, onDone]);

  return (
    <div className={styles.layer}>
      <div aria-hidden>
        {PIECES.map((piece, index) => (
          <span
            key={index}
            className={styles.piece}
            style={{ '--left': piece.left, '--delay': piece.delay, '--drift': piece.drift, '--colour': piece.colour } as CSSProperties}
          />
        ))}
      </div>
      <p className={styles.message} role="status">
        <span aria-hidden>🎉</span> {message}
      </p>
    </div>
  );
}
