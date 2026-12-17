import mongoose from 'mongoose';

const UnitSchema = new mongoose.Schema({
  key: { type: String, required: true },
  name: { type: String, required: true },
  gradeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Grade', required: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSubject', required: true },
}, { timestamps: true });

UnitSchema.index({ key: 1, subjectId: 1, gradeId: 1 }, { unique: true });

export default mongoose.model('Unit', UnitSchema);