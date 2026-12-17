import mongoose, { type InferSchemaType, type Types } from 'mongoose';

const PrivacySchema = new mongoose.Schema(
  {
    all: { type: Boolean, default: true },
    year: { type: Boolean, default: true },
    class: { type: Boolean, default: true },
  },
  { _id: false },
);

const LeaderboardSettingsSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true, index: true },
    privacy: { type: PrivacySchema, default: () => ({ all: true, year: true, class: true }) },
    yearGroup: { type: String, default: '', trim: true, maxlength: 40 },
    friendIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true, collection: 'leaderboard_settings' },
);

export type LeaderboardSettingsDoc = InferSchemaType<typeof LeaderboardSettingsSchema> & {
  _id: Types.ObjectId;
};

export const LeaderboardSettings = mongoose.model('LeaderboardSettings', LeaderboardSettingsSchema);

export type LeaderboardPrivacy = {
  all: boolean;
  year: boolean;
  class: boolean;
};

export const DEFAULT_PRIVACY: LeaderboardPrivacy = { all: true, year: true, class: true };
