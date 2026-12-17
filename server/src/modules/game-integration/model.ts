/**
 * Game integration (#993): linking an external game to RL student accounts.
 *
 * - `GameSettings` — one document: the game's name, where students may be sent back to after
 *   signing in, the sign-up link for guests, and the XP rules.
 * - `GameAuthCode` — the one-time code a student's sign-in hands the game, swapped once for a
 *   student token. Only its hash is stored; it expires in minutes.
 * - `GameDeveloper` — the game developer's own login, which opens the game integration screen
 *   and nothing else in the admin.
 *
 * Game XP itself is in `core/xp` (`GameXpAward`), because it is counted wherever XP is totalled.
 */

import mongoose, { Schema, type HydratedDocument, type Types } from 'mongoose';

export type XpRules = {
  xpPerGame: number;
  xpPerCorrectAnswer: number;
  maxXpPerGame: number;
  dailyCap: number;
  weeklyCap: number;
};

export const DEFAULT_RULES: XpRules = {
  xpPerGame: 5,
  xpPerCorrectAnswer: 2,
  maxXpPerGame: 50,
  dailyCap: 100,
  weeklyCap: 400,
};

export type GameSettingsAttrs = {
  key: 'default';
  gameName: string;
  /** Exact addresses a student may be returned to with their code. */
  redirectUris: string[];
  /** Where a guest is sent after a game to make an RL account. Empty means RL's own sign-up page. */
  signupUrl: string;
  /** How long a student token lasts. */
  tokenTtlHours: number;
  rules: XpRules;
};

const RulesSchema = new Schema<XpRules>(
  {
    xpPerGame: { type: Number, default: DEFAULT_RULES.xpPerGame, min: 0, max: 1000 },
    xpPerCorrectAnswer: { type: Number, default: DEFAULT_RULES.xpPerCorrectAnswer, min: 0, max: 1000 },
    maxXpPerGame: { type: Number, default: DEFAULT_RULES.maxXpPerGame, min: 0, max: 10000 },
    dailyCap: { type: Number, default: DEFAULT_RULES.dailyCap, min: 0, max: 100000 },
    weeklyCap: { type: Number, default: DEFAULT_RULES.weeklyCap, min: 0, max: 1000000 },
  },
  { _id: false },
);

const GameSettingsSchema = new Schema<GameSettingsAttrs>(
  {
    key: { type: String, default: 'default', unique: true },
    gameName: { type: String, default: 'RL Game', trim: true, maxlength: 80 },
    redirectUris: { type: [String], default: [] },
    signupUrl: { type: String, default: '', trim: true, maxlength: 400 },
    tokenTtlHours: { type: Number, default: 24 * 7, min: 1, max: 24 * 90 },
    rules: { type: RulesSchema, default: () => ({ ...DEFAULT_RULES }) },
  },
  { timestamps: true, collection: 'game_settings' },
);

export type GameAuthCodeAttrs = {
  codeHash: string;
  userId: Types.ObjectId;
  redirectUri: string;
  usedAt: Date | null;
  expiresAt: Date;
};

const GameAuthCodeSchema = new Schema<GameAuthCodeAttrs>(
  {
    codeHash: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, required: true, ref: 'User' },
    redirectUri: { type: String, required: true },
    usedAt: { type: Date, default: null },
    // Mongo drops expired codes on its own.
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true, collection: 'game_auth_codes' },
);

export type GameDeveloperAttrs = {
  email: string;
  name: string;
  passwordHash: string;
  active: boolean;
  lastLoginAt: Date | null;
  createdBy: string;
};

const GameDeveloperSchema = new Schema<GameDeveloperAttrs>(
  {
    email: { type: String, required: true, unique: true, trim: true, lowercase: true, maxlength: 200 },
    name: { type: String, default: '', trim: true, maxlength: 120 },
    passwordHash: { type: String, required: true },
    active: { type: Boolean, default: true },
    lastLoginAt: { type: Date, default: null },
    createdBy: { type: String, default: '' },
  },
  { timestamps: true, collection: 'game_developers' },
);

export type GameSettingsDoc = HydratedDocument<GameSettingsAttrs>;
export type GameDeveloperDoc = HydratedDocument<GameDeveloperAttrs>;

export const GameSettings =
  (mongoose.models.GameSettings as mongoose.Model<GameSettingsAttrs> | undefined) ??
  mongoose.model<GameSettingsAttrs>('GameSettings', GameSettingsSchema);
export const GameAuthCode =
  (mongoose.models.GameAuthCode as mongoose.Model<GameAuthCodeAttrs> | undefined) ??
  mongoose.model<GameAuthCodeAttrs>('GameAuthCode', GameAuthCodeSchema);
export const GameDeveloper =
  (mongoose.models.GameDeveloper as mongoose.Model<GameDeveloperAttrs> | undefined) ??
  mongoose.model<GameDeveloperAttrs>('GameDeveloper', GameDeveloperSchema);
