import { useRef, useState } from 'react';
import { IoCheckmarkCircle, IoDocumentTextOutline, IoEyeOutline, IoRibbonOutline, IoSchoolOutline, IoStarOutline } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import type { Quiz, QuizAttemptResult, Theme } from '../../types';
import { ArtImage } from '../ArtImage';
import { QuickCheck } from '../quiz/QuickCheck';
import { QuizPreview } from '../study/QuizPreview';
import shared from '../study/shared.module.css';
import { StrongerAnswer } from '../study/StrongerAnswer';
import type { ThemeLinks } from './Themes';
import styles from './ThemeExamTab.module.css';

type Props = {
  theme: Theme;
  links: ThemeLinks;
  quiz: Quiz | null;
  /** Mastered themes so far, for the completion banner. */
  progress: { done: number; total: number };
  next: { title: string; href: string } | null;
  doneHref: string;
  onSubmit: (answers: { questionId: string; optionId: string }[]) => Promise<QuizAttemptResult>;
};

function scrollTo(el: HTMLElement | null) {
  el?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  el?.focus({ preventScroll: true });
}

export function ThemeExamTab({ theme, links, quiz, progress, next, doneHref, onSubmit }: Props) {
  const { exam, title } = theme;
  const [started, setStarted] = useState(false);
  const quizRef = useRef<HTMLElement>(null);
  const modelRef = useRef<HTMLElement>(null);
  const lower = title.toLowerCase();

  if (!exam.question && !quiz) return <p className={shared.empty}>Exam focus for {title} arrives with the AI import.</p>;

  function start() {
    setStarted(true);
    // Wait a frame so the quiz exists before scrolling to it.
    requestAnimationFrame(() => scrollTo(quizRef.current));
  }

  return (
    <div className={styles.stack}>
      <div className={styles.grid}>
        <div className={styles.main}>
          {exam.question ? (
            <section className={`${shared.card} ${styles.question}`} aria-labelledby="theme-exam-heading">
              <div className={styles.questionArt}>
                <ArtImage src={theme.imageUrl} />
              </div>
              <div className={styles.questionBody}>
                <div className={styles.questionHead}>
                  <h2 id="theme-exam-heading" className={shared.title}>
                    <IoSchoolOutline aria-hidden />
                    GCSE Exam Question
                  </h2>
                  {exam.board || exam.marks ? (
                    <span className={styles.board}>
                      {exam.board}
                      {exam.marks ? ` (${exam.marks} marks)` : ''}
                    </span>
                  ) : null}
                </div>
                <p className={`${shared.quote} ${styles.questionText}`}>“{exam.question}”</p>
                <div className={styles.actions}>
                  {exam.extractSceneKey ? (
                    <Link to={links.scene(exam.extractSceneKey)} className={shared.button}>
                      <IoDocumentTextOutline aria-hidden />
                      Read the Extract
                    </Link>
                  ) : null}
                  {exam.modelParagraph ? (
                    <button type="button" className={shared.button} onClick={() => scrollTo(modelRef.current)}>
                      <IoEyeOutline aria-hidden />
                      View Model Answer
                    </button>
                  ) : null}
                </div>
              </div>
            </section>
          ) : null}

          {exam.stronger ? (
            <StrongerAnswer
              headingId="theme-stronger-heading"
              title="Make It Stronger"
              lead="See how to improve a basic response into a high-level answer."
              basic={exam.stronger.basic}
              stronger={exam.stronger.stronger}
              why={exam.stronger.why}
            />
          ) : null}

          {exam.modelParagraph || exam.takeaways.length > 0 ? (
            <div className={styles.modelRow}>
              {exam.modelParagraph ? (
                <section
                  ref={modelRef}
                  tabIndex={-1}
                  className={`${shared.card} ${styles.model}`}
                  aria-labelledby="theme-model-heading"
                >
                  <h2 id="theme-model-heading" className={shared.title}>
                    <IoRibbonOutline aria-hidden />
                    Model Paragraph <span className={styles.level}>(High-Level)</span>
                  </h2>
                  <p className={styles.modelText}>“{exam.modelParagraph}”</p>
                </section>
              ) : null}
              {exam.takeaways.length > 0 ? (
                <section className={shared.card} aria-labelledby="theme-takeaways-heading">
                  <h2 id="theme-takeaways-heading" className={shared.title}>
                    <IoStarOutline aria-hidden />
                    Key Takeaways
                  </h2>
                  <ul className={styles.takeaways}>
                    {exam.takeaways.map((point) => (
                      <li key={point}>
                        <IoCheckmarkCircle aria-hidden />
                        {point}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}
            </div>
          ) : null}
        </div>

        {quiz ? (
          <QuizPreview quiz={quiz} lead={`Check your understanding of ${lower}.`} started={started} onStart={start} />
        ) : null}
      </div>

      {quiz && started ? (
        <QuickCheck
          ref={quizRef}
          key={quiz.key}
          quiz={quiz}
          subject={title}
          completeTitle={`${title} Mastered!`}
          progressNote={`Themes Progress ${progress.done} / ${progress.total}`}
          imageUrl={theme.imageUrl}
          next={next ? { text: `Explore ${next.title} next.`, cta: `Next Theme: ${next.title}`, href: next.href } : null}
          doneHref={doneHref}
          onSubmit={onSubmit}
        />
      ) : null}
    </div>
  );
}
