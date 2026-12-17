import { useMemo, useState } from 'react';
import type { IconType } from 'react-icons';
import {
  IoArrowForward,
  IoBarChart,
  IoBookOutline,
  IoCheckbox,
  IoCheckmark,
  IoChevronForward,
  IoDocumentTextOutline,
  IoFlaskOutline,
  IoFlash,
  IoHomeOutline,
  IoLayers,
  IoPencil,
  IoPeople,
  IoPlay,
  IoReader,
  IoSchoolOutline,
  IoShieldCheckmark,
  IoTrophy,
  IoLocate,
} from 'react-icons/io5';
import { Link, useSearchParams } from 'react-router-dom';
import { cx } from '../ui/cx';
import { LessonDemo } from './how-it-works/LessonDemo';
import { STAGES, findLesson, lessonsFor, type StageKey } from './how-it-works/demoLessons';
import s from './how-it-works/HowItWorks.module.css';

const QUEST_STEPS: { label: string; Icon: IconType; tone: string; detail: string }[] = [
  { label: 'Watch', Icon: IoPlay, tone: s.stepRed, detail: 'A short explainer brings the topic to life.' },
  { label: 'Read', Icon: IoReader, tone: s.stepViolet, detail: 'Clear slides with the key facts and pictures.' },
  { label: 'Practice', Icon: IoPencil, tone: s.stepOrange, detail: 'Questions with instant feedback, and another go when it’s wrong.' },
  { label: 'Quiz', Icon: IoCheckbox, tone: s.stepGreen, detail: 'A quick quiz shows what has really stuck.' },
  { label: 'Master', Icon: IoTrophy, tone: s.stepGold, detail: 'Earn the topic’s trophy, XP and a place on the leaderboard.' },
];

const STAGE_ICONS: Record<StageKey, IconType> = {
  primary: IoHomeOutline,
  ks3: IoSchoolOutline,
  gcse: IoDocumentTextOutline,
  alevel: IoFlaskOutline,
};

const FEATURES: { label: string; Icon: IconType; tone: string }[] = [
  { label: 'Earn rewards', Icon: IoTrophy, tone: s.featGold },
  { label: 'Track progress', Icon: IoBarChart, tone: s.featGreen },
  { label: 'Parent dashboard', Icon: IoPeople, tone: s.featBlue },
  { label: 'Build real understanding', Icon: IoLocate, tone: s.featRed },
];

const HERO_CHIPS: { label: string; Icon: IconType; tone: string }[] = [
  { label: 'Real lessons', Icon: IoCheckmark, tone: s.chipGreen },
  { label: 'UK curriculum', Icon: IoLayers, tone: s.chipBlue },
  { label: 'No sign-up', Icon: IoFlash, tone: s.chipAmber },
];

function scrollToChooser() {
  document.getElementById('choose-year')?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
}

/**
 * How it Works: shows how Resourceful Learning works by letting the visitor try it. Pick a year,
 * take a real-shaped Skills Quest lesson (watch, read, practise, quiz, master) without signing up,
 * then join. `?lesson=<id>` opens the demo, so the browser's Back button leaves it.
 */
export default function HowItWorks() {
  const [params, setParams] = useSearchParams();
  const active = findLesson(params.get('lesson'));
  const [stage, setStage] = useState<StageKey>(active?.stage ?? 'primary');
  const lessons = useMemo(() => lessonsFor(stage), [stage]);
  const [picked, setPicked] = useState<string>(active?.id ?? 'year-1');
  const lesson = lessons.find((l) => l.id === picked) ?? lessons[0];

  const chooseStage = (key: StageKey) => {
    setStage(key);
    setPicked(lessonsFor(key)[0].id);
  };

  const start = (id: string) => setParams({ lesson: id });
  const exit = () => {
    setParams({});
    window.setTimeout(scrollToChooser, 50);
  };

  if (active) {
    return (
      <div className={s.page}>
        <LessonDemo key={active.id} lesson={active} onExit={exit} />
      </div>
    );
  }

  return (
    <div className={s.page}>
      <section className={s.hero} aria-labelledby="how-title">
        <div className={s.heroCopy}>
          <h1 id="how-title" className={s.heroTitle}>
            The smarter way to learn.
            <span className={s.heroLine}>
              <span className={s.heroHighlight}>Experience it</span> for yourself.
            </span>
          </h1>
          <ul className={s.chips} aria-label="What you get">
            {HERO_CHIPS.map(({ label, Icon, tone }) => (
              <li key={label} className={s.chip}>
                <Icon className={tone} aria-hidden />
                {label}
              </li>
            ))}
          </ul>
          <button type="button" className={s.heroCta} onClick={scrollToChooser}>
            Start a Free Lesson <IoArrowForward aria-hidden />
          </button>
        </div>
        <div className={s.heroArt}>
          <span className={s.bubble}>Hi! I’m Riley!</span>
          <img className={s.mascot} src="/images/assistant/mascot.webp" alt="Riley, the Resourceful Learning guide" />
        </div>
      </section>

      <section className={s.quest} aria-labelledby="quest-title">
        <h2 id="quest-title" className={s.questBrand}>
          <IoLayers aria-hidden /> Skills Quest
        </h2>
        <ol className={s.questSteps}>
          {QUEST_STEPS.map(({ label, Icon, tone }, i) => (
            <li key={label} className={s.questItem}>
              <span className={cx(s.questStep, tone)}>
                <Icon aria-hidden />
                {label}
              </span>
              {i < QUEST_STEPS.length - 1 ? <IoChevronForward className={s.questArrow} aria-hidden /> : null}
            </li>
          ))}
        </ol>
      </section>

      <section id="choose-year" className={s.chooser} aria-labelledby="choose-title">
        <h2 id="choose-title" className={s.chooserTitle}>
          Choose your year and start learning.
          <IoArrowForward className={s.chooserArrow} aria-hidden />
        </h2>
        <div className={s.chooserBody}>
          <div className={s.stages} role="tablist" aria-label="Stage">
            {STAGES.map(({ key, label, range }) => {
              const Icon = STAGE_ICONS[key];
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={stage === key}
                  className={cx(s.stage, stage === key && s.stageOn)}
                  onClick={() => chooseStage(key)}
                >
                  <Icon aria-hidden />
                  <span>
                    <strong>{label}</strong>
                    <small>({range})</small>
                  </span>
                </button>
              );
            })}
          </div>
          <div className={s.years} role="group" aria-label="Year">
            {lessons.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-pressed={l.id === lesson.id}
                className={cx(s.year, l.id === lesson.id && s.yearOn)}
                onClick={() => setPicked(l.id)}
              >
                {l.year}
              </button>
            ))}
          </div>
          <article className={s.lessonCard} aria-label={`${lesson.year} ${lesson.subject}: ${lesson.title}`}>
            <button
              type="button"
              className={cx(s.thumb, s[`tone_${lesson.tone}`])}
              onClick={() => start(lesson.id)}
              aria-label={`Play ${lesson.title}`}
            >
              {lesson.scene.slice(0, 2).map((e) => (
                <span key={e} aria-hidden>
                  {e}
                </span>
              ))}
              <span className={s.thumbPlay} aria-hidden>
                <IoPlay />
              </span>
            </button>
            <div className={s.lessonInfo}>
              <p className={s.lessonMeta}>
                {lesson.year} • {lesson.subject}
              </p>
              <h3 className={s.lessonTitle}>{lesson.title}</h3>
              <ul className={s.tags} aria-label="In this lesson">
                <li className={s.tagRed}>
                  <IoPlay aria-hidden /> Video
                </li>
                <li className={s.tagViolet}>
                  <IoBookOutline aria-hidden /> Slides
                </li>
                <li className={s.tagOrange}>
                  <IoPencil aria-hidden /> Practice
                </li>
                <li className={s.tagGreen}>
                  <IoCheckbox aria-hidden /> Quiz
                </li>
              </ul>
            </div>
            <button type="button" className={s.startLesson} onClick={() => start(lesson.id)}>
              Start Lesson <IoArrowForward aria-hidden />
            </button>
          </article>
        </div>
      </section>

      <ul className={s.features} aria-label="Also included">
        {FEATURES.map(({ label, Icon, tone }) => (
          <li key={label} className={s.feature}>
            <Icon className={tone} aria-hidden />
            {label}
          </li>
        ))}
      </ul>

      <section className={s.inside} aria-labelledby="inside-title">
        <p className={s.kicker}>What happens in every lesson</p>
        <h2 id="inside-title" className={s.sectionTitle}>
          Five steps from “new topic” to “mastered”
        </h2>
        <ol className={s.insideSteps}>
          {QUEST_STEPS.map(({ label, Icon, tone, detail }, i) => (
            <li key={label} className={s.insideStep}>
              <span className={cx(s.insideIcon, tone)} aria-hidden>
                <Icon />
              </span>
              <span className={s.insideNumber}>Step {i + 1}</span>
              <strong>{label}</strong>
              <span>{detail}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className={s.grown} aria-labelledby="grown-title">
        <div>
          <p className={s.kicker}>For parents and teachers</p>
          <h2 id="grown-title" className={s.sectionTitle}>
            See every step they take
          </h2>
          <p className={s.grownLead}>
            Each quest feeds the learner’s profile, so you can see what they finished, what they scored and what to
            revise next, from Reception to A-Level.
          </p>
        </div>
        <ul className={s.grownList}>
          <li>
            <IoShieldCheckmark aria-hidden /> Follows the UK National Curriculum
          </li>
          <li>
            <IoBarChart aria-hidden /> Progress and mastery for every topic
          </li>
          <li>
            <IoPeople aria-hidden /> A parent dashboard for the whole family
          </li>
          <li>
            <IoTrophy aria-hidden /> Trophies, XP and streaks that keep them coming back
          </li>
        </ul>
      </section>

      <section className={s.finalCta} aria-labelledby="final-title">
        <img className={s.finalFace} src="/images/assistant/face.webp" alt="" />
        <div>
          <h2 id="final-title" className={s.finalTitle}>
            Ready for the full adventure?
          </h2>
          <p className={s.finalLead}>Hundreds of topics, challenges and rewards are waiting.</p>
        </div>
        <div className={s.finalActions}>
          <button type="button" className={s.finalGhost} onClick={() => start(lesson.id)}>
            <IoPlay aria-hidden /> Try a free lesson
          </button>
          <Link to="/signup" className={s.finalPrimary}>
            Join Resourceful Learning <IoArrowForward aria-hidden />
          </Link>
        </div>
      </section>
    </div>
  );
}
