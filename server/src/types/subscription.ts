export type PlanId = 'FREE' | 'PRO' | 'ENTERPRISE';

export type SubscriptionStatus = 'ACTIVE' | 'CANCELLED' | 'EXPIRED' | 'PAST_DUE';

export type BillingCycle = 'FREE_FOREVER' | 'MONTHLY' | 'CUSTOM';

export type SubscriptionSource = 'SIGNUP' | 'MIGRATION' | 'UPGRADE' | 'PROMO' | 'ADMIN';

export interface PlanEntitlements {
  monthlyInterviewLimit: number | null; // null = unlimited
  resumeUploadLimit: number | null; // null = unlimited
  advancedAiFeedback: boolean;
  codingInterviews: boolean;
  analyticsDashboard: boolean;
  interviewHistoryDays: number | null; // null = lifetime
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
  source: SubscriptionSource;
}

export interface UsageSummary {
  monthlyInterviewsUsed: number;
  monthlyInterviewLimit: number | null;
  resumesUploaded: number;
  resumeUploadLimit: number | null;
}

export interface SubscriptionWithPlanResponse {
  subscription: UserSubscriptionRecord;
  plan: SubscriptionPlanConfig;
  entitlements: PlanEntitlements;
  usage: UsageSummary;
  isNewSubscription?: boolean;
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

