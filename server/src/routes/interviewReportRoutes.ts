import { Router } from 'express';
import { requireAuth } from '@clerk/express';
import { getSessionReport, retrySessionReport, getUserReports, deleteUserReport } from '../controllers/interviewReportController';

const router = Router();

router.get('/session/:sessionId', requireAuth(), getSessionReport);
router.post('/session/:sessionId/retry', requireAuth(), retrySessionReport);
router.get('/user/:userId', requireAuth(), getUserReports);
router.delete('/:reportId', requireAuth(), deleteUserReport);

export default router;
