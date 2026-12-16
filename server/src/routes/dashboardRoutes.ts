import { Router } from 'express';
import { requireAuth } from '@clerk/express';
import { getDashboardState } from '../controllers/dashboardController';

const router = Router();

// Route to get dashboard state for a user
router.get('/:userId', requireAuth(), getDashboardState);

export default router;
