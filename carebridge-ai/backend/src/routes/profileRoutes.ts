import { Router } from 'express';
import * as profileController from '../controllers/profileController.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { updateProfileSchema } from '../validators/profile.js';

const router = Router();

router.get('/me', requireAuth, profileController.getMe);
router.patch('/me', requireAuth, validate(updateProfileSchema), profileController.updateMe);

export default router;
