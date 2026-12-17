import mongoose from 'mongoose';

const SchoolSubjectSchema = new mongoose.Schema({
  key: { type: String, required: true },
  name: { type: String, required: true },
  gradeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Grade', required: true },
  imageUrl: { type: String, default: '' },
}, { timestamps: true });

// Ensure uniqueness per grade
SchoolSubjectSchema.index({ key: 1, gradeId: 1 }, { unique: true });

export default mongoose.model('SchoolSubject', SchoolSubjectSchema);