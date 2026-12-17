import mongoose from 'mongoose';

const QuizAttemptSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  quizId: { type: mongoose.Schema.Types.ObjectId, ref: 'Quiz', required: true },
  answers: { type: [Number], default: [] },
  correctCount: { type: Number, default: 0 },
  totalQuestions: { type: Number, default: 0 },
  scorePct: { type: Number, default: 0 },
  passed: { type: Boolean, default: false },
}, { timestamps: true });

QuizAttemptSchema.index({ userId: 1, quizId: 1, createdAt: -1 });

export default mongoose.model('QuizAttempt', QuizAttemptSchema);