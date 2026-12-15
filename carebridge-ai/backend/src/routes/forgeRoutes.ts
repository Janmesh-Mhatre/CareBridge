import { Router } from 'express';
import * as forgeController from '../controllers/forgeController.js';
import { requireForgeAuth } from '../middleware/forgeAuth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

router.use(requireForgeAuth);

router.get(
  '/issue-context/:externalKey',
  validate(forgeController.forgeKeyParamsSchema, 'params'),
  forgeController.getIssueContext
);

router.post(
  '/jsm-status-sync',
  validate(forgeController.forgeJsmSyncBodySchema),
  forgeController.syncJsmStatus
);

export default router;
