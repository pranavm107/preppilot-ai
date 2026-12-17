import { Router } from 'express';
import { requireAuth } from '@clerk/express';
import {
  getDashboard,
  getMetrics,
  getScore,
  getWeekly,
  getMonthly,
  getRoadmap,
  getDailyGoals,
  generateCoaching,
  getCareerProfilePreferences,
  updateCareerProfilePreferences,
} from '../controllers/careerController';

const router = Router();

// All routes rely on req.auth?.userId checked in controllers

router.get('/profile', requireAuth(), getCareerProfilePreferences);
router.put('/profile', requireAuth(), updateCareerProfilePreferences);
router.get('/dashboard', requireAuth(), getDashboard);
router.get('/metrics', requireAuth(), getMetrics);
router.get('/score', requireAuth(), getScore);
router.get('/weekly', requireAuth(), getWeekly);
router.get('/monthly', requireAuth(), getMonthly);
router.get('/roadmap', requireAuth(), getRoadmap);
router.get('/daily-goals', requireAuth(), getDailyGoals);
router.post('/generate', requireAuth(), generateCoaching);

export default router;
