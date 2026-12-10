import { Router } from 'express';
import * as patientController from '../controllers/patientController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';

const router = Router();

router.use(requireAuth, requireRole('patient'));

router.get('/consultations', patientController.listConsultations);
router.get('/doctors', patientController.listDoctors);

export default router;
