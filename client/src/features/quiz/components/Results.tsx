import {
  IoArrowBackOutline,
  IoCheckmarkCircle,
  IoCheckmarkCircleOutline,
  IoCloseCircle,
  IoCloseCircleOutline,
  IoFlame,
  IoStar,
  IoTimeOutline,
} from 'react-icons/io5';
import { resolveAssetUrl } from '../../../utils/api.js';
import { ProgressBar } from '../../../ui/ProgressBar/ProgressBar';
import type { VisualPayload } from '../../../core/visuals';
import { QuestionVisualFigure } from './QuestionVisual';
import { cx } from '../../../ui/cx';
import {
  formatElapsed,
  quizXpAward,
  resultHeadline,
  resultNudge,
  scoreBarTone,
  type QuizTone,
} from '../presentation';
import styles from '../Quiz.module.css';

const CONFETTI = 12;

export type ReviewRow = {
  qi: number;
  isCorrect: boolean;
  yourText?: string;
  correctText?: string;
  explanation?: string;
};

export function Results({
  result,
  remark,
  review,
  quiz,
  showAllReview,
  elapsed,
  tone = 'y79',
  onToggleReview,
  onRetry,
  onBack,
}: {
  result: any;
  remark: string;
  review: ReviewRow[];
  quiz: {
    questions?: Array<{ text?: string; imageUrl?: string; visual?: VisualPayload | null }>;
  } | null;
  showAllReview: boolean;
  elapsed: number;
  tone?: QuizTone;
  onToggleReview: () => void;
  onRetry: () => void;
  onBack: () => void;
}) {
  const wrong = Math.max(0, Number(result.total || 0) - Number(result.correct || 0));
  const passed = !!result.passed;
  const scorePct = Math.max(0, Math.min(100, Number(result.scorePct || 0)));
  const xp = quizXpAward(result);
  const playful = tone === 'y12' || tone === 'y34';
  const exam = tone === 'gcse';
  const hasReview = Array.isArray(review) && review.length > 0;

  return (
    <div className={cx(styles.results, passed ? styles.resultsPass : styles.resultsRetry, exam && styles.resultsExam)}>
      {!exam && (
        <div className={styles.confetti} aria-hidden>
          {Array.from({ length: playful ? CONFETTI : 8 }, (_, i) => (
            <span key={i} />
          ))}
        </div>
      )}

      <div className={cx(styles.trophy, passed ? styles.trophyPass : styles.trophyRetry, exam && styles.trophyExam)} aria-hidden>
        <img src="/art/mascot/trophy.png" alt="" width={88} height={88} />
      </div>

      <h2>{resultHeadline(passed, tone)}</h2>
      <p className={styles.scoreLine}>
        You scored <strong>{result.correct}</strong> out of {result.total}
      </p>

      <div className={styles.scoreBar}>
        <ProgressBar
          value={scorePct}
          size="md"
          tone={scoreBarTone(scorePct)}
          label="Score"
          labelHidden
        />
        <span className={styles.scorePct}>{Math.round(scorePct)}%</span>
      </div>

      <dl className={styles.stats}>
        <div className={cx(styles.stat, styles.statOk)}>
          <dt>
            <IoCheckmarkCircle aria-hidden />
            Correct
          </dt>
          <dd>{result.correct}</dd>
        </div>
        <div className={cx(styles.stat, styles.statBad)}>
          <dt>
            <IoCloseCircle aria-hidden />
            Incorrect
          </dt>
          <dd>{wrong}</dd>
        </div>
        <div className={cx(styles.stat, styles.statTime)}>
          <dt>
            <IoTimeOutline aria-hidden />
            Time taken
          </dt>
          <dd>{formatElapsed(elapsed)}</dd>
        </div>
      </dl>

      {xp > 0 && (
        <p className={styles.xp}>
          <IoFlame aria-hidden />
          +{xp} XP
        </p>
      )}

      <p className={styles.nudge}>
        <span className="sr-only">{remark}. </span>
        {!exam && <IoStar className={styles.nudgeStar} aria-hidden />}
        <span>
          <strong>
            {exam
              ? (passed ? 'Solid attempt.' : 'Keep practising.')
              : (passed ? 'Great effort!' : 'Keep going!')}
          </strong>
          {' '}
          {resultNudge(passed, tone)}
        </span>
      </p>

      <div className={styles.actions}>
        <button type="button" onClick={onBack} className={styles.ghost}>
          <IoArrowBackOutline aria-hidden />
          Back
        </button>
        <button type="button" onClick={onRetry} className={styles.outline}>Try again</button>
        {hasReview && (
          <button type="button" onClick={onToggleReview} className={styles.outline}>
            {showAllReview ? 'Hide review' : 'Review answers'}
          </button>
        )}
        <button type="button" onClick={onBack} className={styles.primary}>Continue</button>
      </div>

      {showAllReview && hasReview && (
        <div className={styles.reviewList} aria-label="Answer review">
          {review.map((row) => {
            const question = (quiz?.questions || [])[row.qi];
            return (
              <div key={row.qi} className={styles.reviewItem}>
                <p className={styles.prompt}>Q{row.qi + 1}. {question?.text}</p>
                {question?.imageUrl && (
                  <img src={resolveAssetUrl(question.imageUrl)} alt="" className={styles.diagram} />
                )}
                {/*
                  The picture the question was asked with, so going back over it means reading
                  the same question again rather than a different, impossible one (#911). Only
                  the one that came with the question — `show={false}` keeps the invented helper
                  diagrams off the review, where the answer is already on the screen.
                */}
                {!question?.imageUrl && (
                  <QuestionVisualFigure
                    text={question?.text || ''}
                    show={false}
                    payload={question?.visual}
                  />
                )}
                <p className={row.isCorrect ? styles.choiceTextOk : styles.choiceTextBad}>
                  {row.isCorrect ? <IoCheckmarkCircleOutline aria-hidden /> : <IoCloseCircleOutline aria-hidden />}
                  {' '}Your answer: {row.yourText || 'No answer'}
                </p>
                {!row.isCorrect && (
                  <p className={styles.choiceTextOk}>Correct answer: {row.correctText}</p>
                )}
                {row.explanation && (
                  <p className={styles.explain}>{row.explanation}</p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
