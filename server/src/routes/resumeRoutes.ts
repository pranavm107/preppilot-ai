import express, { Router } from 'express';
import { requireAuth } from '@clerk/express';
import {
  uploadResumeHandler,
  getResumeSignedUrlHandler,
  deleteResumeHandler,
  processResumeHandler,
  reanalyzeResumeHandler,
} from '../controllers/resumeController';

const router = Router();

router.post(
  '/upload',
  requireAuth(),
  express.raw({ type: ['application/pdf', 'application/octet-stream'], limit: '6mb' }),
  uploadResumeHandler
);
router.get('/:id/signed-url', requireAuth(), getResumeSignedUrlHandler);
router.delete('/:id', requireAuth(), deleteResumeHandler);
router.post('/process', requireAuth(), processResumeHandler);
router.post('/:id/reanalyze', requireAuth(), reanalyzeResumeHandler);

export default router;
