import mongoose, { type InferSchemaType, type Types } from 'mongoose';

const EligibilitySchema = new mongoose.Schema(
  {
    firstTopic: { type: Boolean },
    perfectQuizzes: { type: Number },
    guardianApproval: { type: Boolean },
    eligibleServices: { type: [String], default: undefined },
    minAccountAgeDays: { type: Number },
    stackable: { type: Boolean },
  },
  { _id: false },
);

const RewardSchema = new mongoose.Schema(
  {
    _key: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, required: true, trim: true, maxlength: 500 },
    type: {
      type: String,
      required: true,
      enum: [
        'tuition_discount',
        'free_prize',
        'profile_item',
        'profile_theme',
        'digital',
        'gift_card',
        'free_session',
      ],
    },
    requiredXp: { type: Number, required: true, min: 0 },
    enabled: { type: Boolean, required: true, default: true },
    featured: { type: Boolean, default: false },
    discountPercent: { type: Number, min: 0, max: 100 },
    expiryDays: { type: Number, min: 1 },
    dailyLimit: { type: Number, min: 1 },
    servicePath: { type: String, trim: true, maxlength: 200 },
    eligibility: { type: EligibilitySchema, default: () => ({}) },
  },
  { timestamps: true },
);

const ClaimSchema = new mongoose.Schema(
  {
    rewardId: { type: String, required: true, index: true },
    studentId: { type: String, required: true, index: true },
    code: { type: String },
    status: { type: String, enum: ['claimed', 'redeemed', 'expired'], required: true, default: 'claimed' },
    claimedAt: { type: Date, required: true, default: () => new Date() },
    expiresAt: { type: Date },
    redeemedAt: { type: Date },
    grant: {
      type: new mongoose.Schema(
        {
          type: { type: String, required: true },
          assetKey: { type: String, required: true },
          label: { type: String, required: true },
        },
        { _id: false },
      ),
      default: undefined,
    },
  },
  { timestamps: true },
);

ClaimSchema.index(
  { studentId: 1, rewardId: 1 },
  { unique: true, partialFilterExpression: { status: { $ne: 'expired' } } },
);

const AuditSchema = new mongoose.Schema(
  {
    at: { type: Date, required: true, default: () => new Date(), index: true },
    studentId: { type: String },
    adminId: { type: String },
    rewardId: { type: String, required: true, index: true },
    action: {
      type: String,
      enum: ['unlock', 'claim', 'redeem', 'expire', 'admin_update'],
      required: true,
    },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: false },
);

export type RewardDoc = InferSchemaType<typeof RewardSchema> & { _id: Types.ObjectId };
export type ClaimDoc = InferSchemaType<typeof ClaimSchema> & { _id: Types.ObjectId };
export type AuditDoc = InferSchemaType<typeof AuditSchema> & { _id: Types.ObjectId };

export const Reward = mongoose.model('Reward', RewardSchema);
export const RewardClaim = mongoose.model('RewardClaim', ClaimSchema);
export const RewardAudit = mongoose.model('RewardAudit', AuditSchema);
