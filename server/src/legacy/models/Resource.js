import mongoose from 'mongoose';

const ResourceSchema = new mongoose.Schema({
  title: { type: String, required: true },
  type: { type: String, enum: ['worksheet', 'video', 'past_paper', 'other', 'google_slide', 'youtube_video'], default: 'other' },
  subject: { type: String, enum: ['maths', 'english', 'science'] },
  unit: { type: String },
  skillId: { type: mongoose.Schema.Types.ObjectId, ref: 'Skill' },
  url: { type: String, required: true },
  publicId: { type: String },
  isPublic: { type: Boolean, default: false },
  tags: { type: [String], default: [] },
  bytes: { type: Number },
  format: { type: String },
  resource_type: { type: String },
  imageUrl: { type: String, default: '' },
  rating: { type: Number, min: 0, max: 5 },
}, { timestamps: true });

ResourceSchema.index({ isPublic: 1, subject: 1, unit: 1 });
ResourceSchema.index({ title: 'text' });

export default mongoose.model('Resource', ResourceSchema);
