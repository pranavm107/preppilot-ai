import { Router } from 'express';
import { requireAuth } from '@clerk/express';
import {
  activateFreePlan,
  completeApprovedUpgrade,
  getMyFeatures,
  getMySubscription,
  getMyUpgradeRequests,
  getPublicPlans,
  upgradeSubscription,
} from '../controllers/subscriptionController';

const router = Router();

// Public plan catalog
router.get('/plans', getPublicPlans);

// Authenticated subscription routes
router.get('/me', requireAuth(), getMySubscription);
router.get('/features', requireAuth(), getMyFeatures);
router.post('/activate-free', requireAuth(), activateFreePlan);
router.post('/upgrade', requireAuth(), upgradeSubscription);
router.get('/upgrade-requests', requireAuth(), getMyUpgradeRequests);
router.post('/upgrade-requests/:requestId/complete', requireAuth(), completeApprovedUpgrade);

export default router;

