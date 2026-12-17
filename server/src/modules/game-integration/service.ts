/**
 * Game integration (#993): the rules, the sign-in codes and tokens, XP, test accounts and the
 * game developer's logins. Routes are in `index.ts`.
 */

import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import mongoose, { type Types } from 'mongoose';
import { hashPassword, verifyPassword } from '../../core/auth/passwords.js';
import { AppError } from '../../core/errors/index.js';
import { GameXpAward, gameXpOf } from '../../core/xp/index.js';
import SkillProgress from '../../legacy/models/SkillProgress.js';
import User from '../../legacy/models/User.js';
import {
  DEFAULT_RULES,
  GameAuthCode,
  GameDeveloper,
  GameSettings,
  type GameSettingsDoc,
  type XpRules,
} from './model.js';

/** A sign-in code is swapped within minutes or not at all. */
export const CODE_TTL_MS = 5 * 60 * 1000;
const TOKEN_AUDIENCE = 'rl-game';
const DEV_AUDIENCE = 'rl-game-developer';
export const DEV_COOKIE = 'game_dev_token';
export const DEV_TTL_HOURS = 12;

const sha256 = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

// —— settings ——

export async function getSettings(): Promise<GameSettingsDoc> {
  const found = await GameSettings.findOne({ key: 'default' }).exec();
  if (found) return found;
  try {
    return await GameSettings.create({ key: 'default', rules: { ...DEFAULT_RULES } });
  } catch {
    // Two first requests at once: the other one made it.
    return (await GameSettings.findOne({ key: 'default' }).exec())!;
  }
}

export function rulesOf(settings: GameSettingsDoc): XpRules {
  const r = (settings.rules ?? {}) as Partial<XpRules>;
  return {
    xpPerGame: r.xpPerGame ?? DEFAULT_RULES.xpPerGame,
    xpPerCorrectAnswer: r.xpPerCorrectAnswer ?? DEFAULT_RULES.xpPerCorrectAnswer,
    maxXpPerGame: r.maxXpPerGame ?? DEFAULT_RULES.maxXpPerGame,
    dailyCap: r.dailyCap ?? DEFAULT_RULES.dailyCap,
    weeklyCap: r.weeklyCap ?? DEFAULT_RULES.weeklyCap,
  };
}

/** A student may be sent back only to an https address, or to localhost while the game is built. */
export function isAcceptableRedirect(uri: string): boolean {
  try {
    const url = new URL(uri);
    if (url.hash) return false;
    if (url.protocol === 'https:') return true;
    return url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname);
  } catch {
    return false;
  }
}

/** Exactly one of the saved addresses, so a code can never be sent anywhere else. */
export function redirectAllowed(settings: GameSettingsDoc, uri: string): boolean {
  return (settings.redirectUris ?? []).includes(uri);
}

export function signupUrlOf(settings: GameSettingsDoc, clientUri: string): string {
  return settings.signupUrl || `${clientUri.replace(/\/$/, '')}/signup?from=game`;
}

// —— sign-in: one-time codes and student tokens ——

export async function createCode(userId: string, redirectUri: string): Promise<string> {
  const code = crypto.randomBytes(32).toString('base64url');
  await GameAuthCode.create({
    codeHash: sha256(code),
    userId,
    redirectUri,
    expiresAt: new Date(Date.now() + CODE_TTL_MS),
  });
  return code;
}

/** The student a code was made for, if it is fresh, unused and sent with the same address. Once only. */
export async function redeemCode(code: string, redirectUri: string): Promise<string | null> {
  const row = await GameAuthCode.findOneAndUpdate(
    { codeHash: sha256(code), usedAt: null, expiresAt: { $gt: new Date() } },
    { $set: { usedAt: new Date() } },
    { new: false },
  ).lean();
  if (!row || row.redirectUri !== redirectUri) return null;
  return String(row.userId);
}

type TokenClaims = { sub: string; key: string };

export function issueStudentToken(userId: string, apiKeyId: string, ttlHours: number, secret: string): string {
  return jwt.sign({ key: apiKeyId }, secret, { subject: userId, audience: TOKEN_AUDIENCE, expiresIn: `${ttlHours}h` });
}

/** The student a token belongs to — only for the game (API key) it was issued to. */
export function verifyStudentToken(token: string, apiKeyId: string, secret: string): string {
  let claims: TokenClaims;
  try {
    claims = jwt.verify(token, secret, { audience: TOKEN_AUDIENCE }) as TokenClaims;
  } catch {
    throw new AppError('GAME_TOKEN_INVALID', 401, 'The student token is missing, expired or not valid');
  }
  if (claims.key !== apiKeyId) {
    throw new AppError('GAME_TOKEN_INVALID', 401, 'This student token was issued to a different API key');
  }
  return claims.sub;
}

// —— the student and their XP ——

type UserLean = { _id: Types.ObjectId; name?: string; displayName?: string; role?: string; isTestAccount?: boolean };

async function studentOf(userId: string): Promise<UserLean> {
  if (!mongoose.isValidObjectId(userId)) throw new AppError('GAME_STUDENT_NOT_FOUND', 404, 'Student not found');
  const user = (await User.findById(userId).select('name displayName role isTestAccount').lean()) as UserLean | null;
  if (!user) throw new AppError('GAME_STUDENT_NOT_FOUND', 404, 'Student not found');
  return user;
}

export async function skillQuestXpOf(userId: string): Promise<number> {
  const rows = (await SkillProgress.find({ userId }).select('points').lean()) as Array<{ points?: number }>;
  return rows.reduce((sum, row) => sum + (Number(row.points) || 0), 0);
}

export async function xpSummary(userId: string) {
  const [skillQuest, game] = await Promise.all([skillQuestXpOf(userId), gameXpOf(userId)]);
  return { total: skillQuest + game, game, skillQuest };
}

export function displayNameOf(user: UserLean): string {
  return user.displayName?.trim() || user.name?.trim().split(/\s+/)[0] || 'Student';
}

export async function profileOf(userId: string) {
  const user = await studentOf(userId);
  return {
    id: String(user._id),
    displayName: displayNameOf(user),
    role: user.role ?? 'student',
    isTestAccount: user.isTestAccount === true,
    xp: await xpSummary(userId),
  };
}

export function startOfUtcDay(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Monday 00:00 UTC, the week the leaderboards already use. */
export function startOfUtcWeek(now = new Date()): Date {
  const day = now.getUTCDay();
  const diff = day === 0 ? -6 : 1 - day;
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + diff));
}

export function xpForGame(rules: XpRules, correctAnswers: number): number {
  return Math.max(0, Math.min(rules.maxXpPerGame, rules.xpPerGame + rules.xpPerCorrectAnswer * correctAnswers));
}

export async function capsFor(userId: string, rules: XpRules, now = new Date()) {
  const [today, week] = await Promise.all([gameXpOf(userId, startOfUtcDay(now)), gameXpOf(userId, startOfUtcWeek(now))]);
  return {
    dailyCap: rules.dailyCap,
    weeklyCap: rules.weeklyCap,
    gameXpToday: today,
    gameXpThisWeek: week,
    remainingToday: Math.max(0, rules.dailyCap - today),
    remainingThisWeek: Math.max(0, rules.weeklyCap - week),
  };
}

type Award = {
  apiKeyId: string;
  userId: string;
  gameId: string;
  correctAnswers: number;
  totalQuestions: number;
};

/**
 * XP for one game: the rules applied server-side, then the daily and weekly caps. The same
 * `gameId` from the same game is recorded once; sending it again answers what was awarded the
 * first time with `duplicate: true` and changes nothing.
 */
export async function awardXp(input: Award, rules: XpRules) {
  await studentOf(input.userId);
  const existing = await GameXpAward.findOne({ apiKeyId: input.apiKeyId, gameId: input.gameId }).lean();
  if (existing) {
    if (String(existing.userId) !== input.userId) {
      throw new AppError('GAME_ID_TAKEN', 409, 'That gameId was already used for another student');
    }
    return { awarded: existing.xp, earned: existing.earned, duplicate: true, capped: existing.xp < existing.earned };
  }
  const earned = xpForGame(rules, input.correctAnswers);
  const caps = await capsFor(input.userId, rules);
  const xp = Math.min(earned, caps.remainingToday, caps.remainingThisWeek);
  try {
    await GameXpAward.create({ ...input, xp, earned });
  } catch (err) {
    // The same game reported twice at once: the first write won, so answer as a repeat.
    if ((err as { code?: number }).code === 11000) {
      const first = await GameXpAward.findOne({ apiKeyId: input.apiKeyId, gameId: input.gameId }).lean();
      if (first) return { awarded: first.xp, earned: first.earned, duplicate: true, capped: first.xp < first.earned };
    }
    throw err;
  }
  return { awarded: xp, earned, duplicate: false, capped: xp < earned };
}

// —— test accounts ——

function randomPassword(): string {
  // Unambiguous letters and digits, plus a symbol, so it passes any password rule.
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  const bytes = crypto.randomBytes(14);
  return `${Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('')}!7`;
}

export async function createTestAccount(createdBy: string) {
  const tag = crypto.randomBytes(4).toString('hex');
  const email = `game-test-${tag}@test.resourcefullearning.invalid`;
  const displayName = `GameTest${tag.slice(0, 5)}`;
  const password = randomPassword();
  const user = await User.create({
    email,
    password_hash: await hashPassword(password),
    name: `Game Test ${tag.slice(0, 5)}`,
    displayName,
    displayNameKey: displayName.toLowerCase(),
    role: 'student',
    emailVerified: true,
    emailVerifiedAt: new Date(),
    isTestAccount: true,
  });
  void createdBy;
  return { id: String(user._id), email, password, displayName };
}

export async function listTestAccounts() {
  const users = (await User.find({ isTestAccount: true }).select('email displayName createdAt').sort({ createdAt: -1 }).lean()) as Array<{
    _id: Types.ObjectId;
    email: string;
    displayName?: string;
    createdAt?: Date;
  }>;
  const xp = await Promise.all(users.map((u) => gameXpOf(u._id)));
  return users.map((u, i) => ({
    id: String(u._id),
    email: u.email,
    displayName: u.displayName ?? '',
    createdAt: u.createdAt ?? null,
    gameXp: xp[i] ?? 0,
  }));
}

/** Only ever a test account: a real student can never be removed from here. */
export async function deleteTestAccount(id: string): Promise<boolean> {
  if (!mongoose.isValidObjectId(id)) return false;
  const deleted = await User.deleteOne({ _id: id, isTestAccount: true });
  if (!deleted.deletedCount) return false;
  await Promise.all([GameXpAward.deleteMany({ userId: id }), GameAuthCode.deleteMany({ userId: id })]);
  return true;
}

// —— the game developer's login ——

export async function createDeveloper(email: string, name: string, createdBy: string) {
  if (await GameDeveloper.findOne({ email: email.toLowerCase() }).lean()) {
    throw new AppError('GAME_DEVELOPER_EXISTS', 409, 'There is already a game developer login for that email');
  }
  const password = randomPassword();
  const dev = await GameDeveloper.create({ email, name, passwordHash: await hashPassword(password), createdBy });
  return { id: String(dev._id), email: dev.email, name: dev.name, password };
}

export async function listDevelopers() {
  const rows = await GameDeveloper.find().sort({ createdAt: -1 }).lean();
  return rows.map((d) => ({
    id: String(d._id),
    email: d.email,
    name: d.name,
    active: d.active,
    lastLoginAt: d.lastLoginAt,
  }));
}

export async function deleteDeveloper(id: string): Promise<boolean> {
  if (!mongoose.isValidObjectId(id)) return false;
  return (await GameDeveloper.deleteOne({ _id: id })).deletedCount > 0;
}

export async function loginDeveloper(email: string, password: string, secret: string) {
  const dev = await GameDeveloper.findOne({ email: email.trim().toLowerCase(), active: true }).exec();
  // The same answer for a wrong email and a wrong password.
  if (!dev || !(await verifyPassword(password, dev.passwordHash))) {
    throw new AppError('GAME_DEVELOPER_LOGIN_FAILED', 401, 'Wrong email or password');
  }
  dev.lastLoginAt = new Date();
  await dev.save();
  const token = jwt.sign({}, secret, { subject: String(dev._id), audience: DEV_AUDIENCE, expiresIn: `${DEV_TTL_HOURS}h` });
  return { token, developer: { id: String(dev._id), email: dev.email, name: dev.name } };
}

/** The developer a cookie belongs to, while their login still exists and is active. */
export async function developerFromToken(token: string, secret: string) {
  try {
    const claims = jwt.verify(token, secret, { audience: DEV_AUDIENCE }) as { sub: string };
    const dev = await GameDeveloper.findOne({ _id: claims.sub, active: true }).lean();
    return dev ? { id: String(dev._id), email: dev.email, name: dev.name } : null;
  } catch {
    return null;
  }
}
