export type PlanId = 'FREE' | 'PRO' | 'ENTERPRISE';
export type SubscriptionStatus = 'ACTIVE' | 'CANCELLED' | 'EXPIRED' | 'PAST_DUE';
export type BillingCycle = 'FREE_FOREVER' | 'MONTHLY' | 'CUSTOM';

export interface PlanEntitlements {
  monthlyInterviewLimit: number | null;
  resumeUploadLimit: number | null;
  advancedAiFeedback: boolean;
  codingInterviews: boolean;
  analyticsDashboard: boolean;
  interviewHistoryDays: number | null;
  prioritySupport: boolean;
  teamDashboard: boolean;
  apiAccess: boolean;
}

export interface SubscriptionPlanConfig {
  planId: PlanId;
  name: string;
  displayName: string;
  description: string;
  price: number;
  originalPrice?: number;
  currency: 'INR';
  billingCycle: BillingCycle;
  billingLabel: string;
  badge?: string;
  contactSalesOnly: boolean;
  features: string[];
  entitlements: PlanEntitlements;
}

export interface UserSubscriptionRecord {
  subscriptionId: string;
  userId: string;
  planId: PlanId;
  status: SubscriptionStatus;
  billingCycle: BillingCycle;
  price: number;
  currency: 'INR';
  activatedAt: string;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  source: string;
}

export interface UsageSummary {
  monthlyInterviewsUsed: number;
  monthlyInterviewLimit: number | null;
  resumesUploaded: number;
  resumeUploadLimit: number | null;
}

export interface SubscriptionDetailsResponse {
  subscription: UserSubscriptionRecord;
  plan: SubscriptionPlanConfig;
  entitlements: PlanEntitlements;
  usage: UsageSummary;
  isNewSubscription?: boolean;
}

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

export interface ProvisionAccountResponse extends SubscriptionDetailsResponse {
  profile: UserProfileRecord;
  isNewUser: boolean;
}

export type UpgradeRequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'COMPLETED';

export interface UpgradeRequestRecord {
  requestId: string;
  userId: string;
  currentPlanId: PlanId;
  requestedPlanId: PlanId;
  status: UpgradeRequestStatus;
  reason?: string;
  createdAt: string;
  updatedAt: string;
}

