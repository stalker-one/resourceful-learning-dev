import mongoose from 'mongoose';

/**
 * The affiliate programme — the one referral system (#808, #810).
 *
 * This replaces the school-only referrals of #628. Running the two side by side meant two codes,
 * two cookies and two collections, each enforcing "one referral per account" with its own unique
 * index — so a visitor carrying both cookies was recorded **twice**, once for a school and once
 * for a partner. Both features exist to make a number trustworthy, and two of them could not.
 *
 * So a school is now a `kind: 'school'` affiliate that is approved on sight, a tutor or parent is
 * a `kind: 'partner'` that applies, and there is exactly one row per referred account.
 *
 * There is **no money here**. No commission, no payout, no balance. The whole value of a row is
 * that the count can be trusted, which is why a referral records *why* it was held rather than
 * being dropped.
 */

const affiliateSchema = new mongoose.Schema(
  {
    /** The account that owns it. One each, enforced by the index. */
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    /** Their role when they applied. Kept because a role can change and the decision should not. */
    userRole: { type: String, default: '' },
    userEmail: { type: String, default: '' },

    /**
     * How this one came to exist (#808, #810).
     *
     * A **school** is an affiliate that was never asked to apply: it already has a relationship
     * with us, so its link appears the moment it is wanted and is approved on sight. A
     * **partner** — a tutor, a parent, a club — applies and waits for a person to say yes.
     *
     * Modelling the school as a kind of affiliate rather than a parallel system is what makes
     * double attribution impossible: there is one code collection, one cookie and one row per
     * referred account, so nobody can be credited twice for the same sign-up.
     */
    kind: { type: String, enum: ['school', 'partner'], default: 'partner', index: true },
    /**
     * Set only for `kind: 'school'`, and **deliberately without a default**.
     *
     * A sparse unique index skips documents where the field is *missing* — it does not skip
     * explicit `null`s. With `default: null` every partner would carry the same indexed value and
     * the second one to apply would be refused as a duplicate school. Leaving the key absent is
     * what makes the index mean "one affiliate per school, and partners are not schools".
     */
    schoolId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolOrg', unique: true, sparse: true },
    schoolName: { type: String, default: '' },

    // --- what they told us about themselves -------------------------------------------------
    companyName: { type: String, required: true, trim: true },
    contactName: { type: String, default: '', trim: true },
    contactEmail: { type: String, default: '', trim: true, lowercase: true },
    website: { type: String, default: '', trim: true },
    country: { type: String, default: '', trim: true },
    /** How they plan to promote us, in their own words. */
    audience: { type: String, default: '', trim: true },
    /** Roughly how many people they reach. A claim, not a measurement — labelled as such. */
    audienceSize: { type: String, default: '' },

    /**
     * `pending` until a human looks. `suspended` is the one that matters operationally: it stops
     * attribution without deleting the history behind it, which `rejected` also does but reads as
     * a decision made once rather than a tap turned off.
     */
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'suspended'],
      default: 'pending',
      index: true,
    },
    /** Only allocated on approval: an unapproved affiliate has nothing to hand out. */
    code: { type: String, default: null, unique: true, sparse: true, index: true },

    decisionReason: { type: String, default: '' },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    decidedByEmail: { type: String, default: '' },
    decidedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

affiliateSchema.index({ status: 1, createdAt: -1 });

/**
 * One account that arrived through an affiliate's link.
 *
 * The same shape as a school referral and for the same reasons (#630): one per account for good,
 * `held` rather than dropped when we cannot believe it, and a salted hash of the sign-up address
 * instead of the address itself.
 */
const affiliateReferralSchema = new mongoose.Schema(
  {
    affiliateId: { type: mongoose.Schema.Types.ObjectId, ref: 'Affiliate', required: true, index: true },
    code: { type: String, required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    userName: { type: String, default: '' },
    userRole: { type: String, default: 'student' },
    status: { type: String, enum: ['counted', 'held', 'rejected'], default: 'counted', index: true },
    holdReason: { type: String, default: '' },
    /** Set when the account verifies its email; the honest half of the count. */
    verifiedAt: { type: Date, default: null },
    /** A salted hash of the sign-up address, never the address itself. */
    sourceHash: { type: String, default: '', index: true },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
  },
  { timestamps: true },
);

affiliateReferralSchema.index({ affiliateId: 1, status: 1 });
affiliateReferralSchema.index({ sourceHash: 1, createdAt: -1 });

export const Affiliate = mongoose.models.Affiliate || mongoose.model('Affiliate', affiliateSchema);
export const AffiliateReferral =
  mongoose.models.AffiliateReferral || mongoose.model('AffiliateReferral', affiliateReferralSchema);
