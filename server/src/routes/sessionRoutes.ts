import { Router } from 'express';
import { 
  createNewSession, 
  startSessionEndpoint, 
  submitSessionAnswer, 
  submitAdaptiveAnswer,
  handleConversationalTurn,
  advanceSession, 
  skipSessionQuestion, 
  getSession,
  getSessionState,
  getUserSessions,
  deleteSessionEndpoint
} from '../controllers/interviewSessionController';

import { requireAuth } from '@clerk/express';
import { sessionCreateLimiter, voiceTurnLimiter } from '../middleware/rateLimiter';

const router = Router();

router.post('/', requireAuth(), sessionCreateLimiter, createNewSession);
router.get('/user/:userId', requireAuth(), getUserSessions);
router.get('/:id', requireAuth(), getSession);
router.get('/:id/state', requireAuth(), getSessionState);
router.delete('/:id', requireAuth(), deleteSessionEndpoint);
router.post('/:id/start', requireAuth(), startSessionEndpoint);
router.post('/:id/answer', requireAuth(), submitSessionAnswer);
router.post('/:sessionId/adaptive-answer', requireAuth(), submitAdaptiveAnswer);
router.post('/:sessionId/voice-turn', requireAuth(), voiceTurnLimiter, handleConversationalTurn);
router.post('/:id/next', requireAuth(), advanceSession);
router.post('/:id/skip', requireAuth(), skipSessionQuestion);

export default router;
