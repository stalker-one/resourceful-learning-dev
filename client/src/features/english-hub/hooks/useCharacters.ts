import { useCallback, useEffect, useState } from 'react';
import { EnglishHubError, getCharacter, getCharacters, getQuiz, submitQuizAttempt } from '../api';
import type { Character, CharacterSummary, Quiz, QuizAttemptResult } from '../types';

export type CharactersStatus = 'loading' | 'ready' | 'missing' | 'error';

export type UseCharacters = {
  status: CharactersStatus;
  error: string | null;
  characters: CharacterSummary[];
  characterKey: string | null;
  character: Character | null;
  /** The character's exam quick check; `null` when there is none or it is not published (404). */
  quiz: Quiz | null;
  completedCharacterKeys: string[];
  submitQuiz: (answers: { questionId: string; optionId: string }[]) => Promise<QuizAttemptResult>;
};

/**
 * Character list, one character study and its quick check. A 404 on the list means the article's
 * characters are not imported yet (#925): the page shows Coming soon.
 */
export function useCharacters(slug: string, requestedKey: string | null): UseCharacters {
  const [characters, setCharacters] = useState<CharacterSummary[]>([]);
  const [status, setStatus] = useState<CharactersStatus>('loading');
  const [error, setError] = useState<string | null>(null);
  const [character, setCharacter] = useState<Character | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [completedCharacterKeys, setCompleted] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    setError(null);
    setCharacters([]);
    setCharacter(null);
    getCharacters(slug)
      .then((payload) => {
        if (cancelled) return;
        setCharacters(payload.characters);
        setCompleted(payload.progress?.completedCharacterKeys ?? []);
        setStatus(payload.characters.length > 0 ? 'ready' : 'missing');
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (err instanceof EnglishHubError && err.status === 404) {
          setStatus('missing');
          return;
        }
        setError(err instanceof Error ? err.message : 'Could not load the characters');
        setStatus('error');
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  const characterKey = characters.some((c) => c.key === requestedKey) ? requestedKey : (characters[0]?.key ?? null);

  useEffect(() => {
    if (status !== 'ready' || !characterKey) return;
    let cancelled = false;
    setQuiz(null);
    getCharacter(slug, characterKey)
      .then(({ character: next }) => {
        if (cancelled) return;
        setCharacter(next);
        if (!next.exam.quizKey) return;
        getQuiz(slug, next.exam.quizKey)
          .then(({ quiz: q }) => {
            if (!cancelled) setQuiz(q);
          })
          .catch(() => {
            /* No published quiz yet: the exam tab simply has no Quick Check. */
          });
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load this character');
      });
    return () => {
      cancelled = true;
    };
  }, [slug, characterKey, status]);

  const submitQuiz = useCallback(
    async (answers: { questionId: string; optionId: string }[]) => {
      if (!quiz) throw new Error('No quiz to submit');
      const result = await submitQuizAttempt(slug, quiz.key, answers);
      setCompleted(result.completedKeys);
      return result;
    },
    [slug, quiz],
  );

  const current = character && character.key === characterKey ? character : null;
  return {
    status,
    error,
    characters,
    characterKey,
    character: current,
    quiz: quiz && current && current.exam.quizKey === quiz.key ? quiz : null,
    completedCharacterKeys,
    submitQuiz,
  };
}
