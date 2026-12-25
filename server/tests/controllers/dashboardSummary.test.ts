import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';

const mockGetDashboardMetadata = vi.fn();
const mockGetProgress = vi.fn();

vi.mock('@clerk/express', () => ({
  requireAuth: () => (req: any, res: any, next: any) => {
    const authHeader = req.headers.authorization;
    if (authHeader === 'Bearer user-a') {
      req.auth = () => ({ userId: 'user-a' });
      return next();
    }
    return res.status(401).json({ error: 'Unauthorized' });
  },
  getAuth: (req: any) => (typeof req.auth === 'function' ? req.auth() : req.auth),
}));

vi.mock('../../src/services/dashboard/dashboardService', () => ({
  getDashboardMetadata: (...args: any[]) => mockGetDashboardMetadata(...args),
}));

vi.mock('../../src/services/onboarding/onboardingProgressService', () => ({
  OnboardingProgressService: {
    getProgress: (...args: any[]) => mockGetProgress(...args),
  },
}));

import dashboardRoutes from '../../src/routes/dashboardRoutes';

const app = express();
app.use(express.json());
app.use('/api/dashboard', dashboardRoutes);

describe('GET /api/dashboard/summary', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects unauthenticated requests with 401', async () => {
    const res = await request(app).get('/api/dashboard/summary');
    expect(res.status).toBe(401);
    expect(mockGetDashboardMetadata).not.toHaveBeenCalled();
  });

  it('derives userId from Clerk auth and returns unified summary with resume & interview counts', async () => {
    mockGetDashboardMetadata.mockResolvedValue({
      dashboardState: 'RETURNING_USER',
      resumeUploaded: true,
      resumeAnalysed: true,
      careerGenerated: true,
      completedInterviews: 2,
      draftInterviews: 1,
      activeInterview: true,
      activeResume: {
        id: 'res-1',
        filename: 'Resume.pdf',
        uploadedAt: '2026-01-01T00:00:00.000Z',
        size: 2048,
        hasAnalysis: true,
      },
      recentInterviews: [
        { id: 's1', role: 'SWE', state: 'COMPLETED', score: 85 },
        { id: 's2', role: 'Backend', state: 'COMPLETED', score: 75 },
      ],
      stats: {
        totalResumes: 1,
        completedInterviews: 2,
        averageScore: 80,
        scoreTrend: 10,
        currentStreak: 2,
        averageDuration: 20,
      },
      achievements: [],
      performanceData: [
        { name: 'Jan 1', date: 'Jan 1, 2026', score: 75, interviewId: 's2', role: 'Backend', company: 'X' },
        { name: 'Jan 2', date: 'Jan 2, 2026', score: 85, interviewId: 's1', role: 'SWE', company: 'Y' },
      ],
      recommendations: ['Keep practicing system design.'],
      onboardingProgress: {
        totalSteps: 5,
        completedCount: 5,
        isCompleted: true,
        completedSteps: ['UPLOAD_RESUME', 'ANALYZE_RESUME', 'GENERATE_INTERVIEW', 'COMPLETE_INTERVIEW', 'VIEW_FEEDBACK'],
        nextStep: null,
        steps: [],
      },
    });

    mockGetProgress.mockResolvedValue({
      isFirstLogin: false,
      isOnboardingComplete: true,
      completionBannerSeen: true,
      completedCount: 5,
      totalCount: 5,
      percentage: 100,
      nextStep: null,
      steps: {
        resumeUploaded: true,
        resumeAnalyzed: true,
        interviewGenerated: true,
        interviewCompleted: true,
        feedbackViewed: true,
      },
    });

    const res = await request(app)
      .get('/api/dashboard/summary?userId=spoofed-user')
      .set('Authorization', 'Bearer user-a');

    expect(res.status).toBe(200);
    expect(mockGetDashboardMetadata).toHaveBeenCalledWith('user-a');
    expect(mockGetProgress).toHaveBeenCalledWith('user-a');
    expect(res.body.summary.overview).toEqual({
      overallScore: 80,
      resumeCount: 1,
      interviewsGenerated: 3,
      interviewsCompleted: 2,
      currentStreak: 2,
    });
    expect(res.body.summary.resumes.analysisStatus).toBe('COMPLETED');
    expect(res.body.summary.performance.scoreHistory).toHaveLength(2);
  });
});

