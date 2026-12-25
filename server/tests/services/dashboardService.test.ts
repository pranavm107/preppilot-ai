import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockCollections: Record<string, any[]> = {
  resumes: [],
  interviewReports: [],
  interviewSessions: [],
  interviews: [],
};
let mockCareerProfileData: any = null;

function makeSnapshot(items: Array<{ id: string; data: Record<string, any> }>) {
  const docs = items.map((item) => ({
    id: item.id,
    data: () => item.data,
  }));
  return {
    empty: docs.length === 0,
    size: docs.length,
    docs,
  };
}

vi.mock('../../src/config/firebaseAdmin', () => ({
  db: {
    collection: (name: string) => ({
      where: (_field: string, _op: string, _val: string) => ({
        get: async () => makeSnapshot(mockCollections[name] || []),
      }),
      doc: (_id: string) => ({
        get: async () => ({
          exists: Boolean(mockCareerProfileData),
          data: () => mockCareerProfileData,
        }),
      }),
    }),
  },
}));

vi.mock('../../src/services/onboarding/onboardingService', () => ({
  OnboardingService: {
    getProgress: vi.fn().mockResolvedValue({
      totalSteps: 5,
      completedCount: 5,
      isCompleted: true,
      completedSteps: ['UPLOAD_RESUME', 'ANALYZE_RESUME', 'GENERATE_INTERVIEW', 'COMPLETE_INTERVIEW', 'VIEW_FEEDBACK'],
      nextStep: null,
      steps: [],
    }),
  },
}));

import { getDashboardMetadata } from '../../src/services/dashboard/dashboardService';

describe('dashboardService.getDashboardMetadata', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockCollections.resumes = [];
    mockCollections.interviewReports = [];
    mockCollections.interviewSessions = [];
    mockCollections.interviews = [];
    mockCareerProfileData = null;
  });

  it('extracts score from report.overallEvaluation.overallScore when session.score is missing', async () => {
    mockCollections.interviewSessions = [
      {
        id: 'sess-1',
        data: {
          userId: 'user-1',
          interviewId: 'int-1',
          status: 'COMPLETED',
          state: 'COMPLETED',
          completedAt: '2026-12-25T10:00:00.000Z',
          createdAt: '2026-12-25T09:30:00.000Z',
        },
      },
    ];
    mockCollections.interviews = [
      {
        id: 'int-1',
        data: {
          userId: 'user-1',
          role: 'Backend Engineer',
          company: 'Acme',
          type: 'Technical',
        },
      },
    ];
    mockCollections.interviewReports = [
      {
        id: 'rep-1',
        data: {
          userId: 'user-1',
          sessionId: 'sess-1',
          overallEvaluation: { overallScore: 78 },
        },
      },
    ];

    const result = await getDashboardMetadata('user-1');

    expect(result.stats.completedInterviews).toBe(1);
    expect(result.stats.scoredInterviewsCount).toBe(1);
    expect(result.stats.averageScore).toBe(78);
    expect(result.recentInterviews[0].score).toBe(78);
    expect(result.recentInterviews[0].hasReport).toBe(true);
    expect(result.performanceData).toHaveLength(1);
    expect(result.performanceData[0].score).toBe(78);
  });

  it('counts a genuine 0 score as scored when present in the report', async () => {
    mockCollections.interviewSessions = [
      {
        id: 'sess-zero',
        data: {
          userId: 'user-1',
          interviewId: 'int-zero',
          status: 'COMPLETED',
          state: 'COMPLETED',
          completedAt: '2026-12-25T10:00:00.000Z',
        },
      },
    ];
    mockCollections.interviews = [
      {
        id: 'int-zero',
        data: { userId: 'user-1', role: 'SWE', type: 'Technical' },
      },
    ];
    mockCollections.interviewReports = [
      {
        id: 'rep-zero',
        data: {
          userId: 'user-1',
          sessionId: 'sess-zero',
          overallEvaluation: { overallScore: 0 },
        },
      },
    ];

    const result = await getDashboardMetadata('user-1');

    expect(result.stats.completedInterviews).toBe(1);
    expect(result.stats.scoredInterviewsCount).toBe(1);
    expect(result.stats.averageScore).toBe(0);
    expect(result.recentInterviews[0].score).toBe(0);
    expect(result.recentInterviews[0].hasReport).toBe(true);
  });

  it('sets scoredInterviewsCount to 0 and hasReport to false when a completed session has no report or score', async () => {
    mockCollections.interviewSessions = [
      {
        id: 'sess-pending',
        data: {
          userId: 'user-1',
          interviewId: 'int-pending',
          status: 'COMPLETED',
          state: 'COMPLETED',
          completedAt: '2026-12-25T10:00:00.000Z',
        },
      },
    ];
    mockCollections.interviews = [
      {
        id: 'int-pending',
        data: { userId: 'user-1', role: 'Frontend Engineer', type: 'Behavioral' },
      },
    ];
    mockCollections.interviewReports = [];

    const result = await getDashboardMetadata('user-1');

    expect(result.stats.completedInterviews).toBe(1);
    expect(result.stats.scoredInterviewsCount).toBe(0);
    expect(result.stats.averageScore).toBe(0);
    expect(result.recentInterviews[0].score).toBeNull();
    expect(result.recentInterviews[0].hasReport).toBe(false);
    expect(result.performanceData).toHaveLength(0);
  });
});

