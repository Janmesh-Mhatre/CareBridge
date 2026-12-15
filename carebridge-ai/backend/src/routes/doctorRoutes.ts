import { Router } from 'express';
import * as doctorController from '../controllers/doctorController.js';
import * as knowledgeController from '../controllers/knowledgeController.js';
import * as requestController from '../controllers/requestController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { createConsultationSchema } from '../validators/consultation.js';
import {
  createFollowUpSchema,
  doctorUpdateFollowUpSchema,
  followUpIdParamsSchema,
  patientIdParamsSchema,
} from '../validators/followUp.js';
import { requestIdParamsSchema } from '../validators/request.js';

const router = Router();

router.use(requireAuth, requireRole('doctor'));

router.get('/patients', doctorController.listPatients);
router.get(
  '/patients/:patientId',
  validate(patientIdParamsSchema, 'params'),
  doctorController.getPatientDetail
);

router.get('/consultations', doctorController.listConsultations);
router.post(
  '/consultations',
  validate(createConsultationSchema),
  doctorController.createConsultation
);

router.get('/follow-ups', doctorController.listFollowUps);
router.post(
  '/follow-ups',
  validate(createFollowUpSchema),
  doctorController.createFollowUp
);
router.patch(
  '/follow-ups/:id',
  validate(followUpIdParamsSchema, 'params'),
  validate(doctorUpdateFollowUpSchema),
  doctorController.updateFollowUp
);

router.post('/follow-ups/sync-retry', doctorController.retryJiraSync);

router.get('/requests', requestController.listDoctorRequests);
router.post('/requests/sync-retry', doctorController.retryJsmSync);
router.post(
  '/requests/:id/sync',
  validate(requestIdParamsSchema, 'params'),
  doctorController.syncSingleRequestToJsm
);
router.get('/sync-links', doctorController.listSyncLinks);
router.get('/intelligence/briefing', knowledgeController.getDoctorBriefing);

export default router;
