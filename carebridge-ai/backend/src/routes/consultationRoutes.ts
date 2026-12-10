import { Router } from 'express';
import * as consultationController from '../controllers/consultationController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { consultationIdParamsSchema } from '../validators/consultation.js';

const router = Router();

router.get(
  '/:id',
  requireAuth,
  requireRole('doctor', 'patient'),
  validate(consultationIdParamsSchema, 'params'),
  consultationController.getById
);

export default router;
