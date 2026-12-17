import { useEffect, useRef, useState } from 'react';
import type { IconType } from 'react-icons';
import {
  IoArrowBack,
  IoArrowForward,
  IoCheckmark,
  IoCheckmarkCircle,
  IoCloseCircle,
  IoDocumentTextOutline,
  IoExitOutline,
  IoExtensionPuzzleOutline,
  IoInformationCircleOutline,
  IoPause,
  IoPencilOutline,
  IoPlay,
  IoRefresh,
  IoRocketOutline,
  IoSparkles,
  IoStar,
  IoTrophy,
  IoVideocamOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../ui/cx';
import type { DemoLesson, Question } from './demoLessons';
import s from './LessonDemo.module.css';

type StepKey = 'overview' | 'watch' | 'read' | 'practice' | 'quiz';

const STEPS: { key: StepKey; label: string; title: string; Icon: IconType }[] = [
  { key: 'overview', label: 'Overview', title: 'Lesson Overview', Icon: IoInformationCircleOutline },
  { key: 'watch', label: 'Watch Video', title: 'Watch the Explainer', Icon: IoVideocamOutline },
  { key: 'read', label: 'Read Slides', title: 'Lesson Slides', Icon: IoDocumentTextOutline },
  { key: 'practice', label: 'Practice', title: 'Practice Time', Icon: IoPencilOutline },
  { key: 'quiz', label: 'Quick Quiz', title: 'Quick Quiz', Icon: IoExtensionPuzzleOutline },
];

const SCENE_MS = 3800;
const SIGNUP = '/signup';

/** One question at a time: pick, see if it was right, read why. Practice lets you try again. */
function QuestionCard({
  question,
  index,
  total,
  retry,
  onAnswered,
}: {
  question: Question;
  index: number;
  total: number;
  retry: boolean;
  onAnswered: (correct: boolean) => void;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const answered = picked !== null && (!retry || picked === question.answer);
  const correct = picked === question.answer;

  const pick = (option: number) => {
    if (answered) return;
    setPicked(option);
    if (!retry || option === question.answer) onAnswered(option === question.answer);
  };

  return (
    <div className={s.question}>
      <p className={s.questionCount}>
        Question {index + 1} of {total}
      </p>
      <h3 className={s.questionPrompt}>{question.prompt}</h3>
      <div className={s.options} role="group" aria-label="Answers">
        {question.options.map((option, i) => {
          const state =
            picked === null
              ? ''
              : i === question.answer && answered
                ? s.optionRight
                : i === picked
                  ? s.optionWrong
                  : '';
          return (
            <button
              key={option}
              type="button"
              className={cx(s.option, state)}
              onClick={() => pick(i)}
              disabled={answered}
              aria-pressed={picked === i}
            >
              <span className={s.optionLetter} aria-hidden>
                {String.fromCharCode(65 + i)}
              </span>
              <span>{option}</span>
              {state === s.optionRight ? <IoCheckmarkCircle className={s.optionMark} aria-hidden /> : null}
              {state === s.optionWrong ? <IoCloseCircle className={s.optionMark} aria-hidden /> : null}
            </button>
          );
        })}
      </div>
      {picked !== null ? (
        <p className={cx(s.feedback, correct ? s.feedbackRight : s.feedbackWrong)} role="status">
          <strong>{correct ? 'Correct! ' : retry ? 'Not quite. Have another go! ' : 'Not quite. '}</strong>
          {correct || !retry ? question.explanation : null}
        </p>
      ) : null}
    </div>
  );
}

/** The explainer: scenes that play one after another, with a caption, like a short video. */
function Explainer({ lesson, onEnded }: { lesson: DemoLesson; onEnded: () => void }) {
  const [scene, setScene] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [ended, setEnded] = useState(false);
  const last = lesson.video.length - 1;
  const endedRef = useRef(onEnded);
  endedRef.current = onEnded;

  useEffect(() => {
    if (!playing) return undefined;
    const timer = window.setTimeout(() => {
      if (scene >= last) {
        setPlaying(false);
        setEnded(true);
        endedRef.current();
      } else {
        setScene((n) => n + 1);
      }
    }, SCENE_MS);
    return () => window.clearTimeout(timer);
  }, [playing, scene, last]);

  const toggle = () => {
    if (ended) {
      setScene(0);
      setEnded(false);
      setPlaying(true);
      return;
    }
    setPlaying((p) => !p);
  };

  const current = lesson.video[scene];
  return (
    <div className={s.player}>
      <div className={cx(s.screen, s[`tone_${lesson.tone}`])}>
        <span key={scene} className={s.screenEmoji} aria-hidden>
          {current.emoji}
        </span>
        <p key={`c${scene}`} className={s.caption} aria-live="polite">
          {current.caption}
        </p>
        {!playing && !ended && scene === 0 ? (
          <button type="button" className={s.bigPlay} onClick={toggle} aria-label="Play the explainer">
            <IoPlay aria-hidden />
          </button>
        ) : null}
      </div>
      <div className={s.controls}>
        <button type="button" className={s.control} onClick={toggle} aria-label={ended ? 'Replay' : playing ? 'Pause' : 'Play'}>
          {ended ? <IoRefresh aria-hidden /> : playing ? <IoPause aria-hidden /> : <IoPlay aria-hidden />}
        </button>
        <div className={s.segments} aria-hidden>
          {lesson.video.map((v, i) => (
            <span
              key={v.caption}
              className={cx(s.segment, i < scene && s.segmentDone, i === scene && (playing ? s.segmentPlaying : s.segmentDone))}
            />
          ))}
        </div>
        <span className={s.sceneCount}>
          {scene + 1} / {lesson.video.length}
        </span>
      </div>
    </div>
  );
}

function Slides({ lesson }: { lesson: DemoLesson }) {
  const [index, setIndex] = useState(0);
  const slide = lesson.slides[index];
  return (
    <div className={s.slides}>
      <article className={s.slide} aria-roledescription="slide" aria-label={`Slide ${index + 1} of ${lesson.slides.length}`}>
        <header className={s.slideBanner}>
          <h3>{slide.heading}</h3>
          <span className={s.slideBrand}>Resourceful Learning</span>
        </header>
        <div className={s.slideBody}>
          <div className={cx(s.slideScene, s[`tone_${lesson.tone}`])} aria-hidden>
            {lesson.scene.map((e) => (
              <span key={e}>{e}</span>
            ))}
          </div>
          <div className={s.slideCopy}>
            <p className={s.slideText}>{slide.text}</p>
            <ul className={s.slideIcons}>
              {slide.icons.map((icon) => (
                <li key={icon.label}>
                  <span className={s.slideIcon} aria-hidden>
                    {icon.emoji}
                  </span>
                  <span>{icon.label}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </article>
      <div className={s.slideNav}>
        <button type="button" className={s.ghost} onClick={() => setIndex((i) => i - 1)} disabled={index === 0}>
          <IoArrowBack aria-hidden /> Previous slide
        </button>
        <span className={s.dots} aria-hidden>
          {lesson.slides.map((sl, i) => (
            <i key={sl.heading} className={cx(i === index && s.dotOn)} />
          ))}
        </span>
        <button
          type="button"
          className={s.ghost}
          onClick={() => setIndex((i) => i + 1)}
          disabled={index === lesson.slides.length - 1}
        >
          Next slide <IoArrowForward aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** A set of questions, one at a time. Resolves with the number right once all are answered. */
function QuestionSet({
  questions,
  retry,
  onDone,
  doneLabel,
}: {
  questions: Question[];
  retry: boolean;
  onDone: (score: number) => void;
  doneLabel: string;
}) {
  const [index, setIndex] = useState(0);
  const [answered, setAnswered] = useState(false);
  const [score, setScore] = useState(0);
  const last = index === questions.length - 1;

  return (
    <div className={s.questionSet}>
      <QuestionCard
        key={index}
        question={questions[index]}
        index={index}
        total={questions.length}
        retry={retry}
        onAnswered={(correct) => {
          setAnswered(true);
          if (correct) setScore((n) => n + 1);
        }}
      />
      <div className={s.rowEnd}>
        <button
          type="button"
          className={s.primary}
          disabled={!answered}
          onClick={() => {
            if (last) {
              onDone(score);
              return;
            }
            setIndex((i) => i + 1);
            setAnswered(false);
          }}
        >
          {last ? doneLabel : 'Next question'} <IoArrowForward aria-hidden />
        </button>
      </div>
    </div>
  );
}

function Complete({ lesson, score, onAgain, onExit }: { lesson: DemoLesson; score: number; onAgain: () => void; onExit: () => void }) {
  const total = lesson.quiz.length;
  const mastered = score >= total - 1;
  return (
    <section className={s.complete} aria-labelledby="quest-complete">
      <div className={s.confetti} aria-hidden>
        {Array.from({ length: 14 }, (_, i) => (
          <i key={i} />
        ))}
      </div>
      <img className={s.completeMascot} src="/images/assistant/mascot.webp" alt="" />
      <div className={s.completeTrophy} aria-hidden>
        <IoTrophy />
        <span>RL</span>
      </div>
      <div className={s.completeCopy}>
        <span className={s.completeTick} aria-hidden>
          <IoCheckmark />
        </span>
        <h2 id="quest-complete" className={s.completeTitle}>
          {mastered ? 'Quest Complete!' : 'Great effort!'}
        </h2>
        <p className={s.completeLead}>
          {mastered ? (
            <>
              You’ve <span className={s.underline}>mastered</span> {lesson.title}!
            </>
          ) : (
            <>You finished the quest. One more go and you’ll master it!</>
          )}
        </p>
        <p className={s.score}>
          Quiz score: <strong>{score}</strong> / {total}
        </p>
        <div className={s.loved}>
          <IoStar className={s.lovedStar} aria-hidden />
          <strong>Loved this lesson?</strong>
          <span>
            There are hundreds more topics, challenges and rewards waiting for you inside Resourceful Learning!
          </span>
        </div>
        <Link to={SIGNUP} className={s.joinBig}>
          <IoSparkles aria-hidden /> Join Resourceful Learning <IoArrowForward aria-hidden />
        </Link>
        <div className={s.completeActions}>
          {mastered ? null : (
            <button type="button" className={s.ghost} onClick={onAgain}>
              <IoRefresh aria-hidden /> Try the quiz again
            </button>
          )}
          <button type="button" className={s.ghost} onClick={onExit}>
            <IoRefresh aria-hidden /> Try Another Topic
          </button>
        </div>
      </div>
    </section>
  );
}

/**
 * The free lesson: the same Skills Quest steps a member takes (Overview, Watch, Read, Practice,
 * Quiz, then the mastery screen), in miniature and without signing up.
 */
export function LessonDemo({ lesson, onExit }: { lesson: DemoLesson; onExit: () => void }) {
  const [step, setStep] = useState<StepKey>('overview');
  const [done, setDone] = useState<Set<StepKey>>(new Set());
  const [quizScore, setQuizScore] = useState<number | null>(null);
  const [quizRun, setQuizRun] = useState(0);
  const panelRef = useRef<HTMLDivElement>(null);

  const markDone = (key: StepKey) => setDone((d) => new Set(d).add(key));
  const go = (key: StepKey) => {
    setStep(key);
    panelRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' });
  };
  const next = (from: StepKey) => {
    markDone(from);
    const i = STEPS.findIndex((st) => st.key === from);
    if (i < STEPS.length - 1) go(STEPS[i + 1].key);
  };

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, []);

  const mastery = Math.round((done.size / STEPS.length) * 100);
  const current = STEPS.find((st) => st.key === step)!;

  if (quizScore !== null) {
    return (
      <div className={s.demo}>
        <DemoBar onExit={onExit} />
        <Complete
          lesson={lesson}
          score={quizScore}
          onAgain={() => {
            setQuizScore(null);
            setQuizRun((n) => n + 1);
            setStep('quiz');
          }}
          onExit={onExit}
        />
      </div>
    );
  }

  return (
    <div className={s.demo}>
      <DemoBar onExit={onExit} />

      <div className={s.titleRow}>
        <div>
          <p className={s.crumbs}>
            <span className={s.crumbSubject}>{lesson.subject}</span> / {lesson.unit}
          </p>
          <h1 className={s.lessonTitle}>{lesson.title}</h1>
          <p className={s.lessonYear}>{lesson.year}</p>
        </div>
        <button type="button" className={s.quickQuiz} onClick={() => go('quiz')}>
          <IoExtensionPuzzleOutline aria-hidden /> Quick Quiz
        </button>
      </div>

      <div className={s.layout}>
        <aside className={s.side}>
          <nav aria-label="Lesson steps">
            <ol className={s.stepList}>
              {STEPS.map(({ key, label, Icon }) => (
                <li key={key}>
                  <button
                    type="button"
                    className={cx(s.stepButton, step === key && s.stepOn)}
                    aria-current={step === key ? 'step' : undefined}
                    onClick={() => go(key)}
                  >
                    <Icon aria-hidden />
                    <span>{label}</span>
                    {done.has(key) ? <IoCheckmarkCircle className={s.stepDone} aria-label="done" /> : step === key ? <i className={s.stepDot} aria-hidden /> : null}
                  </button>
                </li>
              ))}
            </ol>
          </nav>
          <div className={s.mastery}>
            <p className={s.masteryTitle}>
              <IoTrophy aria-hidden /> Mastery
            </p>
            <progress className={s.masteryBar} max={100} value={mastery} aria-label={`Mastery ${mastery}%`} />
            <p className={s.masteryText}>{mastery === 0 ? 'Not yet tested' : `${mastery}% of the quest done`}</p>
          </div>
        </aside>

        <section ref={panelRef} className={s.panel} aria-labelledby="step-title">
          <header className={s.panelHead}>
            <span className={s.panelIcon} aria-hidden>
              <current.Icon />
            </span>
            <h2 id="step-title" className={s.panelTitle}>
              {current.title}
            </h2>
          </header>

          {step === 'overview' ? (
            <div className={s.overview}>
              <div className={cx(s.overviewArt, s[`tone_${lesson.tone}`])} aria-hidden>
                {lesson.scene.map((e) => (
                  <span key={e}>{e}</span>
                ))}
              </div>
              <div>
                <h3 className={s.overviewHead}>In this lesson you will:</h3>
                <ul className={s.overviewList}>
                  {lesson.overview.map((point) => (
                    <li key={point}>
                      <IoCheckmarkCircle aria-hidden />
                      {point}
                    </li>
                  ))}
                </ul>
                <button type="button" className={s.primary} onClick={() => next('overview')}>
                  Start: watch the video <IoArrowForward aria-hidden />
                </button>
              </div>
            </div>
          ) : null}

          {step === 'watch' ? (
            <>
              <Explainer lesson={lesson} onEnded={() => markDone('watch')} />
              <div className={s.rowEnd}>
                <button type="button" className={s.primary} onClick={() => next('watch')}>
                  Next: read the slides <IoArrowForward aria-hidden />
                </button>
              </div>
            </>
          ) : null}

          {step === 'read' ? (
            <>
              <Slides lesson={lesson} />
              <div className={s.rowEnd}>
                <button type="button" className={s.primary} onClick={() => next('read')}>
                  Next: practise <IoArrowForward aria-hidden />
                </button>
              </div>
            </>
          ) : null}

          {step === 'practice' ? (
            <QuestionSet questions={lesson.practice} retry doneLabel="Next: take the quiz" onDone={() => next('practice')} />
          ) : null}

          {step === 'quiz' ? (
            <QuestionSet
              key={quizRun}
              questions={lesson.quiz}
              retry={false}
              doneLabel="See my result"
              onDone={(score) => {
                markDone('quiz');
                setQuizScore(score);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          ) : null}

          <p className={s.hint}>
            <IoRocketOutline aria-hidden />
            Follow the steps on the left: watch the video, read the slides, practise, take the quiz and become a master!
          </p>
        </section>
      </div>
    </div>
  );
}

function DemoBar({ onExit }: { onExit: () => void }) {
  return (
    <div className={s.bar}>
      <div className={s.barLeft}>
        <img className={s.barFace} src="/images/assistant/face.webp" alt="" />
        <span className={s.barPill}>
          <IoSparkles aria-hidden /> Skills Quest
        </span>
        <span className={s.barCopy}>
          <strong>
            You’re on a <em>Skills Quest!</em>
          </strong>
          <span>Follow the steps, build your understanding and master the topic!</span>
        </span>
      </div>
      <div className={s.barRight}>
        <button type="button" className={s.exit} onClick={onExit}>
          <IoExitOutline aria-hidden /> Exit Demo
        </button>
        <Link to={SIGNUP} className={s.join}>
          <IoStar aria-hidden /> Join Resourceful Learning
        </Link>
      </div>
    </div>
  );
}
