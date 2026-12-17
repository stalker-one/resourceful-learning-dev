import { useState } from 'react';
import { IoArrowBack, IoArrowForward, IoCheckmarkDone, IoClose } from 'react-icons/io5';
import { cx } from '../../../ui/cx';
import { Button } from '../kit';
import { PHASE_LABELS, startTimes } from '../plannerLib';
import { LessonChunks } from './LessonChunks';
import { TimedText } from './TimedText';
import type { LessonView } from '../types';
import p from '../pages/Planner.module.css';

/**
 * The simplified Teach view (slide 21): the goal, then one part of the lesson at a time with
 * what to say and how to check understanding, in large type for the front of the classroom.
 */
export function TeachView({ lesson, onClose, onTaught }: { lesson: LessonView; onClose: () => void; onTaught: () => void }) {
  const [at, setAt] = useState(0);
  const plan = lesson.plan;
  if (!plan) return null;
  const starts = startTimes(plan);
  const last = plan.sequence.length - 1;

  return (
    <section className={p.teach} aria-label="Teach view">
      <div className={p.reviewHead}>
        <div>
          <h2 className={p.reviewTitle}>{plan.overview.title}</h2>
          <p className={p.reviewMeta}>{[lesson.className, `${lesson.duration} min`].filter(Boolean).join(' · ')}</p>
        </div>
        <div className={p.reviewActions}>
          <Button variant="outline" icon={<IoClose aria-hidden="true" />} onClick={onClose}>Close teach view</Button>
          {lesson.status !== 'taught' ? (
            <Button variant="primary" icon={<IoCheckmarkDone aria-hidden="true" />} onClick={onTaught}>Mark as taught</Button>
          ) : null}
        </div>
      </div>
      <p className={p.teachGoal}>{lesson.goal || plan.overview.learningObjectives[0]}</p>
      <ol className={p.steps}>
        {plan.sequence.map((step, index) => {
          const script = plan.teacherScript[index];
          return (
            <li key={`${step.phase}-${index}`}>
              <article className={cx(p.teachStep, index === at && p.teachStepOn)} aria-current={index === at ? 'step' : undefined}>
                <div className={p.teachClock}>
                  {starts[index]}′<span>{step.minutes} min · {PHASE_LABELS[step.phase]}</span>
                </div>
                <div>
                  <h3>{step.title}</h3>
                  <TimedText label="You" text={step.teacherDoes} />
                  <TimedText label="Pupils" text={step.pupilsDo} />
                  {index === at && script?.script ? <TimedText text={script.script} /> : null}
                  {step.checkForUnderstanding ? <p className={p.check}>Check: {step.checkForUnderstanding}</p> : null}
                  {index === at ? <LessonChunks chunks={step.chunks} teaching /> : null}
                </div>
              </article>
            </li>
          );
        })}
      </ol>
      <div className={p.footer}>
        <Button variant="outline" disabled={at === 0} icon={<IoArrowBack aria-hidden="true" />} onClick={() => setAt((value) => Math.max(0, value - 1))}>
          Previous part
        </Button>
        <span className={p.spacer} />
        <Button variant="primary" disabled={at >= last} trailing={<IoArrowForward aria-hidden="true" />} onClick={() => setAt((value) => Math.min(last, value + 1))}>
          Next part
        </Button>
      </div>
    </section>
  );
}
