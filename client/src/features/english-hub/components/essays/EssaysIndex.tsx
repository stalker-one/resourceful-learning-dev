import { useMemo, useRef, useState } from 'react';
import { IoArrowForward, IoCheckmarkCircle, IoLocateOutline, IoSearch, IoSparkles } from 'react-icons/io5';
import { Link } from 'react-router-dom';
import { cx } from '../../../../ui/cx';
import type { EssaySummary } from '../../types';
import { ArtImage } from '../ArtImage';
import { QuickCheck } from '../quiz/QuickCheck';
import shared from '../study/shared.module.css';
import { buildEssayQuiz, markEssayQuiz, type EssayForQuiz } from './essayQuiz';
import styles from './Essays.module.css';

type Props = {
  /** The list sends whole plans, which the Essay Skills Quiz is written from (#1031). */
  essays: (EssaySummary & EssayForQuiz)[];
  guidedKey: string | null;
  completedKeys: string[];
  essayHref: (key: string) => string;
  /** The text's title and a picture, for the quiz. */
  articleTitle?: string;
  imageUrl?: string;
  overviewHref?: string;
};

/** How a category reads on its chip; one the plans do not use gets no chip (#1031). */
const CATEGORY_LABEL: Record<string, string> = {
  characters: 'Characters',
  themes: 'Themes',
  relationships: 'Relationships',
  methods: 'Writer’s Methods',
};
const CATEGORY_ORDER = Object.keys(CATEGORY_LABEL);

function categoryLabel(key: string): string {
  return CATEGORY_LABEL[key] ?? key.charAt(0).toUpperCase() + key.slice(1);
}

/** Essay Studio: a guided start, the Essay Skills Quiz, then every essay question as a card. */
export function EssaysIndex({ essays, guidedKey, completedKeys, essayHref, articleTitle = '', imageUrl = '', overviewHref = '' }: Props) {
  const [filter, setFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [quizOpen, setQuizOpen] = useState(false);
  const quizRef = useRef<HTMLElement>(null);

  // Only the categories the plans actually use: a chip that can only ever show "No essay
  // questions match" was the blank page learners met (#1031).
  const filters = useMemo(() => {
    const used = [...new Set(essays.map((e) => String(e.category || '')).filter(Boolean))];
    used.sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
    });
    return [{ key: 'all', label: 'All Questions' }, ...used.map((key) => ({ key, label: categoryLabel(key) }))];
  }, [essays]);

  const quiz = useMemo(() => buildEssayQuiz(essays, articleTitle || 'this text'), [essays, articleTitle]);

  function startQuiz() {
    setQuizOpen(true);
    requestAnimationFrame(() => quizRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }));
  }
  const needle = query.trim().toLowerCase();
  const shown = essays.filter(
    (e) =>
      (filter === 'all' || e.category === filter) &&
      (!needle || e.title.toLowerCase().includes(needle) || e.question.toLowerCase().includes(needle)),
  );

  return (
    <>
      {guidedKey ? (
        <section className={cx(shared.card, styles.guided)} aria-labelledby="guided-heading">
          <IoLocateOutline aria-hidden className={styles.guidedIcon} />
          <div className={styles.guidedCopy}>
            <h2 id="guided-heading" className={styles.guidedTitle}>
              Not Sure How to Plan an Essay?
            </h2>
            <p className={shared.body}>
              Start with a guided example and see exactly how to build a strong GCSE response.
            </p>
          </div>
          <Link to={essayHref(guidedKey)} className={shared.primary}>
            Start Guided Essay
            <IoArrowForward aria-hidden />
          </Link>
          <ul className={styles.guidedList}>
            {['Break down the question', 'Build a clear plan', 'See a model paragraph', 'Practise your own'].map((t) => (
              <li key={t}>
                <IoCheckmarkCircle aria-hidden />
                {t}
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {quiz ? (
        <section className={styles.quizCard} aria-labelledby="essay-quiz-heading">
          <span className={styles.quizIcon} aria-hidden>
            <IoSparkles />
          </span>
          <div className={styles.quizCopy}>
            <h2 id="essay-quiz-heading" className={styles.quizTitle}>
              Essay Skills Quiz
            </h2>
            <p className={shared.body}>
              {quiz.questions.length} quick questions from these essay plans: pick the best thesis, the right quotation and the
              top-grade paragraph.
            </p>
          </div>
          <ul className={styles.quizTags} aria-label="What it practises">
            {[...new Set(quiz.questions.map((q) => q.tag))].map((tag) => (
              <li key={tag}>{tag}</li>
            ))}
          </ul>
          <button type="button" className={shared.primary} onClick={quizOpen ? () => setQuizOpen(false) : startQuiz}>
            {quizOpen ? 'Hide the quiz' : 'Start the quiz'}
            {quizOpen ? null : <IoArrowForward aria-hidden />}
          </button>
        </section>
      ) : null}

      {quiz && quizOpen ? (
        <QuickCheck
          ref={quizRef}
          quiz={quiz}
          subject={articleTitle}
          heading={quiz.title}
          practice
          completeTitle="Quiz Complete!"
          progressNote="Essay skills practised"
          imageUrl={imageUrl}
          next={null}
          doneHref={overviewHref}
          onSubmit={(answers) => Promise.resolve(markEssayQuiz(quiz, answers))}
        />
      ) : null}

      <div className={styles.indexFilters}>
        <label className={styles.search}>
          <IoSearch aria-hidden />
          <span className={styles.srOnly}>Search essay questions</span>
          <input
            type="search"
            value={query}
            placeholder="Search essay questions…"
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
        {filters.map((f) => (
          <button
            key={f.key}
            type="button"
            className={cx(styles.filterChip, filter === f.key && styles.filterChipOn)}
            aria-pressed={filter === f.key}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className={styles.noMatch}>
          <p className={shared.empty}>No essay questions match that.</p>
          <button
            type="button"
            className={styles.filterChip}
            onClick={() => {
              setFilter('all');
              setQuery('');
            }}
          >
            Show all questions
          </button>
        </div>
      ) : (
        <ul className={styles.essayGrid}>
          {shown.map((essay) => {
            const done = completedKeys.includes(essay.key);
            return (
              <li key={essay.key} className={styles.essayCard}>
                <ArtImage src={essay.imageUrl} className={styles.essayArt} />
                <div className={styles.essayBody}>
                  <h2 className={styles.essayTitle}>
                    {essay.title}
                    {done ? <IoCheckmarkCircle aria-label="Practised" className={styles.done} /> : null}
                  </h2>
                  <p className={styles.essayQuestion}>{essay.question}</p>
                  <ul className={styles.essayTags}>
                    {essay.tags.map((t) => (
                      <li key={t}>{t}</li>
                    ))}
                  </ul>
                  <Link to={essayHref(essay.key)} className={styles.viewPlan} aria-label={`View Essay Plan: ${essay.title}`}>
                    View Essay Plan
                    <IoArrowForward aria-hidden />
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
