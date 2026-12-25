import { Router } from 'express';
import { requireAuth } from '@clerk/express';
import { getDashboardState, getDashboardSummary } from '../controllers/dashboardController';

const router = Router();

// Unified authenticated dashboard summary for the current user
router.get('/summary', requireAuth(), getDashboardSummary);

// Route to get dashboard state for a user
router.get('/:userId', requireAuth(), getDashboardState);

export default router;
