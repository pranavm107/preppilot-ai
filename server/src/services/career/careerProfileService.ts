import { z } from 'zod';
import { db } from '../../config/firebaseAdmin';
import type { UserCareerProfilePreferences } from '../../types/career.types';

export const CareerProfilePreferencesSchema = z.object({
  targetRole: z.string().trim().min(1, 'Target job role is required').max(120),
  targetCompany: z.string().trim().max(120).optional().default(''),
  experienceLevel: z.enum(['Student', 'Junior', 'Mid', 'Senior', 'Lead']).optional().default('Mid'),
  technicalSkills: z.array(z.string().trim().min(1)).max(30).optional().default([]),
  careerGoals: z.string().trim().max(500).optional().default(''),
  preferredInterviewType: z.enum(['Technical', 'HR', 'Behavioral', 'Mixed', 'MCQ']).optional().default('Technical'),
  selectedResumeId: z.string().trim().min(1).nullable().optional(),
});

export type CareerProfileInput = z.infer<typeof CareerProfilePreferencesSchema>;

export type ResumeAnalysisStatus = 'ANALYZED' | 'PROCESSING' | 'FAILED' | 'NOT_ANALYZED';

export interface ResumeSummaryItem {
  id: string;
  fileName: string;
  title?: string;
  skills: string[];
  recommendedRoles: string[];
  hasAnalysis: boolean;
  analysisStatus: ResumeAnalysisStatus;
  analysisError?: string;
  latestAttemptFailed?: boolean;
  latestAttemptError?: string;
  isDefault: boolean;
  uploadedAt?: string;
}

export interface ResolvedCareerProfileResult {
  profile: UserCareerProfilePreferences;
  resumes: ResumeSummaryItem[];
  missingFields: string[];
  isComplete: boolean;
}

const mapSettingsInterviewType = (
  val?: string
): UserCareerProfilePreferences['preferredInterviewType'] | undefined => {
  if (val === 'Technical' || val === 'HR' || val === 'Behavioral' || val === 'Mixed' || val === 'MCQ') {
    return val;
  }
  return undefined;
};

/**
 * Retrieves the authenticated user's career profile merged with existing resume
 * and settings data so users are not asked to re-enter information that already exists.
 */
export const getResolvedCareerProfile = async (
  userId: string
): Promise<ResolvedCareerProfileResult> => {
  if (!db) {
    throw new Error('Firestore Admin not initialized');
  }

  const [careerDoc, resumesSnap, settingsDoc, userDoc] = await Promise.all([
    db.collection('careerProfiles').doc(userId).get(),
    db.collection('resumes').where('userId', '==', userId).get(),
    db.collection('userSettings').doc(userId).get(),
    db.collection('users').doc(userId).get(),
  ]);

  const careerData = careerDoc.exists ? careerDoc.data() : null;
  const savedProfile: UserCareerProfilePreferences = careerData?.profile || {};
  const settingsData = settingsDoc.exists ? settingsDoc.data() : null;
  const userData = userDoc.exists ? userDoc.data() : null;
  const userDefaultResumeId: string | undefined = userData?.defaultResumeId || undefined;

  const resumes: ResumeSummaryItem[] = [];
  if (resumesSnap && !resumesSnap.empty) {
    const sorted = [...resumesSnap.docs].sort((a, b) => {
      const aTime = a.data().createdAt?.toMillis ? a.data().createdAt.toMillis() : 0;
      const bTime = b.data().createdAt?.toMillis ? b.data().createdAt.toMillis() : 0;
      return bTime - aTime;
    });

    for (const doc of sorted) {
      const d = doc.data();
      const skills: string[] = Array.isArray(d.analysis?.skills)
        ? d.analysis.skills
        : Array.isArray(d.skills)
          ? d.skills
          : [];
      const recommendedRoles: string[] = Array.isArray(d.analysis?.structuredResume?.recommendedRoles)
        ? d.analysis.structuredResume.recommendedRoles
        : Array.isArray(d.analysis?.recommendedRoles)
          ? d.analysis.recommendedRoles
          : [];

      const resolvedFileName =
        d.metadata?.fileName ||
        d.originalFileName ||
        d.fileName ||
        d.filename ||
        d.metadata?.title ||
        d.title ||
        `Resume-${doc.id.slice(0, 6)}.pdf`;

      const uploadedAt = d.createdAt?.toDate
        ? d.createdAt.toDate().toISOString()
        : d.metadata?.uploadedAt?.toDate
          ? d.metadata.uploadedAt.toDate().toISOString()
          : typeof d.createdAt === 'string'
            ? d.createdAt
            : undefined;

      const extractedText = (d.analysis?.normalizedText || d.analysis?.parsedText || '').trim();
      const hasCompletedStructureOrAi = Boolean(d.analysis?.structuredResume || d.analysis?.aiAnalysis);
      const hasAnalysis = Boolean(extractedText.length > 0 && hasCompletedStructureOrAi);
      const rawState: string = d.status?.state || '';
      const rawErrorMsg: string | undefined = d.status?.error?.message;
      const isProcessingState = ['PROCESSING', 'PARSING', 'NORMALIZING', 'STRUCTURING', 'AI_ANALYZING'].includes(rawState);
      const isFailedState = rawState === 'FAILED' || rawState === 'AI_ANALYSIS_FAILED';

      let analysisStatus: ResumeAnalysisStatus = 'NOT_ANALYZED';
      if (isProcessingState) {
        analysisStatus = 'PROCESSING';
      } else if (hasAnalysis) {
        analysisStatus = 'ANALYZED';
      } else if (isFailedState) {
        analysisStatus = 'FAILED';
      }

      resumes.push({
        id: doc.id,
        fileName: resolvedFileName,
        title: d.metadata?.title || d.title,
        skills: hasAnalysis ? skills : [],
        recommendedRoles: hasAnalysis ? recommendedRoles : [],
        hasAnalysis,
        analysisStatus,
        analysisError: !hasAnalysis && isFailedState ? rawErrorMsg : undefined,
        latestAttemptFailed: hasAnalysis && isFailedState,
        latestAttemptError: hasAnalysis && isFailedState ? rawErrorMsg : undefined,
        isDefault: Boolean(d.isDefault) || userDefaultResumeId === doc.id,
        uploadedAt,
      });
    }
  }

  // Exact selection priority:
  // 1. Previously selected resume, if it still exists and belongs to the user
  // 2. Default analyzed resume
  // 3. Most recently uploaded analyzed resume
  // 4. Default resume that is not analyzed
  // 5. No selection (null)
  const previouslySelected = savedProfile.selectedResumeId
    ? resumes.find(r => r.id === savedProfile.selectedResumeId)
    : undefined;
  const defaultAnalyzed = resumes.find(r => r.isDefault && r.analysisStatus === 'ANALYZED');
  const latestAnalyzed = resumes.find(r => r.analysisStatus === 'ANALYZED');
  const defaultUnanalyzed = resumes.find(r => r.isDefault);

  const selectedResume =
    previouslySelected ||
    defaultAnalyzed ||
    latestAnalyzed ||
    defaultUnanalyzed ||
    undefined;

  const analyzedFallbackForPrefill =
    (selectedResume?.hasAnalysis ? selectedResume : undefined) ||
    defaultAnalyzed ||
    latestAnalyzed;

  const mergedSkills = Array.from(
    new Set([
      ...(Array.isArray(savedProfile.technicalSkills) ? savedProfile.technicalSkills : []),
      ...(analyzedFallbackForPrefill?.skills || []),
    ])
  ).filter(Boolean);

  const resolvedTargetRole =
    savedProfile.targetRole?.trim() ||
    savedProfile.recommendedRoles?.[0]?.trim() ||
    analyzedFallbackForPrefill?.recommendedRoles?.[0]?.trim() ||
    '';

  const resolvedProfile: UserCareerProfilePreferences = {
    targetRole: resolvedTargetRole,
    targetCompany: savedProfile.targetCompany || '',
    experienceLevel: savedProfile.experienceLevel || 'Mid',
    technicalSkills: mergedSkills,
    careerGoals: savedProfile.careerGoals || '',
    preferredInterviewType:
      savedProfile.preferredInterviewType ||
      mapSettingsInterviewType(settingsData?.interview?.defaultInterviewType) ||
      'Technical',
    selectedResumeId: selectedResume?.id ?? null,
    recommendedRoles: savedProfile.recommendedRoles || analyzedFallbackForPrefill?.recommendedRoles || [],
    updatedAt: savedProfile.updatedAt,
  };

  const missingFields: string[] = [];
  if (!resolvedProfile.targetRole) {
    missingFields.push('targetRole');
  }

  return {
    profile: resolvedProfile,
    resumes,
    missingFields,
    isComplete: missingFields.length === 0,
  };
};

/**
 * Validates and persists career profile preferences under the authenticated user's identity.
 * Enforces ownership of any selectedResumeId before saving.
 */
export const upsertUserCareerProfile = async (
  userId: string,
  input: CareerProfileInput
): Promise<UserCareerProfilePreferences> => {
  if (!db) {
    throw new Error('Firestore Admin not initialized');
  }

  const parsed = CareerProfilePreferencesSchema.parse(input);

  if (parsed.selectedResumeId) {
    const resumeDoc = await db.collection('resumes').doc(parsed.selectedResumeId).get();
    if (!resumeDoc.exists) {
      throw new Error('Selected resume not found');
    }
    const resumeData = resumeDoc.data();
    if (resumeData?.userId !== userId) {
      throw new Error('Unauthorized: Resume does not belong to the user');
    }
  }

  const now = new Date().toISOString();
  const profilePayload: UserCareerProfilePreferences = {
    targetRole: parsed.targetRole,
    targetCompany: parsed.targetCompany || '',
    experienceLevel: parsed.experienceLevel,
    technicalSkills: Array.from(new Set(parsed.technicalSkills.map(s => s.trim()).filter(Boolean))),
    careerGoals: parsed.careerGoals || '',
    preferredInterviewType: parsed.preferredInterviewType,
    selectedResumeId: parsed.selectedResumeId ?? null,
    updatedAt: now,
  };

  const docRef = db.collection('careerProfiles').doc(userId);
  await docRef.set(
    {
      userId,
      profile: profilePayload,
      updatedAt: now,
    },
    { merge: true }
  );

  return profilePayload;
};

