import { useEffect, useRef } from 'react';
import { useSse } from '../../../core/api';
import { getLesson, lessonEventsUrl } from '../api';
import type { LessonView } from '../types';

type Progress = { percent?: number; message?: string };

/**
 * Follows a lesson being created: the SSE stream when the browser has one, otherwise (or when the
 * stream drops) a gentle poll. Either way the lesson the server stored is what the page shows.
 */
export function useLessonProgress(lesson: LessonView | null, onChange: (lesson: LessonView) => void) {
  const running = lesson?.generation.state === 'running';
  const id = lesson?.id ?? '';
  const latest = useRef(onChange);
  latest.current = onChange;
  const streams = typeof EventSource !== 'undefined';

  const sse = useSse<LessonView | Progress>({
    url: id ? lessonEventsUrl(id) : '',
    enabled: running && streams,
    terminalEvents: ['ready', 'failed'],
    onEvent: (event) => {
      if (event.event === 'progress' && lesson) {
        const data = event.data as Progress;
        latest.current({
          ...lesson,
          generation: { ...lesson.generation, percent: data.percent ?? lesson.generation.percent, message: data.message ?? lesson.generation.message },
        });
      }
    },
    onComplete: (event) => {
      if (event.event === 'ready' || event.event === 'failed') latest.current(event.data as LessonView);
    },
  });

  const poll = running && (!streams || sse.status === 'error');
  useEffect(() => {
    if (!poll || !id) return;
    let stopped = false;
    const timer = setInterval(() => {
      getLesson(id)
        .then((fresh) => {
          if (!stopped) latest.current(fresh);
        })
        .catch(() => undefined);
    }, 2500);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [poll, id]);
}
