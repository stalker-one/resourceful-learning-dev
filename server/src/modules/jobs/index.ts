/**
 * Shared job endpoints: `GET /api/jobs/:id` and `GET /api/jobs/:id/events`.
 *
 * Every tool's long-running run is a `tool_jobs` record, so the UI has one way to poll a job
 * and one way to re-attach to its progress stream after a refresh. The events route relays the
 * engine's `GET /jobs/{engineJobId}/events` SSE stream (the engine side lands with #49); a job
 * that has already finished gets a single terminal event instead of an upstream call.
 */

import { Router } from 'express';
import { isValidObjectId } from 'mongoose';
import { formatSse, relaySse, requireEngine, writeSseHeaders } from '../../core/engineGateway/index.js';
import { engineUserFor } from '../../core/engineGateway/requestUser.js';
import { AppError } from '../../core/errors/index.js';
import type { Request, Response, NextFunction } from '../../core/http.js';
import { isTerminal, serializeJob, ToolJob, type ToolJobDoc } from '../../core/jobs/index.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';
import type { ServerModule } from '../types.js';

/** The job, only if it belongs to the signed-in learner (others get 404, never "forbidden"). */
async function loadOwnJob(req: Request): Promise<ToolJobDoc> {
  const id = req.params.id;
  if (!isValidObjectId(id)) throw AppError.notFound('Job not found');
  const job = await ToolJob.findById(id);
  if (!job || job.userId !== req.student?.id) throw AppError.notFound('Job not found');
  return job;
}

export const jobsModule: ServerModule = {
  key: 'jobs',
  mount(app, ctx) {
    const router = Router();

    router.get('/jobs/:id', studentAuth, (req: Request, res: Response, next: NextFunction) => {
      loadOwnJob(req)
        .then((job) => res.json(serializeJob(job)))
        .catch(next);
    });

    router.get('/jobs/:id/events', studentAuth, (req: Request, res: Response, next: NextFunction) => {
      loadOwnJob(req)
        .then(async (job) => {
          if (isTerminal(job.status)) {
            // Nothing left to stream: tell the client where things ended and close.
            writeSseHeaders(res);
            res.write(formatSse({ event: job.status, data: JSON.stringify(serializeJob(job)) }));
            res.end();
            return;
          }
          if (!job.engineJobId) {
            throw new AppError('JOB_NOT_STREAMABLE', 409, 'This job has no engine stream to attach to');
          }
          const engine = requireEngine(ctx.engine);
          // The browser's EventSource resends the last id it saw; forwarding it makes the engine
          // replay only what was missed, so a dropped connection loses no events.
          const lastEventId = req.get('Last-Event-ID');
          const events = engine.stream(`/jobs/${encodeURIComponent(job.engineJobId)}/events`, {
            user: await engineUserFor(req),
            headers: lastEventId ? { 'Last-Event-ID': lastEventId } : undefined,
          });
          await relaySse(req, res, events);
        })
        .catch(next);
    });

    app.use('/api', router);
  },
};
