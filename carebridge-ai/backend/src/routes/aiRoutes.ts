import { Router } from 'express';
import * as aiController from '../controllers/aiController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import { generateSummaryRequestSchema } from '../validators/ai.js';

const router = Router();

router.use(requireAuth, requireRole('doctor'));

router.post('/generate-summary', validate(generateSummaryRequestSchema), aiController.generateSummary);
router.get('/drafts', aiController.listDrafts);

export default router;
