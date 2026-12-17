/**
 * `test_me_sessions`: one five-question test.
 *
 * The engine hands over questions **with** their answers. They are stored here and never
 * serialised to the browser until the learner has answered — `toClient` is the only shape the
 * client ever sees, so an answer cannot leak through the session or the history endpoints.
 */

import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose';

export type StoredQuestion = {
  id: string;
  type: string;
  stem: string;
  options?: string[];
  correctIndex?: number;
  answer: string;
  explanation: string;
  marks: number;
  difficulty: string;
  /** Unset on a whole-unit test (#1109): its questions are filed under no topic. */
  topicRef?: number | null;
  topicName?: string;
  latex?: boolean;
};

export type StoredAnswer = {
  questionId: string;
  given: string;
  correct: boolean;
  /** Where the verdict came from, so marking can be audited later. */
  markedBy: 'rules' | 'engine';
  feedback?: string;
  answeredAt: Date;
  seconds?: number;
};

export type TestMeSessionAttrs = {
  userId: string;
  schoolId: string;
  mode: 'topic' | 'weaknesses';
  status: 'in_progress' | 'complete';
  curriculum: {
    keyStage?: string;
    yearGroup?: string;
    subjectId?: number;
    unitId?: number;
    topicId?: number;
  };
  labels?: Record<string, string>;
  questions: StoredQuestion[];
  answers: StoredAnswer[];
  score: number;
  xpEarned: number;
  startedAt: Date;
  finishedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type TestMeSessionDoc = HydratedDocument<TestMeSessionAttrs>;

const QuestionSchema = new Schema<StoredQuestion>(
  {
    id: { type: String, required: true },
    type: { type: String, required: true },
    stem: { type: String, required: true },
    options: { type: [String] },
    correctIndex: { type: Number },
    answer: { type: String, required: true },
    explanation: { type: String, default: '' },
    marks: { type: Number, default: 1 },
    difficulty: { type: String, default: 'foundation' },
    // Not required: the engine leaves it unset on a whole-unit test's questions (#1208).
    topicRef: { type: Number, default: null },
    topicName: { type: String },
    latex: { type: Boolean },
  },
  { _id: false },
);

const AnswerSchema = new Schema<StoredAnswer>(
  {
    questionId: { type: String, required: true },
    given: { type: String, required: true },
    correct: { type: Boolean, required: true },
    markedBy: { type: String, enum: ['rules', 'engine'], required: true },
    feedback: { type: String },
    answeredAt: { type: Date, required: true, default: () => new Date() },
    seconds: { type: Number },
  },
  { _id: false },
);

const SessionSchema = new Schema<TestMeSessionAttrs>(
  {
    userId: { type: String, required: true, index: true },
    schoolId: { type: String, required: true, default: 'default' },
    mode: { type: String, enum: ['topic', 'weaknesses'], required: true, default: 'topic' },
    status: { type: String, enum: ['in_progress', 'complete'], required: true, default: 'in_progress' },
    curriculum: {
      keyStage: { type: String },
      yearGroup: { type: String },
      subjectId: { type: Number },
      unitId: { type: Number },
      topicId: { type: Number },
    },
    labels: { type: Schema.Types.Mixed },
    questions: { type: [QuestionSchema], default: [] },
    answers: { type: [AnswerSchema], default: [] },
    score: { type: Number, default: 0 },
    xpEarned: { type: Number, default: 0 },
    startedAt: { type: Date, required: true, default: () => new Date() },
    finishedAt: { type: Date },
  },
  { collection: 'test_me_sessions', timestamps: true, minimize: false },
);
SessionSchema.index({ userId: 1, createdAt: -1 });

export const TestMeSession: Model<TestMeSessionAttrs> =
  (mongoose.models.TestMeSession as Model<TestMeSessionAttrs> | undefined) ??
  mongoose.model<TestMeSessionAttrs>('TestMeSession', SessionSchema);

/** The session as the learner may see it: questions without answers or explanations. */
export function toClient(doc: TestMeSessionDoc) {
  const answered = new Set(doc.answers.map((answer) => answer.questionId));
  return {
    id: doc._id.toString(),
    mode: doc.mode,
    status: doc.status,
    curriculum: doc.curriculum,
    // The names behind the ids: the runner shows the topic and picks its symbol strip from the subject.
    labels: doc.labels ?? {},
    answered: [...answered],
    questions: doc.questions.map((question) => ({
      id: question.id,
      type: question.type,
      stem: question.stem,
      latex: Boolean(question.latex),
      options: question.options?.map((label, index) => ({ id: String(index), label })),
      marks: question.marks,
      difficulty: question.difficulty,
      topicRef: question.topicRef ?? null,
      topicName: question.topicName ?? '',
    })),
    startedAt: doc.startedAt.toISOString(),
  };
}

export function seconds(from: Date, to: Date): number {
  return Math.max(0, Math.round((to.getTime() - from.getTime()) / 1000));
}
