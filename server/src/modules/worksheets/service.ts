/**
 * The worksheet lifecycle on the server side: record → engine job → progress → stored document.
 *
 * `create` checks the quota, resolves weak areas, writes the `worksheet_documents` record and its
 * `tool_jobs` twin, starts the engine job and follows its events in the background. `finalize`
 * is idempotent, so the follower, the SSE relay and `reconcile` (a later `GET` after a restart)
 * can each be the one that stores the finished document.
 */

import { isValidObjectId } from 'mongoose';
import type { EngineGateway, EngineUserContext, SseEvent } from '../../core/engineGateway/index.js';
import { AppError } from '../../core/errors/index.js';
import { templateForEngine } from '../../core/worksheetTemplates/index.js';
import {
  createJob,
  markCancelled,
  markFailed,
  markRunning,
  markSucceeded,
  ToolJob,
  updateProgress,
  type ToolJobDoc,
} from '../../core/jobs/index.js';
import { getWeakAreas, recordActivity } from '../../core/learningProfile/index.js';
import { logger } from '../../core/logger/index.js';
import { storeCover } from '../../core/covers/index.js';
import User from '../../legacy/models/User.js';
import { Worksheet, type WorksheetDoc } from './model.js';
import { assertWithinQuota } from './policies.js';
import type { AssignBody, WorksheetInput } from './schemas.js';

export const FEATURE = 'worksheet-builder';
const ENGINE_TOOL = '/tools/worksheet-builder';

type EngineDocument = Record<string, unknown> & {
  id: string;
  title?: string;
  subtitle?: string;
  /** `coverKey` is the engine's name for this topic's generated cover (#984). */
  meta?: WorksheetDoc['meta'] & { coverKey?: string };
};

type Deps = { engine: EngineGateway; quotas?: Record<string, number> };

export async function createWorksheet(deps: Deps, user: EngineUserContext, input: WorksheetInput): Promise<WorksheetDoc> {
  await assertWithinQuota(user, deps.quotas);
  const context: EngineUserContext = input.weakAreas
    ? { ...user, weakAreas: await getWeakAreas(user.userId, { limit: 5 }) }
    : user;

  // The school's worksheet template (#200), if it has one for this key stage. It travels with
  // the request so the sheet keeps the look it was generated with, however the template changes
  // afterwards; the next worksheet picks up the new one.
  const template = await templateForEngine({
    schoolId: user.schoolId ?? null,
    keyStage: input.curriculum.keyStage,
    yearGroup: input.curriculum.yearGroup,
    subjectId: input.curriculum.subjectId,
  });
  // "Self assessment" on step two is a per-worksheet override of what the key stage would do,
  // expressed through the template the engine already applies rather than a new engine field.
  const wants = input.include?.selfAssessment;
  const withChoices =
    wants === undefined
      ? template
      : { ...(template ?? {}), show: { ...(template?.show ?? {}), selfCheck: wants } };
  const engineInput = withChoices ? { ...input, template: withChoices } : input;

  const worksheet = await Worksheet.create({
    ownerId: user.userId,
    schoolId: user.schoolId,
    ownerRole: user.role,
    status: 'queued',
    input,
    keyStage: input.curriculum.keyStage,
    yearGroup: input.curriculum.yearGroup,
    subjectId: input.curriculum.subjectId,
    unitId: input.curriculum.unitId,
    topicId: input.curriculum.topicId,
    assignments: [],
  });
  const job = await createJob({ feature: FEATURE, userId: user.userId, schoolId: user.schoolId, input });
  worksheet.jobId = job._id.toString();
  await worksheet.save();

  let accepted: { jobId: string; status: string };
  try {
    accepted = await deps.engine.post<{ jobId: string; status: string }>(`${ENGINE_TOOL}/generate`, {
      body: engineInput,
      user: context,
    });
  } catch (err) {
    const error = err instanceof AppError ? { code: err.code, message: err.message } : { code: 'ENGINE_ERROR', message: 'Generation could not start' };
    await markFailed(job, error);
    worksheet.status = 'failed';
    worksheet.error = error;
    await worksheet.save();
    throw err;
  }
  await markRunning(job, accepted.jobId);
  worksheet.engineJobId = accepted.jobId;
  worksheet.status = 'running';
  await worksheet.save();

  void follow(deps.engine, worksheet._id.toString(), job, context).catch((err: unknown) => {
    logger.warn({ worksheetId: worksheet._id.toString(), reason: err instanceof Error ? err.message : String(err) }, 'worksheet follower stopped');
  });
  return worksheet;
}

/** Streams the engine job in the background and stores the outcome. */
async function follow(engine: EngineGateway, worksheetId: string, job: ToolJobDoc, user: EngineUserContext): Promise<void> {
  if (!job.engineJobId) return;
  for await (const event of engine.stream(`/jobs/${encodeURIComponent(job.engineJobId)}/events`, { user })) {
    if (await applyEvent(worksheetId, job, event, engine)) return;
  }
}

/**
 * Applies one engine event to the job and worksheet records; true once the event was terminal.
 * Shared by the background follower and the SSE relay so whichever sees `done` first stores it.
 */
export async function applyEvent(
  worksheetId: string,
  job: ToolJobDoc,
  event: SseEvent,
  engine?: EngineGateway | null,
): Promise<boolean> {
  let data: Record<string, unknown> = {};
  try {
    data = JSON.parse(event.data) as Record<string, unknown>;
  } catch {
    data = {};
  }
  switch (event.event) {
    case 'progress': {
      const percent = typeof data.percent === 'number' ? data.percent : undefined;
      const stage = typeof data.stage === 'string' ? data.stage : undefined;
      await updateProgress(job, { stage, percent }).catch(() => undefined);
      return false;
    }
    case 'done': {
      const result = (data.result ?? {}) as { document?: EngineDocument };
      if (result.document?.id) await finalize(worksheetId, result.document, engine);
      else await fail(worksheetId, { code: 'WORKSHEET_NO_DOCUMENT', message: 'The engine finished without a document' });
      return true;
    }
    case 'error':
      await fail(worksheetId, {
        code: typeof data.code === 'string' ? data.code : 'ENGINE_ERROR',
        message: typeof data.message === 'string' ? data.message : 'Generation failed',
      });
      return true;
    case 'cancelled':
      await fail(worksheetId, { code: 'JOB_CANCELLED', message: 'Generation was cancelled' });
      return true;
    default:
      return false;
  }
}

export async function finalize(
  worksheetId: string,
  document: EngineDocument,
  engine?: EngineGateway | null,
): Promise<WorksheetDoc | null> {
  const worksheet = await Worksheet.findById(worksheetId);
  if (!worksheet) return null;
  if (worksheet.status === 'ready') return worksheet;
  worksheet.status = 'ready';
  worksheet.engineDocumentId = document.id;
  worksheet.title = typeof document.title === 'string' ? document.title : undefined;
  worksheet.subtitle = typeof document.subtitle === 'string' ? document.subtitle : undefined;
  worksheet.meta = document.meta;
  worksheet.document = document;
  worksheet.error = undefined;
  worksheet.readyAt = new Date();
  // The picture this sheet is recognised by (#984). Fetched from the engine's volume into
  // ours the first time any sheet on this topic is finished, and shared by the rest.
  // `storeCover` never throws: a sheet without a cover keeps the drawn motif.
  worksheet.titleImage = (await storeCover(engine ?? null, document.meta?.coverKey)) ?? undefined;
  await worksheet.save();
  if (worksheet.jobId) {
    const job = await ToolJob.findById(worksheet.jobId);
    if (job && job.status !== 'succeeded') {
      await markSucceeded(job, { resultRef: `worksheets/${worksheetId}`, result: { documentId: document.id } });
    }
  }
  await recordActivity({
    userId: worksheet.ownerId,
    feature: FEATURE,
    kind: 'worksheet.generated',
    ref: worksheetId,
    meta: { topicId: worksheet.topicId, subjectId: worksheet.subjectId, questionCount: document.meta?.questionCount },
  }).catch((err: unknown) => logger.warn({ worksheetId, reason: String(err) }, 'activity not recorded'));
  return worksheet;
}

async function fail(worksheetId: string, error: { code: string; message: string }): Promise<void> {
  const worksheet = await Worksheet.findById(worksheetId);
  if (!worksheet || worksheet.status === 'ready' || worksheet.status === 'failed') return;
  worksheet.status = 'failed';
  worksheet.error = error;
  await worksheet.save();
  if (worksheet.jobId) {
    const job = await ToolJob.findById(worksheet.jobId);
    if (job && job.status !== 'succeeded' && job.status !== 'failed') {
      if (error.code === 'JOB_CANCELLED') await markCancelled(job);
      else await markFailed(job, error);
    }
  }
}

/**
 * A running worksheet whose follower is gone (server restart) is caught up from the engine's
 * job row on the next read. Never throws: a read must not fail because the engine is away.
 */
export async function reconcile(engine: EngineGateway | null, worksheet: WorksheetDoc, user: EngineUserContext): Promise<WorksheetDoc> {
  if (!engine || worksheet.status !== 'running' || !worksheet.engineJobId) return worksheet;
  try {
    const row = await engine.get<{ status: string; result?: { document?: EngineDocument }; error?: { code?: string; message?: string } }>(
      `/jobs/${encodeURIComponent(worksheet.engineJobId)}`,
      { user: asOwner(worksheet, user) },
    );
    if (row.status === 'succeeded' && row.result?.document?.id) {
      return (await finalize(worksheet._id.toString(), row.result.document, engine)) ?? worksheet;
    }
    if (row.status === 'failed' || row.status === 'cancelled') {
      await fail(worksheet._id.toString(), {
        code: row.error?.code ?? (row.status === 'cancelled' ? 'JOB_CANCELLED' : 'ENGINE_ERROR'),
        message: row.error?.message ?? 'Generation failed',
      });
      return (await Worksheet.findById(worksheet._id)) ?? worksheet;
    }
  } catch (err) {
    logger.debug({ worksheetId: worksheet._id.toString(), reason: err instanceof Error ? err.message : String(err) }, 'reconcile skipped');
  }
  return worksheet;
}

/**
 * The engine scopes documents and jobs to the user who created them. When an assigned learner
 * reads a worksheet the server has already authorised it, so it acts for the owner downstream.
 */
export function asOwner(worksheet: WorksheetDoc, user: EngineUserContext): EngineUserContext {
  if (user.userId === worksheet.ownerId || user.role === 'platform_admin') return user;
  return { ...user, userId: worksheet.ownerId, role: worksheet.ownerRole as EngineUserContext['role'] };
}

export async function deleteWorksheet(engine: EngineGateway | null, worksheet: WorksheetDoc, user: EngineUserContext): Promise<void> {
  if (worksheet.status === 'running' && worksheet.engineJobId && engine) {
    await engine
      .request('DELETE', `/jobs/${encodeURIComponent(worksheet.engineJobId)}`, { user: asOwner(worksheet, user), idempotent: false })
      .catch(() => undefined); // already finished or engine away: the record goes regardless
  }
  if (worksheet.jobId) {
    const job = await ToolJob.findById(worksheet.jobId);
    if (job && (job.status === 'queued' || job.status === 'running')) await markCancelled(job);
  }
  await Worksheet.deleteOne({ _id: worksheet._id });
}

export async function assignWorksheet(worksheet: WorksheetDoc, user: EngineUserContext, body: AssignBody): Promise<WorksheetDoc> {
  if (worksheet.status !== 'ready') {
    throw new AppError('WORKSHEET_NOT_READY', 409, 'Only a finished worksheet can be assigned');
  }
  const ids = [...new Set(body.studentIds.filter((id) => isValidObjectId(id)))];
  const students = (await User.find({ _id: { $in: ids }, role: 'student' }).select('_id').lean()) as Array<{ _id: unknown }>;
  const known = new Set(students.map((s) => String(s._id)));
  const unknown = ids.filter((id) => !known.has(id));
  if (unknown.length > 0) {
    throw AppError.badRequest('WORKSHEET_UNKNOWN_STUDENTS', 'Some ids are not learners', { studentIds: unknown });
  }
  const already = new Set(worksheet.assignments.map((a) => a.studentId));
  for (const studentId of ids) {
    if (already.has(studentId)) continue;
    worksheet.assignments.push({ studentId, assignedBy: user.userId, assignedAt: new Date(), dueAt: body.dueAt, message: body.message });
  }
  await worksheet.save();
  return worksheet;
}
