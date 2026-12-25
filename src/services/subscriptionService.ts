import { API_BASE_URL } from '../config/api';
import type {
  PlanId,
  ProvisionAccountResponse,
  SubscriptionDetailsResponse,
  SubscriptionPlanConfig,
  UpgradeRequestRecord,
} from '../types/subscription';

export async function fetchPublicPlans(): Promise<SubscriptionPlanConfig[]> {
  const res = await fetch(`${API_BASE_URL}/api/subscriptions/plans`);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to load subscription plans');
  }
  return Array.isArray(data.plans) ? data.plans : [];
}

export async function fetchMySubscription(
  token: string
): Promise<SubscriptionDetailsResponse> {
  const res = await fetch(`${API_BASE_URL}/api/subscriptions/me`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to fetch subscription');
  }
  return data as SubscriptionDetailsResponse;
}

export async function provisionUserAccount(
  token: string,
  identity?: { email?: string; fullName?: string; avatarUrl?: string }
): Promise<ProvisionAccountResponse> {
  const res = await fetch(`${API_BASE_URL}/api/auth/provision`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(identity || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to provision user account');
  }
  return data as ProvisionAccountResponse;
}

export async function requestPlanUpgrade(
  token: string,
  planId: PlanId
): Promise<{ ok: boolean; message?: string; code?: string }> {
  const res = await fetch(`${API_BASE_URL}/api/subscriptions/upgrade`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ planId }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || 'Upgrade is currently unavailable') as Error & {
      code?: string;
      status?: number;
    };
    err.code = data?.code;
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function fetchMyUpgradeRequests(
  token: string
): Promise<UpgradeRequestRecord[]> {
  const res = await fetch(`${API_BASE_URL}/api/subscriptions/upgrade-requests`, {
    headers: {
      Authorization: `Bearer ${token}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to load upgrade requests');
  }
  return Array.isArray(data?.requests) ? data.requests : [];
}

export async function completeApprovedUpgradeRequest(
  token: string,
  requestId: string
): Promise<SubscriptionDetailsResponse> {
  const res = await fetch(
    `${API_BASE_URL}/api/subscriptions/upgrade-requests/${encodeURIComponent(requestId)}/complete`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || 'Failed to activate approved upgrade');
  }
  return data as SubscriptionDetailsResponse;
}

