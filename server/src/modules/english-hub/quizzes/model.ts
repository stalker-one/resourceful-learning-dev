/**
 * English Hub quizzes (#928): what the engine writes (#927), reviewed by an admin, taken by learners.
 *
 * - `EnglishHubQuiz` — one per article per key: `act-1` … for the act checks, `final` for the
 *   final quiz. `draft` until an admin publishes it; learners only ever see published quizzes.
 * - `EnglishHubQuizAttempt` — every sitting, graded here. XP is awarded on a learner's first
 *   attempt at a quiz only, and a quiz counts as complete once it has been sat.
 * - `EnglishHubQuizGeneration` — one per article: the engine job writing its quizzes.
 */

import mongoose, { Schema, type HydratedDocument, type Types } from 'mongoose';

export type QuizKind = 'check' | 'final';

export type QuizQuestionAttrs = {
  id: string;
  tag: string;
  prompt: string;
  options: { id: string; label: string }[];
  answerId: string;
  explanation: string;
  takeaway?: string | null;
  sceneKey?: string | null;
};

export type QuizAttrs = {
  articleId: Types.ObjectId;
  key: string;
  kind: QuizKind;
  title: string;
  status: 'draft' | 'published';
  questions: QuizQuestionAttrs[];
  publishedAt: Date | null;
};

export type QuizAttemptAttrs = {
  userId: string;
  articleId: Types.ObjectId;
  quizKey: string;
  kind: QuizKind;
  correct: number;
  total: number;
  xpAwarded: number;
  answers: { questionId: string; optionId: string }[];
};

export type QuizGenerationAttrs = {
  articleId: Types.ObjectId;
  status: 'idle' | 'running' | 'succeeded' | 'failed';
  jobId: string;
  savedJobId: string;
  percent: number;
  stage: string;
  error: string;
  warnings: string[];
};

const QuestionSchema = new Schema<QuizQuestionAttrs>(
  {
    id: { type: String, required: true },
    tag: { type: String, default: 'Recall' },
    prompt: { type: String, required: true },
    options: {
      type: [new Schema({ id: { type: String, required: true }, label: { type: String, required: true } }, { _id: false })],
      default: [],
    },
    answerId: { type: String, required: true },
    explanation: { type: String, default: '' },
    takeaway: { type: String, default: null },
    sceneKey: { type: String, default: null },
  },
  { _id: false },
);

const QuizSchema = new Schema<QuizAttrs>(
  {
    articleId: { type: Schema.Types.ObjectId, ref: 'EnglishHubArticle', required: true },
    key: { type: String, required: true },
    kind: { type: String, enum: ['check', 'final'], required: true },
    title: { type: String, default: '' },
    status: { type: String, enum: ['draft', 'published'], default: 'draft' },
    questions: { type: [QuestionSchema], default: [] },
    publishedAt: { type: Date, default: null },
  },
  { timestamps: true },
);
QuizSchema.index({ articleId: 1, key: 1 }, { unique: true });

const AttemptSchema = new Schema<QuizAttemptAttrs>(
  {
    userId: { type: String, required: true },
    articleId: { type: Schema.Types.ObjectId, ref: 'EnglishHubArticle', required: true },
    quizKey: { type: String, required: true },
    kind: { type: String, enum: ['check', 'final'], required: true },
    correct: { type: Number, required: true },
    total: { type: Number, required: true },
    xpAwarded: { type: Number, default: 0 },
    answers: {
      type: [new Schema({ questionId: String, optionId: String }, { _id: false })],
      default: [],
    },
  },
  { timestamps: true },
);
AttemptSchema.index({ userId: 1, articleId: 1, quizKey: 1 });

const GenerationSchema = new Schema<QuizGenerationAttrs>(
  {
    articleId: { type: Schema.Types.ObjectId, ref: 'EnglishHubArticle', required: true, unique: true },
    status: { type: String, enum: ['idle', 'running', 'succeeded', 'failed'], default: 'idle' },
    jobId: { type: String, default: '' },
    savedJobId: { type: String, default: '' },
    percent: { type: Number, default: 0 },
    stage: { type: String, default: '' },
    error: { type: String, default: '' },
    warnings: { type: [String], default: [] },
  },
  { timestamps: true },
);

export const EnglishHubQuiz =
  mongoose.models.EnglishHubQuiz || mongoose.model<QuizAttrs>('EnglishHubQuiz', QuizSchema);
export const EnglishHubQuizAttempt =
  mongoose.models.EnglishHubQuizAttempt ||
  mongoose.model<QuizAttemptAttrs>('EnglishHubQuizAttempt', AttemptSchema);
export const EnglishHubQuizGeneration =
  mongoose.models.EnglishHubQuizGeneration ||
  mongoose.model<QuizGenerationAttrs>('EnglishHubQuizGeneration', GenerationSchema);

export type QuizDoc = HydratedDocument<QuizAttrs>;
export type QuizGenerationDoc = HydratedDocument<QuizGenerationAttrs>;
