import { Request, Response } from 'express';
import { getAuth } from '@clerk/express';
import { ProfileService, ProfileValidationError } from '../services/profile/profileService';
import { OnboardingProgressService } from '../services/onboarding/onboardingProgressService';

function getAuthenticatedUserId(req: Request): string | null {
  try {
    const auth = getAuth(req);
    if (auth?.userId) return auth.userId;
  } catch {
    // Fallback for test mocks
  }
  const authReq = req as any;
  return (typeof authReq.auth === 'function' ? authReq.auth()?.userId : authReq.auth?.userId) ?? null;
}

export const getMyProfile = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  try {
    const profile = await ProfileService.getProfile(userId);
    return res.json({ profile });
  } catch (error: any) {
    console.error('Error fetching profile:', error);
    return res.status(500).json({ error: 'Failed to load user profile' });
  }
};

export const updateMyProfile = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  try {
    const profile = await ProfileService.updateProfile(userId, req.body);
    return res.json({ profile });
  } catch (error: any) {
    if (error instanceof ProfileValidationError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Error updating profile:', error);
    return res.status(500).json({ error: 'Failed to update user profile' });
  }
};

export const completeUserOnboarding = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  try {
    const profile = await ProfileService.completeOnboarding(userId, req.body);
    return res.json({ profile, isOnboarded: true });
  } catch (error: any) {
    if (error instanceof ProfileValidationError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Error completing onboarding:', error);
    return res.status(500).json({ error: 'Failed to complete onboarding' });
  }
};

export const getOnboardingProgress = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  try {
    const progress = await OnboardingProgressService.getProgress(userId);
    return res.json(progress);
  } catch (error: any) {
    console.error('Error fetching onboarding progress:', error);
    return res.status(500).json({ error: 'Failed to load onboarding progress' });
  }
};

export const acknowledgeOnboardingCompletion = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  try {
    await ProfileService.acknowledgeCompletionBanner(userId);
    return res.json({ completionBannerSeen: true });
  } catch (error: any) {
    console.error('Error acknowledging onboarding completion:', error);
    return res.status(500).json({ error: 'Failed to acknowledge onboarding completion' });
  }
};

export const provisionCurrentUser = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  const email = typeof req.body?.email === 'string' ? req.body.email : undefined;
  const fullName = typeof req.body?.fullName === 'string' ? req.body.fullName : undefined;
  const avatarUrl = typeof req.body?.avatarUrl === 'string' ? req.body.avatarUrl : undefined;

  try {
    const result = await ProfileService.provisionAuthenticatedUser(userId, {
      email,
      fullName,
      avatarUrl,
    });
    return res.status(result.isNewSubscription ? 201 : 200).json(result);
  } catch (error: any) {
    console.error('Error provisioning user:', error);
    return res.status(500).json({ error: 'Failed to provision user account' });
  }
};

