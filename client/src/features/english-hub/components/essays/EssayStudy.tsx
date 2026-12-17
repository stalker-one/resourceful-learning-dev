import { useEffect, useRef } from 'react';
import { IoArrowForward, IoCheckmark, IoChevronBack, IoPlaySkipForward } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import { useStudyQuiz } from '../../hooks/useStudyData';
import type { EssayPlan } from '../../types';
import { QuickCheck } from '../quiz/QuickCheck';
import shared from '../study/shared.module.css';
import { ArgumentStep, ParagraphStep, PlanStep, UnderstandStep } from './EssaySteps';
import styles from './Essays.module.css';
import { ESSAY_STEPS, type EssayStep } from './steps';

type Props = {
  slug: string;
  essay: EssayPlan;
  step: EssayStep;
  essayHref: (key: string, step?: EssayStep) => string;
  backHref: string;
};

/** One guided essay: a five-step stepper, the step itself, and a "Next:" bar to move on. */
export function EssayStudy({ slug, essay, step, essayHref, backHref }: Props) {
  const { quiz, submit } = useStudyQuiz(slug, essay.quizKey);
  const index = ESSAY_STEPS.findIndex((s) => s.key === step);
  const stepperRef = useRef<HTMLOListElement>(null);

  // On phones the stepper scrolls sideways; keep the current step in view without moving the page.
  useEffect(() => {
    const list = stepperRef.current;
    const current = list?.querySelector<HTMLElement>('[aria-current="step"]');
    if (list && current && list.scrollWidth > list.clientWidth) {
      list.scrollLeft = current.offsetLeft - list.offsetLeft - 16;
    }
  }, [step]);
  const next = ESSAY_STEPS[index + 1];
  const extractHref = essay.extractSceneKey
    ? `/english-hub/${slug}/full-text?scene=${encodeURIComponent(essay.extractSceneKey)}`
    : null;

  return (
    <>
      <nav className={styles.crumbs} aria-label="Essay Studio">
        <Link to={backHref} className={styles.back}>
          <IoChevronBack aria-hidden />
          All Essay Questions
        </Link>
      </nav>

      <ol ref={stepperRef} className={styles.stepper} aria-label={`${essay.title} essay steps`}>
        {ESSAY_STEPS.map((s, i) => {
          const done = i < index;
          const current = i === index;
          return (
            <li key={s.key}>
              <Link
                to={essayHref(essay.key, s.key)}
                className={cx(styles.stepLink, current && styles.stepCurrent, done && styles.stepDone)}
                aria-current={current ? 'step' : undefined}
              >
                <span className={styles.stepNumber} aria-hidden>
                  {done ? <IoCheckmark /> : i + 1}
                </span>
                {s.label}
              </Link>
            </li>
          );
        })}
      </ol>

      {step === 'understand' ? <UnderstandStep essay={essay} extractHref={extractHref} /> : null}
      {step === 'argument' ? <ArgumentStep essay={essay} /> : null}
      {step === 'paragraph' ? <ParagraphStep essay={essay} /> : null}
      {step === 'plan' ? <PlanStep essay={essay} practiseHref={essayHref(essay.key, 'practise')} /> : null}
      {step === 'practise' ? (
        quiz ? (
          <QuickCheck
            key={quiz.key}
            quiz={quiz}
            subject={`${essay.title} Essay Skills`}
            completeTitle="Essay Skills Checked!"
            progressNote="Essay Added to Progress"
            imageUrl={essay.imageUrl}
            next={{ text: 'Next: Pick another essay question', cta: 'All Essay Questions', href: backHref }}
            doneHref={backHref}
            onSubmit={submit}
          />
        ) : (
          <p className={shared.empty}>The essay skills quiz for this question is on its way.</p>
        )
      ) : null}

      {next ? (
        <div className={styles.nextBar}>
          <IoPlaySkipForward aria-hidden className={styles.nextIcon} />
          <p className={styles.nextText}>
            <strong>Next: {next.label}</strong>
            <span>{next.heroLead}</span>
          </p>
          <Link to={essayHref(essay.key, next.key)} className={shared.primary}>
            Continue
            <IoArrowForward aria-hidden />
          </Link>
        </div>
      ) : null}
    </>
  );
}
