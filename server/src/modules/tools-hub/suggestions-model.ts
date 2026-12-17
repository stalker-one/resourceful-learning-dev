import mongoose, { Schema, type HydratedDocument, type InferSchemaType } from 'mongoose';

const statuses = ['pending', 'under_review', 'in_development', 'launched', 'rejected'] as const;
const categories = ['games', 'study_tools', 'creative', 'general'] as const;

const suggestionSchema = new Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 120 },
    body: { type: String, required: true, trim: true, maxlength: 300 },
    category: { type: String, enum: categories, default: 'general' },
    status: { type: String, enum: statuses, default: 'pending' },
    moderated: { type: Boolean, default: false },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorLabel: { type: String, trim: true, maxlength: 40, default: 'Learner' },
    upvotes: { type: Number, default: 0, min: 0 },
    votedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    commentCount: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

const commentSchema = new Schema(
  {
    suggestionId: { type: Schema.Types.ObjectId, ref: 'ToolSuggestion', required: true, index: true },
    authorId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    authorLabel: { type: String, trim: true, maxlength: 40, default: 'Learner' },
    body: { type: String, required: true, trim: true, maxlength: 500 },
    hidden: { type: Boolean, default: true },
  },
  { timestamps: true },
);

export type ToolSuggestionDoc = HydratedDocument<InferSchemaType<typeof suggestionSchema>>;
export type ToolSuggestionCommentDoc = HydratedDocument<InferSchemaType<typeof commentSchema>>;

export const ToolSuggestion =
  mongoose.models.ToolSuggestion ?? mongoose.model('ToolSuggestion', suggestionSchema);
export const ToolSuggestionComment =
  mongoose.models.ToolSuggestionComment ?? mongoose.model('ToolSuggestionComment', commentSchema);

export function titleFromBody(body: string) {
  const line = body.trim().split(/\n/)[0] ?? '';
  return line.length > 80 ? `${line.slice(0, 77)}…` : line || 'New idea';
}

export function guessCategory(body: string): (typeof categories)[number] {
  const lower = body.toLowerCase();
  if (/game|quiz|battle|play/.test(lower)) return 'games';
  if (/music|art|creative|draw/.test(lower)) return 'creative';
  if (/study|revision|exam|timetable|plan/.test(lower)) return 'study_tools';
  return 'general';
}

export function toPublic(doc: ToolSuggestionDoc, viewerId?: string) {
  const voted = viewerId ? doc.votedBy.some((id) => String(id) === viewerId) : false;
  return {
    id: doc._id.toString(),
    title: doc.title,
    body: doc.body,
    category: doc.category,
    status: doc.status,
    upvotes: doc.upvotes,
    voted,
    commentCount: doc.commentCount,
    createdAt: doc.createdAt.toISOString(),
    mine: viewerId ? String(doc.authorId) === viewerId : undefined,
  };
}
