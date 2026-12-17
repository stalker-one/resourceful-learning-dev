import mongoose from 'mongoose';

const PastPaperSchema = new mongoose.Schema({
  keyStageId: { type: mongoose.Schema.Types.ObjectId, ref: 'KeyStage', default: null },
  gradeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Grade', default: null },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSubject', default: null },
  title: { type: String, default: '' },
  subject: { type: String, required: true, trim: true, lowercase: true },
  examYear: { type: Number, required: true },
  series: { type: String, default: 'June', trim: true },
  board: { type: String, default: 'General', trim: true },
  tier: { type: String, default: '', trim: true },
  paperNumber: { type: String, default: 'Paper 1', trim: true },
  paperType: { type: String, default: '', trim: true },
  examPaperUrl: { type: String, default: '' },
  markSchemeUrl: { type: String, default: '' },
  walkthroughUrl: { type: String, default: '' },
  url: { type: String, default: '' },
  publicId: { type: String, default: '' },
  isPublic: { type: Boolean, default: true },
  tags: { type: [String], default: [] },
  year: { type: Number },
}, { timestamps: true });

PastPaperSchema.index({ keyStageId: 1, gradeId: 1, subject: 1, examYear: -1, board: 1 });
PastPaperSchema.index({ subject: 1, examYear: -1, board: 1 });

export default mongoose.model('PastPaper', PastPaperSchema);
