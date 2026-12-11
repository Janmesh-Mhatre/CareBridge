import { Router } from 'express';
import * as patientController from '../controllers/patientController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { followUpIdParamsSchema, patientUpdateFollowUpSchema } from '../validators/followUp.js';

const router = Router();

router.use(requireAuth, requireRole('patient'));

router.get('/consultations', patientController.listConsultations);
router.get('/doctors', patientController.listDoctors);
router.get('/follow-ups', patientController.listFollowUps);
router.patch(
  '/follow-ups/:id',
  validate(followUpIdParamsSchema, 'params'),
  validate(patientUpdateFollowUpSchema),
  patientController.updateFollowUp
);

export default router;
