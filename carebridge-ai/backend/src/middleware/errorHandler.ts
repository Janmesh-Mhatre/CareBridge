import type { NextFunction, Request, Response } from 'express';
import { AppError } from '../utils/errors.js';
import { logger } from '../utils/logger.js';
import { env } from '../config/env.js';

export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    const details = (err as AppError & { details?: unknown }).details;
    logger.warn('Operational error', {
      method: req.method,
      path: req.path,
      statusCode: err.statusCode,
      code: err.code,
    });

    res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        ...(details ? { details } : {}),
      },
    });
    return;
  }

  logger.error('Unhandled error', {
    method: req.method,
    path: req.path,
    errorName: err.name,
    errorMessage: env.NODE_ENV === 'production' ? 'Internal error' : err.message,
  });

  res.status(500).json({
    error: {
      code: 'INTERNAL_ERROR',
      message: 'An unexpected error occurred',
    },
  });
}
