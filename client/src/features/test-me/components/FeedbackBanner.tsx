import { IoCheckmarkCircle, IoCloseCircle } from 'react-icons/io5';
import { MathText } from '../../../ui/MathText/MathText';
import { cx } from '../../../ui/cx';
import type { MarkResult } from '../types';
import styles from './TestMe.module.css';

/** The verdict, the right answer when it was missed, and why — shown the moment an answer lands. */
export function FeedbackBanner({ result, latex = false }: { result: MarkResult; latex?: boolean }) {
  const text = (value: string) => (latex ? <MathText value={value} /> : value);
  return (
    <section
      className={cx(styles.feedback, result.correct ? styles.correct : styles.incorrect)}
      role="status"
      aria-live="polite"
    >
      <span className={styles.feedbackIcon} aria-hidden>
        {result.correct ? <IoCheckmarkCircle /> : <IoCloseCircle />}
      </span>
      <div className={styles.feedbackBody}>
        <strong className={styles.feedbackTitle}>{result.correct ? 'Correct' : 'Not quite'}</strong>
        {!result.correct && result.expected && (
          <p className={styles.expected}>
            {'Answer: '}
            {text(result.expected)}
          </p>
        )}
        {result.explanation && <p className={styles.why}>{text(result.explanation)}</p>}
      </div>
    </section>
  );
}
