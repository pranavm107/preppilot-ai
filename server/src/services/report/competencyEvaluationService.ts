import {
  DEFAULT_INTERVIEW_DURATION_MINUTES,
  getStageBudgetsForDuration,
  type Interview,
  type InterviewDurationMinutes,
  type InterviewQuestion,
  type InterviewStageId,
} from '../../types/interview';
import type { InterviewSession, SessionAnswer } from '../../types/interviewSession';
import type {
  CompetencyAssessmentStatus,
  CompetencyEvidenceItem,
  CompetencyEvidenceRecord,
  CompetencyKey,
  EvidenceStatus,
  QuestionEvaluation,
  StageEvaluation,
} from '../../types/interviewReport';

export const COMPETENCY_LABELS: Record<CompetencyKey, string> = {
  SELF_INTRODUCTION: 'Self-Introduction & Career Narrative',
  RESUME_KNOWLEDGE: 'Resume & Project Knowledge',
  TECHNICAL_KNOWLEDGE: 'Technical Knowledge',
  PROBLEM_SOLVING: 'Practical Problem Solving',
  COMMUNICATION: 'Communication Skills',
  BEHAVIORAL: 'Behavioral Competencies',
  ROLE_READINESS: 'Role-Specific Readiness',
};

const STAGE_TO_COMPETENCY: Record<InterviewStageId, CompetencyKey> = {
  WELCOME_INTRO: 'SELF_INTRODUCTION',
  RESUME_DEEP_DIVE: 'RESUME_KNOWLEDGE',
  ROLE_TECHNICAL: 'TECHNICAL_KNOWLEDGE',
  PRACTICAL_PROBLEM_SOLVING: 'PROBLEM_SOLVING',
  BEHAVIORAL: 'BEHAVIORAL',
  CANDIDATE_QA_OUTRO: 'ROLE_READINESS',
};

export function normalizeDurationMinutes(
  interview: Pick<Interview, 'settings'> & { duration?: number },
  session?: Pick<InterviewSession, 'timing'>
): InterviewDurationMinutes {
  const fromTiming = session?.timing?.targetDurationMs
    ? Math.round(session.timing.targetDurationMs / 60_000)
    : undefined;
  const candidate = fromTiming || interview.settings?.durationMinutes || interview.duration;
  if (candidate === 15 || candidate === 30 || candidate === 45) {
    return candidate;
  }
  return DEFAULT_INTERVIEW_DURATION_MINUTES;
}

function inferStageForQuestion(
  question: InterviewQuestion | undefined,
  questionId: string,
  answer?: SessionAnswer
): InterviewStageId {
  if (answer?.stageId) return answer.stageId;
  if (questionId === 'q_self_intro') return 'WELCOME_INTRO';
  if (!question) return 'ROLE_TECHNICAL';

  if (question.section === 'RESUME') return 'RESUME_DEEP_DIVE';
  if (question.section === 'BEHAVIORAL' || question.type === 'BEHAVIORAL' || question.type === 'HR') {
    return 'BEHAVIORAL';
  }
  if (question.type === 'SYSTEM_DESIGN' || question.type === 'CODING') {
    return 'PRACTICAL_PROBLEM_SOLVING';
  }
  return 'ROLE_TECHNICAL';
}

function computeQuestionCompositeScore(qEval: QuestionEvaluation): number {
  return Math.round(
    (qEval.correctness +
      qEval.completeness +
      qEval.technicalDepth +
      qEval.clarity +
      qEval.confidence) /
      5
  );
}

function isEvaluableStatus(status?: EvidenceStatus): boolean {
  return status === 'SUFFICIENT_EVIDENCE' || status === 'PARTIAL_EVIDENCE';
}

function deriveGroupStatus(evals: QuestionEvaluation[], stageWasEntered: boolean): CompetencyAssessmentStatus {
  if (evals.length === 0) {
    return stageWasEntered ? 'INSUFFICIENT_EVIDENCE' : 'NOT_ASSESSED';
  }

  const sufficient = evals.filter((e) => e.evidenceStatus === 'SUFFICIENT_EVIDENCE').length;
  const partial = evals.filter((e) => e.evidenceStatus === 'PARTIAL_EVIDENCE').length;
  const transcriptionFailures = evals.filter((e) => e.evidenceStatus === 'TRANSCRIPTION_FAILURE').length;

  if (sufficient > 0) return 'SUFFICIENT_EVIDENCE';
  if (partial > 0) return 'PARTIAL_EVIDENCE';
  // Transcription failure or unanswered/skipped -> never penalize as poor performance
  if (transcriptionFailures > 0 || stageWasEntered) return 'INSUFFICIENT_EVIDENCE';
  return 'NOT_ASSESSED';
}

export function buildStageAndCompetencyEvaluations(params: {
  session: InterviewSession;
  interview: Interview;
  allQuestions: InterviewQuestion[];
  questionEvaluations: QuestionEvaluation[];
  answers: SessionAnswer[];
}): {
  durationMinutes: InterviewDurationMinutes;
  stageEvaluations: StageEvaluation[];
  competencyBreakdown: CompetencyEvidenceRecord[];
} {
  const { session, interview, allQuestions, questionEvaluations, answers } = params;
  const durationMinutes = normalizeDurationMinutes(interview, session);
  const stagePlan = session.stagePlan || interview.stagePlan || getStageBudgetsForDuration(durationMinutes);

  const questionMap = new Map<string, InterviewQuestion>();
  allQuestions.forEach((q, idx) => {
    questionMap.set(q.id || `q_${idx}`, q);
  });

  const answerMap = new Map<string, SessionAnswer>();
  answers.forEach((a) => {
    answerMap.set(a.questionId, a);
  });

  const evalsByStage = new Map<InterviewStageId, QuestionEvaluation[]>();
  for (const stage of stagePlan) {
    evalsByStage.set(stage.stageId, []);
  }

  for (const qEval of questionEvaluations) {
    const q = questionMap.get(qEval.questionId);
    const ans = answerMap.get(qEval.questionId);
    const stageId = inferStageForQuestion(q, qEval.questionId, ans);
    const bucket = evalsByStage.get(stageId) || [];
    bucket.push(qEval);
    evalsByStage.set(stageId, bucket);
  }

  const historyMap = new Map<InterviewStageId, { elapsedMs: number }>();
  for (const h of session.stageState?.stageHistory || []) {
    historyMap.set(h.stageId, { elapsedMs: h.elapsedMs });
  }

  const stageEvaluations: StageEvaluation[] = stagePlan.map((stage) => {
    const stageEvals = evalsByStage.get(stage.stageId) || [];
    const historyEntry = historyMap.get(stage.stageId);
    const stageWasEntered =
      Boolean(historyEntry) ||
      session.stageState?.currentStageId === stage.stageId ||
      (session.stageState?.completedStages || []).includes(stage.stageId) ||
      stageEvals.length > 0;

    const status = deriveGroupStatus(stageEvals, stageWasEntered);
    const evaluable = stageEvals.filter((e) => isEvaluableStatus(e.evidenceStatus));

    const score =
      status === 'NOT_ASSESSED' || status === 'INSUFFICIENT_EVIDENCE' || evaluable.length === 0
        ? null
        : Math.round(
            evaluable.reduce((sum, e) => sum + computeQuestionCompositeScore(e), 0) /
              evaluable.length
          );

    const durationMs =
      historyEntry?.elapsedMs ??
      stageEvals.reduce((sum, e) => sum + (e.durationMs || 0), 0);

    const stageStatus: StageEvaluation['status'] =
      status === 'SUFFICIENT_EVIDENCE'
        ? 'ASSESSED'
        : status === 'PARTIAL_EVIDENCE'
          ? 'PARTIAL'
          : 'NOT_ASSESSED';

    const summary =
      stageStatus === 'NOT_ASSESSED'
        ? durationMinutes === 15
          ? 'Not assessed in 15-minute screening format.'
          : 'Stage was not reached or lacked evaluable response evidence.'
        : `${evaluable.length} evaluable response(s) recorded in ${stage.label}.`;

    return {
      stageId: stage.stageId,
      label: stage.label,
      status: stageStatus,
      durationMs,
      targetMs: stage.targetMs,
      score,
      summary,
      evidenceStatus: status === 'NOT_ASSESSED' ? 'NOT_ASSESSED' : status,
    };
  });

  const buildEvidenceItems = (stageEvals: QuestionEvaluation[], stageId: InterviewStageId): CompetencyEvidenceItem[] =>
    stageEvals
      .filter((e) => isEvaluableStatus(e.evidenceStatus) && (e.userAnswer || '').trim().length > 0)
      .slice(0, 3)
      .map((e) => ({
        questionId: e.questionId,
        stageId,
        claim: e.goodPoints?.[0] || e.feedback || `Response recorded for: ${e.questionText}`,
        verbatimQuote: (e.userAnswer || '').trim().slice(0, 220),
        depthScore: computeQuestionCompositeScore(e),
        timestamp: answerMap.get(e.questionId)?.endTime || session.updatedAt || new Date().toISOString(),
      }));

  // 1-4 & 6: Stage-mapped competencies
  const competencyBreakdown: CompetencyEvidenceRecord[] = [];
  const stageKeys: InterviewStageId[] = [
    'WELCOME_INTRO',
    'RESUME_DEEP_DIVE',
    'ROLE_TECHNICAL',
    'PRACTICAL_PROBLEM_SOLVING',
    'BEHAVIORAL',
  ];

  for (const stageId of stageKeys) {
    const competency = STAGE_TO_COMPETENCY[stageId];
    const stageEval = stageEvaluations.find((s) => s.stageId === stageId);
    const stageEvals = evalsByStage.get(stageId) || [];
    const status: CompetencyAssessmentStatus =
      stageEval?.evidenceStatus === 'NOT_ASSESSED'
        ? 'NOT_ASSESSED'
        : (stageEval?.evidenceStatus as CompetencyAssessmentStatus) || 'NOT_ASSESSED';

    competencyBreakdown.push({
      competency,
      label: COMPETENCY_LABELS[competency],
      status,
      score: status === 'NOT_ASSESSED' || status === 'INSUFFICIENT_EVIDENCE' ? null : (stageEval?.score ?? null),
      evidenceItems: buildEvidenceItems(stageEvals, stageId),
    });
  }

  // 5: Communication Skills (never penalize TRANSCRIPTION_FAILURE)
  const evaluableAll = questionEvaluations.filter((e) => isEvaluableStatus(e.evidenceStatus));
  const commStatus: CompetencyAssessmentStatus =
    evaluableAll.length === 0
      ? 'INSUFFICIENT_EVIDENCE'
      : evaluableAll.some((e) => e.evidenceStatus === 'SUFFICIENT_EVIDENCE')
        ? 'SUFFICIENT_EVIDENCE'
        : 'PARTIAL_EVIDENCE';

  const commScore =
    commStatus === 'INSUFFICIENT_EVIDENCE'
      ? null
      : Math.round(evaluableAll.reduce((sum, e) => sum + e.clarity, 0) / evaluableAll.length);

  competencyBreakdown.push({
    competency: 'COMMUNICATION',
    label: COMPETENCY_LABELS.COMMUNICATION,
    status: commStatus,
    score: commScore,
    evidenceItems: evaluableAll.slice(0, 2).map((e) => ({
      questionId: e.questionId,
      claim: `Clarity score ${e.clarity}/100 across recorded response.`,
      verbatimQuote: (e.userAnswer || '').trim().slice(0, 220),
      depthScore: e.clarity,
      timestamp: answerMap.get(e.questionId)?.endTime || session.updatedAt || new Date().toISOString(),
    })),
  });

  // 7: Role-Specific Readiness
  const assessedScores = competencyBreakdown
    .map((c) => c.score)
    .filter((s): s is number => typeof s === 'number');
  const roleStatus: CompetencyAssessmentStatus =
    assessedScores.length === 0
      ? 'INSUFFICIENT_EVIDENCE'
      : assessedScores.length >= 3
        ? 'SUFFICIENT_EVIDENCE'
        : 'PARTIAL_EVIDENCE';
  const roleScore =
    assessedScores.length === 0
      ? null
      : Math.round(assessedScores.reduce((sum, s) => sum + s, 0) / assessedScores.length);

  competencyBreakdown.push({
    competency: 'ROLE_READINESS',
    label: COMPETENCY_LABELS.ROLE_READINESS,
    status: roleStatus,
    score: roleScore,
    evidenceItems: buildEvidenceItems(evalsByStage.get('CANDIDATE_QA_OUTRO') || [], 'CANDIDATE_QA_OUTRO'),
  });

  return {
    durationMinutes,
    stageEvaluations,
    competencyBreakdown,
  };
}
