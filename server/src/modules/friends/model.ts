import mongoose, { type HydratedDocument, type InferSchemaType, type Types } from 'mongoose';

const REQUEST_STATUSES = ['pending', 'accepted', 'declined'] as const;
export type FriendRequestStatus = (typeof REQUEST_STATUSES)[number];

const FriendRequestSchema = new mongoose.Schema(
  {
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: { type: String, enum: REQUEST_STATUSES, required: true, default: 'pending', index: true },
  },
  { timestamps: true },
);

FriendRequestSchema.index(
  { senderId: 1, recipientId: 1, status: 1 },
  { unique: true, partialFilterExpression: { status: 'pending' } },
);

const FriendshipSchema = new mongoose.Schema(
  {
    /** Canonical lower ObjectId string so each pair is stored once. */
    userLowId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    userHighId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

FriendshipSchema.index({ userLowId: 1, userHighId: 1 }, { unique: true });
FriendshipSchema.index({ userLowId: 1 });
FriendshipSchema.index({ userHighId: 1 });

const FriendBlockSchema = new mongoose.Schema(
  {
    blockerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    blockedId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  },
  { timestamps: true },
);

FriendBlockSchema.index({ blockerId: 1, blockedId: 1 }, { unique: true });
FriendBlockSchema.index({ blockedId: 1 });

export type FriendRequestDoc = InferSchemaType<typeof FriendRequestSchema> & { _id: Types.ObjectId };
export type FriendshipDoc = InferSchemaType<typeof FriendshipSchema> & { _id: Types.ObjectId };
export type FriendBlockDoc = InferSchemaType<typeof FriendBlockSchema> & { _id: Types.ObjectId };

export type FriendRequestHydrated = HydratedDocument<InferSchemaType<typeof FriendRequestSchema>>;

export const FriendRequest = mongoose.model('FriendRequest', FriendRequestSchema);
export const Friendship = mongoose.model('Friendship', FriendshipSchema);
export const FriendBlock = mongoose.model('FriendBlock', FriendBlockSchema);

export function orderedPair(a: string, b: string): { userLowId: string; userHighId: string } {
  return a < b ? { userLowId: a, userHighId: b } : { userLowId: b, userHighId: a };
}
