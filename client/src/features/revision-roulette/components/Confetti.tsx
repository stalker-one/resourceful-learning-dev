import { useMemo } from 'react';
import type { CSSProperties } from 'react';
import styles from './Roulette.module.css';

const COLOURS = ['#2f6bb3', '#6d5efc', '#16a34a', '#e9a23b', '#e76f51', '#d6336c', '#0ea5e9'];

/**
 * The little burst when the wheel lands. Decoration only: it is `aria-hidden`, it renders
 * nothing when the learner asks for less motion, and the result is readable without it.
 */
export function Confetti({ pieces = 40, active = true }: { pieces?: number; active?: boolean }) {
  const bits = useMemo(
    () =>
      Array.from({ length: pieces }, (_, index) => ({
        left: 8 + ((index * 89) % 84),
        delay: ((index * 31) % 55) / 100,
        duration: 2.1 + ((index * 17) % 12) / 10,
        colour: COLOURS[index % COLOURS.length],
        tilt: ((index * 53) % 90) - 45,
        drift: ((index * 41) % 120) - 60,
        spin: 360 + ((index * 73) % 540),
        shape: (index % 3) as 0 | 1 | 2,
      })),
    [pieces],
  );

  if (!active) return null;

  return (
    <div className={styles.confetti} aria-hidden>
      {bits.map((bit, index) => (
        <span
          key={index}
          className={
            bit.shape === 0
              ? styles.confettiRound
              : bit.shape === 1
                ? styles.confettiRibbon
                : styles.confettiBit
          }
          style={
            {
              left: `${bit.left}%`,
              background: bit.colour,
              animationDelay: `${bit.delay}s`,
              animationDuration: `${bit.duration}s`,
              '--tilt': `${bit.tilt}deg`,
              '--drift': `${bit.drift}px`,
              '--spin': `${bit.spin}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}
