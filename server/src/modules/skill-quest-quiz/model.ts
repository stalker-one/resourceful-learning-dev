import mongoose from 'mongoose';

/**
 * Generated Skill Quest quizzes (#638).
 *
 * Two collections, for two different lifetimes:
 *
 * - **`TopicQuizPool`** is the questions we have for a topic. Shared by every learner, kept, and
 *   topped up when it runs low — so the second child on a topic waits for nothing, and a retake
 *   is a different set of questions rather than the same five again.
 * - **`TopicQuizSession`** is the set one learner is answering right now, with the answers. It
 *   exists so marking does not depend on anything the browser sends back, and it expires: an
 *   abandoned quiz is not worth keeping, and a stale one must not be markable a week later.
 *
 * The admin-authored `Quiz` documents are untouched. Nothing here writes to them, so the feature
 * flag can go back off and the hand-typed questions are still there.
 */

const generatedQuestionSchema = new mongoose.Schema(
  {
    /** The engine's id for the question, unique across batches so a pool can hold several. */
    questionId: { type: String, required: true },
    text: { type: String, required: true },
    choices: { type: [String], required: true },
    correctIndex: { type: Number, required: true },
    explanation: { type: String, default: '' },
    difficulty: { type: String, default: 'foundation' },
    /**
     * What to draw beside the question (#911), as numbers rather than a picture: eight stars
     * four across, two groups of six and three, a bar in four parts with one shaded. Mixed
     * because its shape depends on `renderType` and the authority on that is the engine —
     * `server/src/modules/skill-quest-quiz/visuals.ts` checks the few fields we rely on and
     * drops anything it cannot draw.
     */
    visual: { type: mongoose.Schema.Types.Mixed, default: null },
    /** "Which picture shows exactly 6 circles?" — one picture per choice, same order. */
    optionCounts: { type: [Number], default: [] },
    optionObject: { type: String, default: 'circle' },
  },
  { _id: false },
);

const topicQuizPoolSchema = new mongoose.Schema(
  {
    topicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true },
    /** `foundation | mixed | higher`. A topic has one pool per band. */
    band: { type: String, required: true, default: 'mixed' },
    /** The prompt that wrote these. A new prompt starts a new pool rather than mixing eras. */
    promptVersion: { type: String, default: '' },
    questions: { type: [generatedQuestionSchema], default: [] },
    /** What the labels were when we generated, so a renamed topic is regenerated, not reused. */
    labelsKey: { type: String, default: '' },
    lastGeneratedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

topicQuizPoolSchema.index({ topicId: 1, band: 1, promptVersion: 1 }, { unique: true });

const topicQuizSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    /** What the learner opened: an admin `Quiz` id or a `Topic` id — whatever is in the url. */
    targetId: { type: String, required: true },
    topicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic', required: true },
    subject: { type: String, default: '' },
    unit: { type: String, default: '' },
    title: { type: String, default: '' },
    band: { type: String, default: 'mixed' },
    passThresholdPct: { type: Number, default: 70 },
    /** In the order the learner sees them, with the answers they are marked against. */
    questions: { type: [generatedQuestionSchema], default: [] },
    submittedAt: { type: Date, default: null },
    /** Abandoned quizzes clean themselves up; a stale one must not still be markable. */
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true },
);

topicQuizSessionSchema.index({ userId: 1, targetId: 1, createdAt: -1 });
topicQuizSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const TopicQuizPool =
  mongoose.models.TopicQuizPool || mongoose.model('TopicQuizPool', topicQuizPoolSchema);
export const TopicQuizSession =
  mongoose.models.TopicQuizSession || mongoose.model('TopicQuizSession', topicQuizSessionSchema);

export type GeneratedQuestion = {
  questionId: string;
  text: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
  difficulty: string;
  visual?: unknown;
  optionCounts?: number[];
  optionObject?: string;
};

/**
 * What the browser may see: the question, its choices and the picture — never which one is right.
 *
 * The picture goes out with the question rather than being worked out in the browser, because
 * only the generator knows there are eight stars. Nothing here gives the answer away: a count or
 * a pair of group sizes is exactly what the learner is being asked to read for themselves.
 */
export function forLearner(question: GeneratedQuestion) {
  return {
    text: question.text,
    choices: question.choices,
    imageUrl: '',
    visual: question.visual ?? null,
    optionCounts: question.optionCounts ?? [],
    optionObject: question.optionObject || 'circle',
  };
}
