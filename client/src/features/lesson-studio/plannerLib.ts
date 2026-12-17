/** Lesson planner helpers (#1237): labels, chip options and the small sums the steps need. */

import type { Breakdown, LessonPlan, LessonView, Phase, PlanSection, PlanTab } from './types';

export const PLANNER_STEPS = ['Class & Goal', 'Shape the Lesson', 'Review & Teach'] as const;

export const PHASE_LABELS: Record<Phase, string> = { starter: 'Starter', main: 'Main', plenary: 'Plenary' };

/** Slide 19: simple selectable options, each one a chip. */
export const RESOURCE_OPTIONS = ['Slides', 'Mini whiteboards', 'Worksheet', 'Textbook', 'Manipulatives', 'Video clip', 'Laptops or tablets', 'Practical equipment'] as const;
export const DIFFERENTIATION_OPTIONS = ['Scaffolded tasks', 'Sentence starters', 'Worked examples', 'Extension challenge', 'Mixed-ability pairs', 'Key word bank', 'Visual supports'] as const;
export const ASSESSMENT_OPTIONS = ['Questioning', 'Mini whiteboards', 'Hinge question', 'Exit ticket', 'Peer assessment', 'Self-assessment', 'Short quiz'] as const;

export const PLAN_TABS: Array<{ key: PlanTab; label: string }> = [
  { key: 'overview', label: 'Lesson Overview' },
  { key: 'script', label: 'Teacher Script' },
  { key: 'activities', label: 'Pupil Activities' },
  { key: 'resources', label: 'Resources' },
  { key: 'assessment', label: 'Assessment' },
];

export const totalMinutes = (sections: Array<{ minutes: number }>) => sections.reduce((sum, section) => sum + (Number(section.minutes) || 0), 0);

/** "5 min over", "10 min left" or "" when the parts fill the lesson exactly. */
export function timingNote(sections: Array<{ minutes: number }>, duration: number): string {
  const gap = duration - totalMinutes(sections);
  if (gap === 0) return '';
  return gap > 0 ? `${gap} min left to plan` : `${-gap} min over the lesson`;
}

/** Adds another main activity before the plenary, taking its time from the longest part. */
export function addSection(sections: PlanSection[]): PlanSection[] {
  const next = [...sections];
  let longest = 0;
  next.forEach((section, index) => {
    if (section.minutes > next[longest].minutes) longest = index;
  });
  const share = next.length ? Math.max(5, Math.floor(next[longest].minutes / 2)) : 10;
  if (next.length) next[longest] = { ...next[longest], minutes: Math.max(1, next[longest].minutes - share) };
  const plenary = next.findIndex((section) => section.phase === 'plenary');
  next.splice(plenary === -1 ? next.length : plenary, 0, { phase: 'main', title: 'Activity', minutes: share, teacherNotes: '', words: 0, breakdown: '' });
  return next;
}

/**
 * Detail for a part (#1269). A main part of 20 minutes or more is written by default in about 200
 * words, one line per 10-minute chunk; the engine applies the same default.
 */
export const DETAILED_MAIN_MINUTES = 20;
/** The longest target length a teacher can set for one part (#1302). */
export const MAX_PART_WORDS = 5000;

export const BREAKDOWN_OPTIONS: Array<{ value: Exclude<Breakdown, ''>; label: string }> = [
  { value: 'every-10', label: 'Every 10 minutes' },
  { value: 'every-5', label: 'Every 5 minutes' },
  { value: 'minute', label: 'Minute by minute' },
  { value: 'none', label: 'No timed breakdown' },
];

const isLongMain = (section: Pick<PlanSection, 'phase' | 'minutes'>) => section.phase === 'main' && section.minutes >= DETAILED_MAIN_MINUTES;

/** The breakdown a part gets: the teacher's choice, else the default for its length. */
export const breakdownOf = (section: PlanSection): Exclude<Breakdown, ''> => section.breakdown || (isLongMain(section) ? 'every-10' : 'none');

/** Text area ↔ list: one item per line, blank lines dropped. */
export const toLines = (items: string[]) => items.join('\n');
export const fromLines = (text: string) => text.split('\n').map((line) => line.trim()).filter(Boolean);

/** What step 1 still needs before the teacher can move on, in their words. */
export function goalProblem(lesson: Pick<LessonView, 'topic' | 'goal' | 'duration'>): string {
  if (!lesson.topic.trim()) return 'Add the topic for this lesson.';
  if (lesson.goal.trim().length < 3) return 'Write a learning goal, or get a suggestion.';
  if (lesson.duration < 20 || lesson.duration > 180) return 'A lesson is between 20 and 180 minutes.';
  return '';
}

export function shapeProblem(sections: PlanSection[], duration: number): string {
  if (sections.length === 0) return 'Keep at least one part in the lesson.';
  if (totalMinutes(sections) > duration + 30) return 'The parts add up to much more than the lesson; trim the timings.';
  return '';
}

/** The numbered sequence used by the Teach view: where each part starts, in minutes. */
export function startTimes(plan: LessonPlan): number[] {
  let at = 0;
  return plan.sequence.map((step) => {
    const start = at;
    at += step.minutes;
    return start;
  });
}

export const formatUpdated = (iso: string) => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};
