import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useSession } from '../session';
import { reportStudySeconds } from '../../utils/api.js';

/** A tick of study time. */
const TICK_MS = 15_000;
/** Without a key, click, touch or scroll for this long, the learner is away and the clock stops. */
const IDLE_MS = 2 * 60_000;
/** Reported in batches, not every tick. */
const FLUSH_SECONDS = 60;

/** Skill Quest topic pages report their own time per lesson part; counting them here would double it. */
function reportsItsOwnTime(pathname: string): boolean {
  return pathname.startsWith('/skill-quest/topic/');
}

/**
 * A student's study time, from any learner page (#1071). Only Skill Quest topic pages used to
 * report it, so time in every other tool — flashcards, worksheets, English Hub, Test Me — never
 * reached a parent. The clock runs while the tab is visible and the student has done something in
 * the last two minutes, and is sent once a minute (and on leaving the page).
 */
export function useStudyHeartbeat(enabled: boolean): void {
  const { pathname } = useLocation();
  const skip = reportsItsOwnTime(pathname);

  useEffect(() => {
    if (!enabled || skip) return undefined;
    let lastInput = Date.now();
    let pending = 0;
    const mark = () => {
      lastInput = Date.now();
    };
    const events = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel'] as const;
    for (const name of events) window.addEventListener(name, mark, { passive: true });

    const flush = () => {
      if (pending >= 30) void reportStudySeconds(pending);
      pending = 0;
    };
    const tick = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (Date.now() - lastInput > IDLE_MS) return;
      pending += TICK_MS / 1000;
      if (pending >= FLUSH_SECONDS) flush();
    }, TICK_MS);
    const onHide = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onHide);

    return () => {
      window.clearInterval(tick);
      for (const name of events) window.removeEventListener(name, mark);
      document.removeEventListener('visibilitychange', onHide);
      flush();
    };
  }, [enabled, skip]);
}

/** Mounted once at the app root: runs the study clock for a signed-in student. */
export function StudyHeartbeat(): null {
  const { status, user } = useSession();
  useStudyHeartbeat(status === 'authenticated' && user?.role === 'student');
  return null;
}
