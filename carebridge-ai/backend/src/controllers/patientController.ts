import type { NextFunction, Response } from 'express';
import * as patientService from '../services/patientService.js';
import type { AuthenticatedRequest } from '../types/index.js';

export async function listConsultations(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const consultations = await patientService.getPatientConsultations(
      req.user!.id,
      req.accessToken!
    );
    res.status(200).json({ consultations });
  } catch (err) {
    next(err);
  }
}

export async function listDoctors(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const doctors = await patientService.getPatientDoctors(req.user!.id, req.accessToken!);
    res.status(200).json({ doctors });
  } catch (err) {
    next(err);
  }
}
