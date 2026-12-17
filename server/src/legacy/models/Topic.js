import mongoose from 'mongoose';

const TopicSchema = new mongoose.Schema({
  key: { type: String, required: true },
  name: { type: String, required: true },
  gradeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Grade', required: true },
  subjectId: { type: mongoose.Schema.Types.ObjectId, ref: 'SchoolSubject', required: true },
  unitId: { type: mongoose.Schema.Types.ObjectId, ref: 'Unit', required: true },
  videoUrl: { type: String, default: '' },
  overviewImageUrl: { type: String, default: '' },
  trophyImageUrl: { type: String, default: '' },
  resources: {
    videos: [{ title: { type: String }, url: { type: String } }],
    worksheets: [{ title: { type: String }, url: { type: String } }],
  },
}, { timestamps: true });

TopicSchema.index({ key: 1, unitId: 1 }, { unique: true });

export default mongoose.model('Topic', TopicSchema);
