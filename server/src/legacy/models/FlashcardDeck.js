import mongoose from 'mongoose';

const FlashcardDeckSchema = new mongoose.Schema({
  title: { type: String, required: true },
  subject: { type: String, enum: ['maths', 'english', 'science'] },
  unit: { type: String },
  tags: { type: [String], default: [] },
  isPublic: { type: Boolean, default: false },
}, { timestamps: true });

FlashcardDeckSchema.index({ subject: 1, unit: 1, title: 1 });

export default mongoose.model('FlashcardDeck', FlashcardDeckSchema);