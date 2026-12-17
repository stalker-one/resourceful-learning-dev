import mongoose from 'mongoose';

const KeyStageSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  name: { type: String, required: true },
}, { timestamps: true });

export default mongoose.model('KeyStage', KeyStageSchema);