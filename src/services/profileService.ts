import { API_BASE_URL } from '../config/api';
import type { UserProfileRecord } from '../types/subscription';

export async function fetchMyProfile(token: string): Promise<UserProfileRecord> {
  const res = await fetch(`${API_BASE_URL}/api/profile/me`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.profile) {
    throw new Error(data?.error || 'Failed to load profile');
  }
  return data.profile as UserProfileRecord;
}

export async function updateMyProfile(
  token: string,
  updates: Partial<UserProfileRecord>
): Promise<UserProfileRecord> {
  const res = await fetch(`${API_BASE_URL}/api/profile/me`, {
    method: 'PUT',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(updates),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.profile) {
    throw new Error(data?.error || 'Failed to save profile');
  }
  return data.profile as UserProfileRecord;
}

export interface OnboardingProgressResponse {
  isFirstLogin?: boolean;
  isOnboardingComplete?: boolean;
  completionBannerSeen?: boolean;
  steps: {
    resumeUploaded: boolean;
    resumeAnalyzed: boolean;
    interviewGenerated: boolean;
    interviewCompleted: boolean;
    feedbackViewed: boolean;
  };
  completedCount: number;
  totalCount: number;
  percentage: number;
  nextStep?: string | null;
  lastUpdatedAt?: string;
  latestDraftInterviewId?: string;
  latestCompletedReportId?: string;
  onboardingProgress: {
    totalSteps: number;
    completedCount: number;
    isCompleted: boolean;
    completedSteps: string[];
    nextStep: string | null;
    steps: Array<{
      id: string;
      completed: boolean;
      enabled: boolean;
    }>;
  };
}

export async function fetchOnboardingProgress(
  token: string
): Promise<OnboardingProgressResponse> {
  const res = await fetch(`${API_BASE_URL}/api/onboarding/progress`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to load onboarding progress');
  }
  return data as OnboardingProgressResponse;
}

export async function acknowledgeOnboardingCompletion(
  token: string
): Promise<{ completionBannerSeen: boolean }> {
  const res = await fetch(`${API_BASE_URL}/api/onboarding/acknowledge-completion`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to acknowledge completion');
  }
  return data as { completionBannerSeen: boolean };
}

export async function completeUserOnboarding(
  token: string,
  finalPayload?: Partial<UserProfileRecord>
): Promise<UserProfileRecord> {
  const res = await fetch(`${API_BASE_URL}/api/onboarding/complete`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(finalPayload || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.profile) {
    throw new Error(data?.error || 'Failed to complete onboarding');
  }
  return data.profile as UserProfileRecord;
}

