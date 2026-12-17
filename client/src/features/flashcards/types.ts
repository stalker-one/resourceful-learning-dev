/** A deck as the list screen sees it: enough to choose one, not enough to study it. */
export type FlashcardDeckSummary = {
  id: string;
  title: string;
  subject: string;
  unit: string;
  tags: string[];
  /** How many cards it holds. A deck with none never reaches the client. */
  cards: number;
  /** How many this learner answered correctly last time they saw them. */
  known: number;
  /** How many are waiting now — never seen, or back round again. */
  due: number;
  /** Written by the engine for a curriculum topic, rather than published by a school. */
  generated?: boolean;
  keyStage?: string;
  yearGroup?: string;
  /** The cover the pipeline drew for this topic (#994). Null until there is one. */
  titleImage?: string | null;
};

/**
 * One deck on the Explore shelf (#1009).
 *
 * Not a `FlashcardDeckSummary`: it has no id, because it is not this learner's deck yet. It is a
 * curriculum topic that already has cards waiting, and opening it is what makes it theirs.
 */
export type ShelfDeck = {
  topicId: number;
  keyStage: string;
  yearGroup: string;
  subject: string;
  unit: string;
  topic: string;
  cards: number;
  titleImage?: string | null;
};

export type FlashcardCard = {
  id: string;
  question: string;
  answer: string;
  /** A nudge for a learner who is stuck, shown before they turn the card over. Often empty. */
  hint?: string;
  /**
   * The explanation read after the card is turned over (#1037), as bullets.
   *
   * Why the answer is the answer, where `answer` is only what it is. Absent on every card in the
   * seeded pool — they were written before the field existed — so the answer side is built to
   * read properly without it.
   */
  detail?: string[];
  /** A single emoji picturing the answer (#1037). The answer side's picture, where there is one. */
  icon?: string;
  /** What to draw on the front, as numbers. See `core/visuals`. */
  visual?: unknown;
  /**
   * Answer tiles, for the youngest learners (#1022).
   *
   * Absent on every other card, and absent is the normal case: a card without them is turned
   * over the way it always has been.
   */
  options?: { label: string; correct?: boolean; icon?: string; visual?: unknown }[];
  /** Waiting now. The server sorts these first; the screen does not re-sort. */
  due: boolean;
  /** How many times running they have known it. Zero after a miss. */
  streak: number;
  seen: boolean;
};

export type FlashcardDeckDetail = {
  deck: FlashcardDeckSummary;
  cards: FlashcardCard[];
};

export type FlashcardProgress = {
  seen: number;
  known: number;
  due: number;
};

/** One sitting, sent whole when the learner reaches the end of the deck. */
export type FlashcardReview = {
  results: { cardId: string; known: boolean }[];
  minutes: number;
};

export type FlashcardReviewResult = {
  reviewed: number;
  known: number;
  xp: number;
};
