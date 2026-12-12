import type { NextFunction, Response } from 'express';
import * as requestService from '../services/requestService.js';
import type { AuthenticatedRequest, RequestStatus } from '../types/index.js';
import type {
  AddMessageInput,
  AssignRequestInput,
  CreateRequestInput,
  UpdateRequestStatusInput,
} from '../validators/request.js';

export async function createRequest(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const input = req.body as CreateRequestInput;
    const result = await requestService.createPatientRequest(
      req.user!.id,
      req.accessToken!,
      input
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function listMyRequests(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const requests = await requestService.listPatientRequests(req.user!.id, req.accessToken!);
    res.status(200).json({ requests });
  } catch (err) {
    next(err);
  }
}

export async function listDoctorRequests(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
    const allowedStatuses = new Set(['new', 'in_progress', 'answered', 'resolved']);
    const status =
      statusParam && allowedStatuses.has(statusParam)
        ? (statusParam as RequestStatus)
        : undefined;
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;

    const result = await requestService.listDoctorRequests(req.user!.id, req.accessToken!, {
      status,
      q,
    });
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function getRequestById(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const requestId = String(req.params.id);
    const result = await requestService.getRequestDetail(
      requestId,
      req.user!,
      req.accessToken!
    );
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export async function addMessage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const requestId = String(req.params.id);
    const input = req.body as AddMessageInput;
    const result = await requestService.sendMessage(
      requestId,
      req.user!,
      req.accessToken!,
      input.message
    );
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function updateStatus(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const requestId = String(req.params.id);
    const input = req.body as UpdateRequestStatusInput;
    const request = await requestService.updateRequestStatus(
      requestId,
      req.user!,
      req.accessToken!,
      input.status
    );
    res.status(200).json({ request });
  } catch (err) {
    next(err);
  }
}

export async function assign(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const requestId = String(req.params.id);
    const input = req.body as AssignRequestInput;
    const request = await requestService.assignRequest(
      requestId,
      req.user!,
      req.accessToken!,
      input.assigned_to
    );
    res.status(200).json({ request });
  } catch (err) {
    next(err);
  }
}
