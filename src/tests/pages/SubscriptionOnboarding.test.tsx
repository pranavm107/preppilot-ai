// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import Welcome from '@/pages/Welcome';
import Onboarding from '@/pages/Onboarding';
import Pricing from '@/pages/Pricing';
import { ProUpgradeCard } from '@/components/dashboard/ProUpgradeCard';
import { useSubscriptionStore } from '@/stores/subscriptionStore';

const mockNavigate = vi.fn();
let mockIsSignedIn = true;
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
    isSignedIn: mockIsSignedIn,
    getToken: mockGetToken,
  }),
  useUser: () => ({
    user: {
      id: 'user-123',
      fullName: 'Aarav Sharma',
      firstName: 'Aarav',
      lastName: 'Sharma',
      primaryEmailAddress: { emailAddress: 'aarav@example.com' },
      imageUrl: '',
    },
  }),
}));

const freeSubscriptionFixture = {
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
    features: [
      '3 AI mock interviews per month',
      'Resume upload (up to 2 resumes)',
      'Basic AI feedback',
      'Interview history (30 days)',
      'Email support',
    ],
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

describe('Subscription & Onboarding Frontend Flows', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockIsSignedIn = true;
    useSubscriptionStore.getState().reset();
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        observe() {}
        unobserve() {}
        disconnect() {}
      }
    );
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => freeSubscriptionFixture,
      })
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('9. Welcome page displays active Free subscription summary and actual Free features', () => {
    useSubscriptionStore.setState({
      subscription: freeSubscriptionFixture.subscription,
      plan: freeSubscriptionFixture.plan,
      entitlements: freeSubscriptionFixture.plan.entitlements,
      usage: freeSubscriptionFixture.usage,
    });

    render(
      <MemoryRouter>
        <Welcome />
      </MemoryRouter>
    );

    expect(screen.getByText('Subscription Activated')).toBeInTheDocument();
    expect(screen.getByText('Congratulations!')).toBeInTheDocument();
    expect(screen.getByText('Your PrepPilot Free plan is now active.')).toBeInTheDocument();
    expect(screen.getByText('PrepPilot Free')).toBeInTheDocument();
    expect(screen.getByText('₹0')).toBeInTheDocument();
    expect(screen.getByText('Free forever')).toBeInTheDocument();
    expect(screen.getByText('3 AI mock interviews per month')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /set up my account/i })).toBeInTheDocument();
  });

  it('11. Onboarding resumes at saved step and completes via backend', async () => {
    const saveProfileMock = vi.fn().mockResolvedValue({});
    const finishOnboardingMock = vi.fn().mockResolvedValue({ isOnboarded: true });

    useSubscriptionStore.setState({
      profile: {
        userId: 'user-123',
        email: 'aarav@example.com',
        fullName: 'Aarav Sharma',
        avatarUrl: '',
        location: 'Bengaluru',
        educationLevel: "Bachelor's",
        institution: 'IIT',
        degree: 'B.Tech',
        graduationYear: '2025',
        targetRole: 'Frontend Engineer',
        experienceLevel: 'Mid',
        technicalSkills: ['React'],
        careerInterests: 'UI Systems',
        prepGoals: {
          technicalInterviews: true,
          behavioralInterviews: true,
          codingInterviews: false,
          communicationImprovement: true,
        },
        onboardingStep: 5,
        isOnboarded: false,
        welcomeSeen: true,
        onboardingCompletedAt: null,
        updatedAt: '2026-01-01T00:00:00.000Z',
      },
      saveProfile: saveProfileMock,
      finishOnboarding: finishOnboardingMock,
    });

    render(
      <MemoryRouter>
        <Onboarding />
      </MemoryRouter>
    );

    expect(screen.getByText('Review and Complete')).toBeInTheDocument();
    expect(screen.getByText('Aarav Sharma')).toBeInTheDocument();
    expect(screen.getByText(/Frontend Engineer/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /complete setup/i }));

    await waitFor(() => {
      expect(finishOnboardingMock).toHaveBeenCalledTimes(1);
      expect(mockNavigate).toHaveBeenCalledWith('/dashboard', { replace: true });
    });
  });

  it('12 & 13. Pricing page shows CURRENT PLAN for authenticated Free user and Start Free for visitor', () => {
    useSubscriptionStore.setState({
      subscription: freeSubscriptionFixture.subscription,
      plan: freeSubscriptionFixture.plan,
    });

    const { rerender } = render(
      <MemoryRouter>
        <Pricing />
      </MemoryRouter>
    );

    expect(screen.getByText('CURRENT PLAN')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /go to dashboard/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /upgrade to pro/i })).toBeInTheDocument();

    mockIsSignedIn = false;
    useSubscriptionStore.getState().reset();
    rerender(
      <MemoryRouter>
        <Pricing />
      </MemoryRouter>
    );

    expect(screen.getAllByRole('button', { name: /start free/i }).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: /explore pro/i })).toBeInTheDocument();
  });

  it('15. ProUpgradeCard displays Free plan, Active status, limits, and routes to /pricing', () => {
    useSubscriptionStore.setState({
      subscription: freeSubscriptionFixture.subscription,
      plan: freeSubscriptionFixture.plan,
      usage: freeSubscriptionFixture.usage,
    });

    render(
      <MemoryRouter>
        <ProUpgradeCard />
      </MemoryRouter>
    );

    expect(screen.getByText('PrepPilot Free')).toBeInTheDocument();
    expect(screen.getByText('ACTIVE')).toBeInTheDocument();
    expect(screen.getByText('Interviews: 1/3')).toBeInTheDocument();
    expect(screen.getByText('Resumes: 1/2')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /explore pro/i })).toHaveAttribute('href', '/upgrade');
    expect(screen.getByRole('link', { name: /view plans/i })).toHaveAttribute('href', '/pricing');
  });
});

