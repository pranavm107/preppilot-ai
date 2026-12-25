// @vitest-environment jsdom
import React from 'react';
import { render, screen, waitFor, cleanup, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import CodingDashboard from '../../pages/CodingDashboard';
import { CodingApiError, codingFrontendService } from '../../services/codingFrontendService';

// Mock Clerk
vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({
    getToken: vi.fn().mockResolvedValue('mock-token'),
  }),
}));

const mockNavigate = vi.fn();

// Mock Router
vi.mock('react-router-dom', () => ({
  useNavigate: () => mockNavigate,
}));

// Mock child components
vi.mock('../../components/coding/CodingReadiness', () => ({
  CodingReadiness: () => <div data-testid="coding-readiness-mock">Coding Readiness</div>
}));

vi.mock('../../components/coding/CodingAnalytics', () => ({
  CodingAnalytics: () => <div data-testid="coding-analytics-mock">Coding Analytics</div>
}));

// Mock coding service while preserving CodingApiError class
vi.mock('../../services/codingFrontendService', async () => {
  const actual = await vi.importActual<typeof import('../../services/codingFrontendService')>(
    '../../services/codingFrontendService'
  );
  return {
    ...actual,
    codingFrontendService: {
      getDashboardData: vi.fn(),
    },
  };
});

describe('CodingDashboard', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it('renders loading state initially', () => {
    // Delay resolution so we can see loading state
    vi.mocked(codingFrontendService.getDashboardData).mockImplementation(() => new Promise(() => {}));
    const { container } = render(<CodingDashboard />);
    expect(container.querySelector('.animate-pulse')).toBeInTheDocument();
  });

  it('renders error state on failure', async () => {
    vi.mocked(codingFrontendService.getDashboardData).mockRejectedValue(new Error('API Error'));
    render(<CodingDashboard />);
    
    await waitFor(() => {
      expect(screen.getByText('Something went wrong')).toBeInTheDocument();
      expect(screen.getByText("We couldn't load your coding practice. Please try again.")).toBeInTheDocument();
    });
  });

  it('renders dashboard data successfully', async () => {
    const mockData = {
      dailyAssignment: {
        id: '1',
        problemId: 'c23-easy-1',
        topic: 'Arrays',
        difficulty: 'EASY',
        reason: 'Recommended for you.',
        status: 'NOT_STARTED',
        dateKey: '2024-05-01',
        problem: {
          id: 'c23-easy-1',
          title: 'Two Sum',
          description: 'A classic array problem.',
          difficulty: 'EASY',
          estimatedMinutes: 15
        }
      },
      recentTasks: [],
      progress: {
        problemsAssigned: 1,
        problemsCompleted: 0,
        topicsPracticed: []
      }
    };

    vi.mocked(codingFrontendService.getDashboardData).mockResolvedValue(mockData as any);
    render(<CodingDashboard />);
    
    await waitFor(() => {
      expect(screen.getByText('Coding Practice')).toBeInTheDocument();
      expect(screen.getByText("TODAY'S CHALLENGE")).toBeInTheDocument();
      expect(screen.getByText('Two Sum')).toBeInTheDocument();
      expect(screen.getByText('Arrays')).toBeInTheDocument();
      expect(screen.getByText('Recommended for you.')).toBeInTheDocument();
      
      // Check for child components
      expect(screen.getByTestId('coding-readiness-mock')).toBeInTheDocument();
      expect(screen.getByTestId('coding-analytics-mock')).toBeInTheDocument();
    });
  });

  it('navigates to problem route when View Challenge is clicked with valid slug', async () => {
    const mockData = {
      dailyAssignment: {
        id: '1',
        problemId: 'two-sum',
        topic: 'Arrays',
        difficulty: 'EASY',
        reason: 'Recommended for you.',
        status: 'NOT_STARTED',
        dateKey: '2024-05-01',
        problem: {
          id: 'two-sum',
          slug: 'two-sum',
          title: 'Two Sum',
          description: 'A classic array problem.',
          difficulty: 'EASY',
          estimatedMinutes: 15
        }
      },
      recentTasks: [],
      progress: {
        problemsAssigned: 1,
        problemsCompleted: 0,
        topicsPracticed: []
      }
    };

    vi.mocked(codingFrontendService.getDashboardData).mockResolvedValue(mockData as any);
    render(<CodingDashboard />);

    await waitFor(() => {
      expect(screen.getByText('Two Sum')).toBeInTheDocument();
    });

    const viewButton = screen.getByRole('button', { name: /view challenge/i });
    fireEvent.click(viewButton);

    expect(mockNavigate).toHaveBeenCalledWith('/coding/problem/two-sum');
  });

  it('shows actionable error and does not navigate when challenge problem data is missing', async () => {
    const mockData = {
      dailyAssignment: {
        id: '1',
        problemId: 'missing-meta-problem',
        topic: 'General',
        difficulty: 'EASY',
        reason: 'Recommended for you.',
        status: 'NOT_STARTED',
        dateKey: '2024-05-01',
        problem: undefined // problem details missing
      },
      recentTasks: [],
      progress: {
        problemsAssigned: 1,
        problemsCompleted: 0,
        topicsPracticed: []
      }
    };

    vi.mocked(codingFrontendService.getDashboardData).mockResolvedValue(mockData as any);
    render(<CodingDashboard />);

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /view challenge/i })).toBeInTheDocument();
    });

    const viewButton = screen.getByRole('button', { name: /view challenge/i });
    fireEvent.click(viewButton);

    expect(mockNavigate).not.toHaveBeenCalled();
    expect(screen.getByText(/This challenge is temporarily unavailable because required problem details are missing/i)).toBeInTheDocument();
  });

  it('distinguishes backend unavailable, 401, 403, 500, and recovers on Try Again', async () => {
    vi.mocked(codingFrontendService.getDashboardData)
      .mockRejectedValueOnce(new CodingApiError('Offline', 'NETWORK_ERROR'))
      .mockRejectedValueOnce(new CodingApiError('Expired', 'UNAUTHORIZED', 401))
      .mockRejectedValueOnce(new CodingApiError('Denied', 'FORBIDDEN', 403))
      .mockRejectedValueOnce(new CodingApiError('Crash', 'SERVER_ERROR', 500))
      .mockResolvedValueOnce({
        dailyAssignment: null,
        recentTasks: [],
        progress: { problemsAssigned: 0, problemsCompleted: 0, topicsPracticed: [] },
      } as any);

    render(<CodingDashboard />);

    await waitFor(() => {
      expect(screen.getByText(/Backend server is unavailable/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    await waitFor(() => {
      expect(screen.getByText(/Your session has expired/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    await waitFor(() => {
      expect(screen.getByText(/You do not have permission/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    await waitFor(() => {
      expect(screen.getByText(/unexpected error/i)).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /try again/i }));
    await waitFor(() => {
      expect(screen.getByText('Coding Practice is getting ready')).toBeInTheDocument();
    });
  });
});
