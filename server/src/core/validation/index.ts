import type { NextFunction, Request, Response } from 'express';
import type { ZodType } from 'zod';
import { AppError } from '../errors/index.js';

export type RequestSchemas = {
  body?: ZodType;
  query?: ZodType;
  params?: ZodType;
};

type Issue = { path: string; message: string };

function issuesOf(error: { issues: Array<{ path: PropertyKey[]; message: string }> }, prefix: string): Issue[] {
  return error.issues.map((issue) => ({ path: [prefix, ...issue.path.map(String)].join('.'), message: issue.message }));
}

/**
 * Validate `body` / `query` / `params` with zod. Parsed (coerced, defaulted) values replace the
 * originals, so handlers read typed data. Failures become `400 VALIDATION_ERROR` with the issues.
 */
export function validate(schemas: RequestSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const issues: Issue[] = [];
    for (const key of ['body', 'query', 'params'] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key]);
      if (result.success) {
        if (key === 'query') {
          // Express 5 exposes `req.query` as a getter; assign the parsed values onto the object it returns.
          Object.assign(req.query as Record<string, unknown>, result.data as Record<string, unknown>);
        } else {
          (req as unknown as Record<string, unknown>)[key] = result.data;
        }
      } else {
        issues.push(...issuesOf(result.error, key));
      }
    }
    if (issues.length > 0) {
      next(AppError.badRequest('VALIDATION_ERROR', 'Request validation failed', { issues }));
      return;
    }
    next();
  };
}
