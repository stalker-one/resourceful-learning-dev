import { IoChevronForward, IoGameControllerOutline, IoPlayCircle } from 'react-icons/io5';
import type { Quiz } from '../../types';
import shared from './shared.module.css';
import styles from './QuizPreview.module.css';

type Props = {
  quiz: Quiz;
  lead: string;
  started: boolean;
  onStart: () => void;
};

/** Lists a study's quick-check questions; the button opens the full Quick Check below the tab. */
export function QuizPreview({ quiz, lead, started, onStart }: Props) {
  return (
    <section className={`${shared.card} ${styles.preview}`} aria-labelledby="exam-check-heading">
      <h2 id="exam-check-heading" className={shared.title}>
        <IoGameControllerOutline aria-hidden />
        Quick Check
      </h2>
      <p className={shared.lead}>{lead}</p>
      <ol className={styles.previewList}>
        {quiz.questions.map((q, i) => (
          <li key={q.id} className={styles.previewItem}>
            <span className={styles.previewNumber} aria-hidden>
              {i + 1}
            </span>
            <span className={styles.previewText}>{q.prompt}</span>
            <IoChevronForward aria-hidden className={styles.previewChev} />
          </li>
        ))}
      </ol>
      <button type="button" className={`${shared.primary} ${styles.start}`} onClick={onStart}>
        <IoPlayCircle aria-hidden />
        {started ? 'Back to the Quiz' : `Start Quiz (${quiz.questions.length} Questions)`}
      </button>
    </section>
  );
}
