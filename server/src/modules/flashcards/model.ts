import { Schema, model, type HydratedDocument } from 'mongoose';

/**
 * What this learner knows, one row per card they have been shown (#129).
 *
 * Per card rather than per deck, because the whole point of flashcards is that the ones you keep
 * getting wrong come back sooner. A deck-level score would tell us somebody is "70% through
 * Fractions" and nothing about *which* three cards to put in front of them next.
 *
 * `dueAt` is the only scheduling this holds: the card is not shown again until then. The spacing
 * is deliberately simple — see `nextDue` — because a learner who studies twice a week does not
 * need a model of forgetting, they need the cards they missed to come round again.
 */
export type FlashcardProgressAttrs = {
  userId: string;
  deckId: string;
  cardId: string;
  /** How many times in a row they have said they know it. Resets to 0 on a miss. */
  streak: number;
  knownCount: number;
  unknownCount: number;
  lastKnown: boolean;
  lastSeenAt: Date;
  /** When this card may be shown again. A missed card is due immediately. */
  dueAt: Date;
};

const FlashcardProgressSchema = new Schema<FlashcardProgressAttrs>(
  {
    userId: { type: String, required: true, index: true },
    deckId: { type: String, required: true },
    cardId: { type: String, required: true },
    streak: { type: Number, default: 0 },
    knownCount: { type: Number, default: 0 },
    unknownCount: { type: Number, default: 0 },
    lastKnown: { type: Boolean, default: false },
    lastSeenAt: { type: Date, default: () => new Date() },
    dueAt: { type: Date, default: () => new Date() },
  },
  { timestamps: true },
);

// One row per learner per card: the review route upserts on exactly this pair.
FlashcardProgressSchema.index({ userId: 1, cardId: 1 }, { unique: true });
// "What is due in this deck" is the query the study screen opens with.
FlashcardProgressSchema.index({ userId: 1, deckId: 1, dueAt: 1 });

export const FlashcardProgress = model<FlashcardProgressAttrs>(
  'FlashcardProgress',
  FlashcardProgressSchema,
);

export type FlashcardProgressDoc = HydratedDocument<FlashcardProgressAttrs>;

/**
 * How long until a card comes round again, by how many times running it has been known.
 *
 * Doubling days from one, capped at a fortnight. Not Leitner, not SM-2: those earn their
 * complexity over months of daily use, and a learner revising a topic for a test next week is
 * better served by "the ones you missed, again, now" than by an optimal interval they will never
 * reach. A missed card is due immediately — that is the behaviour people actually expect.
 */
export function nextDue(streak: number, from = new Date()): Date {
  if (streak <= 0) return new Date(from);
  const days = Math.min(14, 2 ** (streak - 1));
  return new Date(from.getTime() + days * 86_400_000);
}

/**
 * A deck the engine wrote for one curriculum topic (#129).
 *
 * Shared, not owned. Two learners on the same Year 5 photosynthesis topic get the same cards, the
 * way two learners on the same Skill Quest topic get questions from the same pool — generation is
 * the expensive part and the cards are no less good for being read twice. What is personal is the
 * progress above, which is keyed on the card, so the shared deck and the private history never
 * have to know about each other.
 *
 * Keyed on topic **and** band **and** style, because "Photosynthesis, higher, formulae" is a
 * different deck from "Photosynthesis, foundation, key terms" — and on the prompt version, so a
 * better prompt starts a new deck instead of mixing two eras of card in one pile.
 *
 * `topicId` is `hub:<topicId>:<yearGroup>` for a Resource Hub topic (#937, see `deckTopicKey` in
 * `curriculum.ts`). Decks made before that are filed under a Content Manager ObjectId and are
 * still served to the learners who studied them.
 */
export type GeneratedCardAttrs = {
  cardId: string;
  front: string;
  back: string;
  hint: string;
  /**
   * The explanation read after the card is turned over (#1037), as bullets.
   *
   * Separate from `back`, which has to stay checkable in a second. Empty on every deck written
   * before this existed, which is all of the seeded pool.
   */
  detail: string[];
  /** A single emoji picturing the answer (#1037). Empty where the model had nothing apt. */
  icon: string;
  difficulty: string;
  /** Drawing instructions, as numbers. Mixed because the shape depends on `renderType`. */
  visual?: unknown;
  /**
   * Answer tiles for a card that is chosen rather than turned over (#1022).
   *
   * Absent on every card that is not for the youngest learners, and absent is the normal case:
   * a card without these behaves exactly as it always has.
   */
  options?: { label: string; correct: boolean; icon: string; visual?: unknown }[];
};

export type GeneratedDeckAttrs = {
  topicId: string;
  keyStage: string;
  yearGroup: string;
  subject: string;
  unit: string;
  topic: string;
  band: string;
  style: string;
  promptVersion: string;
  labelsKey: string;
  /** The generated cover for this topic, in our uploads volume (#994). */
  titleImage?: string;
  title: string;
  cards: GeneratedCardAttrs[];
  lastGeneratedAt: Date | null;
};

const GeneratedCardSchema = new Schema<GeneratedCardAttrs>(
  {
    cardId: { type: String, required: true },
    front: { type: String, required: true },
    back: { type: String, required: true },
    hint: { type: String, default: '' },
    // Undefined rather than [], so a deck stored before #1037 is not rewritten with an empty
    // array the first time it is read — the same bargain `options` makes above.
    detail: { type: [String], default: undefined },
    icon: { type: String, default: '' },
    difficulty: { type: String, default: 'foundation' },
    visual: { type: Schema.Types.Mixed, default: null },
    // Undefined rather than [] by default, so an old deck is not rewritten with an empty array
    // the first time it is read.
    options: { type: Schema.Types.Mixed, default: undefined },
  },
  { _id: false },
);

const GeneratedDeckSchema = new Schema<GeneratedDeckAttrs>(
  {
    topicId: { type: String, required: true },
    keyStage: { type: String, default: '' },
    yearGroup: { type: String, default: '' },
    subject: { type: String, default: '' },
    unit: { type: String, default: '' },
    topic: { type: String, default: '' },
    band: { type: String, default: 'mixed' },
    style: { type: String, default: 'mixed' },
    promptVersion: { type: String, default: '' },
    /** The names at the time of writing, so a renamed topic starts a new deck (#129). */
    labelsKey: { type: String, default: '' },
    titleImage: { type: String },
    title: { type: String, default: '' },
    cards: { type: [GeneratedCardSchema], default: [] },
    lastGeneratedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

GeneratedDeckSchema.index(
  { topicId: 1, band: 1, style: 1, promptVersion: 1 },
  { unique: true },
);

export const GeneratedDeck = model<GeneratedDeckAttrs>('FlashcardGeneratedDeck', GeneratedDeckSchema);

export type GeneratedDeckDoc = HydratedDocument<GeneratedDeckAttrs>;

/** What a deck grows to, and the fewest it is worth studying. */
export const DECK_TARGET = 24;
export const DECK_MIN = 8;
