import mongoose from 'mongoose';

const FlashcardSchema = new mongoose.Schema({
  deckId: { type: mongoose.Schema.Types.ObjectId, ref: 'FlashcardDeck', required: true },
  question: { type: String, required: true },
  answer: { type: String, required: true },
  tags: { type: [String], default: [] },
}, { timestamps: true });

FlashcardSchema.index({ deckId: 1 });

export default mongoose.model('Flashcard', FlashcardSchema);