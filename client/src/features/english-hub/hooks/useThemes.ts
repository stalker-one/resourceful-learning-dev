import { useCallback, useEffect, useState } from 'react';
import { EnglishHubError, getQuiz, getTheme, getThemes, submitQuizAttempt } from '../api';
import type { Quiz, QuizAttemptResult, Theme, ThemesResponse, ThemeSummary } from '../types';

export type ThemesStatus = 'loading' | 'ready' | 'missing' | 'error';

export type UseThemes = {
  status: ThemesStatus;
  error: string | null;
  themes: ThemeSummary[];
  recommended: ThemesResponse['recommended'];
  /** The open theme study, or `null` on the themes index. */
  themeKey: string | null;
  theme: Theme | null;
  /** The theme's exam quick check; `null` when there is none or it is not published (404). */
  quiz: Quiz | null;
  completedThemeKeys: string[];
  submitQuiz: (answers: { questionId: string; optionId: string }[]) => Promise<QuizAttemptResult>;
};

/**
 * Theme list, one theme study and its quick check. A 404 on the list means the article's themes
 * are not imported yet (#925): the page shows Coming soon. An unknown `?theme=` shows the index.
 */
export function useThemes(slug: string, requestedKey: string | null): UseThemes {
  const [themes, setThemes] = useState<ThemeSummary[]>([]);
  const [recommended, setRecommended] = useState<ThemesResponse['recommended']>(null);
  const [status, setStatus] = useState<ThemesStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [completedThemeKeys, setCompleted] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError(null);
    setThemes([]);
    setTheme(null);
    getThemes(slug)
      .then((payload) => {
        if (cancelled) return;
        setThemes(payload.themes);
        setRecommended(payload.recommended);
        setCompleted(payload.progress?.completedThemeKeys ?? []);
        setStatus(payload.themes.length > 0 ? 'ready' : 'missing');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof EnglishHubError && err.status === 404) {
          setStatus('missing');
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load the themes');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const themeKey = themes.some((t) => t.key === requestedKey) ? requestedKey : null;

  useEffect(() => {
    if (status !== 'ready' || !themeKey) return;
    let cancelled = false;
    setError(null);
    setQuiz(null);
    getTheme(slug, themeKey)
      .then(({ theme: next }) => {
        if (cancelled) return;
        setTheme(next);
        if (!next.exam.quizKey) return;
        getQuiz(slug, next.exam.quizKey)
          .then(({ quiz: q }) => {
            if (!cancelled) setQuiz(q);
          })
          .catch(() => {
            /* No published quiz yet: Exam Focus simply has no Quick Check. */
          });
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load this theme');
      });
    return () => {
      cancelled = true;
    };
  }, [slug, themeKey, status]);

  const submitQuiz = useCallback(
    async (answers: { questionId: string; optionId: string }[]) => {
      if (!quiz) throw new Error('No quiz to submit');
      const result = await submitQuizAttempt(slug, quiz.key, answers);
      setCompleted(result.completedKeys);
      return result;
    },
    [slug, quiz],
  );

  const current = theme && theme.key === themeKey ? theme : null;
  return {
    status,
    error,
    themes,
    recommended,
    themeKey,
    theme: current,
    quiz: quiz && current && current.exam.quizKey === quiz.key ? quiz : null,
    completedThemeKeys,
    submitQuiz,
  };
}
