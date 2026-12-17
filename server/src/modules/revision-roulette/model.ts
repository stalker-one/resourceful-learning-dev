/**
 * `roulette_spins`: what the wheel landed on, and whether the learner did it.
 *
 * Kept server-side for three reasons: "spin again" must not offer the same topic twice in a
 * sitting, completing a challenge has to credit the right topic, and the history strip shows
 * what was spun today.
 */

import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose';

export type SpinActivity = {
  type: string;
  ref: string;
  url: string;
};

export type SpinTask = {
  kind: string;
  minutes: number;
  activity: SpinActivity;
  blurb: string;
};

export type RouletteSpinAttrs = {
  userId: string;
  schoolId: string;
  subjectIds: number[];
  /** The segments the learner built the wheel from (#198); empty for a surprise spin. */
  unitIds: number[];
  minutes: number;
  keyStage: string;
  yearGroup: string;
  subjectId: number;
  subjectName: string;
  unitId: number;
  unitName: string;
  topicId: number;
  topic: string;
  task: SpinTask;
  didYouKnow: string;
  reason: string;
  status: 'spun' | 'completed';
  xpEarned: number;
  completedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type RouletteSpinDoc = HydratedDocument<RouletteSpinAttrs>;

const ActivitySchema = new Schema<SpinActivity>(
  {
    type: { type: String, required: true },
    ref: { type: String, default: '' },
    url: { type: String, required: true },
  },
  { _id: false },
);

const TaskSchema = new Schema<SpinTask>(
  {
    kind: { type: String, required: true },
    minutes: { type: Number, required: true },
    activity: { type: ActivitySchema, required: true },
    blurb: { type: String, default: '' },
  },
  { _id: false },
);

const SpinSchema = new Schema<RouletteSpinAttrs>(
  {
    userId: { type: String, required: true, index: true },
    schoolId: { type: String, required: true, default: 'default' },
    subjectIds: { type: [Number], default: [] },
    unitIds: { type: [Number], default: [] },
    minutes: { type: Number, required: true },
    keyStage: { type: String, default: '' },
    yearGroup: { type: String, default: '' },
    subjectId: { type: Number, required: true },
    subjectName: { type: String, default: '' },
    unitId: { type: Number, default: 0 },
    unitName: { type: String, default: '' },
    topicId: { type: Number, required: true },
    topic: { type: String, default: '' },
    task: { type: TaskSchema, required: true },
    didYouKnow: { type: String, default: '' },
    reason: { type: String, default: '' },
    status: { type: String, enum: ['spun', 'completed'], required: true, default: 'spun' },
    xpEarned: { type: Number, default: 0 },
    completedAt: { type: Date },
  },
  { collection: 'roulette_spins', timestamps: true, minimize: false },
);
SpinSchema.index({ userId: 1, createdAt: -1 });

export const RouletteSpin: Model<RouletteSpinAttrs> =
  (mongoose.models.RouletteSpin as Model<RouletteSpinAttrs> | undefined) ??
  mongoose.model<RouletteSpinAttrs>('RouletteSpin', SpinSchema);

/** The spin as the client uses it: the engine's result plus the id it is completed by. */
export function toClient(doc: RouletteSpinDoc) {
  return {
    id: doc._id.toString(),
    subjectId: doc.subjectId,
    subjectName: doc.subjectName,
    unitId: doc.unitId,
    unitName: doc.unitName,
    topicId: doc.topicId,
    topic: doc.topic,
    task: doc.task,
    didYouKnow: doc.didYouKnow,
    reason: doc.reason,
    status: doc.status,
    minutes: doc.minutes,
    createdAt: doc.createdAt.toISOString(),
  };
}
