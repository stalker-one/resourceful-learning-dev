import type { NextFunction, Request, RequestHandler, Response, Router } from 'express';
import type { FeatureUser } from '../types/index.js';

declare module 'express-serve-static-core' {
  interface Request {
    /** Learner set by the legacy `studentAuth` middleware (unified session replaces it in #28). */
    user?: FeatureUser & Record<string, unknown>;
    /** Admin set by the legacy `adminAuth` middleware. */
    admin?: Record<string, unknown>;
    /** Learner session set by the legacy `studentAuth` middleware (`student_token` cookie). */
    student?: { id: string; email?: string; role?: string };
  }
}

export type { NextFunction, Request, RequestHandler, Response, Router };
