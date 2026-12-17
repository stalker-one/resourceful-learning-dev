import { useMemo, useState } from 'react';
import {
  IoArrowForward,
  IoCheckmarkCircle,
  IoChevronDown,
  IoCloseCircle,
  IoCopyOutline,
  IoLinkOutline,
  IoLocateOutline,
  IoSparklesOutline,
  IoTrophyOutline,
} from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import type { ContextStudy } from '../../types';
import shared from '../study/shared.module.css';
import styles from './Context.module.css';
import { useTextWords } from '../../content/wording';

type Props = {
  exam: ContextStudy['exam'];
  quizHref: string;
  essaysHref: string;
};

/** Context in Your Exam: weak vs strong context, a point builder, tips and phrase starters. */
export function ContextExam({ exam, quizHref, essaysHref }: Props) {
  const words = useTextWords();
  const { builder } = exam;
  const first = builder.points[0];
  const [moment, setMoment] = useState(first?.moment ?? builder.moments[0]?.key ?? '');
  const [context, setContext] = useState(first?.context ?? builder.contexts[0]?.key ?? '');
  const [link, setLink] = useState(first?.link ?? builder.links[0]?.key ?? '');
  const [copied, setCopied] = useState(false);

  /** The written point for these three choices, or the closest one sharing the moment and context. */
  const point = useMemo(() => {
    const exact = builder.points.find((p) => p.moment === moment && p.context === context && p.link === link);
    return exact ?? builder.points.find((p) => p.moment === moment && p.context === context) ?? null;
  }, [builder.points, moment, context, link]);

  async function copy() {
    if (!point) return;
    try {
      await navigator.clipboard.writeText(point.text);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  const selects = [
    { label: `Choose a Moment from the ${words.Work}`, value: moment, set: setMoment, options: builder.moments },
    { label: 'Pick the Relevant Context', value: context, set: setContext, options: builder.contexts },
    { label: 'Make the Connection', value: link, set: setLink, options: builder.links },
  ];

  return (
    <>
      <div className={styles.examTop}>
        <section className={shared.card} aria-labelledby="ctx-stronger">
          <h2 id="ctx-stronger" className={shared.title}>
            <IoLocateOutline aria-hidden />
            Make It Stronger
          </h2>
          <p className={shared.lead}>See how to turn simple context into a high-scoring analysis.</p>
          <div className={styles.pairs}>
            {exam.stronger.map((pair) => (
              <div key={pair.basic} className={styles.pair}>
                <div className={styles.basic}>
                  <p className={styles.answerLabel}>
                    <IoCloseCircle aria-hidden />
                    Basic Answer
                  </p>
                  <p className={styles.answerText}>“{pair.basic}”</p>
                </div>
                <span className={styles.pairArrow} aria-hidden>
                  <IoArrowForward />
                </span>
                <div className={styles.strong}>
                  <p className={styles.answerLabel}>
                    <IoCheckmarkCircle aria-hidden />
                    Stronger Answer
                  </p>
                  <p className={styles.answerText}>{pair.stronger}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className={shared.card} aria-labelledby="ctx-builder">
          <h2 id="ctx-builder" className={shared.title}>
            <IoLinkOutline aria-hidden />
            Context Connection Builder
          </h2>
          <p className={shared.lead}>Build a high-quality, exam-ready context point in 3 simple steps.</p>
          <ol className={styles.builder}>
            {selects.map((s, i) => (
              <li key={s.label} className={styles.builderStep}>
                <label className={styles.builderLabel}>
                  <span className={styles.number} aria-hidden>
                    {i + 1}
                  </span>
                  {s.label}
                  <span className={styles.selectWrap}>
                    <select
                      className={styles.select}
                      value={s.value}
                      onChange={(event) => {
                        s.set(event.target.value);
                        setCopied(false);
                      }}
                    >
                      {s.options.map((o) => (
                        <option key={o.key} value={o.key}>
                          {o.label}
                        </option>
                      ))}
                    </select>
                    <IoChevronDown aria-hidden className={styles.selectChevron} />
                  </span>
                </label>
              </li>
            ))}
          </ol>
          <div className={styles.point} aria-live="polite">
            <p className={styles.pointLabel}>
              <IoSparklesOutline aria-hidden />
              Your Exam-Ready Point
            </p>
            {point ? (
              <>
                <p className={styles.pointText}>{point.text}</p>
                <button type="button" className={shared.button} onClick={copy}>
                  <IoCopyOutline aria-hidden />
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </>
            ) : (
              <p className={styles.pointText}>
                Those three do not make a strong point together yet. Try a different context for this moment.
              </p>
            )}
          </div>
        </section>
      </div>

      <div className={styles.examBottom}>
        <section className={shared.card} aria-labelledby="ctx-tips">
          <h2 id="ctx-tips" className={styles.miniTitle}>
            <IoCheckmarkCircle aria-hidden />
            Key Tips for AO3 (Context)
          </h2>
          <ul className={styles.ticks}>
            {exam.tips.map((tip) => (
              <li key={tip}>
                <IoCheckmarkCircle aria-hidden />
                {tip}
              </li>
            ))}
          </ul>
        </section>
        <section className={shared.card} aria-labelledby="ctx-starters">
          <h2 id="ctx-starters" className={styles.miniTitle}>
            <IoSparklesOutline aria-hidden />
            Exam Phrase Starters
          </h2>
          <ul className={styles.starters}>
            {exam.starters.map((s) => (
              <li key={s}>
                <span aria-hidden>“</span>
                {s}
              </li>
            ))}
          </ul>
        </section>
        <section className={cx(shared.card, styles.tryIt)} aria-labelledby="ctx-try">
          <h2 id="ctx-try" className={styles.miniTitle}>
            <IoTrophyOutline aria-hidden />
            Try It Yourself
          </h2>
          <p className={shared.body}>{exam.practiceQuestion}</p>
          <div className={styles.tryActions}>
            <Link to={quizHref} className={shared.primary}>
              Practice Question
              <IoArrowForward aria-hidden />
            </Link>
            <Link to={essaysHref} className={shared.button}>
              Essay Plans
            </Link>
          </div>
        </section>
      </div>
    </>
  );
}
