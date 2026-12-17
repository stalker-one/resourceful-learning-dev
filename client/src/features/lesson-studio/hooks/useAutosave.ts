import { useCallback, useEffect, useRef, useState } from 'react';
import { patchLesson } from '../api';
import { errorText } from '../lib';
import type { LessonPatch, LessonView } from '../types';

export type SaveState = 'idle' | 'saving' | 'saved' | 'error';

/**
 * Saves planner changes a moment after the teacher stops typing (slide 17: "automatically save
 * progress"). Changes made while a save is in flight are merged into the next one, so nothing is
 * lost and the server only ever sees what changed.
 */
export function useAutosave(lessonId: string | undefined, onSaved: (lesson: LessonView) => void, delay = 800) {
  const [state, setState] = useState<SaveState>('idle');
  const [error, setError] = useState('');
  const pending = useRef<LessonPatch>({});
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saved = useRef(onSaved);
  saved.current = onSaved;

  /** Sends what is waiting; true when nothing is left unsaved. */
  const flush = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const patch = pending.current;
    if (!lessonId || Object.keys(patch).length === 0) return true;
    pending.current = {};
    setState('saving');
    try {
      const lesson = await patchLesson(lessonId, patch);
      setError('');
      setState('saved');
      saved.current(lesson);
      return true;
    } catch (err) {
      // Put it back so the next change (or a retry) sends it again.
      pending.current = { ...patch, ...pending.current };
      setError(errorText(err, 'Your latest changes are not saved yet.'));
      setState('error');
      return false;
    }
  }, [lessonId]);

  const queue = useCallback(
    (patch: LessonPatch) => {
      pending.current = { ...pending.current, ...patch };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void flush(), delay);
    },
    [delay, flush],
  );

  // Leaving the page saves what is left.
  useEffect(() => () => void flush(), [flush]);

  return { state, error, queue, flush };
}
