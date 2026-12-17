import { Router } from 'express';
import { requireAuth } from '@clerk/express';
import { getUnifiedAnalytics } from '../controllers/analyticsController';
import { getReadinessIntelligence } from '../controllers/readinessController';

const router = Router();

// Route to get unified analytics for a user
router.get('/', requireAuth(), getUnifiedAnalytics);

// Route to get longitudinal readiness intelligence (I7)
router.get('/readiness', requireAuth(), getReadinessIntelligence);

export default router;
