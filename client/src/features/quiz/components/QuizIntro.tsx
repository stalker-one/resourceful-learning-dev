import {
  IoArrowBackOutline,
  IoArrowForwardOutline,
  IoBulbOutline,
  IoCheckmarkCircleOutline,
  IoHelpCircleOutline,
  IoTimeOutline,
} from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import {
  isExamTone,
  quizIntroCopy,
  quizStageChip,
  type QuizTone,
} from '../presentation';
import styles from '../Quiz.module.css';

const FACT_ICONS = [IoHelpCircleOutline, IoTimeOutline, IoCheckmarkCircleOutline, IoCheckmarkCircleOutline] as const;

export function QuizIntro({
  tone,
  questionCount,
  title,
  onStart,
  onBack,
}: {
  tone: QuizTone;
  questionCount: number;
  title?: string;
  onStart: () => void;
  onBack: () => void;
}) {
  const copy = quizIntroCopy(tone, questionCount);
  const exam = isExamTone(tone);

  return (
    <div className={cx(styles.intro, exam && styles.introExam)}>
      <div className={styles.introCard}>
        <p className={styles.introChip}>{quizStageChip(tone)}</p>
        {title ? <p className={styles.introTopic}>{title}</p> : null}
        <h1 className={styles.introTitle}>{copy.headline}</h1>
        <p className={styles.introLead}>{copy.lead}</p>

        <ul className={styles.introFacts}>
          {copy.facts.map((fact, index) => {
            const Icon = FACT_ICONS[index] || IoCheckmarkCircleOutline;
            return (
              <li key={fact} className={styles.introFact}>
                <span className={styles.introFactIcon} aria-hidden>
                  <Icon />
                </span>
                <span>{fact}</span>
              </li>
            );
          })}
        </ul>

        {copy.tip ? (
          <p className={styles.introTip}>
            <IoBulbOutline aria-hidden />
            <span>
              <strong>Tip:</strong> {copy.tip}
            </span>
          </p>
        ) : null}

        <div className={styles.introActions}>
          <button type="button" className={styles.primary} onClick={onStart}>
            {copy.startLabel}
            <IoArrowForwardOutline aria-hidden />
          </button>
          <button type="button" className={styles.ghost} onClick={onBack}>
            <IoArrowBackOutline aria-hidden />
            Back to Lesson
          </button>
        </div>
      </div>
    </div>
  );
}
