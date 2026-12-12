import type { NextFunction, Response } from 'express';
import * as aiDraftService from '../services/aiDraftService.js';
import type { AuthenticatedRequest } from '../types/index.js';
import type { GenerateSummaryRequest, RejectDraftInput, UpdateDraftInput } from '../validators/ai.js';

export async function generateSummary(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as GenerateSummaryRequest;
    const draft = await aiDraftService.generateConsultationDraft(
      req.user!.id,
      req.accessToken!,
      input
    );
    res.status(201).json({ draft });
  } catch (err) {
    next(err);
  }
}

export async function listDrafts(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const drafts = await aiDraftService.listDoctorDrafts(req.user!.id, req.accessToken!);
    res.status(200).json({ drafts });
  } catch (err) {
    next(err);
  }
}

export async function getDraft(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const consultationId = String(req.params.id);
    const draft = await aiDraftService.getConsultationDraft(
      consultationId,
      req.user!.id,
      req.accessToken!
    );
    res.status(200).json({ draft });
  } catch (err) {
    next(err);
  }
}

export async function updateDraft(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const consultationId = String(req.params.id);
    const input = req.body as UpdateDraftInput;
    const draft = await aiDraftService.updateConsultationDraft(
      consultationId,
      req.user!.id,
      req.accessToken!,
      input
    );
    res.status(200).json({ draft });
  } catch (err) {
    next(err);
  }
}

export async function approveDraft(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const consultationId = String(req.params.id);
    const draft = await aiDraftService.approveConsultationDraft(
      consultationId,
      req.user!.id,
      req.accessToken!
    );
    res.status(200).json({ draft });
  } catch (err) {
    next(err);
  }
}

export async function rejectDraft(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const consultationId = String(req.params.id);
    const input = (req.body ?? {}) as RejectDraftInput;
    const draft = await aiDraftService.rejectConsultationDraft(
      consultationId,
      req.user!.id,
      req.accessToken!,
      input.rejection_reason
    );
    res.status(200).json({ draft });
  } catch (err) {
    next(err);
  }
}
