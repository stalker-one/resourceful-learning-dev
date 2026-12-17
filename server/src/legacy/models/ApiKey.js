import mongoose from 'mongoose';

const ApiKeySchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  prefix: { type: String, required: true, index: true },
  hash: { type: String, required: true, unique: true },
  scopes: { type: [String], default: ['study-materials:read'] },
  active: { type: Boolean, default: true },
  createdBy: { type: String, default: '' },
  lastUsedAt: { type: Date, default: null },
  expiresAt: { type: Date, default: null },
  revokedAt: { type: Date, default: null },
}, { timestamps: true });

ApiKeySchema.index({ prefix: 1, active: 1 });

export default mongoose.model('ApiKey', ApiKeySchema);
