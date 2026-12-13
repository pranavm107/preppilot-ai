import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../src/services/ai/aiGateway', () => ({
  aiGateway: {
    executeStructured: vi.fn(),
  },
}));

import { aiGateway } from '../../src/services/ai/aiGateway';
import {
  evaluateQuestions,
  summarizeInterviewEvidence,
} from '../../src/services/report/questionEvaluationService';
import { generateRecommendations } from '../../src/services/report/recommendationService';
import { generateReportSummaryAndVerdict } from '../../src/services/report/aiSummaryService';
import { validateAndNormalizeReportConsistency } from '../../src/services/report/reportGenerationService';
import type { InterviewQuestion } from '../../src/types/interview';
import type { SessionAnswer } from '../../src/types/interviewSession';
import type { InterviewReport } from '../../src/types/interviewReport';

const makeQuestions = (count = 5): InterviewQuestion[] =>
  Array.from({ length: count }, (_, i) => ({
    id: `q_${i + 1}`,
    question: `Technical question ${i + 1}`,
    expectedTopics: ['Topic A'],
    skillsEvaluated: ['Python Programming', 'Machine Learning'],
    followUps: [],
    difficulty: 'MEDIUM',
    type: 'TECHNICAL',
    section: 'ROLE',
  }));

const makeAnswer = (questionId: string, answerText: string, index = 0): SessionAnswer => ({
  id: `ans_${questionId}`,
  sessionId: 'sess_cons_1',
  questionId,
  answerText,
  startTime: '2026-12-13T10:00:00.000Z',
  endTime: '2026-12-13T10:00:30.000Z',
  durationMs: 30000,
  wordCount: answerText.split(/\s+/).filter(Boolean).length,
  questionIndex: index,
  createdAt: '2026-12-13T10:00:30.000Z',
  updatedAt: '2026-12-13T10:00:30.000Z',
});

describe('Evaluation Accuracy & Report Consistency', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('1. Completely unanswered interview produces INSUFFICIENT_EVIDENCE, Needs More Evidence verdict, and no Advanced skills', async () => {
    const questions = makeQuestions(5);
    const evaluations = await evaluateQuestions(questions, []);
    const evidence = summarizeInterviewEvidence(evaluations);

    expect(evidence.level).toBe('INSUFFICIENT_EVIDENCE');
    expect(evidence.unansweredCount).toBe(5);
    expect(evaluations.every((e) => e.evidenceStatus === 'UNANSWERED')).toBe(true);

    const rec = await generateRecommendations([], [], 'AI Engineer', 'Mid', 'u1', evidence, 0);
    expect(rec.skillsAnalysis).toEqual([]);

    const summary = await generateReportSummaryAndVerdict(0, 0, 0, 0, 0, [], [], 'AI Engineer', 'Mid', 'u1', evidence);
    expect(summary.summary).toContain('Insufficient candidate responses were available');
    expect(summary.hiringRecommendation.verdict).toBe('Needs More Evidence');
    expect(summary.hiringRecommendation.rating).toBe(0);
    expect(aiGateway.executeStructured).not.toHaveBeenCalled();
  });

  it('2. Partially answered interview (low coverage) yields PARTIAL_EVIDENCE and Needs More Evidence instead of Not Ready', async () => {
    const questions = makeQuestions(5);
    const answers = [
      makeAnswer('q_1', 'We partition Kafka topics by customer ID and use consumer groups for horizontal scaling.', 0),
      makeAnswer('q_2', 'I use PostgreSQL indexes and EXPLAIN ANALYZE to find sequential scans.', 1),
    ];

    (aiGateway.executeStructured as any).mockResolvedValueOnce({
      data: [
        { questionId: 'q_1', correctness: 78, completeness: 75, technicalDepth: 75, clarity: 80, confidence: 80, feedback: 'Solid.', goodPoints: ['Partitioning'], areasForImprovement: [] },
        { questionId: 'q_2', correctness: 76, completeness: 72, technicalDepth: 74, clarity: 78, confidence: 76, feedback: 'Good.', goodPoints: ['Indexing'], areasForImprovement: [] },
      ],
    });

    const evaluations = await evaluateQuestions(questions, answers);
    const evidence = summarizeInterviewEvidence(evaluations);
    expect(evidence.level).toBe('PARTIAL_EVIDENCE');
    expect(evidence.answeredCount).toBe(2);
    expect(evidence.unansweredCount).toBe(3);

    (aiGateway.executeStructured as any).mockResolvedValueOnce({
      data: {
        summary: 'You answered 2 of 5 questions well, but more responses are needed.',
        hiringRecommendation: {
          verdict: 'Not Ready',
          rating: 2,
          reasons: ['Only 2 questions answered.'],
        },
      },
    });

    const summary = await generateReportSummaryAndVerdict(30, 30, 30, 0, 30, ['Partitioning'], [], 'Backend Engineer', 'Mid', 'u1', evidence);
    expect(summary.hiringRecommendation.verdict).toBe('Needs More Evidence');
  });

  it('3. Fully answered interview preserves SUFFICIENT_EVIDENCE, Recommended verdict, and Advanced skills', async () => {
    const questions = makeQuestions(3);
    const answers = questions.map((q, i) =>
      makeAnswer(q.id!, `Detailed technical explanation ${i + 1} covering architecture, tradeoffs, metrics, and edge cases.`, i)
    );

    (aiGateway.executeStructured as any).mockResolvedValueOnce({
      data: questions.map((q) => ({
        questionId: q.id,
        correctness: 90,
        completeness: 88,
        technicalDepth: 88,
        clarity: 90,
        confidence: 88,
        feedback: 'Strong answer.',
        goodPoints: ['Clear tradeoffs'],
        areasForImprovement: [],
      })),
    });

    const evaluations = await evaluateQuestions(questions, answers);
    const evidence = summarizeInterviewEvidence(evaluations);
    expect(evidence.level).toBe('SUFFICIENT_EVIDENCE');

    (aiGateway.executeStructured as any).mockResolvedValueOnce({
      data: {
        skillsAnalysis: [
          { skillName: 'System Design', proficiencyLevel: 'Advanced', evidence: 'Explained partitioning and caching tradeoffs.' },
        ],
        recommendations: [],
        improvementPlan: { shortTerm: [], longTerm: [], recommendedPracticeTopics: [] },
      },
    });

    const rec = await generateRecommendations(['Clear tradeoffs'], [], 'Backend Engineer', 'Senior', 'u1', evidence, 89);
    expect(rec.skillsAnalysis[0].proficiencyLevel).toBe('Advanced');
  });

  it('4 & 5. Distinguishes skipped questions and transcription failures accurately', async () => {
    const questions = makeQuestions(2);
    const answers = [
      makeAnswer('q_1', '[Skipped]', 0),
      makeAnswer('q_2', '[Transcription failed]', 1),
    ];

    const evaluations = await evaluateQuestions(questions, answers);
    expect(evaluations[0].evidenceStatus).toBe('SKIPPED');
    expect(evaluations[0].feedback).toContain('skipped');
    expect(evaluations[1].evidenceStatus).toBe('TRANSCRIPTION_FAILURE');
    expect(evaluations[1].feedback).toContain('transcription');

    const evidence = summarizeInterviewEvidence(evaluations);
    expect(evidence.skippedCount).toBe(1);
    expect(evidence.transcriptionFailureCount).toBe(1);
    expect(evidence.level).toBe('INSUFFICIENT_EVIDENCE');
  });

  it('6 & 7. Consistency validator prevents Advanced skills when overall score < 65 or evidence is insufficient', () => {
    const report: InterviewReport = {
      id: 'rep_1',
      sessionId: 'sess_1',
      interviewId: 'int_1',
      userId: 'u1',
      generatedAt: '2026-12-13T10:00:00.000Z',
      overallEvaluation: {
        overallScore: 2,
        technicalScore: 2,
        communicationScore: 2,
        confidenceScore: 2,
        behavioralScore: 0,
        problemSolvingScore: 2,
        timeManagementScore: 50,
        summary: 'Insufficient candidate responses.',
      },
      technicalEvaluation: { score: 2, strengths: [], weaknesses: [] },
      communicationEvaluation: { score: 2, clarity: '', conciseness: '' },
      behavioralEvaluation: { score: 0, leadership: '', collaboration: '' },
      hiringRecommendation: { verdict: 'Not Ready', rating: 1, reasons: [] },
      strengths: ['Not enough data'],
      weaknesses: [],
      skillsAnalysis: [
        { skillName: 'Machine Learning', proficiencyLevel: 'Advanced', evidence: '' },
        { skillName: 'Python Programming', proficiencyLevel: 'Expert', evidence: 'Mentioned Python' },
      ],
      recommendations: [],
      improvementPlan: { shortTerm: [], longTerm: [], recommendedPracticeTopics: [] },
      questionEvaluations: [],
      version: '1.0',
    };

    const validated = validateAndNormalizeReportConsistency(report, {
      level: 'INSUFFICIENT_EVIDENCE',
      totalQuestions: 5,
      answeredCount: 0,
      sufficientCount: 0,
      partialCount: 0,
      unansweredCount: 5,
      skippedCount: 0,
      transcriptionFailureCount: 0,
    });

    expect(validated.hiringRecommendation?.verdict).toBe('Needs More Evidence');
    expect(validated.hiringRecommendation?.rating).toBe(0);
    expect(validated.strengths).toEqual([]);
    expect(validated.skillsAnalysis.every((s) => s.proficiencyLevel === 'Insufficient Evidence')).toBe(true);
  });
});

