import { useCallback, useEffect, useState } from 'react';
import { EnglishHubError, getQuiz, submitQuizAttempt } from '../api';
import type { Quiz, QuizAttemptResult } from '../types';

export type StudyStatus = 'loading' | 'ready' | 'missing' | 'error';

/**
 * One English Hub study payload (#926). A 404 means the article's content for this page is not
 * published yet, so the page shows Coming soon rather than an error. `key` re-runs the load.
 */
export function useStudyData<T>(load: (() => Promise<T>) | null, key: string) {
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<StudyStatus>('loading');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!load) {
      setData(null);
      return;
    }
    let cancelled = false;
    setStatus('loading');
    setError(null);
    setData(null);
    load()
      .then((payload) => {
        if (cancelled) return;
        setData(payload);
        setStatus('ready');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof EnglishHubError && err.status === 404) {
          setStatus('missing');
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load this page');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
    // `key` stands for everything `load` closes over.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { data, setData, status, error };
}

/**
 * A study's quiz by key. `null` while loading, when there is no key, or when the quiz is not
 * published (404): the page then simply has no quiz to offer.
 */
export function useStudyQuiz(slug: string, quizKey: string | null) {
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  /** The quiz key that could not be loaded: the page says so instead of "Loading…" forever (#1134). */
  const [missingKey, setMissingKey] = useState<string | null>(null);

  useEffect(() => {
    setQuiz(null);
    setMissingKey(null);
    if (!quizKey) return;
    let cancelled = false;
    getQuiz(slug, quizKey)
      .then(({ quiz: next }) => {
        if (!cancelled) setQuiz(next);
      })
      .catch(() => {
        if (!cancelled) setMissingKey(quizKey);
      });
    return () => {
      cancelled = true;
    };
  }, [slug, quizKey]);

  const submit = useCallback(
    (answers: { questionId: string; optionId: string }[]): Promise<QuizAttemptResult> => {
      if (!quiz) return Promise.reject(new Error('No quiz to submit'));
      return submitQuizAttempt(slug, quiz.key, answers);
    },
    [slug, quiz],
  );

  return { quiz: quiz && quiz.key === quizKey ? quiz : null, missing: Boolean(quizKey) && missingKey === quizKey, submit };
}
