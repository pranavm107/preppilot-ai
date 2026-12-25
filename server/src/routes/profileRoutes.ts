import { Router } from 'express';
import { requireAuth } from '@clerk/express';
import { getMyProfile, updateMyProfile } from '../controllers/profileController';

const router = Router();

router.get('/me', requireAuth(), getMyProfile);
router.put('/me', requireAuth(), updateMyProfile);

export default router;

