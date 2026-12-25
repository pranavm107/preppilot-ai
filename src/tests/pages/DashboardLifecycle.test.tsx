// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter } from 'react-router-dom';
import Dashboard from '@/pages/Dashboard';
import { useAppStore } from '@/store/useAppStore';

const mockGetToken = vi.fn().mockResolvedValue('mock-token');
const mockFetchDashboardData = vi.fn();
const realFetchDashboardData = useAppStore.getState().fetchDashboardData;

vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({
    getToken: mockGetToken,
  }),
  useUser: () => ({
    isLoaded: true,
    user: {
      id: 'user-123',
      firstName: 'Pranav',
      fullName: 'Pranav Agneesh',
    },
  }),
}));

vi.mock('../components/dashboard/AnalyticsCard', () => ({
  AnalyticsCard: () => <div data-testid="analytics-card" />,
}));

function makeProgress(overrides: Record<string, any> = {}) {
  return {
    isFirstLogin: true,
    isOnboardingComplete: false,
    completionBannerSeen: false,
    steps: {
      resumeUploaded: false,
      resumeAnalyzed: false,
      interviewGenerated: false,
      interviewCompleted: false,
      feedbackViewed: false,
    },
    completedCount: 0,
    totalCount: 5,
    percentage: 0,
    nextStep: 'UPLOAD_RESUME',
    lastUpdatedAt: '2026-01-01T00:00:00.000Z',
    onboardingProgress: {
      totalSteps: 5,
      completedCount: 0,
      isCompleted: false,
      completedSteps: [],
      nextStep: 'UPLOAD_RESUME',
      steps: [
        { id: 'UPLOAD_RESUME', completed: false, enabled: true },
        { id: 'ANALYZE_RESUME', completed: false, enabled: false },
        { id: 'GENERATE_INTERVIEW', completed: false, enabled: false },
        { id: 'COMPLETE_INTERVIEW', completed: false, enabled: false },
        { id: 'VIEW_FEEDBACK', completed: false, enabled: false },
      ],
    },
    ...overrides,
  };
}

describe('Dashboard 3-State Onboarding Lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useAppStore.setState({
      loading: false,
      fetchDashboardData: mockFetchDashboardData,
      dashboardData: {
        dashboardState: 'NEW_USER' as any,
        metadata: {
          resumeUploaded: true,
          resumeAnalysed: true,
          careerGenerated: true,
          completedInterviews: 2,
          draftInterviews: 0,
          activeInterview: false,
          stats: {
            totalResumes: 1,
            completedInterviews: 2,
            averageScore: 84,
            scoreTrend: 5,
            currentStreak: 3,
            averageDuration: 25,
          },
          recentInterviews: [
            {
              id: 'sess-1',
              role: 'Frontend Engineer',
              company: 'Acme',
              state: 'COMPLETED',
              score: 84,
              completedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
          achievements: [],
          performanceData: [],
          recommendations: ['Practice system design questions.'],
          activeResume: {
            id: 'res-1',
            filename: 'Pranav_Resume.pdf',
            uploadedAt: '2026-01-01T00:00:00.000Z',
            size: 1024,
            hasAnalysis: true,
          },
          onboardingProgress: makeProgress().onboardingProgress as any,
        },
      },
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    cleanup();
  });

  it('State A: New user first login sees welcome onboarding and all 5 steps', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => makeProgress(),
      })
    );

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(
        screen.getByText(
          "Welcome to PrepPilot AI! Let's prepare you for your next career opportunity."
        )
      ).toBeInTheDocument();
    });

    const checklist = screen.getByRole('region', { name: 'Getting Started' });
    expect(checklist).toBeInTheDocument();
    expect(within(checklist).getByText('0 / 5 Completed')).toBeInTheDocument();
    expect(within(checklist).getByText('Upload Resume')).toBeInTheDocument();
    expect(within(checklist).getByText('View AI Feedback')).toBeInTheDocument();
  });

  it('State B: Returning incomplete user sees saved progress and only remaining steps', async () => {
    const partial = makeProgress({
      isFirstLogin: false,
      completedCount: 3,
      percentage: 60,
      nextStep: 'COMPLETE_INTERVIEW',
      onboardingProgress: {
        totalSteps: 5,
        completedCount: 3,
        isCompleted: false,
        completedSteps: ['UPLOAD_RESUME', 'ANALYZE_RESUME', 'GENERATE_INTERVIEW'],
        nextStep: 'COMPLETE_INTERVIEW',
        steps: [
          { id: 'UPLOAD_RESUME', completed: true, enabled: true },
          { id: 'ANALYZE_RESUME', completed: true, enabled: true },
          { id: 'GENERATE_INTERVIEW', completed: true, enabled: true },
          { id: 'COMPLETE_INTERVIEW', completed: false, enabled: true },
          { id: 'VIEW_FEEDBACK', completed: false, enabled: false },
        ],
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => partial,
      })
    );

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Continue your preparation journey.')).toBeInTheDocument();
    });

    const checklist = screen.getByRole('region', { name: 'Getting Started' });
    expect(within(checklist).getByText('3 / 5 Completed')).toBeInTheDocument();
    expect(within(checklist).getByTestId('getting-started-percentage')).toHaveTextContent('60%');
    // Completed steps hidden, remaining steps shown
    expect(within(checklist).queryByText('Upload Resume')).not.toBeInTheDocument();
    expect(within(checklist).getByText('Complete Interview')).toBeInTheDocument();
    expect(within(checklist).getByText('View AI Feedback')).toBeInTheDocument();
  });

  it('State C: Completed user never sees Getting Started checklist and sees one-time banner only once', async () => {
    const fetchMock = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/api/onboarding/acknowledge-completion')) {
        return { ok: true, json: async () => ({ completionBannerSeen: true }) };
      }
      return {
        ok: true,
        json: async () =>
          makeProgress({
            isFirstLogin: false,
            isOnboardingComplete: true,
            completionBannerSeen: false,
            completedCount: 5,
            percentage: 100,
            nextStep: null,
            onboardingProgress: {
              totalSteps: 5,
              completedCount: 5,
              isCompleted: true,
              completedSteps: [
                'UPLOAD_RESUME',
                'ANALYZE_RESUME',
                'GENERATE_INTERVIEW',
                'COMPLETE_INTERVIEW',
                'VIEW_FEEDBACK',
              ],
              nextStep: null,
              steps: [],
            },
          }),
      };
    });
    vi.stubGlobal('fetch', fetchMock);

    const { unmount } = render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Welcome back, Pranav.')).toBeInTheDocument();
    });

    // Checklist is completely removed
    expect(screen.queryByText('Getting Started')).not.toBeInTheDocument();
    expect(screen.queryByText('5 / 5 Completed')).not.toBeInTheDocument();

    // One-time banner appears and can be dismissed
    expect(
      screen.getByText('Congratulations! Your PrepPilot workspace is ready.')
    ).toBeInTheDocument();
    expect(screen.getByText('Recent Interview Sessions')).toBeInTheDocument();
    expect(screen.getByText('Frontend Engineer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /dismiss completion notice/i }));
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining('/api/onboarding/acknowledge-completion'),
        expect.objectContaining({ method: 'POST' })
      );
    });
    unmount();

    // Returning login with completionBannerSeen: true does NOT show banner or checklist
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () =>
          makeProgress({
            isFirstLogin: false,
            isOnboardingComplete: true,
            completionBannerSeen: true,
            completedCount: 5,
            percentage: 100,
          }),
      })
    );

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Welcome back, Pranav.')).toBeInTheDocument();
    });
    expect(screen.queryByText('Getting Started')).not.toBeInTheDocument();
    expect(
      screen.queryByText('Congratulations! Your PrepPilot workspace is ready.')
    ).not.toBeInTheDocument();
  });

  it('useAppStore.fetchDashboardData sends Bearer token to /api/dashboard/summary and surfaces errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        dashboardState: 'RETURNING_USER',
        metadata: {
          ...useAppStore.getState().dashboardData!.metadata,
          stats: {
            totalResumes: 2,
            completedInterviews: 3,
            averageScore: 91,
            scoreTrend: 4,
            currentStreak: 5,
            averageDuration: 25,
          },
        },
      }),
    });
    vi.stubGlobal('fetch', fetchMock);
    useAppStore.setState({ fetchDashboardData: realFetchDashboardData });

    await useAppStore.getState().fetchDashboardData('user-123', 'jwt-token-xyz');

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/dashboard/summary'),
      expect.objectContaining({
        headers: expect.objectContaining({ Authorization: 'Bearer jwt-token-xyz' }),
      })
    );
    expect(useAppStore.getState().dashboardData?.metadata.stats.totalResumes).toBe(2);

    // Error state does not overwrite with fake 0s
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 500, json: async () => ({}) })
    );
    await useAppStore.getState().fetchDashboardData('user-123', 'jwt-token-xyz');
    expect(useAppStore.getState().error).toBe('Failed to load dashboard data');
  });

  it('displays em-dash instead of 0% when scoredInterviewsCount is 0, uses singular KPI labels, and renders Quick Actions', async () => {
    useAppStore.setState({
      dashboardData: {
        dashboardState: 'RETURNING_USER' as any,
        metadata: {
          ...useAppStore.getState().dashboardData!.metadata,
          completedInterviews: 1,
          stats: {
            totalResumes: 1,
            completedInterviews: 1,
            scoredInterviewsCount: 0,
            averageScore: 0,
            scoreTrend: 0,
            currentStreak: 1,
            averageDuration: 15,
          },
          performanceData: [],
        },
      },
    });

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () =>
          makeProgress({
            isFirstLogin: false,
            isOnboardingComplete: true,
            completionBannerSeen: true,
            completedCount: 5,
            percentage: 100,
          }),
      })
    );

    render(
      <MemoryRouter>
        <Dashboard />
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('Welcome back, Pranav.')).toBeInTheDocument();
    });

    expect(screen.queryByText('0%')).not.toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();
    expect(screen.getAllByText('1 Day')).toHaveLength(2);
    expect(screen.getByText('1 Interview')).toBeInTheDocument();
    expect(screen.getByText('Quick Actions')).toBeInTheDocument();
  });
});

