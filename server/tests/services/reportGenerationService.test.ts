import { describe, it, expect, vi, beforeEach } from 'vitest';

const savedReports: any[] = [];
const sessionUpdates: any[] = [];

vi.mock('../../src/services/report/reportStorageService', () => ({
  getReportBySessionId: vi.fn(async (sessionId: string) =>
    savedReports.find((r) => r.sessionId === sessionId) || null
  ),
  saveReport: vi.fn(async (report: any) => {
    // Enforce Firestore's strict no-undefined rule
    const hasUndefined = (obj: any): boolean =>
      Object.values(obj).some((v) => v === undefined);
    if (hasUndefined(report)) {
      throw new Error('Unsupported field value: undefined');
    }
    savedReports.push(report);
    return report.id;
  }),
  listReportsByUser: vi.fn(async () => []),
  deleteReport: vi.fn(async () => {}),
  getReport: vi.fn(async () => null),
}));

vi.mock('../../src/services/runtime/answerStorageService', () => ({
  getAnswersBySession: vi.fn(async () => [
    {
      id: 'ans_intro',
      sessionId: 'sess_rep_1',
      questionId: 'q_self_intro',
      answerText: 'I have 5 years of backend engineering experience.',
      startTime: '2026-12-13T10:00:00.000Z',
      endTime: '2026-12-13T10:00:20.000Z',
      durationMs: 20000,
      wordCount: 8,
      questionIndex: 0,
      createdAt: '2026-12-13T10:00:20.000Z',
      updatedAt: '2026-12-13T10:00:20.000Z',
    },
    {
      id: 'ans_1',
      sessionId: 'sess_rep_1',
      questionId: 'q_1',
      answerText: 'We use idempotency keys in Redis.',
      startTime: '2026-12-13T10:01:00.000Z',
      endTime: '2026-12-13T10:01:30.000Z',
      durationMs: 30000,
      wordCount: 6,
      questionIndex: 0,
      createdAt: '2026-12-13T10:01:30.000Z',
      updatedAt: '2026-12-13T10:01:30.000Z',
    },
  ]),
}));

vi.mock('../../src/services/adaptive/adaptiveStorageService', () => ({
  getAdaptiveState: vi.fn(async () => null),
}));

vi.mock('../../src/services/report/questionEvaluationService', () => ({
  evaluateQuestions: vi.fn(async (questions: any[]) =>
    questions.map((q) => ({
      questionId: q.id,
      question: q.question,
      answer: 'Sample',
      score: 82,
      feedback: 'Good',
      strengths: ['Clear'],
      weaknesses: [],
      expectedTopics: [],
      coveredTopics: [],
      skillsEvaluated: [],
      evidenceStatus: 'SUFFICIENT_EVIDENCE',
    }))
  ),
  summarizeInterviewEvidence: vi.fn((evals: any[]) => ({
    level: 'SUFFICIENT_EVIDENCE',
    totalQuestions: evals.length,
    answeredCount: evals.length,
    sufficientCount: evals.length,
    partialCount: 0,
    unansweredCount: 0,
    skippedCount: 0,
    transcriptionFailureCount: 0,
  })),
}));

vi.mock('../../src/services/report/scoringEngine', () => ({
  calculateScores: vi.fn(() => ({
    overallEvaluation: {
      overallScore: 82,
      technicalScore: 84,
      communicationScore: 80,
      behavioralScore: 80,
      problemSolvingScore: 82,
      confidenceScore: 81,
      timeManagementScore: 80,
      summary: '',
    },
    technicalEvaluation: { score: 84, feedback: 'Solid' },
    communicationEvaluation: { score: 80, feedback: 'Clear' },
    behavioralEvaluation: { score: 80, feedback: 'Good' },
  })),
}));

vi.mock('../../src/services/report/strengthAnalysisService', () => ({
  analyzeStrengths: vi.fn(() => ['Clear communication']),
}));

vi.mock('../../src/services/report/weaknessAnalysisService', () => ({
  analyzeWeaknesses: vi.fn(() => []),
}));

vi.mock('../../src/services/report/recommendationService', () => ({
  generateRecommendations: vi.fn(async () => ({
    skillsAnalysis: [],
    recommendations: [],
    improvementPlan: [],
  })),
}));

vi.mock('../../src/services/report/aiSummaryService', () => ({
  generateReportSummaryAndVerdict: vi.fn(async () => ({
    summary: 'Strong backend interview performance.',
    hiringRecommendation: { verdict: 'HIRE', confidence: 0.85, reasoning: 'Solid' },
  })),
}));

vi.mock('../../src/services/runtime/eventLogger', () => ({
  getSessionTimeline: vi.fn(async () => []),
}));

vi.mock('../../src/services/speech/speechStorageService', () => ({
  getSessionSpeechSummary: vi.fn(async () => null),
}));

vi.mock('../../src/services/runtime/sessionStorageService', () => ({
  getInterviewSessionById: vi.fn(async () => ({
    id: 'sess_rep_1',
    interviewId: 'int_rep_1',
    userId: 'user_owner',
    state: 'COMPLETED',
    progress: { currentQuestionIndex: 0, totalQuestions: 1, isComplete: true },
    metrics: { totalDurationMs: 50000, activeDurationMs: 50000, pausedDurationMs: 0, questionsAnswered: 2, questionsSkipped: 0, averageAnswerDurationMs: 25000 },
    settings: { allowSkip: true, allowPause: true },
    createdAt: '2026-12-13T10:00:00.000Z',
    updatedAt: '2026-12-13T10:02:00.000Z',
  })),
  updateInterviewSession: vi.fn(async (_id: string, updates: any) => {
    const hasUndefined = Object.values(updates).some((v) => v === undefined);
    if (hasUndefined) {
      throw new Error('Unsupported field value: undefined in updateDoc');
    }
    sessionUpdates.push(updates);
  }),
}));

vi.mock('../../src/services/interview/interviewStorageService', () => ({
  getInterviewById: vi.fn(async () => ({
    id: 'int_rep_1',
    userId: 'user_owner',
    role: 'Backend Engineer',
    company: 'PrepPilot',
    questions: [{ id: 'q_1', question: 'How do you design idempotent APIs?' }],
  })),
}));

vi.mock('../../src/services/achievementRuleEngine', () => ({
  achievementRuleEngine: { evaluateAchievementEvent: vi.fn(async () => {}) },
}));

import { generateInterviewReport } from '../../src/services/report/reportGenerationService';
import { retrySessionReport } from '../../src/controllers/interviewReportController';
import { evaluateQuestions } from '../../src/services/report/questionEvaluationService';

function mockRes() {
  const res: any = {};
  res.status = vi.fn(() => res);
  res.json = vi.fn(() => res);
  return res;
}

describe('ReportGenerationService & Retry Controller', () => {
  beforeEach(() => {
    savedReports.length = 0;
    sessionUpdates.length = 0;
    vi.clearAllMocks();
  });

  it('persists report without undefined Firestore fields and includes q_self_intro in evaluation', async () => {
    const session: any = {
      id: 'sess_rep_1',
      interviewId: 'int_rep_1',
      userId: 'user_owner',
      state: 'COMPLETED',
      progress: { currentQuestionIndex: 0, totalQuestions: 1, isComplete: true },
      metrics: { totalDurationMs: 50000, activeDurationMs: 50000, pausedDurationMs: 0, questionsAnswered: 2, questionsSkipped: 0, averageAnswerDurationMs: 25000 },
    };
    const interview: any = {
      id: 'int_rep_1',
      role: 'Backend Engineer',
      questions: [{ id: 'q_1', question: 'How do you design idempotent APIs?' }],
    };

    const report = await generateInterviewReport(session, interview);
    expect(report.sessionId).toBe('sess_rep_1');
    expect(savedReports).toHaveLength(1);
    expect(sessionUpdates).toHaveLength(1);
    expect((evaluateQuestions as any).mock.calls[0][0].map((q: any) => q.id)).toEqual([
      'q_self_intro',
      'q_1',
    ]);
  });

  it('enforces ownership on retrySessionReport and generates missing report for owner', async () => {
    const resForbidden = mockRes();
    await retrySessionReport(
      { params: { sessionId: 'sess_rep_1' }, auth: () => ({ userId: 'other_user' }) } as any,
      resForbidden
    );
    expect(resForbidden.status).toHaveBeenCalledWith(403);

    const resOwner = mockRes();
    await retrySessionReport(
      { params: { sessionId: 'sess_rep_1' }, auth: () => ({ userId: 'user_owner' }) } as any,
      resOwner
    );
    expect(resOwner.json).toHaveBeenCalledWith(
      expect.objectContaining({ sessionId: 'sess_rep_1' })
    );
  });
});

