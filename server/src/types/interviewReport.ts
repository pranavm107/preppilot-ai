import type { InterviewDurationMinutes, InterviewStageId } from './interview';
import type { SessionEvent } from './interviewSession';
import type { SpeechSummary } from './speech';

export type EvidenceStatus =
  | 'SUFFICIENT_EVIDENCE'
  | 'PARTIAL_EVIDENCE'
  | 'INSUFFICIENT_EVIDENCE'
  | 'UNANSWERED'
  | 'SKIPPED'
  | 'TRANSCRIPTION_FAILURE';

export type CompetencyKey =
  | 'SELF_INTRODUCTION'
  | 'RESUME_KNOWLEDGE'
  | 'TECHNICAL_KNOWLEDGE'
  | 'PROBLEM_SOLVING'
  | 'COMMUNICATION'
  | 'BEHAVIORAL'
  | 'ROLE_READINESS';

export type CompetencyAssessmentStatus =
  | 'SUFFICIENT_EVIDENCE'
  | 'PARTIAL_EVIDENCE'
  | 'INSUFFICIENT_EVIDENCE'
  | 'NOT_ASSESSED';

export interface CompetencyEvidenceItem {
  questionId: string;
  stageId?: InterviewStageId;
  claim: string;
  verbatimQuote: string;
  depthScore: number;
  timestamp: string;
}

export interface CompetencyEvidenceRecord {
  competency: CompetencyKey;
  label: string;
  status: CompetencyAssessmentStatus;
  score: number | null;
  evidenceItems: CompetencyEvidenceItem[];
}

export interface StageEvaluation {
  stageId: InterviewStageId;
  label: string;
  status: 'ASSESSED' | 'PARTIAL' | 'NOT_ASSESSED';
  durationMs: number;
  targetMs: number;
  score: number | null;
  summary: string;
  evidenceStatus: EvidenceStatus | 'NOT_ASSESSED';
}

export interface QuestionEvaluation {
  questionId: string;
  questionText: string;
  userAnswer: string;
  durationMs: number;
  correctness: number;
  completeness: number;
  technicalDepth: number;
  clarity: number;
  confidence: number;
  feedback: string;
  goodPoints: string[];
  areasForImprovement: string[];
  evidenceStatus?: EvidenceStatus;
}

export interface TechnicalEvaluation {
  score: number;
  strengths: string[];
  weaknesses: string[];
}

export interface CommunicationEvaluation {
  score: number;
  clarity: string;
  conciseness: string;
}

export interface BehaviorEvaluation {
  score: number;
  leadership: string;
  collaboration: string;
}

export interface SkillAnalysis {
  skillName: string;
  proficiencyLevel: "Beginner" | "Intermediate" | "Advanced" | "Expert" | "Insufficient Evidence";
  evidence: string;
}

export interface Recommendation {
  category: "Technical" | "Communication" | "Behavioral" | "General";
  priority: "High" | "Medium" | "Low";
  suggestion: string;
  resourceLinks?: string[];
}

export interface ImprovementPlan {
  shortTerm: string[];
  longTerm: string[];
  recommendedPracticeTopics: string[];
}

export interface OverallEvaluation {
  overallScore: number;
  technicalScore: number;
  communicationScore: number;
  confidenceScore: number;
  behavioralScore: number;
  problemSolvingScore: number;
  timeManagementScore: number;
  summary: string;
}

export interface HiringRecommendation {
  verdict: 'Recommended' | 'Hold' | 'Needs More Evidence' | 'Not Ready';
  rating: number; // 0 (insufficient evidence) or 1 to 5 stars
  reasons: string[];
}

export interface ATSReadiness {
  resumeScore: number;
  interviewScore: number;
  overallEmployability: number;
}

export interface EvidenceSummary {
  level: 'SUFFICIENT_EVIDENCE' | 'PARTIAL_EVIDENCE' | 'INSUFFICIENT_EVIDENCE';
  totalQuestions: number;
  answeredCount: number;
  sufficientCount: number;
  partialCount: number;
  unansweredCount: number;
  skippedCount: number;
  transcriptionFailureCount: number;
}

export interface InterviewReport {
  id: string; // Document ID (reportId)
  sessionId: string;
  interviewId: string;
  userId: string;
  generatedAt: string;
  evidenceSummary?: EvidenceSummary;
  
  overallEvaluation: OverallEvaluation;
  technicalEvaluation: TechnicalEvaluation;
  communicationEvaluation: CommunicationEvaluation;
  behavioralEvaluation: BehaviorEvaluation;
  speechSummary?: SpeechSummary;
  
  hiringRecommendation?: HiringRecommendation;
  atsReadiness?: ATSReadiness;
  timeline?: SessionEvent[];
  
  strengths: string[];
  weaknesses: string[];
  skillsAnalysis: SkillAnalysis[];
  recommendations: Recommendation[];
  improvementPlan: ImprovementPlan;
  
  questionEvaluations: QuestionEvaluation[];
  durationMinutes?: InterviewDurationMinutes;
  stageEvaluations?: StageEvaluation[];
  competencyBreakdown?: CompetencyEvidenceRecord[];
  
  version: string;
}
