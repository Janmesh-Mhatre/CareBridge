import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import {
  getForgeApprovedKnowledge,
  getForgeIssueContext,
  getForgeOperationalBriefing,
  getForgeOperationalGaps,
  resolveVerifiedForgeDoctor,
} from '../integrations/atlassian/forgeService.js';
import { handleExternalJsmStatusSync } from '../integrations/atlassian/jsmService.js';

export const forgeKeyParamsSchema = z.object({
  externalKey: z
    .string()
    .trim()
    .regex(/^[A-Z]+-\d+$/i, 'Invalid Atlassian issue key'),
});

export const forgeJsmSyncBodySchema = z.object({
  external_key: z.string().trim().regex(/^[A-Z]+-\d+$/i, 'Invalid Atlassian issue key'),
  status_name: z.string().trim().min(1).max(100),
});

export const forgeKnowledgeQuerySchema = z.object({
  q: z.string().trim().max(100).optional(),
});

export async function getIssueContext(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const context = await getForgeIssueContext(String(req.params.externalKey));
    res.status(200).json(context);
  } catch (err) {
    next(err);
  }
}

export async function syncJsmStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { external_key, status_name } = req.body as z.infer<typeof forgeJsmSyncBodySchema>;
    const result = await handleExternalJsmStatusSync(external_key.toUpperCase(), status_name);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

async function resolveCallerDoctorIdentity(req: Request) {
  const atlassianAccountId = req.header('x-carebridge-atlassian-account-id');
  const authHeader = req.header('authorization');
  const bearerToken = authHeader?.startsWith('Bearer ')
    ? authHeader.slice('Bearer '.length).trim()
    : undefined;
  return resolveVerifiedForgeDoctor({ atlassianAccountId, bearerToken });
}

export async function getOperationalBriefing(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await resolveCallerDoctorIdentity(req);
    const briefing = await getForgeOperationalBriefing(identity);
    res.status(200).json(briefing);
  } catch (err) {
    next(err);
  }
}

export async function getOperationalGaps(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const identity = await resolveCallerDoctorIdentity(req);
    const gaps = await getForgeOperationalGaps(identity);
    res.status(200).json(gaps);
  } catch (err) {
    next(err);
  }
}

export async function getApprovedKnowledge(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const identity = await resolveCallerDoctorIdentity(req);
    const knowledge = await getForgeApprovedKnowledge(q, identity);
    res.status(200).json(knowledge);
  } catch (err) {
    next(err);
  }
}
