import { db } from '../config/firebaseAdmin';
import { getDashboardMetadata } from './dashboard/dashboardService';
import { getEnrichedUserSessions } from './interview/interviewAggregationService';
import { 
  SuggestedInterviewRequest, 
  SuggestedInterview, 
  RecommendationContext, 
  RecommendationSource,
  IncompleteProfileState
} from '../types/recommendation';
import { recommendInterview } from './interviewRecommendationEngine';
import { enrichRecommendation, mergeAIRecommendation } from './interviewRecommendationAIService';
import { logger } from '../utils/logger';

export const getSuggestedInterview = async (
  userId: string, 
  options?: SuggestedInterviewRequest
): Promise<SuggestedInterview | IncompleteProfileState> => {
  const startTime = Date.now();
  
  if (!db) {
    throw new Error("Firestore Admin not initialized");
  }

  // 1. Fetch all data in one parallel batch
  const dashboardMeta = await getDashboardMetadata(userId);
  const careerProfileData = dashboardMeta.rawProfile;

  // 2. Validate Resume if provided (or selected in career profile, or latest active)
  let validatedResumeId: string | undefined = undefined;
  let selectedResumeData: any = undefined;
  let resumeSkills: string[] = [];
  let resumeRecommendedRoles: string[] = [];
  let resumeHasAnalysis = false;

  const requestedResumeId = options?.resumeId || careerProfileData?.profile?.selectedResumeId;

  let extractedText = '';
  let resumeAnalysisWarning: string | undefined = undefined;

  if (options?.resumeId) {
    const resumeData = dashboardMeta.rawResumes?.find((r: any) => r.id === options.resumeId);
    if (!resumeData) {
      throw new Error("Unauthorized: Resume does not belong to the user or not found");
    }
    selectedResumeData = resumeData;
    validatedResumeId = options.resumeId;
  } else if (requestedResumeId) {
    // Never silently substitute a different default resume when selectedResumeId is configured
    const resumeData = dashboardMeta.rawResumes?.find((r: any) => r.id === requestedResumeId);
    if (resumeData) {
      selectedResumeData = resumeData;
      validatedResumeId = requestedResumeId;
    }
  } else if (dashboardMeta.activeResume) {
    validatedResumeId = dashboardMeta.activeResume.id;
    selectedResumeData = dashboardMeta.rawResumes?.find((r: any) => r.id === validatedResumeId);
  }

  if (requestedResumeId && !selectedResumeData && !options?.resumeId) {
    resumeAnalysisWarning =
      'Your previously selected resume could not be found. This recommendation uses your career profile only.';
  }

  if (selectedResumeData) {
    extractedText = (selectedResumeData?.analysis?.normalizedText || selectedResumeData?.analysis?.parsedText || '').trim();
    const candidateSkills: string[] = selectedResumeData?.analysis?.skills || selectedResumeData?.skills || [];
    const hasCompletedStructureOrAi = Boolean(
      selectedResumeData?.analysis?.structuredResume || selectedResumeData?.analysis?.aiAnalysis
    );
    resumeHasAnalysis = Boolean(extractedText.length > 0 && hasCompletedStructureOrAi);

    if (resumeHasAnalysis) {
      resumeSkills = candidateSkills;
      resumeRecommendedRoles =
        selectedResumeData?.analysis?.structuredResume?.recommendedRoles ||
        selectedResumeData?.analysis?.recommendedRoles ||
        [];
    } else {
      resumeSkills = [];
      resumeRecommendedRoles = [];
      resumeAnalysisWarning =
        'Your selected resume does not have completed extracted text/analysis yet. This recommendation uses your career profile only.';
    }
  }

  logger.info({
    event: 'recommendation.resume_provenance',
    userId,
    requestId: options?.requestId,
    selectedResumeId: validatedResumeId || null,
    resumeStatus: selectedResumeData?.status?.state || (validatedResumeId ? 'UNKNOWN' : 'NONE'),
    resumeHasAnalysis,
    usedResumeContext: Boolean(validatedResumeId && resumeHasAnalysis),
  });

  const profileSkills: string[] = Array.isArray(careerProfileData?.profile?.technicalSkills)
    ? careerProfileData.profile.technicalSkills
    : [];
  const mergedSkills = Array.from(new Set([...profileSkills, ...resumeSkills])).filter(Boolean);

  const resolvedTargetRole =
    careerProfileData?.profile?.targetRole?.trim() ||
    careerProfileData?.profile?.recommendedRoles?.[0]?.trim() ||
    resumeRecommendedRoles[0]?.trim() ||
    undefined;

  if (!resolvedTargetRole) {
    return {
      status: 'incomplete_profile',
      message: 'We need a target role (from your Career Profile or analyzed resume) to personalize your interview.',
      missingFields: ['targetRole']
    };
  }

  // Extract recent difficulties
  const recentDifficulties = dashboardMeta.recentInterviews.map(i => i.difficulty || 'MEDIUM');

  // Find weak areas from the latest report
  let weakAreas: string[] = [];
  if (dashboardMeta.rawReports && dashboardMeta.rawReports.length > 0) {
    const sortedReports = [...dashboardMeta.rawReports].sort((a: any, b: any) => {
      const aTime = a.createdAt?.toMillis ? a.createdAt.toMillis() : 0;
      const bTime = b.createdAt?.toMillis ? b.createdAt.toMillis() : 0;
      return bTime - aTime;
    });
    
    const latestReport = sortedReports[0];
    if (latestReport?.scores?.areasForImprovement?.length > 0) {
      weakAreas = latestReport.scores.areasForImprovement.map((area: any) => area.topic || 'technical skills');
    }
  }

  // 3. Build RecommendationContext
  const context: RecommendationContext = {
    userId,
    profile: {
      targetRole: resolvedTargetRole,
      targetCompany: careerProfileData?.profile?.targetCompany,
      experienceLevel: careerProfileData?.profile?.experienceLevel,
      technicalSkills: profileSkills,
      careerGoals: careerProfileData?.profile?.careerGoals,
      preferredInterviewType: careerProfileData?.profile?.preferredInterviewType,
    },
    resume: {
      id: validatedResumeId,
      skills: mergedSkills,
      hasAnalysis: resumeHasAnalysis,
      ...(resumeHasAnalysis && extractedText.trim()
        ? { extractedTextSnippet: extractedText.trim().slice(0, 1500) }
        : {}),
      ...(resumeHasAnalysis && resumeRecommendedRoles.length > 0
        ? { recommendedRoles: resumeRecommendedRoles }
        : {}),
    },
    performance: {
      completedInterviews: dashboardMeta.stats.completedInterviews,
      averageScore: dashboardMeta.stats.averageScore,
      scoreTrend: dashboardMeta.stats.scoreTrend,
      weakAreas,
      recentDifficulties,
    },
    activity: {
      currentStreak: dashboardMeta.stats.currentStreak,
      lastInterviewDate: dashboardMeta.recentInterviews.length > 0 
        ? dashboardMeta.recentInterviews[0].createdAt 
        : undefined,
    },
    requestId: options?.requestId
  };

  const dataAggregationDurationMs = Date.now() - startTime;
  const aiStartTime = Date.now();

  // 4. Delegate to Recommendation Engine (C4 - Baseline)
  const baselineDecision = recommendInterview(context);

  // 5. Delegate to AI Service (C5 - Enrichment) with safe deterministic fallback
  let aiEnhancement = null;
  try {
    aiEnhancement = await enrichRecommendation(context, baselineDecision);
  } catch (aiErr: any) {
    logger.warn({
      event: 'recommendation.ai_fallback',
      userId,
      requestId: options?.requestId,
      reason: aiErr?.message || 'AI enrichment unavailable',
    });
  }

  // 6. Safe Merge C4 + C5
  const finalDecision = mergeAIRecommendation(baselineDecision, aiEnhancement);
  const aiGenerationDurationMs = Date.now() - aiStartTime;

  // 7. Apply fallbacks and map to SuggestedInterview contract
  const targetRole = resolvedTargetRole;
  const targetCompany = context.profile.targetCompany || "Tech Industry";
  
  let experienceLevel = context.profile.experienceLevel as any || "Mid";
  const validExpLevels = ["Student", "Junior", "Mid", "Senior", "Lead"];
  if (!validExpLevels.includes(experienceLevel)) {
    if (experienceLevel.toLowerCase().includes("fresh") || experienceLevel.toLowerCase().includes("student")) {
      experienceLevel = "Student";
    } else {
      experienceLevel = "Mid";
    }
  }

  // Calculate actual personalization status from available signals
  const personalizationFactors: string[] = ['Target role'];
  if (mergedSkills.length > 0) personalizationFactors.push('Technical skills');
  if (context.resume.id && context.resume.hasAnalysis) personalizationFactors.push('Resume context');
  if (context.profile.careerGoals) personalizationFactors.push('Career goals');
  if (context.performance.completedInterviews > 0) personalizationFactors.push('Past interview performance');

  const personalizationLevel: 'High' | 'Medium' | 'Basic' =
    personalizationFactors.length >= 4
      ? 'High'
      : personalizationFactors.length >= 2
        ? 'Medium'
        : 'Basic';

  const suggestedInterview: SuggestedInterview = {
    targetRole,
    targetCompany,
    interviewType: finalDecision.interviewType,
    difficulty: finalDecision.difficulty,
    experienceLevel,
    questionCount: finalDecision.questionCount,
    durationMinutes: finalDecision.durationMinutes,
    resumeId: context.resume.id,
    focusAreas: finalDecision.focusAreas,
    recommendationReason: finalDecision.recommendationReason,
    recommendationSource: finalDecision.recommendationSource,
    generatedAt: new Date().toISOString(),
    personalizationLevel,
    personalizationFactors,
    ...(resumeAnalysisWarning ? { resumeAnalysisWarning } : {}),
  };

  const totalDurationMs = Date.now() - startTime;
  
  logger.info({
    event: 'recommendation.generated',
    userId,
    requestId: options?.requestId,
    recommendationType: finalDecision.recommendationSource,
    durationMs: totalDurationMs,
    dataAggregationDurationMs,
    aiGenerationDurationMs,
    success: true
  });

  return suggestedInterview;
};
