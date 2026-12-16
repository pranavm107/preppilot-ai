import { Router } from 'express';
import { requireAuth } from '@clerk/express';
import { generateResumeAssessmentHandler, getAssessmentHandler, generatePreparationAssessmentHandler, submitAssessmentHandler, getResultHandler, getAssessmentsHandler, getStatsHandler } from '../controllers/assessmentController';
import { getAnalyticsHandler } from '../controllers/assessmentAnalyticsController';
import { getRecommendationsHandler } from '../controllers/preparationRecommendationController';

const router = Router();

router.get('/', requireAuth(), getAssessmentsHandler);
router.get('/stats', requireAuth(), getStatsHandler);
router.get('/analytics', requireAuth(), getAnalyticsHandler);
router.get('/recommendations', requireAuth(), getRecommendationsHandler);
router.post('/resume/generate', requireAuth(), generateResumeAssessmentHandler);
router.post('/placement/generate', requireAuth(), generatePreparationAssessmentHandler);
router.get('/:assessmentId', requireAuth(), getAssessmentHandler);
router.post('/:assessmentId/submit', requireAuth(), submitAssessmentHandler);
router.get('/:assessmentId/result', requireAuth(), getResultHandler);

export default router;
