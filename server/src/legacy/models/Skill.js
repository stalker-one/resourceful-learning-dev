import mongoose from 'mongoose';

const SkillSchema = new mongoose.Schema({
  subject: { type: String, enum: ['maths', 'english', 'science'], required: true },
  unit: { type: String, required: true },
  key: { type: String, required: true },
  name: { type: String, required: true },
  resources: {
    worksheetUrl: { type: String },
    videoUrl: { type: String },
    quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz' },
  },
  order: { type: Number, default: 0 },
}, { timestamps: true });

SkillSchema.index({ subject: 1, unit: 1, key: 1 }, { unique: true });

export default mongoose.model('Skill', SkillSchema);