/**
 * Who may use LessonStudio, and the small helpers every LessonStudio route shares.
 *
 * Sign-in first (the unified `student_token` session carries every role), then the effective
 * plan, then the `lesson-studio` flag's `plans` paywall. There is no role check: the flag decides
 * who may plan lessons, and every record is scoped to the signed-in account (`ownerId`).
 */

import { isValidObjectId } from 'mongoose';
import type { EngineUserContext } from '../../core/engineGateway/index.js';
import { engineUserFor } from '../../core/engineGateway/requestUser.js';
import { AppError } from '../../core/errors/index.js';
import { requireFeature } from '../../core/features/middleware.js';
import type { NextFunction, Request, RequestHandler, Response } from '../../core/http.js';
import { studentAuth } from '../../legacy/middleware/studentAuth.js';

export const FEATURE = 'lesson-studio';

/** The engine tool's mount point (`engine/app/tools/lesson_studio`). */
export const ENGINE_TOOL = '/tools/lesson-studio';

export const studio: RequestHandler[] = [
  studentAuth as unknown as RequestHandler,
  (req: Request, res: Response, next: NextFunction) => {
    engineUserFor(req)
      .then((user) => {
        if (!user) throw AppError.unauthorized();
        req.user = { role: user.role, plan: user.plan };
        res.locals.engineUser = user;
        next();
      })
      .catch(next);
  },
  requireFeature(FEATURE),
];

export const userOf = (res: Response): EngineUserContext => res.locals.engineUser as EngineUserContext;

export const ownerOf = (res: Response): string => userOf(res).userId;

/** Async route body → Express handler that forwards rejections to the error middleware. */
export const handle =
  (fn: (req: Request, res: Response) => Promise<void>) =>
  (req: Request, res: Response, next: NextFunction) => {
    fn(req, res).catch(next);
  };

/** A route id that is not a Mongo id can only be "not found", never a 500 from a cast error. */
export function idParam(req: Request, name = 'id', what = 'That item'): string {
  const value = String(req.params[name] ?? '');
  if (!isValidObjectId(value)) throw AppError.notFound(`${what} was not found`);
  return value;
}
