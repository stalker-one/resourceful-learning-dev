import mongoose from 'mongoose';

const QuestionSchema = new mongoose.Schema({
  text: { type: String, required: true },
  choices: { type: [String], required: true },
  correctIndex: { type: Number, required: true },
  imageUrl: { type: String, default: '' },
  explanation: { type: String, default: '' },
}, { _id: false });

const QuizSchema = new mongoose.Schema({
  title: { type: String, required: true },
  subject: { type: String, enum: ['maths', 'english', 'science'], required: true },
  unit: { type: String, required: true },
  topicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Topic' },
  questions: { type: [QuestionSchema], default: [] },
  passThresholdPct: { type: Number, default: 70 },
}, { timestamps: true });

export default mongoose.model('Quiz', QuizSchema);