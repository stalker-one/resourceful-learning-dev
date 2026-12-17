import mongoose from 'mongoose';

const MistakeReportSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  userName: { type: String, default: '' },
  userEmail: { type: String, default: '' },
  contentType: {
    type: String,
    enum: ['worksheet', 'quiz', 'powerpoint', 'video', 'other'],
    required: true,
  },
  contentTitle: { type: String, required: true },
  contentUrl: { type: String, default: '' },
  resourceId: { type: String, default: '' },
  quizId: { type: String, default: '' },
  topicId: { type: String, default: '' },
  topicName: { type: String, default: '' },
  subject: { type: String, default: '' },
  pagePath: { type: String, default: '' },
  description: { type: String, required: true },
  status: {
    type: String,
    enum: ['open', 'resolved', 'dismissed'],
    default: 'open',
  },
}, { timestamps: true });

export default mongoose.model('MistakeReport', MistakeReportSchema);
