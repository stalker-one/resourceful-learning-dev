/**
 * Lesson Evaluations (#1241, slides 34-35): the words for outcomes and the "Next time" chips.
 */

import type { EvaluationOutcome, EvaluationRow } from './types';

export const OUTCOMES: Array<{ key: EvaluationOutcome; label: string; hint: string }> = [
  { key: 'achieved', label: 'Achieved', hint: 'Most pupils met the goal' },
  { key: 'mostly', label: 'Mostly', hint: 'Met with gaps for some' },
  { key: 'revisit', label: 'Needs revisiting', hint: 'Teach it again soon' },
  { key: 'not-assessed', label: 'Not assessed', hint: 'No check this time' },
];

export const outcomeLabel = (key: EvaluationOutcome): string => OUTCOMES.find((item) => item.key === key)?.label ?? key;

/** "Next time" chips: what the teacher would change, in a tap. */
export const NEXT_TIME = [
  'More worked examples',
  'More time for practice',
  'More challenge',
  'More scaffolding',
  'Check prior knowledge first',
  'Shorter teacher talk',
  'Pre-teach vocabulary',
  'More practical work',
  'Better pacing',
  'Revisit misconceptions',
] as const;

/** When the lesson was taught: its timetable date, else the day it last changed. */
export const taughtOn = (row: Pick<EvaluationRow, 'date' | 'updatedAt'>): string => row.date || row.updatedAt.slice(0, 10);

export function dateLabel(iso: string): string {
  if (!iso) return '';
  return new Date(`${iso.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}
