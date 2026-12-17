import mongoose from 'mongoose';

const StudyPackSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: { type: String, default: '' },
  gradeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Grade', required: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSubject', required: true },
  unitIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'Unit', default: [] },
  topicIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'Topic', default: [] },
  quizIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'Quiz', default: [] },
  resourceIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'Resource', default: [] },
  links: { type: [{ text: String, url: String }], default: [] },
  coverImageUrl: { type: String, default: '' },
  isPublic: { type: Boolean, default: true },
  isRecommended: { type: Boolean, default: false },
}, { timestamps: true });

StudyPackSchema.index({ gradeId: 1, subjectId: 1, createdAt: -1 });

export default mongoose.model('StudyPack', StudyPackSchema);