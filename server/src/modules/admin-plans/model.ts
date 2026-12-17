import mongoose from 'mongoose';

/**
 * A plan an admin gave somebody, and why.
 *
 * The grant itself lives on the `User` — that is what every gate reads — but a plan that appears
 * from nowhere is a support ticket nobody can answer, so each action is written down here as
 * well: who did it, to whom, which plan, until when, and in their own words why (#598).
 *
 * Revoking does not delete the row. The history is the point.
 */
const planGrantSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userEmail: { type: String, default: '' },
    action: { type: String, enum: ['granted', 'revoked'], required: true },
    plan: { type: String, default: null },
    subject: { type: String, default: null },
    expiresAt: { type: Date, default: null },
    /** Set when the grant included a free trial (#899). */
    trialDays: { type: Number, default: null },
    reason: { type: String, default: '' },
    grantedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    grantedByEmail: { type: String, default: '' },
  },
  { timestamps: true },
);

planGrantSchema.index({ createdAt: -1 });

export const PlanGrant = mongoose.models.PlanGrant || mongoose.model('PlanGrant', planGrantSchema);
