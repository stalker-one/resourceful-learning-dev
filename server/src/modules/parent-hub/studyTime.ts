import mongoose, { type InferSchemaType, type Types } from 'mongoose';
import { londonYmd } from './week.js';

const StudyTimeDaySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    date: { type: String, required: true },
    minutes: { type: Number, required: true, min: 0, default: 0 },
  },
  { timestamps: true },
);

StudyTimeDaySchema.index({ userId: 1, date: 1 }, { unique: true });

export type StudyTimeDayDoc = InferSchemaType<typeof StudyTimeDaySchema> & { _id: Types.ObjectId };

export const StudyTimeDay = mongoose.model('StudyTimeDay', StudyTimeDaySchema);

/** Add learner sit-time for today (Europe/London). Returns the day's total minutes. */
export async function addStudyMinutes(userId: string, extraMinutes: number, now = new Date()): Promise<number> {
  const add = Math.max(0, Math.round(extraMinutes));
  if (!add || !mongoose.isValidObjectId(userId)) return 0;
  const date = londonYmd(now);
  const row = await StudyTimeDay.findOneAndUpdate(
    { userId, date },
    { $inc: { minutes: add } },
    { upsert: true, new: true },
  ).lean();
  return Number(row?.minutes || add);
}
