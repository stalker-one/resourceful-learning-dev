import mongoose from 'mongoose';

const SkillProgressSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  skillId: { type: mongoose.Schema.Types.ObjectId, ref: 'Skill', required: true },
  status: { type: String, enum: ['not_started', 'learning', 'stronger', 'champion'], default: 'not_started' },
  points: { type: Number, default: 0 },
}, { timestamps: true });

SkillProgressSchema.index({ userId: 1, skillId: 1 }, { unique: true });

export default mongoose.model('SkillProgress', SkillProgressSchema);