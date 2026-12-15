import type { NextFunction, Response } from 'express';
import * as confluenceService from '../integrations/atlassian/confluenceService.js';
import { rovoIntelligenceProvider } from '../integrations/atlassian/rovoService.js';
import type { AuthenticatedRequest } from '../types/index.js';

export async function listPages(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : undefined;
    const pages = await confluenceService.listKnowledgePages(req.user!.role, q);
    res.status(200).json({ pages });
  } catch (err) {
    next(err);
  }
}

export async function getPage(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const page = await confluenceService.getKnowledgePageById(
      req.user!.role,
      String(req.params.pageId)
    );
    res.status(200).json({ page });
  } catch (err) {
    next(err);
  }
}

export async function getDoctorBriefing(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const briefing = await rovoIntelligenceProvider.getDoctorOperationalBriefing(
      req.user!.id,
      req.accessToken!
    );
    res.status(200).json(briefing);
  } catch (err) {
    next(err);
  }
}
