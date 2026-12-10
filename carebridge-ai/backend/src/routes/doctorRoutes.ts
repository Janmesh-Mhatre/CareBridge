import { Router } from 'express';
import * as doctorController from '../controllers/doctorController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';

const router = Router();

router.use(requireAuth, requireRole('doctor'));

router.get('/patients', doctorController.listPatients);
router.get('/consultations', doctorController.listConsultations);

export default router;
