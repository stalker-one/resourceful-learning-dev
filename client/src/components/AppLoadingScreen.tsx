import { useEffect, useState } from 'react';
import { IoBulbOutline } from 'react-icons/io5';
import styles from './AppLoadingScreen.module.css';

export const LOADING_MESSAGES = [
  'Getting your brain warmed up...',
  'Preparing something clever...',
  'Almost ready. Even Einstein needed a moment.',
] as const;

const MESSAGE_MS = 2600;

export type AppLoadingScreenProps = {
  /**
   * `page` fills the viewport (session boot). `section` sits inside the current layout so
   * lazy routes and page fetches use the same loader instead of a bare "Loading…".
   */
  variant?: 'page' | 'section';
  /**
   * What this particular wait is for, instead of the generic rotation.
   *
   * A wait a learner can explain to themselves is a shorter wait. The first quiz on a topic is
   * genuinely writing questions and can take several seconds, and "Getting your brain warmed up"
   * does not tell them that anything is happening on their behalf (#698).
   */
  messages?: readonly string[];
};

export function AppLoadingScreen({ variant = 'page', messages }: AppLoadingScreenProps) {
  const lines = messages && messages.length > 0 ? messages : LOADING_MESSAGES;
  const [messageIndex, setMessageIndex] = useState(0);

  useEffect(() => {
    // Back to the first line whenever the set changes, so index 2 of a three-line set does not
    // land out of range on a two-line one.
    setMessageIndex(0);
    if (lines.length < 2) return undefined;
    const id = window.setInterval(() => {
      setMessageIndex((current) => (current + 1) % lines.length);
    }, MESSAGE_MS);
    return () => window.clearInterval(id);
  }, [lines]);

  return (
    <div
      className={variant === 'section' ? styles.section : styles.screen}
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <p className={styles.title}>Loading...</p>
      <div className={styles.track} aria-hidden="true">
        <div className={styles.fill}>
          <span className={styles.rocket}>🚀</span>
        </div>
      </div>
      <div className={styles.chip}>
        <IoBulbOutline className={styles.chipIcon} aria-hidden="true" />
        <div>
          <p className={styles.message}>{lines[messageIndex] ?? lines[0]}</p>
          <p className={styles.sub}>Your learning adventure is on its way.</p>
        </div>
      </div>
    </div>
  );
}
