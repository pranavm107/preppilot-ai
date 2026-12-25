import { db } from '../../config/firebaseAdmin';

export interface OnboardingChecklistStepsMap {
  resumeUploaded: boolean;
  resumeAnalyzed: boolean;
  interviewGenerated: boolean;
  interviewCompleted: boolean;
  feedbackViewed: boolean;
}

export interface OnboardingProgressStepItem {
  id:
    | 'UPLOAD_RESUME'
    | 'ANALYZE_RESUME'
    | 'GENERATE_INTERVIEW'
    | 'COMPLETE_INTERVIEW'
    | 'VIEW_FEEDBACK';
  completed: boolean;
  enabled: boolean;
}

export interface OnboardingProgressResponse {
  isFirstLogin: boolean;
  isOnboardingComplete: boolean;
  completionBannerSeen: boolean;
  steps: OnboardingChecklistStepsMap;
  completedCount: number;
  totalCount: number;
  percentage: number;
  nextStep: string | null;
  lastUpdatedAt: string;
  latestDraftInterviewId?: string;
  latestCompletedReportId?: string;
  onboardingProgress: {
    totalSteps: number;
    completedCount: number;
    isCompleted: boolean;
    completedSteps: string[];
    nextStep: string | null;
    steps: OnboardingProgressStepItem[];
  };
}

export function buildOnboardingProgress(params: {
  resumeUploaded: boolean;
  resumeAnalyzed: boolean;
  interviewGenerated: boolean;
  interviewCompleted: boolean;
  feedbackViewed: boolean;
  isFirstLogin?: boolean;
  completionBannerSeen?: boolean;
  lastUpdatedAt?: string;
  latestDraftInterviewId?: string;
  latestCompletedReportId?: string;
}): OnboardingProgressResponse {
  const {
    resumeUploaded,
    resumeAnalyzed,
    interviewGenerated,
    interviewCompleted,
    feedbackViewed,
    isFirstLogin = false,
    completionBannerSeen = false,
    lastUpdatedAt = new Date().toISOString(),
    latestDraftInterviewId,
    latestCompletedReportId,
  } = params;

  const rawSteps: Array<{ id: OnboardingProgressStepItem['id']; completed: boolean }> = [
    { id: 'UPLOAD_RESUME', completed: resumeUploaded },
    { id: 'ANALYZE_RESUME', completed: resumeAnalyzed },
    { id: 'GENERATE_INTERVIEW', completed: interviewGenerated },
    { id: 'COMPLETE_INTERVIEW', completed: interviewCompleted },
    { id: 'VIEW_FEEDBACK', completed: feedbackViewed },
  ];

  const stepsList: OnboardingProgressStepItem[] = [];
  let nextStep: string | null = null;
  let allPreviousCompleted = true;
  let completedCount = 0;
  const completedSteps: string[] = [];

  for (const step of rawSteps) {
    if (step.completed) {
      completedCount++;
      completedSteps.push(step.id);
    }
    const enabled = step.completed || allPreviousCompleted;
    stepsList.push({
      id: step.id,
      completed: step.completed,
      enabled,
    });
    if (!step.completed && allPreviousCompleted) {
      nextStep = step.id;
      allPreviousCompleted = false;
    }
  }

  const totalCount = rawSteps.length;
  const percentage = Math.round((completedCount / totalCount) * 100);
  const isOnboardingComplete = completedCount === totalCount;

  return {
    isFirstLogin,
    isOnboardingComplete,
    completionBannerSeen,
    steps: {
      resumeUploaded,
      resumeAnalyzed,
      interviewGenerated,
      interviewCompleted,
      feedbackViewed,
    },
    completedCount,
    totalCount,
    percentage,
    nextStep,
    lastUpdatedAt,
    ...(latestDraftInterviewId ? { latestDraftInterviewId } : {}),
    ...(latestCompletedReportId ? { latestCompletedReportId } : {}),
    onboardingProgress: {
      totalSteps: totalCount,
      completedCount,
      isCompleted: isOnboardingComplete,
      completedSteps,
      nextStep,
      steps: stepsList,
    },
  };
}

export class OnboardingProgressService {
  static async getProgress(userId: string): Promise<OnboardingProgressResponse> {
    if (!db) {
      throw new Error('Firestore Admin not initialized');
    }

    const [userSnap, resumesSnap, interviewsSnap, sessionsSnap, reportsSnap] = await Promise.all([
      db.collection('users').doc(userId).get(),
      db.collection('resumes').where('userId', '==', userId).get(),
      db.collection('interviews').where('userId', '==', userId).get(),
      db.collection('interviewSessions').where('userId', '==', userId).get(),
      db.collection('interviewReports').where('userId', '==', userId).get(),
    ]);

    const userData = userSnap.exists ? userSnap.data() || {} : null;
    const isFirstLogin = userData
      ? typeof userData.loginCount === 'number'
        ? userData.loginCount <= 1
        : false
      : true;
    const completionBannerSeen = Boolean(userData?.completionBannerSeen ?? false);

    const resumeUploaded = Boolean(resumesSnap && !resumesSnap.empty);
    let resumeAnalyzed = false;
    if (resumesSnap && !resumesSnap.empty) {
      for (const doc of resumesSnap.docs) {
        const data = doc.data() || {};
        if (
          data.analysis?.structuredResume ||
          (Array.isArray(data.analysis?.skills) && data.analysis.skills.length > 0)
        ) {
          resumeAnalyzed = true;
          break;
        }
      }
    }

    const interviewGenerated = Boolean(
      (interviewsSnap && !interviewsSnap.empty) ||
        (sessionsSnap && !sessionsSnap.empty)
    );

    let interviewCompleted = false;
    let latestDraftInterviewId: string | undefined;
    if (sessionsSnap && !sessionsSnap.empty) {
      const sortedSessions = [...sessionsSnap.docs].sort((a, b) => {
        const aTime = a.data().createdAt?.toMillis ? a.data().createdAt.toMillis() : 0;
        const bTime = b.data().createdAt?.toMillis ? b.data().createdAt.toMillis() : 0;
        return bTime - aTime;
      });
      for (const doc of sortedSessions) {
        const d = doc.data() || {};
        const state = d.state || d.status;
        if (state === 'COMPLETED' || state === 'completed') {
          interviewCompleted = true;
        } else if (!latestDraftInterviewId) {
          latestDraftInterviewId = doc.id;
        }
      }
    }

    let feedbackViewed = false;
    let latestCompletedReportId: string | undefined;
    if (reportsSnap && !reportsSnap.empty) {
      const sortedReports = [...reportsSnap.docs].sort((a, b) => {
        const aTime = a.data().createdAt?.toMillis ? a.data().createdAt.toMillis() : 0;
        const bTime = b.data().createdAt?.toMillis ? b.data().createdAt.toMillis() : 0;
        return bTime - aTime;
      });
      latestCompletedReportId = sortedReports[0].data()?.sessionId || sortedReports[0].id;
      feedbackViewed = sortedReports.some((doc) => {
        const data = doc.data() || {};
        // Legacy reports (viewedAt === undefined) are treated as viewed;
        // explicitly unviewed reports (viewedAt === null) wait for report access.
        return data.viewedAt !== null;
      });
    }

    return buildOnboardingProgress({
      resumeUploaded,
      resumeAnalyzed,
      interviewGenerated,
      interviewCompleted,
      feedbackViewed,
      isFirstLogin,
      completionBannerSeen,
      lastUpdatedAt: new Date().toISOString(),
      latestDraftInterviewId,
      latestCompletedReportId,
    });
  }
}

