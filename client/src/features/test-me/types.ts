import type { CurriculumLabels, CurriculumValue } from '../../core/curriculum';

export type QuestionType = 'mcq' | 'short' | 'numeric' | 'true_false';

export type QuestionOption = { id: string; label: string };

export type TestQuestion = {
  id: string;
  type: QuestionType;
  stem: string;
  options?: QuestionOption[];
  marks: number;
  difficulty: string;
  explanation?: string;
  /** Null on a whole-unit test: its questions belong to no one topic. */
  topicRef: number | null;
  topicName?: string;
  /** The stem contains maths that should be typeset. */
  latex?: boolean;
};

export type TestSession = {
  id: string;
  mode: 'topic' | 'weaknesses';
  curriculum?: CurriculumValue;
  labels?: CurriculumLabels;
  status?: 'in_progress' | 'complete';
  /** Ids already answered — a resumed test carries on where it stopped. */
  answered?: string[];
  questions: TestQuestion[];
};

export type MarkResult = {
  correct: boolean;
  explanation: string;
  expected?: string;
  complete?: boolean;
};

export type ResultItem = {
  id: string;
  stem: string;
  correct: boolean;
  expected: string;
  given: string;
  explanation: string;
  topicName?: string;
};

export type Recommendation = {
  type: string;
  /** Null when the advice is the whole unit just tested. */
  topicId: number | null;
  label: string;
  url: string;
};

export type TestResults = {
  sessionId: string;
  mode?: 'topic' | 'weaknesses';
  score: number;
  total: number;
  timeSeconds: number;
  xpEarned: number;
  streak: number;
  questions: ResultItem[];
  recommendation: Recommendation | null;
};

/** A topic the learner keeps getting wrong — what "Test my weak spots" will draw on. */
export type WeakTopic = {
  topicId: number;
  topicName: string;
  accuracy: number;
  attempts: number;
};

export type HistoryItem = {
  id: string;
  mode: 'topic' | 'weaknesses';
  status: 'in_progress' | 'complete';
  score: number;
  total: number;
  xpEarned: number;
  topic: string;
  createdAt: string;
};

export type PickerState = {
  curriculum: CurriculumValue;
  labels: CurriculumLabels;
  mode: 'topic' | 'weaknesses';
  /** How many questions — five is the tool, ten is "keep going". */
  count: number;
  /** How hard the questions are. The engine has always taken this; #288 lets a learner say. */
  difficulty: 'foundation' | 'mixed' | 'higher';
  timed: boolean;
};

export const EMPTY_PICKER: PickerState = {
  curriculum: {},
  labels: {},
  mode: 'topic',
  count: 5,
  difficulty: 'mixed',
  timed: true,
};

export const TIMER_SECONDS = 60;
