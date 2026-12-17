export type TrophyNeed = {
  topics?: number;
  perfectQuizzes?: number;
  unitTests?: number;
  streak?: number;
  points?: number;
};

export type TrophyDef = {
  id: string;
  name: string;
  need: TrophyNeed;
  hint: string;
  tone: 'gold' | 'silver' | 'bronze' | 'slate';
};

/** Official showroom set from the product rules (#338). */
export const OFFICIAL_TROPHIES: TrophyDef[] = [
  { id: 'new-explorer', name: 'New Explorer', need: { topics: 1 }, hint: 'Complete your first Skills Quest topic', tone: 'gold' },
  { id: 'quiz-champion', name: 'Quiz Champion', need: { perfectQuizzes: 5 }, hint: 'Score 100% on five quizzes', tone: 'silver' },
  { id: 'unit-master', name: 'Unit Master', need: { unitTests: 1 }, hint: 'Pass your first unit test', tone: 'bronze' },
  { id: 'streak-star', name: 'Streak Star', need: { streak: 14 }, hint: 'Keep a 14-day learning streak', tone: 'slate' },
  { id: 'xp-legend', name: 'XP Legend', need: { points: 5000 }, hint: 'Reach 5,000 lifetime XP', tone: 'gold' },
];

export type TrophyProgress = {
  topics: number;
  perfectQuizzes: number;
  unitTests: number;
  streak: number;
  points: number;
};

export function trophyUnlocked(need: TrophyNeed, progress: TrophyProgress): boolean {
  if (need.topics && progress.topics < need.topics) return false;
  if (need.perfectQuizzes && progress.perfectQuizzes < need.perfectQuizzes) return false;
  if (need.unitTests && progress.unitTests < need.unitTests) return false;
  if (need.streak && progress.streak < need.streak) return false;
  if (need.points && progress.points < need.points) return false;
  return true;
}
