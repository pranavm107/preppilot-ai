import { Router } from 'express';
import { requireAuth } from '@clerk/express';
import {
  acknowledgeOnboardingCompletion,
  completeUserOnboarding,
  getOnboardingProgress,
} from '../controllers/profileController';

const router = Router();

router.get('/progress', requireAuth(), getOnboardingProgress);
router.post('/complete', requireAuth(), completeUserOnboarding);
router.post('/acknowledge-completion', requireAuth(), acknowledgeOnboardingCompletion);

export default router;

