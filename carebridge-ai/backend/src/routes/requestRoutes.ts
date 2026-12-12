import { Router } from 'express';
import * as requestController from '../controllers/requestController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole } from '../middleware/authorize.js';
import { validate } from '../middleware/validate.js';
import {
  addMessageSchema,
  assignRequestSchema,
  createRequestSchema,
  requestIdParamsSchema,
  updateRequestStatusSchema,
} from '../validators/request.js';

const router = Router();

router.post(
  '/',
  requireAuth,
  requireRole('patient'),
  validate(createRequestSchema),
  requestController.createRequest
);

router.get('/my', requireAuth, requireRole('patient'), requestController.listMyRequests);

router.get(
  '/:id',
  requireAuth,
  requireRole('doctor', 'patient'),
  validate(requestIdParamsSchema, 'params'),
  requestController.getRequestById
);

router.post(
  '/:id/messages',
  requireAuth,
  requireRole('doctor', 'patient'),
  validate(requestIdParamsSchema, 'params'),
  validate(addMessageSchema),
  requestController.addMessage
);

router.patch(
  '/:id/status',
  requireAuth,
  requireRole('doctor'),
  validate(requestIdParamsSchema, 'params'),
  validate(updateRequestStatusSchema),
  requestController.updateStatus
);

router.patch(
  '/:id/assign',
  requireAuth,
  requireRole('doctor'),
  validate(requestIdParamsSchema, 'params'),
  validate(assignRequestSchema),
  requestController.assign
);

export default router;
