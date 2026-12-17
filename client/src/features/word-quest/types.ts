export type WordQuestMode = 'fun' | 'maths' | 'biology' | 'chemistry' | 'physics';
export type WordQuestDifficulty = 'easy' | 'medium' | 'hard';

export type WordQuestContext = {
  subject: string;
  keyStage: string;
  unit: string;
};

export type RoundResult = {
  term: string;
  definition: string;
  xpEarned: number;
  won: boolean;
};

export type GameSummary = {
  score: number;
  total: number;
  xpEarned: number;
  streak: number;
  words: { term: string; definition: string }[];
};

export type PublicGame = {
  id: string;
  mode: WordQuestMode;
  difficulty: WordQuestDifficulty;
  status: 'playing' | 'round_end' | 'complete';
  round: number;
  totalRounds: number;
  context: WordQuestContext;
  clue: string;
  tiles: Array<string | null>;
  guessed: string[];
  correctLetters: string[];
  hintsLeft: number;
  attemptsLeft: number;
  attemptsMax: number;
  xp: number;
  roundResult: RoundResult | null;
  summary: GameSummary | null;
};

export type SetupState = {
  mode: WordQuestMode;
  difficulty: WordQuestDifficulty;
};

export const EMPTY_SETUP: SetupState = {
  mode: 'fun',
  difficulty: 'medium',
};

export const MODES: { id: WordQuestMode; label: string }[] = [
  { id: 'fun', label: 'Fun' },
  { id: 'maths', label: 'Maths' },
  { id: 'biology', label: 'Biology' },
  { id: 'chemistry', label: 'Chemistry' },
  { id: 'physics', label: 'Physics' },
];

export const DIFFICULTIES: { id: WordQuestDifficulty; label: string }[] = [
  { id: 'easy', label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'hard', label: 'Hard' },
];

export const ATTEMPTS_MAX = 6;
export const HINTS_PER_ROUND = 2;
export const TOTAL_ROUNDS = 10;
export const XP_CORRECT = 25;
export const XP_NO_HINT_BONUS = 10;
