export type TestCaseResultStatus =
  | "PASSED"
  | "FAILED"
  | "RUNTIME_ERROR"
  | "TIMEOUT"
  | "MEMORY_LIMIT_EXCEEDED"
  | "OUTPUT_LIMIT_EXCEEDED"
  | "EXECUTION_ERROR";

export type SubmissionStatus =
  | "ACCEPTED"
  | "WRONG_ANSWER"
  | "RUNTIME_ERROR"
  | "TIMEOUT"
  | "MEMORY_LIMIT_EXCEEDED"
  | "OUTPUT_LIMIT_EXCEEDED"
  | "EXECUTION_ERROR";

export interface TestCaseResult {
  testCaseId: string;
  status: TestCaseResultStatus;
  executionTimeMs: number | null;
  actualOutput?: string;
  expectedOutput?: string;
  input?: string;
  error?: string;
  isHidden: boolean;
}

export interface SubmissionResult {
  status: SubmissionStatus;
  passedTests: number;
  totalTests: number;
  score: number;
  executionTimeMs: number;
  language: string;
  testResults: TestCaseResult[];
}

// Interview Evidence & Evaluation Contracts (mirrored from server/src/types/interviewReport.ts)
import type { InterviewStageId } from "./interview";

export type EvidenceStatus =
  | "SUFFICIENT_EVIDENCE"
  | "PARTIAL_EVIDENCE"
  | "INSUFFICIENT_EVIDENCE"
  | "UNANSWERED"
  | "SKIPPED"
  | "TRANSCRIPTION_FAILURE";

export type CompetencyKey =
  | "SELF_INTRODUCTION"
  | "RESUME_KNOWLEDGE"
  | "TECHNICAL_KNOWLEDGE"
  | "PROBLEM_SOLVING"
  | "COMMUNICATION"
  | "BEHAVIORAL"
  | "ROLE_READINESS";

export type CompetencyAssessmentStatus =
  | "SUFFICIENT_EVIDENCE"
  | "PARTIAL_EVIDENCE"
  | "INSUFFICIENT_EVIDENCE"
  | "NOT_ASSESSED";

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
  status: "ASSESSED" | "PARTIAL" | "NOT_ASSESSED";
  durationMs: number;
  targetMs: number;
  score: number | null;
  summary: string;
  evidenceStatus: EvidenceStatus | "NOT_ASSESSED";
}
