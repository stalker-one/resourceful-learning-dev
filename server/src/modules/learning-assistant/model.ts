import mongoose, { Schema, type Model, type Types } from 'mongoose';

/** "Request this topic" from the Learning Assistant (#1254): what someone looked for and did not find. */
export type TopicRequestAttrs = {
  text: string;
  /** What they had typed when nothing was found. */
  query: string;
  userId: Types.ObjectId | null;
  role: string;
  yearGroup: string;
  /** The page they were on. */
  page: string;
  status: 'new' | 'done';
  createdAt?: Date;
};

const TopicRequestSchema = new Schema<TopicRequestAttrs>(
  {
    text: { type: String, required: true, trim: true, maxlength: 300 },
    query: { type: String, trim: true, maxlength: 500, default: '' },
    userId: { type: Schema.Types.ObjectId, ref: 'User', default: null },
    role: { type: String, trim: true, maxlength: 40, default: '' },
    yearGroup: { type: String, trim: true, maxlength: 40, default: '' },
    page: { type: String, trim: true, maxlength: 300, default: '' },
    status: { type: String, enum: ['new', 'done'], default: 'new' },
  },
  { timestamps: true, collection: 'assistant_topic_requests' },
);

TopicRequestSchema.index({ status: 1, createdAt: -1 });

export const AssistantTopicRequest: Model<TopicRequestAttrs> =
  (mongoose.models.AssistantTopicRequest as Model<TopicRequestAttrs>) ??
  mongoose.model<TopicRequestAttrs>('AssistantTopicRequest', TopicRequestSchema);
