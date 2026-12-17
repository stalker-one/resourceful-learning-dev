/**
 * `worksheet_documents`: one record per worksheet a user asked for — the request, the job it
 * runs as, and (once ready) the engine's document with the ids the download routes need.
 *
 * The engine keeps its own copy of the document (its `worksheet_documents` table in PostgreSQL)
 * and renders the PDFs; this record is what *My Worksheets*, quotas and assignments read, so it
 * carries the curriculum refs and title as plain fields for filtering.
 */

import mongoose, { Schema, type HydratedDocument, type Model } from 'mongoose';
import type { WorksheetInput, WorksheetStatus } from './schemas.js';
import { WORKSHEET_STATUSES } from './schemas.js';

export type Assignment = {
  studentId: string;
  assignedBy: string;
  assignedAt: Date;
  dueAt?: Date;
  message?: string;
};

export type WorksheetAttrs = {
  ownerId: string;
  schoolId: string;
  ownerRole: string;
  status: WorksheetStatus;
  input: WorksheetInput;
  /** Flattened from `input.curriculum` for list filters. */
  keyStage: string;
  yearGroup: string;
  subjectId: number;
  unitId?: number;
  /** Absent when the sheet covers the whole unit (#1109). */
  topicId?: number;
  /** The shared `tool_jobs` record and the engine's job id. */
  jobId?: string;
  engineJobId?: string;
  /** The engine's document id (its PDF/HTML routes are keyed by it). */
  engineDocumentId?: string;
  title?: string;
  subtitle?: string;
  /** The generated cover, stored in our uploads volume (#984). Absent until one exists. */
  titleImage?: string;
  meta?: { topic?: string; skill?: string | null; timeMinutes?: number; totalMarks?: number; questionCount?: number };
  /** The full `WorksheetDocument` as the engine returned it. */
  document?: Record<string, unknown>;
  error?: { code: string; message: string };
  assignments: Assignment[];
  readyAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

export type WorksheetDoc = HydratedDocument<WorksheetAttrs>;

const AssignmentSchema = new Schema<Assignment>(
  {
    studentId: { type: String, required: true },
    assignedBy: { type: String, required: true },
    assignedAt: { type: Date, required: true, default: () => new Date() },
    dueAt: { type: Date },
    message: { type: String },
  },
  { _id: false },
);

const WorksheetSchema = new Schema<WorksheetAttrs>(
  {
    ownerId: { type: String, required: true, index: true },
    schoolId: { type: String, required: true, default: 'default' },
    ownerRole: { type: String, required: true },
    status: { type: String, enum: WORKSHEET_STATUSES, required: true, default: 'queued', index: true },
    input: { type: Schema.Types.Mixed, required: true },
    keyStage: { type: String, required: true },
    yearGroup: { type: String, required: true },
    subjectId: { type: Number, required: true },
    unitId: { type: Number },
    topicId: { type: Number },
    jobId: { type: String },
    engineJobId: { type: String },
    engineDocumentId: { type: String },
    title: { type: String },
    subtitle: { type: String },
    titleImage: { type: String },
    meta: { type: Schema.Types.Mixed },
    document: { type: Schema.Types.Mixed },
    error: { code: { type: String }, message: { type: String } },
    assignments: { type: [AssignmentSchema], default: [] },
    readyAt: { type: Date },
  },
  { collection: 'worksheet_documents', timestamps: true, minimize: false },
);
WorksheetSchema.index({ ownerId: 1, createdAt: -1 });
WorksheetSchema.index({ ownerId: 1, status: 1, createdAt: -1 });
WorksheetSchema.index({ 'assignments.studentId': 1, createdAt: -1 });

export const Worksheet: Model<WorksheetAttrs> =
  (mongoose.models.Worksheet as Model<WorksheetAttrs> | undefined) ??
  mongoose.model<WorksheetAttrs>('Worksheet', WorksheetSchema);

/**
 * The list/detail shape the client gets; `document` only on the detail view when ready.
 *
 * `forStudentId` narrows `assignments` to that one learner's row (#634). A worksheet set for a
 * class carries a row per child, each with the teacher's own message to them, and a student who
 * was set the same sheet has no business reading the other twenty-nine. The owner and a
 * `platform_admin` pass no `forStudentId` and still see every row — a teacher needs to know who
 * they set it for.
 */
export function serializeWorksheet(
  doc: WorksheetDoc,
  options: { withDocument?: boolean; forStudentId?: string } = {},
) {
  const assignments = options.forStudentId
    ? doc.assignments.filter((a) => a.studentId === options.forStudentId)
    : doc.assignments;
  return {
    id: doc._id.toString(),
    status: doc.status,
    title: doc.title ?? null,
    subtitle: doc.subtitle ?? null,
    titleImage: doc.titleImage ?? null,
    meta: doc.meta ?? null,
    curriculum: doc.input.curriculum,
    purpose: doc.input.purpose,
    lengthMinutes: doc.input.lengthMinutes,
    difficulty: doc.input.difficulty,
    style: doc.input.style,
    jobId: doc.jobId ?? null,
    error: doc.error?.code ? { code: doc.error.code, message: doc.error.message } : null,
    assignments: assignments.map((a) => ({
      studentId: a.studentId,
      assignedBy: a.assignedBy,
      assignedAt: a.assignedAt.toISOString(),
      dueAt: a.dueAt ? a.dueAt.toISOString() : null,
      message: a.message ?? null,
    })),
    readyAt: doc.readyAt ? doc.readyAt.toISOString() : null,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    ...(options.withDocument && doc.status === 'ready' ? { document: doc.document ?? null } : {}),
  };
}
