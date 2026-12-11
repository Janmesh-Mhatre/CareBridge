import type { NextFunction, Response } from 'express';
import * as patientService from '../services/patientService.js';
import type { AuthenticatedRequest } from '../types/index.js';
import type { PatientUpdateFollowUpInput } from '../validators/followUp.js';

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

export async function listFollowUps(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const follow_ups = await patientService.getPatientFollowUps(req.user!.id, req.accessToken!);
    res.status(200).json({ follow_ups });
  } catch (err) {
    next(err);
  }
}

export async function updateFollowUp(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const followUpId = String(req.params.id);
    const input = req.body as PatientUpdateFollowUpInput;
    const follow_up = await patientService.updatePatientFollowUpStatus(
      req.user!.id,
      followUpId,
      req.accessToken!,
      input.status
    );
    res.status(200).json({ follow_up });
  } catch (err) {
    next(err);
  }
}
