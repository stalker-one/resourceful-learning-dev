/**
 * `tool_jobs`: the server-side record of every long-running tool run (ADR-0003).
 *
 * A tool module creates a job before it calls the engine, updates it from the engine's progress
 * events, and stores a reference to the result. The record is what lets the UI resume after a
 * refresh (`GET /api/jobs/:id`), re-attach to a stream (`GET /api/jobs/:id/events`) and what the
 * quota and audit work will read. Modules never define their own job collections.
 */

import { createHash } from 'node:crypto';
import mongoose, { Schema, type HydratedDocument, type Model, type Types } from 'mongoose';

export const JOB_STATUSES = ['queued', 'running', 'succeeded', 'failed', 'cancelled'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export type ToolJobAttrs = {
  feature: string;
  userId: string;
  schoolId?: string;
  status: JobStatus;
  inputHash: string;
  input?: Record<string, unknown>;
  engineJobId?: string;
  progress: { stage?: string; percent: number; message?: string };
  /** Where the result lives (a document id in the feature's own collection, or a URL). */
  resultRef?: string;
  /** Small inline results; large ones go behind `resultRef`. */
  result?: Record<string, unknown>;
  error?: { code: string; message: string };
  timings: { createdAt: Date; startedAt?: Date; finishedAt?: Date; durationMs?: number };
};

export type ToolJobDoc = HydratedDocument<ToolJobAttrs>;

const ToolJobSchema = new Schema<ToolJobAttrs>(
  {
    feature: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    schoolId: { type: String },
    status: { type: String, enum: JOB_STATUSES, required: true, default: 'queued', index: true },
    inputHash: { type: String, required: true },
    input: { type: Schema.Types.Mixed },
    engineJobId: { type: String, index: true, sparse: true },
    progress: {
      stage: { type: String },
      percent: { type: Number, default: 0, min: 0, max: 100 },
      message: { type: String },
    },
    resultRef: { type: String },
    result: { type: Schema.Types.Mixed },
    error: { code: { type: String }, message: { type: String } },
    timings: {
      createdAt: { type: Date, required: true, default: () => new Date() },
      startedAt: { type: Date },
      finishedAt: { type: Date },
      durationMs: { type: Number },
    },
  },
  { collection: 'tool_jobs', timestamps: true, minimize: false },
);
ToolJobSchema.index({ userId: 1, 'timings.createdAt': -1 });
ToolJobSchema.index({ feature: 1, status: 1 });

export const ToolJob: Model<ToolJobAttrs> =
  (mongoose.models.ToolJob as Model<ToolJobAttrs> | undefined) ??
  mongoose.model<ToolJobAttrs>('ToolJob', ToolJobSchema);

/** Stable hash of a request so identical runs can be found (cache hits, duplicate submits). */
export function hashInput(feature: string, input: unknown): string {
  return createHash('sha256').update(feature).update('\n').update(stableJson(input)).digest('hex');
}

function stableJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableJson(v)}`).join(',')}}`;
}

export type CreateJobInput = {
  feature: string;
  userId: string;
  schoolId?: string;
  input?: Record<string, unknown>;
};

export async function createJob(data: CreateJobInput): Promise<ToolJobDoc> {
  return ToolJob.create({
    feature: data.feature,
    userId: data.userId,
    schoolId: data.schoolId,
    status: 'queued',
    inputHash: hashInput(data.feature, data.input ?? {}),
    input: data.input,
    progress: { percent: 0 },
    timings: { createdAt: new Date() },
  });
}

export async function markRunning(job: ToolJobDoc, engineJobId?: string): Promise<ToolJobDoc> {
  job.status = 'running';
  if (engineJobId) job.engineJobId = engineJobId;
  job.timings.startedAt = job.timings.startedAt ?? new Date();
  return job.save();
}

export async function updateProgress(
  job: ToolJobDoc,
  progress: { stage?: string; percent?: number; message?: string },
): Promise<ToolJobDoc> {
  if (progress.stage !== undefined) job.progress.stage = progress.stage;
  if (progress.percent !== undefined) job.progress.percent = Math.max(0, Math.min(100, progress.percent));
  if (progress.message !== undefined) job.progress.message = progress.message;
  return job.save();
}

export async function markSucceeded(
  job: ToolJobDoc,
  outcome: { resultRef?: string; result?: Record<string, unknown> } = {},
): Promise<ToolJobDoc> {
  job.status = 'succeeded';
  job.progress.percent = 100;
  if (outcome.resultRef !== undefined) job.resultRef = outcome.resultRef;
  if (outcome.result !== undefined) job.result = outcome.result;
  finish(job);
  return job.save();
}

export async function markFailed(job: ToolJobDoc, error: { code: string; message: string }): Promise<ToolJobDoc> {
  job.status = 'failed';
  job.error = { code: error.code, message: error.message };
  finish(job);
  return job.save();
}

export async function markCancelled(job: ToolJobDoc): Promise<ToolJobDoc> {
  job.status = 'cancelled';
  finish(job);
  return job.save();
}

function finish(job: ToolJobDoc): void {
  const now = new Date();
  job.timings.finishedAt = now;
  const started = job.timings.startedAt ?? job.timings.createdAt;
  job.timings.durationMs = now.getTime() - started.getTime();
}

export function isTerminal(status: JobStatus): boolean {
  return status === 'succeeded' || status === 'failed' || status === 'cancelled';
}

/** The wire shape of a job (`GET /api/jobs/:id`); never the raw document. */
export function serializeJob(job: ToolJobDoc): Record<string, unknown> {
  return {
    id: String(job._id as Types.ObjectId),
    feature: job.feature,
    status: job.status,
    progress: {
      stage: job.progress.stage ?? null,
      percent: job.progress.percent,
      message: job.progress.message ?? null,
    },
    engineJobId: job.engineJobId ?? null,
    resultRef: job.resultRef ?? null,
    result: job.result ?? null,
    error: job.error?.code ? { code: job.error.code, message: job.error.message } : null,
    timings: {
      createdAt: job.timings.createdAt.toISOString(),
      startedAt: job.timings.startedAt?.toISOString() ?? null,
      finishedAt: job.timings.finishedAt?.toISOString() ?? null,
      durationMs: job.timings.durationMs ?? null,
    },
  };
}
