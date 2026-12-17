import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { IoArrowBack, IoCheckmarkCircle, IoCloudOfflineOutline, IoLocate, IoTrendingUpOutline } from 'react-icons/io5';
import { loginPathFor, useSession } from '../../../core/session';
import { Button, ButtonLink, EmptyState, SkeletonText } from '../../../ui';
import { cx } from '../../../ui/cx';
import { getOptions, getSpec } from '../api';
import { QUALIFICATIONS } from '../choices';
import { Calculator } from '../components/Calculator';
import { CoursePicker, type Course } from '../components/CoursePicker';
import styles from '../components/TargetGrade.module.css';
import type { BoardOption, SpecDetail, TierCode } from '../types';

function Hero() {
  return (
    <header className={styles.hero}>
      <div className={styles.heroCopy}>
        <Link to="/tools" className={styles.back}>
          <IoArrowBack aria-hidden />
          Tools & Games
        </Link>
        <h1 className={styles.heroTitle}>
          Grade Target
          <IoLocate aria-hidden />
        </h1>
        <p className={styles.heroQuestion}>What marks do I need to reach my target grade?</p>
        <ul className={styles.ticks}>
          {['Official exam board data', 'AQA, OCR and Pearson Edexcel', 'GCSE, A level and AS'].map((t) => (
            <li key={t}>
              <IoCheckmarkCircle aria-hidden />
              {t}
            </li>
          ))}
        </ul>
        <nav className={styles.anchors} aria-label="About Grade Target">
          <a href="#how-it-works">How it works</a>
          <a href="#grade-boundaries">Grade boundaries</a>
          <a href="#faqs">FAQs</a>
        </nav>
      </div>
    </header>
  );
}

function Stepper({ step }: { step: 1 | 2 }) {
  return (
    <ol className={styles.stepper} aria-label="Steps">
      <li className={cx(styles.step, styles.stepOn)} aria-current={step === 1 ? 'step' : undefined}>
        <span className={styles.stepNum}>1</span>
        Choose your course
      </li>
      <li aria-hidden className={cx(styles.stepLine, step === 2 && styles.stepLineDone)} />
      <li className={cx(styles.step, step === 2 && styles.stepOn)} aria-current={step === 2 ? 'step' : undefined}>
        <span className={styles.stepNum}>2</span>
        Calculate your grade
      </li>
    </ol>
  );
}

/** How it works, where the numbers come from, and the questions learners ask. */
function About() {
  return (
    <div className={styles.info}>
      <section id="how-it-works" className={cx(styles.panel, styles.infoBlock)} aria-labelledby="tg-how">
        <h2 id="tg-how">How it works</h2>
        <ol className={styles.how}>
          <li>
            <strong>Choose your course</strong>
            <span>Your qualification, exam board, subject and tier. The papers and their marks come with it.</span>
          </li>
          <li>
            <strong>Add your marks</strong>
            <span>Enter the papers you have sat. Papers still to come stay as Upcoming: they are never counted as zero.</span>
          </li>
          <li>
            <strong>See what you need</strong>
            <span>Your target’s total, the marks still needed on each paper left, or the grade your marks would earn.</span>
          </li>
        </ol>
      </section>

      <section id="grade-boundaries" className={cx(styles.panel, styles.infoBlock)} aria-labelledby="tg-gb">
        <h2 id="tg-gb">About grade boundaries</h2>
        <p>
          After every exam series the boards publish grade boundaries: the total marks each grade took. Your grade comes from your total across all your papers
          (weighted where a board weights a paper), compared with those boundaries. A paper’s own boundaries are only what a learner at that grade typically
          scored on it.
        </p>
        <p>
          Grade Target uses the boards’ own June tables for AQA, OCR and Pearson Edexcel, from 2024 to 2026. Boundaries move a little every year, so your results
          here are <strong>estimates, not guaranteed grades</strong>. Aim a few marks above them.
        </p>
      </section>

      <section id="faqs" className={cx(styles.panel, styles.infoBlock)} aria-labelledby="tg-faqs">
        <h2 id="tg-faqs">FAQs</h2>
        <div className={styles.faqs}>
          <details>
            <summary>Where do I find my exam board and course code?</summary>
            <p>On your exam timetable or statement of entry: each exam lists its board and a code such as 8300 (AQA), J560 (OCR) or 1MA1 (Pearson Edexcel).</p>
          </details>
          <details>
            <summary>Do I need the same grade on every paper?</summary>
            <p>No. The board adds your papers up, so doing better on one paper means you need less on another. The marks per paper are one way to get there.</p>
          </details>
          <details>
            <summary>Why choose past years’ boundaries?</summary>
            <p>Next year’s boundaries are not known until after the exams. Comparing a few years shows how much they move, so you can aim a little higher.</p>
          </details>
          <details>
            <summary>What about IGCSE and Eduqas?</summary>
            <p>They are coming. We add a board or qualification only once its boundaries are checked against the board’s own files.</p>
          </details>
        </div>
      </section>
    </div>
  );
}

type Load = { status: 'loading' } | { status: 'ready'; boards: BoardOption[] } | { status: 'error' };

function Tool() {
  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [course, setCourse] = useState<Course | null>(null);
  const [open, setOpen] = useState<{ detail: SpecDetail; tier: TierCode } | null>(null);
  const [yearError, setYearError] = useState('');

  const start = () => {
    setLoad({ status: 'loading' });
    getOptions()
      .then((boards) => {
        setLoad({ status: 'ready', boards });
        const first = boards[0];
        if (first) setCourse({ board: first.key, qualification: first.qualifications[0].key, year: first.qualifications[0].years[0] });
      })
      .catch(() => setLoad({ status: 'error' }));
  };
  useEffect(start, []);

  if (load.status === 'loading') {
    return (
      <div className={cx(styles.panel, styles.notice)} aria-busy="true">
        <SkeletonText lines={5} />
      </div>
    );
  }
  if (load.status === 'error' || !course) {
    return (
      <div className={cx(styles.panel, styles.notice)}>
        <EmptyState
          tone="error"
          icon={<IoCloudOfflineOutline />}
          title="We could not load the grade boundaries"
          description="Check your connection and try again."
          action={<Button onClick={start}>Try again</Button>}
        />
      </div>
    );
  }

  const board = load.boards.find((b) => b.key === (open?.detail.board ?? course.board));
  const qualification = board?.qualifications.find((q) => q.key === (open?.detail.qualification ?? course.qualification));
  const qualificationName = QUALIFICATIONS.find((q) => q.key === qualification?.key)?.name ?? qualification?.name ?? '';

  return (
    <>
      <Stepper step={open ? 2 : 1} />
      {open ? (
        <>
          {yearError ? (
            <p className={styles.formError} role="alert">
              {yearError}
            </p>
          ) : null}
          <Calculator
            key={`${open.detail.board}-${open.detail.qualification}-${open.detail.year}-${open.detail.spec.code}-${open.tier}`}
            detail={open.detail}
            tier={open.tier}
            boardName={board?.name ?? ''}
            qualificationName={qualificationName}
            years={qualification?.years ?? [open.detail.year]}
            onYear={(year) => {
              setYearError('');
              getSpec(open.detail.board, open.detail.qualification, year, open.detail.spec.code)
                .then((detail) => {
                  const tier = detail.spec.tiers.some((t) => t.tier === open.tier) ? open.tier : detail.spec.tiers[0].tier;
                  setOpen({ detail, tier });
                  setCourse({ ...course, year });
                })
                .catch(() => setYearError(`${open.detail.spec.code} has no grade boundaries for June ${year}.`));
            }}
            onChange={() => {
              setYearError('');
              setOpen(null);
            }}
          />
        </>
      ) : (
        <CoursePicker
          boards={load.boards}
          course={course}
          onCourse={setCourse}
          onOpen={(detail, tier) => {
            setOpen({ detail, tier });
            window.scrollTo?.({ top: 0, behavior: 'smooth' });
          }}
        />
      )}
    </>
  );
}


/**
 * Grade Target (#1205, restyled in #1212): the marks each grade took, paper by paper, from the
 * boards' own June grade boundaries, and what a learner still needs for their target.
 */
export default function TargetGradePage() {
  const { status, user } = useSession();
  return (
    <div className={styles.page}>
      <Hero />
      {status === 'loading' ? (
        <div className={cx(styles.panel, styles.notice)} aria-busy="true">
          <SkeletonText lines={5} />
        </div>
      ) : user ? (
        <Tool />
      ) : (
        <div className={cx(styles.panel, styles.notice)}>
          <EmptyState
            icon={<IoTrendingUpOutline />}
            title="Log in to use the calculator"
            description="Pick your exam board and course, and see the marks you need for your target grade."
            action={<ButtonLink to={loginPathFor('/target-grade')}>Log in</ButtonLink>}
          />
        </div>
      )}
      <About />
    </div>
  );
}
