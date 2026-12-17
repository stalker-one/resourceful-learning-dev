/**
 * `sessions`: one row per live refresh token.
 *
 * A login starts a **family**; every refresh rotates the token within it. The row keeps only a
 * keyed hash of the token, when it was rotated or revoked, and enough about the device to show a
 * learner their sessions later. Expired rows are removed by MongoDB itself (TTL index).
 */

import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose';

/**
 * Why a family ended. `another-device`, `idle` and `max-lifetime` are the session rules of #481;
 * `expired` is kept because rows written before them may still carry it.
 */
export type RevokeReason =
  | 'logout'
  | 'logout-all'
  | 'reuse'
  | 'expired'
  | 'idle'
  | 'max-lifetime'
  | 'another-device'
  // A reset is what somebody does when they think another person is in their account, so every
  // live session goes with it — including the intruder's (#883).
  | 'password-reset';

export const REVOKE_REASONS: RevokeReason[] = [
  'logout',
  'logout-all',
  'reuse',
  'expired',
  'idle',
  'max-lifetime',
  'another-device',
];

/**
 * Which surface a session belongs to, so a mobile login does not evict the website's session and
 * the reverse (#mobile-token-auth). A row written before this field existed has none — read as
 * `'web'` everywhere a type is compared, never as a third state.
 */
export type ClientType = 'web' | 'mobile';

export type SessionAttrs = {
  userId: string;
  /** Shared by every rotation of one login; revoking a family ends that device's session. */
  familyId: string;
  /** Missing on a row written before this field existed — treat as `'web'` wherever this is read. */
  clientType?: ClientType;
  /**
   * When the login behind this family happened — copied forward unchanged by every rotation.
   *
   * The absolute cap needs it: `createdAt` and `expiresAt` both move when the token rotates, so
   * neither can express "no longer than this since you actually signed in".
   */
  familyStartedAt?: Date;
  refreshHash: string;
  expiresAt: Date;
  /** Set when this token is rotated away; a second use of it is a replay. */
  rotatedAt?: Date;
  revokedAt?: Date;
  revokedReason?: RevokeReason;
  ip?: string;
  userAgent?: string;
  createdAt: Date;
  updatedAt: Date;
};

export type SessionDoc = HydratedDocument<SessionAttrs>;

const SessionSchema = new Schema<SessionAttrs>(
  {
    userId: { type: String, required: true, index: true },
    familyId: { type: String, required: true, index: true },
    clientType: { type: String, enum: ['web', 'mobile'] },
    familyStartedAt: { type: Date },
    refreshHash: { type: String, required: true, unique: true },
    expiresAt: { type: Date, required: true },
    rotatedAt: { type: Date },
    revokedAt: { type: Date },
    revokedReason: { type: String, enum: REVOKE_REASONS },
    ip: { type: String },
    userAgent: { type: String },
  },
  { collection: 'sessions', timestamps: true, minimize: false },
);
// Rows die with the token they describe; nothing has to sweep them.
SessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session: Model<SessionAttrs> =
  (mongoose.models.Session as Model<SessionAttrs> | undefined) ??
  mongoose.model<SessionAttrs>('Session', SessionSchema);
