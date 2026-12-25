import { Request, Response } from 'express';
import { getAuth } from '@clerk/express';
import { getDashboardMetadata } from '../services/dashboard/dashboardService';
import { OnboardingProgressService } from '../services/onboarding/onboardingProgressService';

function extractAuthUserId(req: Request): string | null {
  let authUserId: string | null = null;
  try {
    authUserId = getAuth(req)?.userId ?? null;
  } catch {
    authUserId = null;
  }
  if (!authUserId) {
    const authReq = req as any;
    authUserId = (typeof authReq.auth === 'function' ? authReq.auth()?.userId : authReq.auth?.userId) ?? null;
  }
  return authUserId;
}

export const getDashboardSummary = async (req: Request, res: Response) => {
  const authUserId = extractAuthUserId(req);
  if (!authUserId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  try {
    const [metadata, onboarding] = await Promise.all([
      getDashboardMetadata(authUserId),
      OnboardingProgressService.getProgress(authUserId),
    ]);

    const { dashboardState, ...restMetadata } = metadata;

    return res.json({
      dashboardState,
      metadata: restMetadata,
      onboarding,
      summary: {
        overview: {
          overallScore: restMetadata.stats.averageScore,
          resumeCount: restMetadata.stats.totalResumes,
          interviewsGenerated: restMetadata.recentInterviews.length + (restMetadata.draftInterviews || 0),
          interviewsCompleted: restMetadata.stats.completedInterviews,
          currentStreak: restMetadata.stats.currentStreak,
        },
        resumes: {
          total: restMetadata.stats.totalResumes,
          active: restMetadata.activeResume ? 1 : 0,
          latestUploadedAt: restMetadata.activeResume?.uploadedAt || null,
          analysisStatus: restMetadata.activeResume?.hasAnalysis ? 'COMPLETED' : restMetadata.resumeUploaded ? 'PENDING' : 'NONE',
        },
        interviews: {
          generated: restMetadata.recentInterviews.length,
          completed: restMetadata.stats.completedInterviews,
          recentSessions: restMetadata.recentInterviews,
        },
        performance: {
          averageScore: restMetadata.stats.averageScore,
          trend: restMetadata.stats.scoreTrend,
          scoreHistory: restMetadata.performanceData,
        },
        recommendations: restMetadata.recommendations,
        nextSteps: onboarding.nextStep ? [onboarding.nextStep] : [],
        recentActivity: restMetadata.recentInterviews,
      },
    });
  } catch (error: any) {
    console.error('Error fetching dashboard summary:', error?.message || error);
    return res.status(500).json({ error: 'Failed to load dashboard summary' });
  }
};

export const getDashboardState = async (req: Request, res: Response) => {
  const authUserId = extractAuthUserId(req);

  const { userId } = req.params;
  if (!authUserId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }
  if (!userId) {
    return res.status(400).json({ error: 'Missing userId parameter' });
  }
  if (authUserId !== userId) {
    return res.status(403).json({ error: 'Forbidden' });
  }

  try {

    const metadata = await getDashboardMetadata(userId as string);
    
    // We return the state explicitly at the top level and the rest as metadata,
    // as requested: { "dashboardState": "RETURNING_USER", "metadata": { ... } }
    const { dashboardState, ...restMetadata } = metadata;
    res.json({
      dashboardState,
      metadata: restMetadata
    });
  } catch (error: any) {
    console.error('Error fetching dashboard state:', error.message || error);
    // Error Handling requirement: "Never crash the dashboard. Always return a valid DashboardState."
    // If something crashes, gracefully fallback to NEW_USER and explicitly return 200 OK
    res.status(200).json({
      dashboardState: "NEW_USER",
      metadata: {
        resumeUploaded: false,
        resumeAnalysed: false,
        careerGenerated: false,
        completedInterviews: 0,
        draftInterviews: 0,
        activeInterview: false,
        activeResume: undefined,
        recentInterviews: [],
        stats: {
          totalResumes: 0,
          completedInterviews: 0,
          averageScore: 0,
          scoreTrend: 0,
          currentStreak: 0,
          averageDuration: 0
        },
        achievements: [],
        performanceData: [],
        recommendations: [],
        onboardingProgress: {
          totalSteps: 5,
          completedCount: 0,
          isCompleted: false,
          completedSteps: [],
          nextStep: 'UPLOAD_RESUME',
          steps: [
            { id: 'UPLOAD_RESUME', completed: false, enabled: true },
            { id: 'ANALYZE_RESUME', completed: false, enabled: false },
            { id: 'GENERATE_INTERVIEW', completed: false, enabled: false },
            { id: 'COMPLETE_INTERVIEW', completed: false, enabled: false },
            { id: 'VIEW_FEEDBACK', completed: false, enabled: false }
          ]
        }
      }
    });
  }
};
