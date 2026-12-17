import { useRef, useState } from 'react';
import { IoChatbubbleEllipsesOutline, IoLocateOutline, IoStar } from 'react-icons/io5';
import type { Character, Quiz, QuizAttemptResult } from '../../types';
import { QuickCheck } from '../quiz/QuickCheck';
import { QuizPreview } from '../study/QuizPreview';
import shared from '../study/shared.module.css';
import styles from './ExamTab.module.css';

type Props = {
  character: Character;
  quiz: Quiz | null;
  next: { name: string; href: string } | null;
  doneHref: string;
  onSubmit: (answers: { questionId: string; optionId: string }[]) => Promise<QuizAttemptResult>;
};

export function ExamTab({ character, quiz, next, doneHref, onSubmit }: Props) {
  const { exam, name } = character;
  const [started, setStarted] = useState(false);
  const quizRef = useRef<HTMLElement>(null);

  if (!exam.question && !quiz) return <p className={shared.empty}>Exam practice for {name} arrives with the AI import.</p>;

  function start() {
    setStarted(true);
    // Wait a frame so the quiz exists before scrolling to it.
    requestAnimationFrame(() => {
      quizRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
      quizRef.current?.focus({ preventScroll: true });
    });
  }

  return (
    <div className={styles.stack}>
      <div className={styles.grid}>
        <div className={styles.main}>
          {exam.question ? (
            <section className={shared.card} aria-labelledby="exam-question-heading">
              <div className={styles.questionHead}>
                <h2 id="exam-question-heading" className={shared.title}>
                  <IoChatbubbleEllipsesOutline aria-hidden />
                  GCSE-Style Question
                </h2>
                {exam.board ? <span className={styles.board}>{exam.board}</span> : null}
              </div>
              <div className={styles.question}>
                <p className={shared.quote}>“{exam.question}”</p>
                {exam.marks ? <span className={styles.marks}>({exam.marks} marks)</span> : null}
              </div>
            </section>
          ) : null}

          {exam.steps.length > 0 ? (
            <section className={shared.card} aria-labelledby="paragraph-heading">
              <h2 id="paragraph-heading" className={shared.title}>
                <IoLocateOutline aria-hidden />
                Build a Strong Paragraph
              </h2>
              <p className={shared.lead}>A simple structure to help you write a high-level, analytical response.</p>
              <ol className={styles.steps}>
                {exam.steps.map((step, i) => (
                  <li key={step.title} className={styles.step}>
                    <span className={styles.stepNumber} aria-hidden>
                      {i + 1}
                    </span>
                    <span>
                      <span className={styles.stepTitle}>{step.title}</span>
                      <span className={styles.stepText}>{step.text}</span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}

          {exam.modelParagraph ? (
            <section className={`${shared.card} ${styles.model}`} aria-labelledby="model-heading">
              <div>
                <h2 id="model-heading" className={styles.modelTitle}>
                  Model Paragraph (Example)
                </h2>
                <p className={styles.modelText}>“{exam.modelParagraph}”</p>
              </div>
              {exam.modelGrade ? (
                <p className={styles.grade}>
                  <IoStar aria-hidden />
                  {exam.modelGrade}
                </p>
              ) : null}
            </section>
          ) : null}
        </div>

        {quiz ? (
          <QuizPreview quiz={quiz} lead={`Test your understanding of ${name}.`} started={started} onStart={start} />
        ) : null}
      </div>

      {quiz && started ? (
        <QuickCheck
          ref={quizRef}
          key={quiz.key}
          quiz={quiz}
          subject={name}
          completeTitle="Character Study Complete!"
          progressNote={`${name} Added to Progress`}
          imageUrl={character.imageUrl}
          next={next ? { text: `Study ${next.name} next.`, cta: `Next: ${next.name}`, href: next.href } : null}
          doneHref={doneHref}
          onSubmit={onSubmit}
        />
      ) : null}
    </div>
  );
}
