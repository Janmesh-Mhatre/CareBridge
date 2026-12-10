import type { NextFunction, Response } from 'express';
import * as doctorService from '../services/doctorService.js';
import type { AuthenticatedRequest } from '../types/index.js';

export async function listPatients(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const patients = await doctorService.getDoctorPatients(req.user!.id, req.accessToken!);
    res.status(200).json({ patients });
  } catch (err) {
    next(err);
  }
}

export async function listConsultations(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const consultations = await doctorService.getDoctorConsultations(
      req.user!.id,
      req.accessToken!
    );
    res.status(200).json({ consultations });
  } catch (err) {
    next(err);
  }
}
