import { useCallback, useEffect, useState } from 'react';
import {
  IoAlertCircleOutline,
  IoCheckmarkCircle,
  IoChevronDown,
  IoGameControllerOutline,
  IoSparklesOutline,
  IoTrashOutline,
} from 'react-icons/io5';
import { deleteQuiz, generateQuizzes, getAdminQuiz, getAdminQuizzes, setQuizPublished } from '../../api';
import type { AdminQuiz, AdminQuizzesResponse } from '../../types';
import { cx } from '../../../../ui/cx';
import { POLL_MS } from './poll';
import styles from './FullTextAdmin.module.css';

type Props = {
  articleId: string;
  articleSlug: string;
  pollMs?: number;
};

/**
 * Quick checks and the final quiz, for admins (#928): written by the AI from the imported text,
 * reviewed here, published one by one. A learner sees a quiz only once it is published; an act's
 * quick check then appears on its Act by Act page.
 */
export function QuizzesAdmin({ articleId, articleSlug, pollMs = POLL_MS }: Props) {
  const [data, setData] = useState<AdminQuizzesResponse | null>(null);
  const [open, setOpen] = useState<AdminQuiz | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await getAdminQuizzes(articleId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the quizzes');
    }
  }, [articleId]);

  useEffect(() => {
    setData(null);
    setOpen(null);
    void load();
  }, [load]);

  const running = data?.generation.status === 'running';
  useEffect(() => {
    if (!running) return undefined;
    const timer = window.setInterval(() => void load(), pollMs);
    return () => window.clearInterval(timer);
  }, [running, load, pollMs]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(false);
    }
  }

  function onGenerate() {
    const replacing = (data?.quizzes.length ?? 0) > 0;
    if (replacing && !window.confirm('Writing the quizzes again replaces them and takes them back to draft. Continue?')) return;
    void run(async () => {
      await generateQuizzes(articleId, true);
      setOpen(null);
      await load();
    });
  }

  function onPublish(key: string, published: boolean) {
    void run(async () => {
      const { quiz } = await setQuizPublished(articleId, key, published);
      if (open?.key === key) setOpen(quiz);
      await load();
    });
  }

  function onDelete(key: string) {
    if (!window.confirm('Delete this quiz? Learners lose its results.')) return;
    void run(async () => {
      await deleteQuiz(articleId, key);
      if (open?.key === key) setOpen(null);
      await load();
    });
  }

  function onToggle(key: string) {
    if (open?.key === key) {
      setOpen(null);
      return;
    }
    void run(async () => setOpen((await getAdminQuiz(articleId, key)).quiz));
  }

  if (!data) return error ? <p className={styles.error}>{error}</p> : null;
  const { generation, quizzes } = data;

  return (
    <section className={styles.card} aria-labelledby="quizzes-heading">
      <div className={styles.cardHead}>
        <h3 id="quizzes-heading" className={styles.cardTitle}>
          <IoGameControllerOutline aria-hidden />
          Quizzes
        </h3>
        <button type="button" className={styles.primary} disabled={busy || running} onClick={onGenerate}>
          <IoSparklesOutline aria-hidden />
          {running ? 'Writing quizzes…' : quizzes.length ? 'Write quizzes again' : 'Write quizzes with AI'}
        </button>
      </div>
      <p className={styles.muted}>
        A quick check (5–7 questions) for every act and a final quiz (10–15; an uploaded Final Challenge document replaces it, with all its questions). Publish a quiz to show it to learners;
        an act&apos;s quick check appears on its{' '}
        <a href={`/english-hub/${articleSlug}/act-by-act`} target="_blank" rel="noreferrer">
          Act by Act
        </a>{' '}
        page.
      </p>

      {error ? (
        <p className={styles.error} role="alert">
          <IoAlertCircleOutline aria-hidden />
          {error}
        </p>
      ) : null}
      {running ? (
        <>
          <progress className={styles.bar} max={100} value={generation.percent} aria-label="Quiz progress" />
          <p className={styles.muted}>
            {generation.percent}% — {generation.stage || 'queued'}
          </p>
        </>
      ) : null}
      {generation.status === 'failed' ? (
        <p className={styles.error} role="alert">
          <IoAlertCircleOutline aria-hidden />
          Writing the quizzes failed: {generation.error || 'unknown error'}
        </p>
      ) : null}
      {generation.warnings.length > 0 ? (
        <ul className={styles.warnings} aria-label="Quiz warnings">
          {generation.warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}

      {quizzes.length === 0 ? (
        running ? null : <p className={styles.muted}>No quizzes yet.</p>
      ) : (
        <ul className={styles.quizList} aria-label="Quizzes">
          {quizzes.map((quiz) => (
            <li key={quiz.key} className={styles.quizItem}>
              <div className={styles.quizRow}>
                <button
                  type="button"
                  className={styles.quizToggle}
                  aria-expanded={open?.key === quiz.key}
                  onClick={() => onToggle(quiz.key)}
                >
                  <IoChevronDown aria-hidden className={cx(styles.chev, open?.key === quiz.key && styles.chevOpen)} />
                  <strong>{quiz.title}</strong>
                  <span className={styles.muted}>{quiz.questionCount} questions</span>
                </button>
                <span className={cx(styles.badge, quiz.status === 'published' ? styles.badgeLive : styles.badgeDraft)}>
                  {quiz.status === 'published' ? 'Published' : 'Draft'}
                </span>
                {quiz.status === 'published' ? (
                  <button type="button" className={styles.secondary} disabled={busy} onClick={() => onPublish(quiz.key, false)}>
                    Unpublish
                  </button>
                ) : (
                  <button
                    type="button"
                    className={styles.primary}
                    disabled={busy}
                    onClick={() => onPublish(quiz.key, true)}
                    aria-label={`Publish ${quiz.title}`}
                  >
                    <IoCheckmarkCircle aria-hidden />
                    Publish
                  </button>
                )}
                <button
                  type="button"
                  className={styles.danger}
                  disabled={busy}
                  onClick={() => onDelete(quiz.key)}
                  aria-label={`Delete ${quiz.title}`}
                >
                  <IoTrashOutline aria-hidden />
                </button>
              </div>
              {open?.key === quiz.key ? (
                <ol className={styles.questions}>
                  {open.questions.map((q) => (
                    <li key={q.id}>
                      <p className={styles.questionPrompt}>
                        <span className={styles.tag}>{q.tag}</span> {q.prompt}
                      </p>
                      <ul className={styles.options}>
                        {q.options.map((o) => (
                          <li key={o.id} className={cx(o.id === q.answerId && styles.correct)}>
                            {o.id.toUpperCase()}. {o.label}
                            {o.id === q.answerId ? <span className={styles.srOnly}> (correct)</span> : null}
                          </li>
                        ))}
                      </ul>
                      <p className={styles.muted}>{q.explanation}</p>
                    </li>
                  ))}
                </ol>
              ) : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
