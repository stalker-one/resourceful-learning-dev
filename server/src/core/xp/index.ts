/**
 * XP earned outside Skill Quest (#993): today, games linked through the game integration.
 *
 * A student's RL XP has always been the sum of their Skill Quest points (`SkillProgress.points`).
 * Game XP is kept as its own ledger — one row per game played, so the same game is never counted
 * twice and "this week" means what it says — and added to that sum wherever XP is totalled (the
 * navbar, the leaderboards, the parent hub, the rewards centre). It lives in `core` because those
 * places belong to different modules, and modules never import each other.
 */

import mongoose, { Schema, type Types } from 'mongoose';

export type GameXpAwardAttrs = {
  /** The API key (the game) that reported it. */
  apiKeyId: Types.ObjectId;
  userId: Types.ObjectId;
  /** The game's own id for this play; unique per game, which is what stops double counting. */
  gameId: string;
  xp: number;
  /** What the rules would have given before the daily / weekly caps. */
  earned: number;
  correctAnswers: number;
  totalQuestions: number;
  createdAt: Date;
};

const GameXpAwardSchema = new Schema<GameXpAwardAttrs>(
  {
    apiKeyId: { type: Schema.Types.ObjectId, required: true, ref: 'ApiKey' },
    userId: { type: Schema.Types.ObjectId, required: true, ref: 'User', index: true },
    gameId: { type: String, required: true, trim: true, maxlength: 128 },
    xp: { type: Number, required: true, min: 0 },
    earned: { type: Number, required: true, min: 0 },
    correctAnswers: { type: Number, default: 0, min: 0 },
    totalQuestions: { type: Number, default: 0, min: 0 },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'game_xp_awards' },
);

GameXpAwardSchema.index({ apiKeyId: 1, gameId: 1 }, { unique: true });
GameXpAwardSchema.index({ userId: 1, createdAt: -1 });

export const GameXpAward =
  (mongoose.models.GameXpAward as mongoose.Model<GameXpAwardAttrs> | undefined) ??
  mongoose.model<GameXpAwardAttrs>('GameXpAward', GameXpAwardSchema);

function objectIds(ids: Array<string | Types.ObjectId>): Types.ObjectId[] {
  return ids
    .map((id) => String(id))
    .filter((id) => mongoose.isValidObjectId(id))
    .map((id) => new mongoose.Types.ObjectId(id));
}

/** Game XP per student, optionally only since a moment (this week). Every student when `userIds` is omitted. */
export async function gameXpByUser(
  userIds?: Array<string | Types.ObjectId>,
  since?: Date,
): Promise<Map<string, number>> {
  const match: Record<string, unknown> = {};
  if (userIds) match.userId = { $in: objectIds(userIds) };
  if (since) match.createdAt = { $gte: since };
  const rows = await GameXpAward.aggregate<{ _id: Types.ObjectId; xp: number }>([
    ...(Object.keys(match).length ? [{ $match: match }] : []),
    { $group: { _id: '$userId', xp: { $sum: '$xp' } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), Number(row.xp) || 0]));
}

/** One student's game XP, optionally since a moment. */
export async function gameXpOf(userId: string | Types.ObjectId, since?: Date): Promise<number> {
  return (await gameXpByUser([userId], since)).get(String(userId)) ?? 0;
}
