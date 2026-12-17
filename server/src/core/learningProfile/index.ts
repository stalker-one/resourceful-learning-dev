/**
 * The shared learner model the Phase 1 tools need (#34 builds the rest: streaks, decay, events).
 *
 * - `recordAttempt(...)` → per-topic mastery counters from real answers, plus XP.
 * - `getWeakAreas(userId)` / `getWeakTopicIds(userId)` → what a learner keeps getting wrong, for
 *   "Test my weaknesses" and the recommendation on a results page. Attempts are the first source;
 *   Skill Quest's progress fills in while a learner has not answered anything yet.
 * - `recordActivity(...)` → the activity log (Parent Weekly Brief, planner adherence read it).
 *
 * Feature modules call these; they never read another module's collections directly.
 */

import mongoose, { Schema, type Model } from 'mongoose';
import Skill from '../../legacy/models/Skill.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';

export type Activity = {
  userId: string;
  feature: string;
  /** What was done, e.g. `worksheet.generated`. */
  kind: string;
  /** A reference into the feature's own data (a worksheet id, a session id). */
  ref?: string;
  minutes?: number;
  meta?: Record<string, unknown>;
};

type ActivityAttrs = Activity & { at: Date };

const ActivitySchema = new Schema<ActivityAttrs>(
  {
    userId: { type: String, required: true, index: true },
    feature: { type: String, required: true },
    kind: { type: String, required: true },
    ref: { type: String },
    minutes: { type: Number },
    meta: { type: Schema.Types.Mixed },
    at: { type: Date, required: true, default: () => new Date() },
  },
  { collection: 'learning_activity', minimize: false },
);
ActivitySchema.index({ userId: 1, at: -1 });

export const LearningActivity: Model<ActivityAttrs> =
  (mongoose.models.LearningActivity as Model<ActivityAttrs> | undefined) ??
  mongoose.model<ActivityAttrs>('LearningActivity', ActivitySchema);

/** One learner's standing on one hub topic: how often they answer it correctly. */
export type MasteryAttrs = {
  userId: string;
  topicId: number;
  topicName?: string;
  subjectId?: number;
  keyStage?: string;
  attempts: number;
  correct: number;
  /** Correct answers in a row; resets on a wrong one. */
  streak: number;
  lastSeenAt: Date;
};

const MasterySchema = new Schema<MasteryAttrs>(
  {
    userId: { type: String, required: true },
    topicId: { type: Number, required: true },
    topicName: { type: String },
    subjectId: { type: Number },
    keyStage: { type: String },
    attempts: { type: Number, required: true, default: 0 },
    correct: { type: Number, required: true, default: 0 },
    streak: { type: Number, required: true, default: 0 },
    lastSeenAt: { type: Date, required: true, default: () => new Date() },
  },
  { collection: 'learning_mastery', minimize: false },
);
MasterySchema.index({ userId: 1, topicId: 1 }, { unique: true });
MasterySchema.index({ userId: 1, lastSeenAt: -1 });

export const LearningMastery: Model<MasteryAttrs> =
  (mongoose.models.LearningMastery as Model<MasteryAttrs> | undefined) ??
  mongoose.model<MasteryAttrs>('LearningMastery', MasterySchema);

export type AttemptQuestion = {
  topicId: number;
  topicName?: string;
  correct: boolean;
};

export type Attempt = {
  userId: string;
  source: 'test-me' | 'quiz' | 'worksheet' | 'roulette';
  questions: AttemptQuestion[];
  subjectId?: number;
  keyStage?: string;
  ref?: string;
};

/** XP for one correct answer; a full five-question test is worth 50 with everything right. */
export const XP_PER_CORRECT = 10;

export async function recordActivity(activity: Activity): Promise<void> {
  await LearningActivity.create({ ...activity, at: new Date() });
}

/**
 * Folds a finished set of answers into the learner's per-topic counters and returns the XP.
 * One bulk write, so a five-question test costs a single round trip to a remote MongoDB.
 */
export async function recordAttempt(attempt: Attempt): Promise<{ xp: number }> {
  const byTopic = new Map<number, { correct: number; total: number; name?: string }>();
  for (const question of attempt.questions) {
    const entry = byTopic.get(question.topicId) ?? { correct: 0, total: 0, name: question.topicName };
    entry.total += 1;
    if (question.correct) entry.correct += 1;
    entry.name = entry.name ?? question.topicName;
    byTopic.set(question.topicId, entry);
  }

  const now = new Date();
  const operations = [...byTopic.entries()].map(([topicId, counts]) => ({
    updateOne: {
      filter: { userId: attempt.userId, topicId },
      update: {
        $inc: { attempts: counts.total, correct: counts.correct },
        $set: {
          lastSeenAt: now,
          ...(counts.name ? { topicName: counts.name } : {}),
          ...(attempt.subjectId ? { subjectId: attempt.subjectId } : {}),
          ...(attempt.keyStage ? { keyStage: attempt.keyStage } : {}),
          // A topic is "on a streak" only while every answer in the set was right.
          streak: counts.correct === counts.total ? counts.correct : 0,
        },
      },
      upsert: true,
    },
  }));
  if (operations.length > 0) await LearningMastery.bulkWrite(operations);

  const correct = attempt.questions.filter((question) => question.correct).length;
  return { xp: correct * XP_PER_CORRECT };
}

export type WeakTopic = { topicId: number; topicName: string; accuracy: number; attempts: number };

/**
 * Topics the learner gets wrong most often: at least two attempts, under 70 % correct, weakest
 * first. Ranking in MongoDB keeps the whole history out of the server's memory.
 */
export async function getWeakTopics(userId: string, options: { limit?: number } = {}): Promise<WeakTopic[]> {
  const limit = options.limit ?? 5;
  const rows = await LearningMastery.aggregate<WeakTopic>([
    { $match: { userId, attempts: { $gte: 2 } } },
    { $addFields: { accuracy: { $divide: ['$correct', '$attempts'] } } },
    { $match: { accuracy: { $lt: 0.7 } } },
    { $sort: { accuracy: 1, lastSeenAt: -1 } },
    { $limit: limit },
    { $project: { _id: 0, topicId: 1, topicName: { $ifNull: ['$topicName', ''] }, accuracy: 1, attempts: 1 } },
  ]);
  return rows;
}

/** Hub topic ids for the engine's weakness mode. */
export async function getWeakTopicIds(userId: string, options: { limit?: number } = {}): Promise<number[]> {
  return (await getWeakTopics(userId, options)).map((topic) => topic.topicId);
}

/**
 * Weak areas as names, for prompts ("focus on these"). Real attempts first; a learner who has
 * not answered anything yet falls back to the Skill Quest skills they are still learning.
 */
export async function getWeakAreas(userId: string, options: { limit?: number } = {}): Promise<string[]> {
  const limit = options.limit ?? 5;
  const fromAttempts = (await getWeakTopics(userId, { limit }))
    .map((topic) => topic.topicName)
    .filter((name) => name);
  if (fromAttempts.length > 0) return fromAttempts;

  if (!mongoose.isValidObjectId(userId)) return [];
  const rows = (await SkillProgress.find({ userId, status: 'learning' })
    .sort({ updatedAt: -1 })
    .limit(limit)
    .select('skillId')
    .lean()) as Array<{ skillId?: unknown }>;
  const ids = rows.map((row) => row.skillId).filter((id): id is mongoose.Types.ObjectId => !!id);
  if (ids.length === 0) return [];
  const skills = (await Skill.find({ _id: { $in: ids } }).select('name').lean()) as Array<{ _id: unknown; name?: string }>;
  const names = new Map(skills.map((skill) => [String(skill._id), skill.name ?? '']));
  return ids.map((id) => names.get(String(id)) ?? '').filter((name) => name !== '');
}

/**
 * Topics the learner has touched lately. Revision Roulette leans away from these so a spin does
 * not keep offering what was just practised.
 */
export async function getRecentTopicIds(
  userId: string,
  options: { days?: number; limit?: number } = {},
): Promise<number[]> {
  const days = options.days ?? 7;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const rows = await LearningMastery.find({ userId, lastSeenAt: { $gte: since } })
    .sort({ lastSeenAt: -1 })
    .limit(options.limit ?? 50)
    .select('topicId')
    .lean();
  return rows.map((row) => row.topicId);
}

export type ProfileSignals = { weakTopicIds: number[]; recentTopicIds: number[] };

/**
 * Weak and recently-practised topics in **one** query.
 *
 * Revision Roulette needs both on every spin, and MongoDB is remote (Atlas), so two round trips
 * are two round trips a learner waits for. A learner's mastery rows are few — read the recent
 * window once and derive both lists from it.
 */
export async function getProfileSignals(
  userId: string,
  options: { days?: number; weakLimit?: number; recentLimit?: number } = {},
): Promise<ProfileSignals> {
  const days = options.days ?? 7;
  const since = Date.now() - days * 24 * 60 * 60 * 1000;
  const rows = await LearningMastery.find({ userId })
    .sort({ lastSeenAt: -1 })
    .limit(200)
    .select('topicId attempts correct lastSeenAt')
    .lean();

  const weak = rows
    .filter((row) => row.attempts >= 2 && row.correct / row.attempts < 0.7)
    .sort((a, b) => a.correct / a.attempts - b.correct / b.attempts)
    .slice(0, options.weakLimit ?? 10)
    .map((row) => row.topicId);

  const recent = rows
    .filter((row) => new Date(row.lastSeenAt).getTime() >= since)
    .slice(0, options.recentLimit ?? 50)
    .map((row) => row.topicId);

  return { weakTopicIds: weak, recentTopicIds: recent };
}

/** The learner's answers on these hub topics, by topic id. Topics never answered are left out. */
export async function getMasteryForTopics(
  userId: string,
  topicIds: number[],
): Promise<Record<number, { attempts: number; correct: number }>> {
  if (topicIds.length === 0) return {};
  const rows = await LearningMastery.find({ userId, topicId: { $in: topicIds } })
    .select({ topicId: 1, attempts: 1, correct: 1 })
    .lean();
  return Object.fromEntries(rows.map((row) => [row.topicId, { attempts: row.attempts, correct: row.correct }]));
}

/** Everything the learner has answered, strongest first — the profile page's mastery list. */
export async function getMastery(userId: string, limit = 20): Promise<MasteryAttrs[]> {
  return LearningMastery.find({ userId }).sort({ lastSeenAt: -1 }).limit(limit).lean();
}
