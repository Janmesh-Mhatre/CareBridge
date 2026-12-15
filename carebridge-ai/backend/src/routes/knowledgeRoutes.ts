import { Router } from 'express';
import { z } from 'zod';
import * as knowledgeController from '../controllers/knowledgeController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';

const pageIdParamsSchema = z.object({
  pageId: z.string().trim().regex(/^\d+$/, 'Confluence page ID must be numeric'),
});

const router = Router();

router.use(requireAuth, requireRole('doctor', 'patient'));

router.get('/pages', knowledgeController.listPages);
router.get('/pages/:pageId', validate(pageIdParamsSchema, 'params'), knowledgeController.getPage);

export default router;
