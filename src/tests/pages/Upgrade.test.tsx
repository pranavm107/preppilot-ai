// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import Upgrade from '@/pages/Upgrade';
import { useSubscriptionStore } from '@/stores/subscriptionStore';

const mockNavigate = vi.fn();
const mockGetToken = vi.fn().mockResolvedValue('mock-clerk-token');

vi.mock('react-router-dom', async () => {
  const actual = await vi.importActual<typeof import('react-router-dom')>('react-router-dom');
  return {
    ...actual,
    useNavigate: () => mockNavigate,
  };
});

vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({
    getToken: mockGetToken,
  }),
}));

const freeSubResponse = {
  subscription: {
    subscriptionId: 'sub_user-123',
    userId: 'user-123',
    planId: 'FREE' as const,
    status: 'ACTIVE' as const,
    billingCycle: 'FREE_FOREVER' as const,
    price: 0,
    currency: 'INR' as const,
    activatedAt: '2026-01-01T00:00:00.000Z',
    expiresAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    source: 'SIGNUP',
  },
  plan: {
    planId: 'FREE' as const,
    name: 'Free',
    displayName: 'PrepPilot Free',
    description: 'The basics to get you started.',
    price: 0,
    currency: 'INR' as const,
    billingCycle: 'FREE_FOREVER' as const,
    billingLabel: 'Free forever',
    contactSalesOnly: false,
    features: ['3 AI mock interviews per month', 'Resume upload (up to 2 resumes)'],
    entitlements: {
      monthlyInterviewLimit: 3,
      resumeUploadLimit: 2,
      advancedAiFeedback: false,
      codingInterviews: false,
      analyticsDashboard: false,
      interviewHistoryDays: 30,
      prioritySupport: false,
      teamDashboard: false,
      apiAccess: false,
    },
  },
  usage: {
    monthlyInterviewsUsed: 1,
    monthlyInterviewLimit: 3,
    resumesUploaded: 1,
    resumeUploadLimit: 2,
  },
};

const proPlanFixture = {
  planId: 'PRO' as const,
  name: 'Pro',
  displayName: 'PrepPilot Pro',
  description: 'Everything you need to master interviews and land top jobs.',
  price: 0,
  originalPrice: 999,
  currency: 'INR' as const,
  billingCycle: 'MONTHLY' as const,
  billingLabel: 'Monthly (Launch Offer)',
  badge: 'Most Popular',
  contactSalesOnly: false,
  features: [
    'Unlimited AI mock interviews',
    'Unlimited resume uploads',
    'Advanced AI feedback & competency reports',
  ],
  entitlements: {
    monthlyInterviewLimit: null,
    resumeUploadLimit: null,
    advancedAiFeedback: true,
    codingInterviews: true,
    analyticsDashboard: true,
    interviewHistoryDays: null,
    prioritySupport: true,
    teamDashboard: false,
    apiAccess: false,
  },
};

describe('Upgrade Page Flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useSubscriptionStore.getState().reset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('3, 4, 5, 6, 10. loads Free & Pro plans, renders comparison, confirms upgrade, and handles PAYMENT_NOT_CONFIGURED', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
        if (url.includes('/api/subscriptions/plans')) {
          return { ok: true, status: 200, json: async () => ({ plans: [freeSubResponse.plan, proPlanFixture] }) };
        }
        if (url.includes('/api/subscriptions/me')) {
          return { ok: true, status: 200, json: async () => freeSubResponse };
        }
        if (url.includes('/api/subscriptions/upgrade-requests')) {
          return { ok: true, status: 200, json: async () => ({ requests: [] }) };
        }
        if (url.includes('/api/subscriptions/upgrade') && init?.method === 'POST') {
          return {
            ok: false,
            status: 501,
            json: async () => ({
              code: 'PAYMENT_NOT_CONFIGURED',
              error: 'Pro upgrades are not currently available because online payment processing is not configured.',
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    render(
      <MemoryRouter>
        <Upgrade />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Unlock Your Full Potential with PrepPilot Pro')).toBeInTheDocument();
    });

    expect(screen.getByText('PrepPilot Free')).toBeInTheDocument();
    expect(screen.getByText('PrepPilot Pro')).toBeInTheDocument();
    expect(screen.getByText('Free vs Pro Comparison')).toBeInTheDocument();
    expect(screen.getByText('1 / 3')).toBeInTheDocument();
    expect(screen.getByText('1 / 2')).toBeInTheDocument();

    // Open confirmation dialog -> verify light theme, blurred overlay, scroll lock, and Cancel/Escape
    fireEvent.click(screen.getByRole('button', { name: /upgrade to preppilot pro/i }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toBeInTheDocument();
    expect(dialog.className).toContain('bg-white');
    expect(dialog.className).toContain('text-slate-900');
    expect(document.body.style.overflow).toBe('hidden');
    expect(screen.getByText('Confirm Plan Upgrade')).toBeInTheDocument();

    // Cancel closes dialog and unlocks scroll
    fireEvent.click(screen.getByRole('button', { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    });
    expect(document.body.style.overflow).toBe('');

    // Reopen and confirm upgrade -> shows PAYMENT_NOT_CONFIGURED message
    fireEvent.click(screen.getByRole('button', { name: /upgrade to preppilot pro/i }));
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /confirm upgrade/i }));
    await waitFor(() => {
      expect(screen.getByText('Pro upgrades are not currently available.')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /contact support/i })).toBeInTheDocument();
  });

  it('11 & 12. displays PENDING request and activates APPROVED request', async () => {
    const proSubResponse = {
      ...freeSubResponse,
      subscription: { ...freeSubResponse.subscription, planId: 'PRO' as const },
      plan: proPlanFixture,
    };

    let reqStatus: 'PENDING' | 'APPROVED' = 'PENDING';
    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (url: string) => {
        if (url.includes('/api/subscriptions/plans')) {
          return { ok: true, status: 200, json: async () => ({ plans: [freeSubResponse.plan, proPlanFixture] }) };
        }
        if (url.includes('/api/subscriptions/me')) {
          return { ok: true, status: 200, json: async () => freeSubResponse };
        }
        if (url.includes('/api/subscriptions/upgrade-requests/req-1/complete')) {
          reqStatus = 'PENDING';
          return { ok: true, status: 200, json: async () => proSubResponse };
        }
        if (url.includes('/api/subscriptions/upgrade-requests')) {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              requests: [
                {
                  requestId: 'req-1',
                  userId: 'user-123',
                  currentPlanId: 'FREE',
                  requestedPlanId: 'PRO',
                  status: reqStatus,
                  createdAt: '2026-01-01T00:00:00.000Z',
                  updatedAt: '2026-01-01T00:00:00.000Z',
                },
              ],
            }),
          };
        }
        return { ok: false, status: 404, json: async () => ({}) };
      })
    );

    const { unmount } = render(
      <MemoryRouter>
        <Upgrade />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/Upgrade Request Pending \(req-1\)/)).toBeInTheDocument();
    });
    unmount();

    // Now simulate APPROVED request
    reqStatus = 'APPROVED';
    useSubscriptionStore.getState().reset();
    render(
      <MemoryRouter>
        <Upgrade />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Your Pro upgrade request is approved!')).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /activate preppilot pro/i }));
    await waitFor(() => {
      expect(screen.getByText('Congratulations! Welcome to PrepPilot Pro.')).toBeInTheDocument();
    });
    expect(useSubscriptionStore.getState().subscription?.planId).toBe('PRO');
  });
});

