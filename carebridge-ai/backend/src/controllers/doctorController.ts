import type { NextFunction, Response } from 'express';
import { createSupabaseUserClient } from '../config/supabase.js';
import { retryFailedJiraSyncs } from '../integrations/atlassian/jiraService.js';
import { retryFailedJsmSyncs, syncPatientRequestToJsm } from '../integrations/atlassian/jsmService.js';
import * as doctorService from '../services/doctorService.js';
import * as requestService from '../services/requestService.js';
import type { AuthenticatedRequest } from '../types/index.js';
import type { CreateConsultationInput } from '../validators/consultation.js';
import type { CreateFollowUpInput, DoctorUpdateFollowUpInput } from '../validators/followUp.js';

export async function listPatients(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const patients = await doctorService.getDoctorPatients(req.user!.id, req.accessToken!, q);
    res.status(200).json({ patients });
  } catch (err) {
    next(err);
  }
}

export async function getPatientDetail(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const patientId = String(req.params.patientId);
    const detail = await doctorService.getDoctorPatientDetail(
      req.user!.id,
      patientId,
      req.accessToken!
    );
    res.status(200).json(detail);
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

export async function createConsultation(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as CreateConsultationInput;
    const consultation = await doctorService.createDoctorConsultation(
      req.user!.id,
      req.accessToken!,
      input
    );
    res.status(201).json({ consultation });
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
    const follow_ups = await doctorService.getDoctorFollowUps(req.user!.id, req.accessToken!);
    res.status(200).json({ follow_ups });
  } catch (err) {
    next(err);
  }
}

export async function createFollowUp(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as CreateFollowUpInput;
    const follow_up = await doctorService.createDoctorFollowUp(
      req.user!.id,
      req.accessToken!,
      input
    );
    res.status(201).json({ follow_up });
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
    const input = req.body as DoctorUpdateFollowUpInput;
    const follow_up = await doctorService.updateDoctorFollowUp(
      req.user!.id,
      followUpId,
      req.accessToken!,
      input
    );
    res.status(200).json({ follow_up });
  } catch (err) {
    next(err);
  }
}

export async function retryJiraSync(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await retryFailedJiraSyncs();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function retryJsmSync(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await retryFailedJsmSyncs();
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function syncSingleRequestToJsm(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const requestId = String(req.params.id);
    await requestService.getRequestDetail(requestId, req.user!, req.accessToken!);
    const result = await syncPatientRequestToJsm(requestId);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function listSyncLinks(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const client = createSupabaseUserClient(req.accessToken!);
    const { data, error } = await client
      .from('atlassian_sync_links')
      .select('id, resource_type, resource_id, atlassian_product, external_id, external_key, sync_status, retry_count, last_synced_at, last_error, updated_at')
      .order('updated_at', { ascending: false });

    if (error) {
      res.status(200).json({ sync_links: [] });
      return;
    }
    res.status(200).json({ sync_links: data ?? [] });
  } catch (err) {
    next(err);
  }
}
