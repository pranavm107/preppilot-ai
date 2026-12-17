import { InterviewReport, EvidenceSummary } from "../../types/interviewReport";
import { Interview } from "../../types/interview";
import { InterviewSession, SessionAnswer } from "../../types/interviewSession";
import { evaluateQuestions, summarizeInterviewEvidence } from "./questionEvaluationService";
import { analyzeStrengths } from "./strengthAnalysisService";
import { analyzeWeaknesses } from "./weaknessAnalysisService";
import { generateRecommendations } from "./recommendationService";
import { calculateScores } from "./scoringEngine";
import { saveReport, getReportBySessionId } from "./reportStorageService";
import { generateReportSummaryAndVerdict } from "./aiSummaryService";
import { getSessionTimeline } from "../runtime/eventLogger";
import { SpeechSummary } from "../../types/speech";
import { buildStageAndCompetencyEvaluations } from "./competencyEvaluationService";

const inFlightReports = new Map<string, Promise<InterviewReport>>();

export const generateInterviewReport = async (
  session: InterviewSession,
  interview: Interview
): Promise<InterviewReport> => {
  const existingPromise = inFlightReports.get(session.id);
  if (existingPromise) {
    return existingPromise;
  }

  const runPromise = (async () => {
    // 1. Check if report already exists
    const existingReport = await getReportBySessionId(session.id);
    if (existingReport) {
      return existingReport;
    }

  // 2. Fetch answers (answers are embedded in session in this implementation or fetched from storage)
  const { getAnswersBySession } = await import('../runtime/answerStorageService');
  let answers: SessionAnswer[] = [];
  try {
    answers = await getAnswersBySession(session.id);
  } catch (_e) {
    console.warn("Failed to get answers from getAnswersBySession");
  }
  
  // 2.5 Reconstruct all questions (Self-Intro + Base + Adaptive)
  const allQuestions = [...(interview.questions || [])];
  if (answers.some((a) => a.questionId === 'q_self_intro') && !allQuestions.some((q) => q.id === 'q_self_intro')) {
    allQuestions.unshift({
      id: 'q_self_intro',
      question: 'Could you introduce yourself and walk me through your background?',
      expectedTopics: ['Background', 'Experience', 'Communication'],
      skillsEvaluated: ['Communication'],
      followUps: [],
      difficulty: 'EASY',
      type: 'BEHAVIORAL',
      section: 'BEHAVIORAL',
    });
  }
  try {
    const { getAdaptiveState } = await import('../adaptive/adaptiveStorageService');
    const state = await getAdaptiveState(session.id);
    if (state && state.followUpHistory) {
      state.followUpHistory.forEach(f => {
        if (f.followUpId) {
           allQuestions.push({
             id: f.followUpId,
             question: f.followUpQuestion,
             expectedTopics: [f.followUpType || 'Adaptive Follow-up'], 
             skillsEvaluated: [f.followUpType || 'Adaptive Follow-up'], 
             followUps: [],
             difficulty: 'MEDIUM',
             type: 'TECHNICAL',
             section: 'ROLE'
           });
        }
      });
    }
  } catch (e) {
    console.warn("Failed to fetch adaptive state for report generation");
  }

  // 3. Evaluate Questions (Batched via Central AI Gateway)
  const questionEvaluations = await evaluateQuestions(allQuestions, answers, session.userId);
  const evidenceSummary = summarizeInterviewEvidence(questionEvaluations);
  
  // 4. Calculate Scores
  const scores = calculateScores(questionEvaluations);
  
  // 5. Analyze Strengths and Weaknesses
  const strengths = evidenceSummary.level === 'INSUFFICIENT_EVIDENCE' ? [] : analyzeStrengths(questionEvaluations);
  const weaknesses = evidenceSummary.level === 'INSUFFICIENT_EVIDENCE' ? [] : analyzeWeaknesses(questionEvaluations);
  
  const experienceLevel = interview.settings?.candidateExperienceLevel || 'Mid-Level';

  // 6. Generate Recommendations (via Central AI Gateway)
  const { skillsAnalysis, recommendations, improvementPlan } = await generateRecommendations(
    strengths, 
    weaknesses, 
    interview.role, 
    experienceLevel,
    session.userId,
    evidenceSummary,
    scores.overallEvaluation.overallScore
  );

  // 7. Generate Summary and Hiring Verdict (via Central AI Gateway)
  const { summary, hiringRecommendation } = await generateReportSummaryAndVerdict(
    scores.overallEvaluation.overallScore,
    scores.overallEvaluation.technicalScore,
    scores.overallEvaluation.communicationScore,
    scores.overallEvaluation.behavioralScore,
    scores.overallEvaluation.problemSolvingScore,
    strengths,
    weaknesses,
    interview.role,
    experienceLevel,
    session.userId,
    evidenceSummary
  );
  
  scores.overallEvaluation.summary = summary;
  
  // 8. Fetch Timeline
  const timeline = await getSessionTimeline(session.id);
  
  let atsReadiness;
  if (interview.settings?.atsScore !== undefined) {
    const overallEmployability = Math.round((interview.settings.atsScore * 0.4) + (scores.overallEvaluation.overallScore * 0.6));
    atsReadiness = {
      resumeScore: interview.settings.atsScore,
      interviewScore: scores.overallEvaluation.overallScore,
      overallEmployability
    };
  }

  // 10. Fetch Speech Analytics
  const { getSessionSpeechSummary } = await import('../speech/speechStorageService');
  const speechAnalytics = await getSessionSpeechSummary(session.id);
  let speechSummary: SpeechSummary | undefined = undefined;
  
  if (speechAnalytics) {
    speechSummary = {
      overallCommunicationScore: speechAnalytics.averageCommunicationScore,
      averageFluency: speechAnalytics.averageFluency,
      averageGrammar: speechAnalytics.averageGrammar,
      averageVocabulary: speechAnalytics.averageVocabulary,
      averagePronunciation: speechAnalytics.averagePronunciation,
      averagePace: speechAnalytics.averagePace,
      totalFillerWords: speechAnalytics.averageFillers,
      topRecommendations: speechAnalytics.recommendations
    };
  }

  // 11. Assemble Report
  const { durationMinutes, stageEvaluations, competencyBreakdown } =
    buildStageAndCompetencyEvaluations({
      session,
      interview,
      allQuestions,
      questionEvaluations,
      answers,
    });

  const reportId = `rep_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
  
  const report: InterviewReport = validateAndNormalizeReportConsistency(
    {
      id: reportId,
      sessionId: session.id,
      interviewId: interview.id!,
      userId: session.userId,
      generatedAt: new Date().toISOString(),
      evidenceSummary,
      durationMinutes,
      stageEvaluations,
      competencyBreakdown,

      overallEvaluation: scores.overallEvaluation,
      technicalEvaluation: scores.technicalEvaluation,
      communicationEvaluation: scores.communicationEvaluation,
      behavioralEvaluation: scores.behavioralEvaluation,

      hiringRecommendation,
      ...(atsReadiness ? { atsReadiness } : {}),
      ...(speechSummary ? { speechSummary } : {}),
      timeline,

      strengths,
      weaknesses,
      skillsAnalysis,
      recommendations,
      improvementPlan,

      questionEvaluations,
      version: "1.0",
    },
    evidenceSummary
  );

  // 12. Save Report
  await saveReport(report);

  // 13. Standardize and Update Interview Session Data Model (omit undefined values for Firestore)
  const updatedSessionData = {
    duration: session.metrics?.totalDurationMs ?? 0,
    overallScore: scores.overallEvaluation.overallScore,
    technicalScore: scores.overallEvaluation.technicalScore,
    communicationScore: scores.overallEvaluation.communicationScore,
    behavioralScore: scores.overallEvaluation.behavioralScore,
    confidenceScore: scores.overallEvaluation.confidenceScore,
    problemSolvingScore: scores.overallEvaluation.problemSolvingScore,
    timeManagementScore: scores.overallEvaluation.timeManagementScore,
    questionsAnswered: session.metrics?.questionsAnswered ?? answers.length,
    questionsSkipped: session.metrics?.questionsSkipped ?? 0,
    totalQuestions: session.progress?.totalQuestions ?? allQuestions.length,
    ...(interview.difficulty ? { difficulty: interview.difficulty } : {}),
    speechMetrics: {
      fillerWords: speechAnalytics?.averageFillers || 0,
      fillerRatio: 0,
      silenceDuration: speechAnalytics?.averagePauseDuration || 0,
      silenceRatio: 0,
      speakingSpeed: speechAnalytics?.averagePace || 0
    },
    skillScores: []
  };

  const { updateInterviewSession } = await import('../runtime/sessionStorageService');
  await updateInterviewSession(session.id, updatedSessionData);

  // Trigger achievement evaluation on session completion and score calculation
  try {
    const { achievementRuleEngine } = await import('../achievementRuleEngine');
    const { AchievementEventType } = await import('../../types/achievement');
    await achievementRuleEngine.evaluateAchievementEvent(session.userId, {
      type: AchievementEventType.INTERVIEW_COMPLETED,
      userId: session.userId,
      sourceId: session.id
    });
    if (typeof scores.overallEvaluation.overallScore === 'number') {
      await achievementRuleEngine.evaluateAchievementEvent(session.userId, {
        type: AchievementEventType.INTERVIEW_SCORED,
        userId: session.userId,
        sourceId: session.id,
        score: scores.overallEvaluation.overallScore
      });
    }
  } catch (achErr) {
    console.warn('[ReportGenerationService] Failed to evaluate achievements:', achErr);
  }
  
  return report;
  })();

  inFlightReports.set(session.id, runPromise);
  try {
    return await runPromise;
  } finally {
    inFlightReports.delete(session.id);
  }
};

export function validateAndNormalizeReportConsistency(
  report: InterviewReport,
  evidenceSummary: EvidenceSummary
): InterviewReport {
  const overallScore = report.overallEvaluation.overallScore;

  const normalizedSkills = (report.skillsAnalysis || []).map((skill) => {
    if (evidenceSummary.level === 'INSUFFICIENT_EVIDENCE' || !skill.evidence?.trim()) {
      return {
        ...skill,
        proficiencyLevel: 'Insufficient Evidence' as const,
        evidence: skill.evidence?.trim() || 'No supporting answer evidence recorded.',
      };
    }
    if (overallScore < 65 && (skill.proficiencyLevel === 'Advanced' || skill.proficiencyLevel === 'Expert')) {
      return {
        ...skill,
        proficiencyLevel: (overallScore < 40 ? 'Beginner' : 'Intermediate') as 'Beginner' | 'Intermediate',
      };
    }
    return skill;
  });

  let normalizedHiring = report.hiringRecommendation;
  if (evidenceSummary.level === 'INSUFFICIENT_EVIDENCE') {
    normalizedHiring = {
      verdict: 'Needs More Evidence',
      rating: 0,
      reasons:
        normalizedHiring?.reasons?.length
          ? normalizedHiring.reasons
          : [`${evidenceSummary.answeredCount} of ${evidenceSummary.totalQuestions} questions had meaningful responses.`],
    };
  }

  const normalizedCompetencies = (report.competencyBreakdown || []).map((comp) => {
    if (comp.status === 'NOT_ASSESSED' || comp.status === 'INSUFFICIENT_EVIDENCE') {
      return { ...comp, score: null };
    }
    return comp;
  });

  return {
    ...report,
    evidenceSummary,
    ...(report.competencyBreakdown ? { competencyBreakdown: normalizedCompetencies } : {}),
    skillsAnalysis: normalizedSkills,
    hiringRecommendation: normalizedHiring,
    strengths: evidenceSummary.level === 'INSUFFICIENT_EVIDENCE' ? [] : report.strengths,
  };
}
