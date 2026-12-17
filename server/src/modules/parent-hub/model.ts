import mongoose, { type HydratedDocument, type InferSchemaType, type Types } from 'mongoose';

const MODES = ['supervised', 'independent'] as const;

/**
 * Parent Hub learning settings for a child account.
 * Auth identity lives on `User` (`role: student`, `familyOwnerId` → parent).
 */
const ParentChildSchema = new mongoose.Schema(
  {
    parentId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    yearGroup: { type: String, required: true, trim: true, maxlength: 40 },
    keyStage: { type: String, default: '', trim: true, maxlength: 40 },
    mode: { type: String, enum: MODES, required: true, default: 'supervised' },
    weeklyGoalMinutes: { type: Number, required: true, min: 30, max: 20 * 60 },
    /** Parent can stop this child sending or accepting friend requests (#534, #538). */
    allowFriendRequests: { type: Boolean, default: true },
    /** Display slug for the parent UI; kids sign in by picking their name + password. */
    username: { type: String, required: true, trim: true, maxlength: 40 },
  },
  { timestamps: true },
);

ParentChildSchema.index({ parentId: 1, createdAt: 1 });

export type ParentChildDoc = InferSchemaType<typeof ParentChildSchema> & {
  _id: Types.ObjectId;
};

/** The child's own user record, as Mongoose hands it back.
 *
 * Optional string fields on a Mongoose document are `string | null | undefined`, not
 * `string | undefined`: an unset field reads back as null. The DTO builders below have always
 * coped with that at runtime (`user.name || 'Child'`); the parameter type just did not say so,
 * which is what broke the server build when these were first called with a real document. */
export type UserFields = {
  name?: string | null;
  email?: string | null;
  lastActiveAt?: Date | null;
};

export const ParentChild = mongoose.model('ParentChild', ParentChildSchema);

/** A link as Mongoose hands it back from a query, with `save()` and the rest of the document
 * methods on it. `ParentChildDoc` above is the plain shape, which is what the DTO builders
 * want; a route that loads a link in order to change it needs the document itself. Taken from
 * the model rather than written out, so it cannot drift from the schema. */
export type ParentChildHydrated = HydratedDocument<InferSchemaType<typeof ParentChildSchema>>;

export type ChildMode = (typeof MODES)[number];

export type ChildSummaryDto = {
  id: string;
  name: string;
  avatarUrl: null;
  yearGroup: string;
  keyStage: string;
  mode: ChildMode;
  username: string;
  email: string | null;
  lastActiveAt: string | null;
  streakDays: number;
  xp: number;
  weekMinutes: number;
  weeklyGoalMinutes: number;
  allowFriendRequests: boolean;
  overallProgressPct: number;
  focusAreas: string[];
};

export type ChildDetailDto = ChildSummaryDto & {
  subjects: Array<{
    subject: string;
    progressPct: number;
    topicsCompleted: number;
    topicsTotal: number;
    trend: 'up' | 'flat' | 'down';
  }>;
  week: Array<{ date: string; minutes: number }>;
  recent: Array<{
    id: string;
    kind: 'topic' | 'quiz' | 'test-me' | 'worksheet' | 'flashcards' | 'roulette' | 'english-hub';
    title: string;
    subject: string;
    at: string;
    scorePct?: number;
  }>;
  /** What teachers set the child (#1071): newest first, with its due date and whether it is done. */
  homework: Array<{
    id: string;
    type: string;
    title: string;
    subject: string;
    dueAt: string | null;
    done: boolean;
    href: string;
  }>;
  /** The child's own Revision Planner for this week (#1130), Monday first. */
  plans: Array<{
    id: string;
    date: string;
    time: string;
    subject: string;
    topic: string;
    duration: number;
    completed: boolean;
    kind: 'skillquest' | 'past-paper' | 'other';
  }>;
};

function emptyWeek(): Array<{ date: string; minutes: number }> {
  const monday = new Date();
  monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
  monday.setUTCHours(0, 0, 0, 0);
  return Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setUTCDate(monday.getUTCDate() + index);
    return { date: day.toISOString().slice(0, 10), minutes: 0 };
  });
}

export function toSummary(
  link: ParentChildDoc,
  user: UserFields,
): ChildSummaryDto {
  return {
    id: link.userId.toString(),
    name: user.name || 'Child',
    avatarUrl: null,
    yearGroup: link.yearGroup,
    keyStage: link.keyStage || '',
    mode: link.mode as ChildMode,
    username: link.username,
    // Hide internal @family.local addresses — kids have no mailbox of their own.
    email: user.email && !String(user.email).endsWith('@family.local') ? user.email : null,
    lastActiveAt: user.lastActiveAt ? new Date(user.lastActiveAt).toISOString() : null,
    streakDays: 0,
    xp: 0,
    weekMinutes: 0,
    weeklyGoalMinutes: link.weeklyGoalMinutes,
    allowFriendRequests: link.allowFriendRequests !== false,
    overallProgressPct: 0,
    focusAreas: [],
  };
}

export function toDetail(
  link: ParentChildDoc,
  user: UserFields,
): ChildDetailDto {
  return {
    ...toSummary(link, user),
    subjects: [],
    week: emptyWeek(),
    recent: [],
    homework: [],
    plans: [],
  };
}
