import mongoose from 'mongoose';
import { isComplimentaryEmail } from '../utils/complimentaryAccess.js';

const UserSchema = new mongoose.Schema({
  email: { type: String, required: true, unique: true },
  password_hash: { type: String, required: true },
  /** Private real name — never returned from friend search or public social APIs (#538). */
  name: { type: String },
  /** Public unique username (case-insensitive via displayNameKey). */
  displayName: { type: String, trim: true, maxlength: 20 },
  displayNameKey: { type: String, trim: true, lowercase: true, maxlength: 20, sparse: true, unique: true },
  /** Private-by-default friend code, e.g. RL-K7M42P. Unique among students. */
  friendCode: { type: String, trim: true, uppercase: true, sparse: true, unique: true },
  friendRequestsEnabled: { type: Boolean, default: true },
  role: { type: String, enum: ['student', 'teacher', 'parent', 'school_admin', 'admin'], default: 'student' },
  isOwner: { type: Boolean, default: false },

  /**
   * Has the person proved they own this address (#631)?
   *
   * Defaults to false and stays false until the link in the email is followed, which means it is
   * honestly false for every account created before email sending exists. Anything that counts
   * accounts — the school referral totals, for one — reads this rather than assuming.
   */
  emailVerified: { type: Boolean, default: false },
  emailVerifiedAt: { type: Date, default: null },
  /** sha256 of the outstanding verification token. The token itself is only ever in the email. */
  emailVerifyTokenHash: { type: String, default: null },
  emailVerifyExpiresAt: { type: Date, default: null },
  /**
   * The same shape for a password reset (#883): the sha256 of the outstanding token and the
   * moment it stops working. The token itself lives in the email and nowhere else, so a dump of
   * this collection hands nobody a way into an account.
   */
  passwordResetTokenHash: { type: String, default: null },
  passwordResetExpiresAt: { type: Date, default: null },
  
  stripeCustomerId: { type: String, sparse: true },
  
  hasActiveSubscription: { type: Boolean, default: false },
  subscriptionPlan: {
    type: String,
    // `insider` is the £1 team plan (#696). It must be listed here, or the webhook that writes
    // the plan after checkout fails validation and the payment lands with no access granted.
    enum: ['one-subject', 'full-access', 'family-access', 'insider', 'teacher-individual', 'school-pro-teacher', null],
    default: null,
  },
  subscriptionSubject: { type: String, enum: ['maths', 'science', null], default: null },
  subscriptionExpiresAt: { type: Date },

  /**
   * Free trial (#899). Access still uses `hasActiveSubscription` / Stripe `trialing`; these
   * fields are the audit trail, one-trial-per-email flag, and the admin/Stripe sweep inputs.
   */
  freeTrialClaimed: { type: Boolean, default: false },
  trialStatus: {
    type: String,
    enum: ['none', 'active', 'expired', 'converted', null],
    default: 'none',
  },
  trialStartedAt: { type: Date, default: null },
  trialEndsAt: { type: Date, default: null },
  trialDays: { type: Number, default: null },
  trialPlan: {
    type: String,
    enum: ['one-subject', 'full-access', 'family-access', 'insider', 'teacher-individual', 'school-pro-teacher', null],
    default: null,
  },
  trialSource: { type: String, enum: ['admin', 'stripe', null], default: null },
  trialReminderSentAt: { type: Date, default: null },
  trialExpiryEmailSentAt: { type: Date, default: null },
  
  familyOwnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  /** A test student made for the game integration (#993): kept off leaderboards, removable in one click. */
  isTestAccount: { type: Boolean, default: false },
  /** Signed up inside the game (#1169): the age they gave, and for an under-13 the parent who was told. */
  signupSource: { type: String, default: '' },
  signupAge: { type: Number, default: null },
  parentEmail: { type: String, default: '' },
  parentNotifiedAt: { type: Date, default: null },
  /** School / tuition centre name for `school_admin` accounts. */
  organisationName: { type: String, trim: true, maxlength: 120 },

  /** Issued by Rewards Centre claims — banners, themes, codes (#517). */
  rewardGrants: {
    type: [{
      rewardId: { type: String, required: true },
      type: { type: String, required: true },
      assetKey: { type: String, required: true },
      code: { type: String },
      label: { type: String },
      grantedAt: { type: Date, default: () => new Date() },
    }],
    default: [],
  },
}, { timestamps: true });

UserSchema.methods.hasAccess = function(subject = null) {
  if (this.role === 'admin' || this.isOwner) return true;
  if (isComplimentaryEmail(this.email)) return true;
  if (!this.hasActiveSubscription) return false;
  if (this.subscriptionExpiresAt && new Date() > this.subscriptionExpiresAt) return false;
  
  if (this.subscriptionPlan === 'full-access' || this.subscriptionPlan === 'family-access') return true;
  // The insider plan is sold as everything, so it answers here the way Full Access does (#696).
  if (this.subscriptionPlan === 'insider') return true;
  if (this.subscriptionPlan === 'one-subject' && subject) {
    return this.subscriptionSubject === subject;
  }
  return this.subscriptionPlan === 'one-subject';
};

export default mongoose.model('User', UserSchema);