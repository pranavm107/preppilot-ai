import express, { Router } from 'express';
import { requireAuth } from '@clerk/express';
import { 
  generateNewInterview, 
  getInterview, 
  regenerateInterview, 
  deleteInterviewEndpoint,
  generateInterviewQuestions,
  getSuggestedInterviewController,
  getMcqInterview,
  submitMcqInterview,
  analyzeSmartSetupController,
  uploadRecordingHandler,
  getRecordingPlaybackUrlHandler
} from '../controllers/interviewController';
import { callGroq } from '../services/groqService';
import { asyncHandler } from '../utils/asyncHandler';
import { interviewGenerationLimiter } from '../middleware/rateLimiter';

const router = Router();

router.post('/smart-setup', requireAuth(), interviewGenerationLimiter, analyzeSmartSetupController);

router.post('/generate', requireAuth(), interviewGenerationLimiter, generateNewInterview);
router.post('/suggest', requireAuth(), getSuggestedInterviewController);
router.post('/generate-questions', requireAuth(), interviewGenerationLimiter, generateInterviewQuestions);
router.get('/test-groq', requireAuth(), asyncHandler(async (req, res) => {
  if (process.env.NODE_ENV === 'production') {
    return res.status(403).json({ error: 'Test endpoint disabled in production' });
  }
  const response = await callGroq("Say Hello");
  res.send(response);
}));
router.get('/:id/mcq', requireAuth(), getMcqInterview);
router.post('/:id/mcq/submit', requireAuth(), submitMcqInterview);
router.get('/:id', requireAuth(), getInterview);
router.post('/:id/regenerate', requireAuth(), regenerateInterview);
router.delete('/:id', requireAuth(), deleteInterviewEndpoint);
router.post(
  '/:id/recording-upload',
  requireAuth(),
  express.raw({ type: ['video/webm', 'video/mp4', 'application/octet-stream'], limit: '30mb' }),
  uploadRecordingHandler
);
router.get('/:id/recording-url', requireAuth(), getRecordingPlaybackUrlHandler);

export default router;

