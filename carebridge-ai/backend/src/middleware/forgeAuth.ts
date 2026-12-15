import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { env } from '../config/env.js';
import { AppError, UnauthorizedError } from '../utils/errors.js';

export function requireForgeAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!env.FORGE_SHARED_SECRET) {
    return next(
      new AppError('Forge integration secret is not configured', 503, 'FORGE_NOT_CONFIGURED')
    );
  }

  const provided = req.header('x-carebridge-forge-secret');
  if (!provided) {
    return next(new UnauthorizedError('Missing Forge authentication header'));
  }

  const expected = Buffer.from(env.FORGE_SHARED_SECRET, 'utf8');
  const received = Buffer.from(provided, 'utf8');
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    return next(new UnauthorizedError('Invalid Forge authentication credential'));
  }

  next();
}
