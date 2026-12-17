import { useCallback, useEffect, useState } from 'react';
import { EnglishHubError, getAct, getActs, getQuiz, submitQuizAttempt } from '../api';
import type { Act, ActSummary, Quiz, QuizAttemptResult } from '../types';

export type ActByActStatus = 'loading' | 'ready' | 'missing' | 'error';

export type UseActByAct = {
  status: ActByActStatus;
  error: string | null;
  acts: ActSummary[];
  actKey: string | null;
  act: Act | null;
  /** `null` while loading, when the act has no quiz, or when it is not published yet (404). */
  quiz: Quiz | null;
  completedActKeys: string[];
  submitQuiz: (answers: { questionId: string; optionId: string }[]) => Promise<QuizAttemptResult>;
};

/**
 * Act tabs, one act and its quick check. A 404 on the act list means the article's act content is
 * not imported yet (#925) and the page shows Coming soon; a missing quiz only hides the Quick Check.
 */
export function useActByAct(slug: string, requestedActKey: string | null): UseActByAct {
  const [acts, setActs] = useState<ActSummary[]>([]);
  const [status, setStatus] = useState<ActByActStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [act, setAct] = useState<Act | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [completedActKeys, setCompleted] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError(null);
    setActs([]);
    setAct(null);
    getActs(slug)
      .then((payload) => {
        if (cancelled) return;
        setActs(payload.acts);
        setCompleted(payload.progress?.completedActKeys ?? []);
        setStatus(payload.acts.length > 0 ? 'ready' : 'missing');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof EnglishHubError && err.status === 404) {
          setStatus('missing');
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load the acts');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const actKey = acts.some((a) => a.key === requestedActKey) ? requestedActKey : (acts[0]?.key ?? null);

  useEffect(() => {
    if (status !== 'ready' || !actKey) return;
    let cancelled = false;
    setQuiz(null);
    getAct(slug, actKey)
      .then(({ act: next }) => {
        if (cancelled) return;
        setAct(next);
        if (!next.quizKey) return;
        getQuiz(slug, next.quizKey)
          .then(({ quiz: q }) => {
            if (!cancelled) setQuiz(q);
          })
          .catch(() => {
            /* No published quiz yet: the Quick Check step stays hidden. */
          });
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load this act');
      });
    return () => {
      cancelled = true;
    };
  }, [slug, actKey, status]);

  const submitQuiz = useCallback(
    async (answers: { questionId: string; optionId: string }[]) => {
      if (!quiz) throw new Error('No quiz to submit');
      const result = await submitQuizAttempt(slug, quiz.key, answers);
      setCompleted(result.completedKeys);
      return result;
    },
    [slug, quiz],
  );

  return {
    status,
    error,
    acts,
    actKey,
    act: act && act.key === actKey ? act : null,
    quiz: quiz && act?.quizKey === quiz.key && act.key === actKey ? quiz : null,
    completedActKeys,
    submitQuiz,
  };
}
