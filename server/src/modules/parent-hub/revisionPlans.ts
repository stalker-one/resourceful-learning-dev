/**
 * A student's Revision Planner, kept on their account (#1130).
 *
 * The planner used to live only in the browser, so it vanished on another device and a parent
 * could never see it. The browser still keeps a working copy for speed and pushes the whole list
 * here; this is the copy that follows the student and that the parent portal reads.
 */

import mongoose from 'mongoose';
import { z } from 'zod';

/** Enough for a full school year of daily sessions; the client sends the newest when over. */
export const MAX_REVISION_PLANS = 600;

const id = z.string().trim().max(120).default('');

export const revisionPlanSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'A plan date is YYYY-MM-DD'),
    time: z.string().trim().max(10).default(''),
    type: z.enum(['skillquest', 'other']).catch('other'),
    subject: z.string().trim().max(80).default(''),
    topic: z.string().trim().max(200).default(''),
    activity: z.string().trim().max(40).default(''),
    duration: z.coerce.number().int().min(0).max(600).catch(30),
    completed: z.boolean().catch(false),
    notes: z.string().max(1000).default(''),
    subjectId: id,
    unitId: id,
    unitName: z.string().trim().max(200).default(''),
    topicId: id,
    gradeId: id,
    gradeName: z.string().trim().max(80).default(''),
    keyStageId: id,
    pastPaperId: id,
    // Which tool planned it: My Exam Plan shows only its own sessions (#1230).
    source: z.enum(['', 'exam-plan']).catch(''),
  })
  .strip();

export const revisionPlansBodySchema = z.object({
  plans: z.array(revisionPlanSchema).max(MAX_REVISION_PLANS),
});

export type RevisionPlan = z.infer<typeof revisionPlanSchema>;

const RevisionPlanSetSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    // Validated by `revisionPlanSchema` at the edge; stored as the client's own shape.
    plans: { type: [mongoose.Schema.Types.Mixed], default: [] },
  },
  { timestamps: true, minimize: false },
);

export const RevisionPlanSet = mongoose.model('RevisionPlanSet', RevisionPlanSetSchema);

export async function readRevisionPlans(userId: string): Promise<{ plans: RevisionPlan[]; updatedAt: string | null }> {
  if (!mongoose.isValidObjectId(userId)) return { plans: [], updatedAt: null };
  const row = (await RevisionPlanSet.findOne({ userId }).lean()) as { plans?: RevisionPlan[]; updatedAt?: Date } | null;
  return {
    plans: Array.isArray(row?.plans) ? row.plans : [],
    updatedAt: row?.updatedAt ? new Date(row.updatedAt).toISOString() : null,
  };
}

export async function saveRevisionPlans(userId: string, plans: RevisionPlan[]): Promise<string> {
  const row = (await RevisionPlanSet.findOneAndUpdate(
    { userId },
    { $set: { plans } },
    { upsert: true, new: true },
  ).lean()) as { updatedAt?: Date } | null;
  return (row?.updatedAt ? new Date(row.updatedAt) : new Date()).toISOString();
}

/** What the parent portal shows of the planner: the given days, nothing private like notes. */
export type ParentPlanView = {
  id: string;
  date: string;
  time: string;
  subject: string;
  topic: string;
  duration: number;
  completed: boolean;
  kind: 'skillquest' | 'past-paper' | 'other';
};

export async function plansOnDays(userId: string, days: string[]): Promise<ParentPlanView[]> {
  const wanted = new Set(days);
  const { plans } = await readRevisionPlans(userId);
  return plans
    .filter((plan) => wanted.has(plan.date))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.time).localeCompare(String(b.time)))
    .map((plan) => ({
      id: plan.id,
      date: plan.date,
      time: plan.time || '',
      subject: plan.subject || '',
      topic: plan.topic || plan.subject || 'Revision',
      duration: Number(plan.duration) || 0,
      completed: Boolean(plan.completed),
      kind: plan.pastPaperId ? 'past-paper' : plan.type === 'skillquest' ? 'skillquest' : 'other',
    }));
}
