import { forwardRef, useState } from 'react';
import {
  IoArrowBack,
  IoArrowForward,
  IoBulbOutline,
  IoCheckmarkCircle,
  IoCloseCircle,
  IoClipboardOutline,
  IoLocateOutline,
  IoRefresh,
  IoTrophyOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import type { Quiz, QuizAttemptResult } from '../../types';
import { ArtImage } from '../ArtImage';
import styles from './QuickCheck.module.css';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];
/** Above this many questions the numbers get their own wrapping row (#1005). */
const MANY_STEPS = 10;

type Props = {
  quiz: Quiz;
  /** What is being checked: "Act 1", "Macbeth" — shown as "Quick Check: …". */
  subject: string;
  /** Replaces "Quick Check: {subject}", e.g. "Final Quiz: Macbeth" (#997). */
  heading?: string;
  /** Marked in the page and gives no XP: the banner says "Practice round" (#1031). */
  practice?: boolean;
  /** Banner title once the attempt is saved, e.g. "Act 1 Complete!". */
  completeTitle: string;
  /** Third badge on the banner, e.g. "Act Added to Progress". */
  progressNote: string;
  imageUrl: string;
  /** Where to go next, or `null` at the end (then the banner offers `doneHref`). */
  next: { text: string; cta: string; href: string } | null;
  doneHref: string;
  onSubmit: (answers: { questionId: string; optionId: string }[]) => Promise<QuizAttemptResult>;
};

export const QuickCheck = forwardRef<HTMLElement, Props>(function QuickCheck(
  { quiz, subject, heading, practice = false, completeTitle, progressNote, imageUrl, next, doneHref, onSubmit },
  ref,
) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [result, setResult] = useState<QuizAttemptResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const total = quiz.questions.length;
  const question = quiz.questions[index];
  const chosen = question ? answers[question.id] : undefined;
  const answered = chosen !== undefined;
  const isRight = answered && chosen === question.answerId;
  const last = index === total - 1;

  async function finish() {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const payload = quiz.questions.map((q) => ({ questionId: q.id, optionId: answers[q.id] }));
      setResult(await onSubmit(payload));
    } catch {
      setSubmitError('Your answers could not be saved. Try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function restart() {
    setAnswers({});
    setIndex(0);
    setResult(null);
  }

  return (
    <section ref={ref} className={styles.section} aria-labelledby="quick-check-heading" tabIndex={-1}>
      <header className={styles.head}>
        <span className={styles.headIcon} aria-hidden>
          <IoClipboardOutline />
        </span>
        <div className={styles.headCopy}>
          <h2 id="quick-check-heading" className={styles.heading}>
            {heading || `Quick Check: ${subject}`}
          </h2>
          <p className={styles.lead}>
            {total} short questions to check your understanding.
          </p>
        </div>
        <ol className={cx(styles.steps, total > MANY_STEPS && styles.stepsMany)} aria-label="Questions">
          {quiz.questions.map((q, i) => {
            const a = answers[q.id];
            return (
              <li
                key={q.id}
                className={cx(
                  styles.step,
                  i === index && !result && styles.stepOn,
                  a !== undefined && (a === q.answerId ? styles.stepRight : styles.stepWrong),
                )}
                aria-current={i === index && !result ? 'step' : undefined}
              >
                {i + 1}
              </li>
            );
          })}
        </ol>
      </header>

      {!result && question ? (
        <div className={styles.body}>
          <div className={styles.questionCard}>
            <p className={styles.meta}>
              <span className={styles.metaCount}>
                Question {index + 1} of {total}
              </span>
              <span className={styles.metaTag}>{question.tag}</span>
            </p>
            <h3 className={styles.prompt}>{question.prompt}</h3>
            <ul className={styles.options} aria-label="Answers">
              {question.options.map((option, i) => {
                const picked = chosen === option.id;
                const correct = answered && option.id === question.answerId;
                return (
                  <li key={option.id}>
                    <button
                      type="button"
                      className={cx(
                        styles.option,
                        picked && styles.optionPicked,
                        correct && styles.optionRight,
                        picked && !correct && styles.optionWrong,
                      )}
                      aria-pressed={picked}
                      disabled={answered}
                      onClick={() => setAnswers((prev) => ({ ...prev, [question.id]: option.id }))}
                    >
                      <span className={styles.letter} aria-hidden>
                        {LETTERS[i] ?? i + 1}
                      </span>
                      {option.label}
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>

          <div className={styles.side}>
            {answered ? (
              <div className={cx(styles.feedback, isRight ? styles.feedbackRight : styles.feedbackWrong)} role="status">
                <div className={styles.feedbackCopy}>
                  <p className={styles.verdict}>
                    {isRight ? <IoCheckmarkCircle aria-hidden /> : <IoCloseCircle aria-hidden />}
                    {isRight ? 'Correct!' : 'Not quite'}
                  </p>
                  <p className={styles.explanation}>{question.explanation}</p>
                  {question.takeaway ? (
                    <p className={styles.takeaway}>
                      <span className={styles.takeawayLabel}>
                        <IoBulbOutline aria-hidden />
                        Key takeaway
                      </span>
                      <span>{question.takeaway}</span>
                    </p>
                  ) : null}
                </div>
                <div className={styles.feedbackArt}>
                  <ArtImage src={imageUrl} />
                </div>
              </div>
            ) : (
              <p className={styles.waiting}>Choose an answer to see the explanation.</p>
            )}

            {submitError ? (
              <p className={styles.error} role="alert">
                {submitError}
              </p>
            ) : null}

            <div className={styles.nav}>
              <button
                type="button"
                className={styles.prev}
                onClick={() => setIndex((i) => i - 1)}
                disabled={index === 0}
              >
                <IoArrowBack aria-hidden />
                Previous
              </button>
              {last ? (
                <button type="button" className={styles.next} onClick={finish} disabled={!answered || submitting}>
                  {submitting ? 'Saving…' : 'See Results'}
                  <IoArrowForward aria-hidden />
                </button>
              ) : (
                <button type="button" className={styles.next} onClick={() => setIndex((i) => i + 1)} disabled={!answered}>
                  Next Question
                  <IoArrowForward aria-hidden />
                </button>
              )}
            </div>
          </div>
        </div>
      ) : null}

      {result ? (
        <div className={styles.complete} role="status">
          <img className={styles.trophy} src="/art/mascot/trophy.png" alt="" aria-hidden />
          <div className={styles.completeCopy}>
            <p className={styles.completeTitle}>{completeTitle}</p>
            <ul className={styles.badges}>
              <li className={styles.badge}>
                <IoCheckmarkCircle aria-hidden className={styles.badgeGreen} />
                {result.correct} / {result.total} Correct
              </li>
              <li className={styles.badge}>
                <IoTrophyOutline aria-hidden className={styles.badgeGold} />
                {practice ? 'Practice round' : result.xpAwarded > 0 ? `+${result.xpAwarded} XP` : 'XP already earned'}
              </li>
              <li className={styles.badge}>
                <IoLocateOutline aria-hidden className={styles.badgeRed} />
                {progressNote}
              </li>
            </ul>
            <button type="button" className={styles.retry} onClick={restart}>
              <IoRefresh aria-hidden />
              Try again
            </button>
          </div>
          <div className={styles.whatNext}>
            <p className={styles.whatNextTitle}>What Next?</p>
            <p className={styles.whatNextText}>
              {next ? next.text : 'You have finished this part. Head back to the Overview.'}
            </p>
            <Link className={styles.next} to={next ? next.href : doneHref}>
              {next ? next.cta : 'Back to Overview'}
              <IoArrowForward aria-hidden />
            </Link>
          </div>
        </div>
      ) : null}
    </section>
  );
});
