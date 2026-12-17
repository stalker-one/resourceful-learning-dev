import mongoose from 'mongoose';

const GradeSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  name: { type: String, required: true },
  keyStageId: { type: mongoose.Schema.Types.ObjectId, ref: 'KeyStage' },
}, { timestamps: true });

// Removed explicit index as unique: true already creates it

export default mongoose.model('Grade', GradeSchema);