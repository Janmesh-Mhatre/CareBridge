import { Router } from 'express';
import * as aiController from '../controllers/aiController.js';
import * as consultationController from '../controllers/consultationController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { rejectDraftSchema, updateDraftSchema } from '../validators/ai.js';
import { consultationIdParamsSchema } from '../validators/consultation.js';

const router = Router();

router.get(
  '/:id',
  requireAuth,
  requireRole('doctor', 'patient'),
  validate(consultationIdParamsSchema, 'params'),
  consultationController.getById
);

router.get(
  '/:id/draft',
  requireAuth,
  requireRole('doctor'),
  validate(consultationIdParamsSchema, 'params'),
  aiController.getDraft
);

router.put(
  '/:id/draft',
  requireAuth,
  requireRole('doctor'),
  validate(consultationIdParamsSchema, 'params'),
  validate(updateDraftSchema),
  aiController.updateDraft
);

router.post(
  '/:id/approve',
  requireAuth,
  requireRole('doctor'),
  validate(consultationIdParamsSchema, 'params'),
  aiController.approveDraft
);

router.post(
  '/:id/reject',
  requireAuth,
  requireRole('doctor'),
  validate(consultationIdParamsSchema, 'params'),
  validate(rejectDraftSchema),
  aiController.rejectDraft
);

export default router;
