import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { getForgeIssueContext } from '../integrations/atlassian/forgeService.js';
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
