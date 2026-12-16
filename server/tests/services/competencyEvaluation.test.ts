import { describe, it, expect } from 'vitest';
import { buildStageAndCompetencyEvaluations } from '../../src/services/report/competencyEvaluationService';
import { validateAndNormalizeReportConsistency } from '../../src/services/report/reportGenerationService';
import { getStageBudgetsForDuration, type Interview, type InterviewQuestion } from '../../src/types/interview';
import { InterviewSessionState, type InterviewSession, type SessionAnswer } from '../../src/types/interviewSession';
import type { InterviewReport, QuestionEvaluation } from '../../src/types/interviewReport';

function makeSession(overrides: Partial<InterviewSession> = {}): InterviewSession {
  return {
    id: 'sess-eval-1',
    interviewId: 'int-eval-1',
    userId: 'user-1',
    state: InterviewSessionState.COMPLETED,
    progress: { currentQuestionIndex: 2, totalQuestions: 3, isComplete: true },
    metrics: {
      totalDurationMs: 900_000,
      activeDurationMs: 850_000,
      pausedDurationMs: 0,
      questionsAnswered: 2,
      questionsSkipped: 0,
      averageAnswerDurationMs: 60_000,
    },
    settings: { allowSkip: false, allowPause: true },
    createdAt: '2026-12-14T17:00:00Z',
    updatedAt: '2026-12-14T17:15:00Z',
    ...overrides,
  };
}

function makeInterview(durationMinutes: 15 | 30 | 45): Interview {
  return {
    id: 'int-eval-1',
    userId: 'user-1',
    resumeId: 'res-1',
    company: 'Acme',
    role: 'Backend Engineer',
    difficulty: 'MEDIUM',
    settings: {
      durationMinutes,
      interviewTier: durationMinutes === 15 ? 'QUICK_SCREENING' : durationMinutes === 45 ? 'ADVANCED_TECHNICAL' : 'STANDARD',
      totalQuestions: 3,
      targetCompany: 'Acme',
      targetRole: 'Backend Engineer',
      candidateExperienceLevel: 'Mid',
    },
    stagePlan: getStageBudgetsForDuration(durationMinutes),
    metadata: {
      promptVersion: '2.0',
      plannerVersion: '2.0',
      validatorVersion: '2.0',
      profileVersion: '2.0',
      model: 'openai/gpt-oss-120b',
      generationTimeMs: 100,
      questionDistribution: { resume: 1, role: 1, company: 0, behavioral: 1 },
      resumeHash: 'hash',
      createdAt: '2026-12-14T17:00:00Z',
    },
    questions: [],
  };
}

describe('Phase 6: Seven-Competency & Duration-Aware Evaluation', () => {
  it('marks unreached stages/competencies as NOT_ASSESSED with score null in 15-minute screening', () => {
    const interview = makeInterview(15);
    const session = makeSession({
      stagePlan: interview.stagePlan,
      stageState: {
        currentStageId: 'ROLE_TECHNICAL',
        currentStageIndex: 2,
        stageStartedAt: '2026-12-14T17:08:00Z',
        stageElapsedMs: 120_000,
        stageRemainingMs: 120_000,
        minMs: 180_000,
        targetMs: 240_000,
        maxMs: 300_000,
        pendingTransition: false,
        completedStages: ['WELCOME_INTRO', 'RESUME_DEEP_DIVE'],
        stageHistory: [
          { stageId: 'WELCOME_INTRO', startedAt: '2026-12-14T17:00:00Z', elapsedMs: 120_000, targetMs: 120_000 },
          { stageId: 'RESUME_DEEP_DIVE', startedAt: '2026-12-14T17:02:00Z', elapsedMs: 240_000, targetMs: 240_000 },
          { stageId: 'ROLE_TECHNICAL', startedAt: '2026-12-14T17:06:00Z', elapsedMs: 240_000, targetMs: 240_000 },
        ],
      },
    });

    const allQuestions: InterviewQuestion[] = [
      { id: 'q_self_intro', section: 'BEHAVIORAL', type: 'BEHAVIORAL', difficulty: 'EASY', question: 'Intro?', expectedTopics: [], skillsEvaluated: [], followUps: [] },
      { id: 'q_res_1', section: 'RESUME', type: 'TECHNICAL', difficulty: 'MEDIUM', question: 'Tell me about your payment project.', expectedTopics: [], skillsEvaluated: [], followUps: [] },
    ];
    const answers: SessionAnswer[] = [
      { id: 'a1', sessionId: 'sess-eval-1', questionId: 'q_self_intro', answerText: 'I am a backend engineer with 5 years of Node.js experience.', startTime: '2026-12-14T17:00:00Z', endTime: '2026-12-14T17:01:00Z', durationMs: 60_000, wordCount: 11, questionIndex: 0, stageId: 'WELCOME_INTRO', createdAt: '2026-12-14T17:01:00Z', updatedAt: '2026-12-14T17:01:00Z' },
      { id: 'a2', sessionId: 'sess-eval-1', questionId: 'q_res_1', answerText: 'I led the payment gateway migration reducing p99 latency by 40 percent.', startTime: '2026-12-14T17:02:00Z', endTime: '2026-12-14T17:03:00Z', durationMs: 60_000, wordCount: 12, questionIndex: 1, stageId: 'RESUME_DEEP_DIVE', createdAt: '2026-12-14T17:03:00Z', updatedAt: '2026-12-14T17:03:00Z' },
    ];
    const questionEvaluations: QuestionEvaluation[] = [
      { questionId: 'q_self_intro', questionText: 'Intro?', userAnswer: answers[0].answerText, durationMs: 60_000, correctness: 80, completeness: 80, technicalDepth: 75, clarity: 85, confidence: 80, feedback: 'Clear intro.', goodPoints: ['Concise narrative'], areasForImprovement: [], evidenceStatus: 'SUFFICIENT_EVIDENCE' },
      { questionId: 'q_res_1', questionText: 'Tell me about your payment project.', userAnswer: answers[1].answerText, durationMs: 60_000, correctness: 85, completeness: 80, technicalDepth: 85, clarity: 85, confidence: 85, feedback: 'Strong ownership.', goodPoints: ['Quantified latency impact'], areasForImprovement: [], evidenceStatus: 'SUFFICIENT_EVIDENCE' },
    ];

    const result = buildStageAndCompetencyEvaluations({
      session,
      interview,
      allQuestions,
      questionEvaluations,
      answers,
    });

    expect(result.durationMinutes).toBe(15);
    expect(result.competencyBreakdown).toHaveLength(7);

    const problemSolving = result.competencyBreakdown.find((c) => c.competency === 'PROBLEM_SOLVING');
    const behavioral = result.competencyBreakdown.find((c) => c.competency === 'BEHAVIORAL');
    expect(problemSolving?.status).toBe('NOT_ASSESSED');
    expect(problemSolving?.score).toBeNull();
    expect(behavioral?.status).toBe('NOT_ASSESSED');
    expect(behavioral?.score).toBeNull();

    const resumeComp = result.competencyBreakdown.find((c) => c.competency === 'RESUME_KNOWLEDGE');
    expect(resumeComp?.status).toBe('SUFFICIENT_EVIDENCE');
    expect(resumeComp?.score).toBeGreaterThan(0);
    expect(resumeComp?.evidenceItems[0]?.verbatimQuote).toContain('payment gateway');
  });

  it('does not penalize TRANSCRIPTION_FAILURE as poor communication and enforces null score on INSUFFICIENT_EVIDENCE', () => {
    const interview = makeInterview(30);
    const session = makeSession({ stagePlan: interview.stagePlan });
    const allQuestions: InterviewQuestion[] = [
      { id: 'q_1', section: 'ROLE', type: 'TECHNICAL', difficulty: 'MEDIUM', question: 'Explain event loop.', expectedTopics: [], skillsEvaluated: [], followUps: [] },
    ];
    const questionEvaluations: QuestionEvaluation[] = [
      { questionId: 'q_1', questionText: 'Explain event loop.', userAnswer: '', durationMs: 5_000, correctness: 0, completeness: 0, technicalDepth: 0, clarity: 0, confidence: 0, feedback: 'Audio transcription unavailable.', goodPoints: [], areasForImprovement: [], evidenceStatus: 'TRANSCRIPTION_FAILURE' },
    ];

    const result = buildStageAndCompetencyEvaluations({
      session,
      interview,
      allQuestions,
      questionEvaluations,
      answers: [],
    });

    const comm = result.competencyBreakdown.find((c) => c.competency === 'COMMUNICATION');
    expect(comm?.status).toBe('INSUFFICIENT_EVIDENCE');
    expect(comm?.score).toBeNull();

    const consistencyChecked = validateAndNormalizeReportConsistency(
      {
        id: 'rep-1',
        sessionId: session.id,
        interviewId: 'int-eval-1',
        userId: 'user-1',
        generatedAt: '2026-12-14T17:15:00Z',
        overallEvaluation: { overallScore: 0, technicalScore: 0, communicationScore: 0, confidenceScore: 0, behavioralScore: 0, problemSolvingScore: 0, timeManagementScore: 0, summary: '' },
        technicalEvaluation: { score: 0, strengths: [], weaknesses: [] },
        communicationEvaluation: { score: 0, clarity: '', conciseness: '' },
        behavioralEvaluation: { score: 0, leadership: '', collaboration: '' },
        strengths: [],
        weaknesses: [],
        skillsAnalysis: [],
        recommendations: [],
        improvementPlan: { shortTerm: [], longTerm: [], recommendedPracticeTopics: [] },
        questionEvaluations,
        competencyBreakdown: result.competencyBreakdown,
        version: '1.0',
      } as InterviewReport,
      {
        level: 'INSUFFICIENT_EVIDENCE',
        totalQuestions: 1,
        answeredCount: 0,
        sufficientCount: 0,
        partialCount: 0,
        unansweredCount: 0,
        skippedCount: 0,
        transcriptionFailureCount: 1,
      }
    );

    expect(consistencyChecked.hiringRecommendation?.verdict).toBe('Needs More Evidence');
    expect(consistencyChecked.competencyBreakdown?.every((c) => c.score === null)).toBe(true);
  });
});

