import type { NextFunction, Response } from 'express';
import * as consultationService from '../services/consultationService.js';
import type { AuthenticatedRequest } from '../types/index.js';

export async function getById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const consultationId = String(req.params.id);
    const consultation = await consultationService.getConsultationById(
      consultationId,
      req.user!,
      req.accessToken!
    );
    res.status(200).json({ consultation });
  } catch (err) {
    next(err);
  }
}
