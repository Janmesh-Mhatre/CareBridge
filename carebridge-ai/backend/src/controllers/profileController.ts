import type { NextFunction, Response } from 'express';
import * as profileService from '../services/profileService.js';
import type { AuthenticatedRequest } from '../types/index.js';
import type { UpdateProfileInput } from '../validators/profile.js';

export async function getMe(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const profile = await profileService.getMyProfile(req.user!.id, req.accessToken!);
    res.status(200).json({ profile });
  } catch (err) {
    next(err);
  }
}

export async function updateMe(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as UpdateProfileInput;
    const profile = await profileService.updateMyProfile(req.user!.id, req.accessToken!, input);
    res.status(200).json({ profile });
  } catch (err) {
    next(err);
  }
}
