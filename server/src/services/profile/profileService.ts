import { z } from 'zod';
import { db } from '../../config/firebaseAdmin';
import { SubscriptionService } from '../subscription/subscriptionService';
import { SubscriptionWithPlanResponse } from '../../types/subscription';

const USER_PROFILES_COLLECTION = 'userProfiles';
const USERS_COLLECTION = 'users';
const CAREER_PROFILES_COLLECTION = 'careerProfiles';

export const PrepGoalsSchema = z.object({
  technicalInterviews: z.boolean().default(true),
  behavioralInterviews: z.boolean().default(true),
  codingInterviews: z.boolean().default(false),
  communicationImprovement: z.boolean().default(true),
});

export const ProfileUpdateSchema = z.object({
  fullName: z.string().trim().min(1, 'Full name is required').max(120).optional(),
  avatarUrl: z.string().trim().max(1000).optional(),
  location: z.string().trim().max(120).optional(),
  educationLevel: z.string().trim().max(80).optional(),
  institution: z.string().trim().max(160).optional(),
  degree: z.string().trim().max(120).optional(),
  graduationYear: z.string().trim().max(16).optional(),
  targetRole: z.string().trim().max(120).optional(),
  experienceLevel: z.enum(['Student', 'Fresher', 'Junior', 'Mid', 'Senior', 'Lead']).optional(),
  technicalSkills: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  careerInterests: z.string().trim().max(500).optional(),
  prepGoals: PrepGoalsSchema.partial().optional(),
  onboardingStep: z.number().int().min(1).max(5).optional(),
  welcomeSeen: z.boolean().optional(),
});

export type ProfileUpdateInput = z.infer<typeof ProfileUpdateSchema>;

export interface UserProfileRecord {
  userId: string;
  email: string;
  fullName: string;
  avatarUrl: string;
  location: string;
  educationLevel: string;
  institution: string;
  degree: string;
  graduationYear: string;
  targetRole: string;
  experienceLevel: 'Student' | 'Fresher' | 'Junior' | 'Mid' | 'Senior' | 'Lead';
  technicalSkills: string[];
  careerInterests: string;
  prepGoals: {
    technicalInterviews: boolean;
    behavioralInterviews: boolean;
    codingInterviews: boolean;
    communicationImprovement: boolean;
  };
  onboardingStep: number;
  isOnboarded: boolean;
  welcomeSeen: boolean;
  onboardingCompletedAt: string | null;
  updatedAt: string;
}

export interface ProvisionResult extends SubscriptionWithPlanResponse {
  profile: UserProfileRecord;
  isNewUser: boolean;
}

const DEFAULT_PREP_GOALS = {
  technicalInterviews: true,
  behavioralInterviews: true,
  codingInterviews: false,
  communicationImprovement: true,
};

export class ProfileValidationError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = 'VALIDATION_ERROR') {
    super(message);
    this.name = 'ProfileValidationError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class ProfileService {
  static async getProfile(userId: string): Promise<UserProfileRecord> {
    const [userSnap, profileSnap, careerSnap] = await Promise.all([
      db.collection(USERS_COLLECTION).doc(userId).get(),
      db.collection(USER_PROFILES_COLLECTION).doc(userId).get(),
      db.collection(CAREER_PROFILES_COLLECTION).doc(userId).get(),
    ]);

    const userData = userSnap.exists ? userSnap.data() || {} : {};
    const profileData = profileSnap.exists ? profileSnap.data() || {} : {};
    const careerData = careerSnap.exists ? careerSnap.data()?.profile || {} : {};

    const nowIso = new Date().toISOString();

    return {
      userId,
      email: profileData.email || userData.email || '',
      fullName: profileData.fullName || userData.name || '',
      avatarUrl: profileData.avatarUrl || userData.image || '',
      location: profileData.location || '',
      educationLevel: profileData.educationLevel || '',
      institution: profileData.institution || '',
      degree: profileData.degree || '',
      graduationYear: profileData.graduationYear || '',
      targetRole: profileData.targetRole || careerData.targetRole || '',
      experienceLevel: profileData.experienceLevel || careerData.experienceLevel || 'Mid',
      technicalSkills: Array.isArray(profileData.technicalSkills)
        ? profileData.technicalSkills
        : Array.isArray(careerData.technicalSkills)
          ? careerData.technicalSkills
          : [],
      careerInterests: profileData.careerInterests || careerData.careerGoals || '',
      prepGoals: {
        ...DEFAULT_PREP_GOALS,
        ...(profileData.prepGoals || {}),
      },
      onboardingStep: typeof profileData.onboardingStep === 'number' ? profileData.onboardingStep : 1,
      isOnboarded: Boolean(profileData.isOnboarded ?? userData.isOnboarded ?? false),
      welcomeSeen: Boolean(profileData.welcomeSeen ?? userData.isOnboarded ?? false),
      onboardingCompletedAt: profileData.onboardingCompletedAt || null,
      updatedAt: typeof profileData.updatedAt === 'string' ? profileData.updatedAt : nowIso,
    };
  }

  static async updateProfile(userId: string, rawInput: unknown): Promise<UserProfileRecord> {
    const parsed = ProfileUpdateSchema.safeParse(rawInput);
    if (!parsed.success) {
      throw new ProfileValidationError(
        parsed.error.issues[0]?.message || 'Invalid profile data',
        400,
        'INVALID_PROFILE_INPUT'
      );
    }

    const input = parsed.data;
    const existing = await this.getProfile(userId);
    const nowIso = new Date().toISOString();

    const merged: UserProfileRecord = {
      ...existing,
      ...(input.fullName !== undefined && { fullName: input.fullName }),
      ...(input.avatarUrl !== undefined && { avatarUrl: input.avatarUrl }),
      ...(input.location !== undefined && { location: input.location }),
      ...(input.educationLevel !== undefined && { educationLevel: input.educationLevel }),
      ...(input.institution !== undefined && { institution: input.institution }),
      ...(input.degree !== undefined && { degree: input.degree }),
      ...(input.graduationYear !== undefined && { graduationYear: input.graduationYear }),
      ...(input.targetRole !== undefined && { targetRole: input.targetRole }),
      ...(input.experienceLevel !== undefined && { experienceLevel: input.experienceLevel }),
      ...(input.technicalSkills !== undefined && { technicalSkills: input.technicalSkills }),
      ...(input.careerInterests !== undefined && { careerInterests: input.careerInterests }),
      ...(input.onboardingStep !== undefined && { onboardingStep: input.onboardingStep }),
      ...(input.welcomeSeen !== undefined && { welcomeSeen: input.welcomeSeen }),
      prepGoals: {
        ...existing.prepGoals,
        ...(input.prepGoals || {}),
      },
      updatedAt: nowIso,
    };

    const writes: Promise<any>[] = [
      db.collection(USER_PROFILES_COLLECTION).doc(userId).set(merged, { merge: true }),
    ];

    if (input.fullName !== undefined || input.avatarUrl !== undefined) {
      writes.push(
        db
          .collection(USERS_COLLECTION)
          .doc(userId)
          .set(
            {
              ...(input.fullName !== undefined && { name: input.fullName }),
              ...(input.avatarUrl !== undefined && { image: input.avatarUrl }),
              updatedAt: nowIso,
            },
            { merge: true }
          )
      );
    }

    if (
      input.targetRole !== undefined ||
      input.experienceLevel !== undefined ||
      input.technicalSkills !== undefined ||
      input.careerInterests !== undefined
    ) {
      const mappedCareerExp =
        merged.experienceLevel === 'Fresher' ? 'Student' : merged.experienceLevel;
      writes.push(
        db
          .collection(CAREER_PROFILES_COLLECTION)
          .doc(userId)
          .set(
            {
              profile: {
                targetRole: merged.targetRole,
                experienceLevel: mappedCareerExp,
                technicalSkills: merged.technicalSkills,
                careerGoals: merged.careerInterests,
              },
              updatedAt: nowIso,
            },
            { merge: true }
          )
      );
    }

    await Promise.all(writes);
    return merged;
  }

  static async completeOnboarding(userId: string, rawInput?: unknown): Promise<UserProfileRecord> {
    let profile = await this.getProfile(userId);
    if (rawInput && typeof rawInput === 'object' && Object.keys(rawInput).length > 0) {
      profile = await this.updateProfile(userId, rawInput);
    }

    if (!profile.fullName || !profile.fullName.trim()) {
      throw new ProfileValidationError(
        'Full name is required to complete onboarding.',
        400,
        'MISSING_FULL_NAME'
      );
    }

    if (!profile.targetRole || !profile.targetRole.trim()) {
      throw new ProfileValidationError(
        'Target role is required to complete onboarding.',
        400,
        'MISSING_TARGET_ROLE'
      );
    }

    const nowIso = new Date().toISOString();
    const completed: UserProfileRecord = {
      ...profile,
      isOnboarded: true,
      welcomeSeen: true,
      onboardingStep: 5,
      onboardingCompletedAt: nowIso,
      updatedAt: nowIso,
    };

    await Promise.all([
      db.collection(USER_PROFILES_COLLECTION).doc(userId).set(completed, { merge: true }),
      db
        .collection(USERS_COLLECTION)
        .doc(userId)
        .set(
          {
            name: completed.fullName,
            isOnboarded: true,
            updatedAt: nowIso,
          },
          { merge: true }
        ),
    ]);

    return completed;
  }

  /**
   * Provisions a newly registered or existing authenticated user idempotently:
   * - Ensures users/{userId} exists without overwriting existing records
   * - Ensures an active subscription exists (defaults to FREE for new or unsubscribed users)
   * - Returns subscription, plan, usage, and profile/onboarding status
   */
  static async provisionAuthenticatedUser(
    userId: string,
    identity?: { email?: string; fullName?: string; avatarUrl?: string }
  ): Promise<ProvisionResult> {
    const userRef = db.collection(USERS_COLLECTION).doc(userId);
    const nowIso = new Date().toISOString();
    let isNewUser = false;

    await db.runTransaction(async (tx) => {
      const userSnap = await tx.get(userRef);
      if (!userSnap.exists) {
        isNewUser = true;
        tx.set(userRef, {
          id: userId,
          name: identity?.fullName || '',
          email: identity?.email || '',
          image: identity?.avatarUrl || '',
          plan: 'Free',
          resumeCount: 0,
          defaultResumeId: null,
          interviewCount: 0,
          completedInterviewCount: 0,
          overallScore: 0,
          currentStreak: 0,
          longestStreak: 0,
          totalPracticeHours: 0,
          isOnboarded: false,
          loginCount: 1,
          firstLoginAt: nowIso,
          completionBannerSeen: false,
          createdAt: nowIso,
          updatedAt: nowIso,
          lastLogin: nowIso,
        });
      } else {
        const existing = userSnap.data() || {};
        tx.update(userRef, {
          lastLogin: nowIso,
          updatedAt: nowIso,
          loginCount: typeof existing.loginCount === 'number' ? existing.loginCount + 1 : 2,
          ...(!existing.email && identity?.email ? { email: identity.email } : {}),
          ...(!existing.name && identity?.fullName ? { name: identity.fullName } : {}),
          ...(!existing.image && identity?.avatarUrl ? { image: identity.avatarUrl } : {}),
        });
      }
    });

    const subscriptionDetails = await SubscriptionService.getSubscriptionDetails(
      userId,
      isNewUser ? 'SIGNUP' : 'MIGRATION'
    );

    const profile = await this.getProfile(userId);

    // Seed initial userProfiles doc if missing
    const profileRef = db.collection(USER_PROFILES_COLLECTION).doc(userId);
    const profileSnap = await profileRef.get();
    if (!profileSnap.exists) {
      const initialProfile: UserProfileRecord = {
        ...profile,
        email: profile.email || identity?.email || '',
        fullName: profile.fullName || identity?.fullName || '',
        avatarUrl: profile.avatarUrl || identity?.avatarUrl || '',
        updatedAt: nowIso,
      };
      await profileRef.set(initialProfile, { merge: true });
      return {
        ...subscriptionDetails,
        profile: initialProfile,
        isNewUser,
      };
    }

    return {
      ...subscriptionDetails,
      profile,
      isNewUser,
    };
  }

  static async acknowledgeCompletionBanner(userId: string): Promise<void> {
    const nowIso = new Date().toISOString();
    await db
      .collection(USERS_COLLECTION)
      .doc(userId)
      .set(
        {
          completionBannerSeen: true,
          updatedAt: nowIso,
        },
        { merge: true }
      );
  }
}

