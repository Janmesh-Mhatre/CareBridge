import { Router } from 'express';
import aiRoutes from './aiRoutes.js';
import authRoutes from './authRoutes.js';
import consultationRoutes from './consultationRoutes.js';
import doctorRoutes from './doctorRoutes.js';
import forgeRoutes from './forgeRoutes.js';
import knowledgeRoutes from './knowledgeRoutes.js';
import patientRoutes from './patientRoutes.js';
import profileRoutes from './profileRoutes.js';
import requestRoutes from './requestRoutes.js';

const router = Router();

router.get('/health', (_req, res) => {
  res.status(200).json({ status: 'ok', service: 'carebridge-backend' });
});

router.use('/ai', aiRoutes);
router.use('/auth', authRoutes);
router.use('/profiles', profileRoutes);
router.use('/doctor', doctorRoutes);
router.use('/patient', patientRoutes);
router.use('/consultations', consultationRoutes);
router.use('/requests', requestRoutes);
router.use('/forge', forgeRoutes);
router.use('/knowledge', knowledgeRoutes);

export default router;
