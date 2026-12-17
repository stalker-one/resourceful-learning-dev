export type XpAwardKey =
  | 'daily-streak'
  | 'sq-video'
  | 'sq-slides'
  | 'sq-worksheet'
  | 'sq-quiz'
  | 'topic-complete'
  | 'unit-test'
  | 'test-me'
  | 'roulette'
  | 'planner';

export type XpAward = {
  key: XpAwardKey;
  title: string;
  xp: number;
  bonusXp?: number;
  bonusWhen?: string;
  rule: string;
  farmingNote?: string;
};

export type JourneyStep = {
  n: number;
  title: string;
  xp: number;
  awardKey: XpAwardKey;
};

/**
 * The award amounts the product rules ask for (#336).
 *
 * **Nothing reads this yet.** It is the specification, not the rule in force: XP is awarded
 * server-side per skill status (`server/src/legacy/utils/skillPoints.js`), which is a different
 * model from the per-activity one below. Kept here, tested and documented, so that when the
 * award ledger is built there is one agreed table to build it from — but do not read these
 * numbers as a description of what a learner earns today (#356).
 *
 * See `docs/tools/xp-system.md`.
 */
export const XP_AWARDS: XpAward[] = [
  { key: 'daily-streak', title: 'Daily Learning Streak', xp: 10, rule: 'At least one learning activity that day.' },
  { key: 'sq-video', title: 'Skills Quest Video', xp: 10, rule: 'Watched at least 90% of the video.' },
  { key: 'sq-slides', title: 'Skills Quest Slides', xp: 10, rule: 'All slides in the topic completed.' },
  {
    key: 'sq-worksheet',
    title: 'Skills Quest Worksheet',
    xp: 20,
    rule: 'Completed worksheet submitted.',
    farmingNote: 'Generating or opening a worksheet does not award XP.',
  },
  {
    key: 'sq-quiz',
    title: 'Skills Quest Quiz',
    xp: 20,
    bonusXp: 10,
    bonusWhen: 'Score 80% or higher',
    rule: 'Quiz completed. +10 XP bonus for 80% or higher.',
  },
  { key: 'topic-complete', title: 'Topic Completion', xp: 25, rule: 'Video, slides, worksheet and quiz all done.' },
  { key: 'unit-test', title: 'Unit Test', xp: 100, rule: 'End-of-unit test score at least 70%.' },
  { key: 'test-me', title: 'Test Me in 5', xp: 15, rule: 'All questions in that session answered.' },
  {
    key: 'roulette',
    title: 'Revision Roulette',
    xp: 20,
    rule: 'Assigned challenge completed.',
    farmingNote: 'Spinning the wheel does not award XP.',
  },
  { key: 'planner', title: 'Revision Planner', xp: 15, rule: 'A planned revision session completed.' },
];

export const TOPIC_JOURNEY: JourneyStep[] = [
  { n: 1, title: 'Watch video', xp: 10, awardKey: 'sq-video' },
  { n: 2, title: 'Complete slides', xp: 10, awardKey: 'sq-slides' },
  { n: 3, title: 'Complete worksheet', xp: 20, awardKey: 'sq-worksheet' },
  { n: 4, title: 'Complete quiz', xp: 20, awardKey: 'sq-quiz' },
  { n: 5, title: 'Topic complete', xp: 25, awardKey: 'topic-complete' },
];

export function awardByKey(key: XpAwardKey): XpAward {
  const found = XP_AWARDS.find((item) => item.key === key);
  if (!found) throw new Error(`Unknown XP award: ${key}`);
  return found;
}

/** 10 + 10 + 20 + 20 + 25. Does not include the optional +10 quiz bonus. */
export function topicJourneyTotal(): number {
  return TOPIC_JOURNEY.reduce((sum, step) => sum + step.xp, 0);
}
