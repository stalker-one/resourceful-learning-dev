import type { NextFunction, Request, Response } from 'express';
import type { JsonErrorBody } from '../../types/index.js';

/**
 * Error the HTTP layer knows how to render: `{ code, message, details?, requestId }`.
 * Codes are UPPER_SNAKE; feature errors prefix their key (`WORKSHEET_QUOTA_EXCEEDED`).
 */
export class AppError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
    message: string,
    public readonly details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'AppError';
  }

  static badRequest(code: string, message: string, details?: Record<string, unknown>) {
    return new AppError(code, 400, message, details);
  }

  static unauthorized(message = 'Authentication required') {
    return new AppError('UNAUTHORIZED', 401, message);
  }

  static forbidden(message = 'Not allowed') {
    return new AppError('FORBIDDEN', 403, message);
  }

  static notFound(message = 'Not found') {
    return new AppError('NOT_FOUND', 404, message);
  }
}

export function isAppError(err: unknown): err is AppError {
  return err instanceof AppError;
}

/** Terminal handler for unknown `/api/*` paths. */
export function notFound(req: Request, res: Response): void {
  const body: JsonErrorBody = { code: 'NOT_FOUND', message: 'API route not found', requestId: req.requestId };
  res.status(404).json(body);
}

type ErrorWithStatus = Error & { status?: number; statusCode?: number; type?: string; expose?: boolean };

/**
 * Central error → HTTP mapping. `AppError` renders as-is; body-parser / csurf style errors keep
 * their status; anything else is a 500 that never leaks internals in production.
 */
export function errorHandler(isProduction: boolean) {
  return (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    if (res.headersSent) {
      return;
    }
    if (isAppError(err)) {
      const body: JsonErrorBody = { code: err.code, message: err.message, requestId: req.requestId };
      if (err.details) body.details = err.details;
      res.status(err.status).json(body);
      return;
    }
    const known = err as ErrorWithStatus;
    const status = typeof known?.status === 'number' ? known.status : typeof known?.statusCode === 'number' ? known.statusCode : 500;
    if (status >= 400 && status < 500) {
      const code = known.type === 'entity.too.large' ? 'PAYLOAD_TOO_LARGE'
        : known.type === 'entity.parse.failed' ? 'INVALID_JSON'
          : status === 403 ? 'FORBIDDEN' : status === 401 ? 'UNAUTHORIZED' : 'BAD_REQUEST';
      req.log?.warn({ err: known }, 'client error');
      res.status(status).json({ code, message: known.message || 'Bad request', requestId: req.requestId } satisfies JsonErrorBody);
      return;
    }
    (req.log ?? console).error({ err }, 'unhandled error');
    const body: JsonErrorBody = { code: 'INTERNAL_ERROR', message: 'Server error', requestId: req.requestId };
    if (!isProduction) body.details = { error: known?.message ?? String(err) };
    res.status(500).json(body);
  };
}
