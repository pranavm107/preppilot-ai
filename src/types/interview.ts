import { Timestamp } from 'firebase/firestore';

export type InterviewType = "Technical" | "HR" | "Behavioral" | "Mixed" | "MCQ";
export type InterviewDifficulty = "Easy" | "Medium" | "Hard" | "EASY" | "MEDIUM" | "HARD" | "MIXED";
export type ExperienceLevel = "Fresher" | "Junior" | "Mid" | "Senior" | "Student" | "Lead";
export type InterviewStatus = "Draft" | "Ready" | "In Progress" | "Completed" | "Cancelled" | "Paused";
export type QuestionStatus = "pending" | "current" | "answered";

export type InterviewTier = "QUICK_SCREENING" | "STANDARD" | "ADVANCED_TECHNICAL";
export type InterviewDurationMinutes = 15 | 30 | 45;

export const DEFAULT_INTERVIEW_TIER: InterviewTier = "STANDARD";
export const DEFAULT_INTERVIEW_DURATION_MINUTES: InterviewDurationMinutes = 30;

export const INTERVIEW_TIER_DURATION_MAP: Record<InterviewTier, InterviewDurationMinutes> = {
  QUICK_SCREENING: 15,
  STANDARD: 30,
  ADVANCED_TECHNICAL: 45,
};

export type InterviewStageId =
  | "WELCOME_INTRO"
  | "RESUME_DEEP_DIVE"
  | "ROLE_TECHNICAL"
  | "PRACTICAL_PROBLEM_SOLVING"
  | "BEHAVIORAL"
  | "CANDIDATE_QA_OUTRO";

export interface InterviewStageBudget {
  stageId: InterviewStageId;
  label: string;
  order: number;
  minMs: number;
  targetMs: number;
  maxMs: number;
  optional?: boolean;
}

const MINUTE_MS = 60_000;

export const INTERVIEW_STAGE_BUDGETS: Record<InterviewDurationMinutes, InterviewStageBudget[]> = {
  15: [
    { stageId: "WELCOME_INTRO", label: "Welcome & Self-Introduction", order: 1, minMs: 1 * MINUTE_MS, targetMs: 2 * MINUTE_MS, maxMs: 3 * MINUTE_MS },
    { stageId: "RESUME_DEEP_DIVE", label: "Resume Deep Dive", order: 2, minMs: 3 * MINUTE_MS, targetMs: 4 * MINUTE_MS, maxMs: 5 * MINUTE_MS },
    { stageId: "ROLE_TECHNICAL", label: "Role-Specific Technical", order: 3, minMs: 3 * MINUTE_MS, targetMs: 4 * MINUTE_MS, maxMs: 5 * MINUTE_MS },
    { stageId: "PRACTICAL_PROBLEM_SOLVING", label: "Practical Problem-Solving", order: 4, minMs: 0, targetMs: 2 * MINUTE_MS, maxMs: 3 * MINUTE_MS, optional: true },
    { stageId: "BEHAVIORAL", label: "Behavioral Assessment", order: 5, minMs: 1 * MINUTE_MS, targetMs: 1.5 * MINUTE_MS, maxMs: 2 * MINUTE_MS },
    { stageId: "CANDIDATE_QA_OUTRO", label: "Candidate Questions & Outro", order: 6, minMs: 1 * MINUTE_MS, targetMs: 1.5 * MINUTE_MS, maxMs: 2 * MINUTE_MS },
  ],
  30: [
    { stageId: "WELCOME_INTRO", label: "Welcome & Self-Introduction", order: 1, minMs: 2 * MINUTE_MS, targetMs: 3 * MINUTE_MS, maxMs: 4 * MINUTE_MS },
    { stageId: "RESUME_DEEP_DIVE", label: "Resume Deep Dive", order: 2, minMs: 4 * MINUTE_MS, targetMs: 6 * MINUTE_MS, maxMs: 8 * MINUTE_MS },
    { stageId: "ROLE_TECHNICAL", label: "Role-Specific Technical", order: 3, minMs: 5 * MINUTE_MS, targetMs: 7 * MINUTE_MS, maxMs: 9 * MINUTE_MS },
    { stageId: "PRACTICAL_PROBLEM_SOLVING", label: "Practical Problem-Solving", order: 4, minMs: 4 * MINUTE_MS, targetMs: 6 * MINUTE_MS, maxMs: 8 * MINUTE_MS },
    { stageId: "BEHAVIORAL", label: "Behavioral Assessment", order: 5, minMs: 3 * MINUTE_MS, targetMs: 4 * MINUTE_MS, maxMs: 5 * MINUTE_MS },
    { stageId: "CANDIDATE_QA_OUTRO", label: "Candidate Questions & Outro", order: 6, minMs: 2 * MINUTE_MS, targetMs: 4 * MINUTE_MS, maxMs: 5 * MINUTE_MS },
  ],
  45: [
    { stageId: "WELCOME_INTRO", label: "Welcome & Self-Introduction", order: 1, minMs: 2 * MINUTE_MS, targetMs: 3 * MINUTE_MS, maxMs: 4 * MINUTE_MS },
    { stageId: "RESUME_DEEP_DIVE", label: "Resume Deep Dive", order: 2, minMs: 6 * MINUTE_MS, targetMs: 9 * MINUTE_MS, maxMs: 11 * MINUTE_MS },
    { stageId: "ROLE_TECHNICAL", label: "Role-Specific Technical", order: 3, minMs: 10 * MINUTE_MS, targetMs: 13 * MINUTE_MS, maxMs: 16 * MINUTE_MS },
    { stageId: "PRACTICAL_PROBLEM_SOLVING", label: "Practical Problem-Solving", order: 4, minMs: 8 * MINUTE_MS, targetMs: 11 * MINUTE_MS, maxMs: 14 * MINUTE_MS },
    { stageId: "BEHAVIORAL", label: "Behavioral Assessment", order: 5, minMs: 3 * MINUTE_MS, targetMs: 5 * MINUTE_MS, maxMs: 7 * MINUTE_MS },
    { stageId: "CANDIDATE_QA_OUTRO", label: "Candidate Questions & Outro", order: 6, minMs: 3 * MINUTE_MS, targetMs: 4 * MINUTE_MS, maxMs: 5 * MINUTE_MS },
  ],
};

export function getDurationForTier(tier: InterviewTier): InterviewDurationMinutes {
  return INTERVIEW_TIER_DURATION_MAP[tier];
}

export function getTierForDuration(durationMinutes?: number): InterviewTier {
  if (durationMinutes === 15) return "QUICK_SCREENING";
  if (durationMinutes === 45) return "ADVANCED_TECHNICAL";
  return DEFAULT_INTERVIEW_TIER;
}

export function getStageBudgetsForDuration(durationMinutes?: number): InterviewStageBudget[] {
  const normalized: InterviewDurationMinutes =
    durationMinutes === 15 || durationMinutes === 30 || durationMinutes === 45
      ? durationMinutes
      : DEFAULT_INTERVIEW_DURATION_MINUTES;
  return INTERVIEW_STAGE_BUDGETS[normalized].map((stage) => ({ ...stage }));
}

export type StageTransitionReason =
  | "EVIDENCE_MET"
  | "TIME_BUDGET_SOFT_CAP"
  | "WRAP_UP_THRESHOLD"
  | "USER_ENDED";

export interface SessionTimingState {
  targetDurationMs: number;
  startedAtMs?: number;
  lastResumedAtMs?: number;
  activeElapsedMs: number;
  pausedDurationMs: number;
  remainingMs: number;
  wrapUpThresholdMs: number;
  wrapUpTriggeredAt?: string;
  serverNowMs: number;
  isOvertime: boolean;
}

export interface StageHistoryEntry {
  stageId: InterviewStageId;
  startedAt: string;
  completedAt?: string;
  elapsedMs: number;
  targetMs: number;
  transitionReason?: StageTransitionReason;
}

export interface InterviewStageState {
  currentStageId: InterviewStageId;
  currentStageIndex: number;
  stageStartedAt: string;
  stageElapsedMs: number;
  stageRemainingMs: number;
  minMs: number;
  targetMs: number;
  maxMs: number;
  pendingTransition: boolean;
  completedStages: InterviewStageId[];
  stageHistory: StageHistoryEntry[];
}

export type InterviewSessionState =
  | 'CREATED'
  | 'READY'
  | 'STARTED'
  | 'ASKING'
  | 'ANSWERING'
  | 'EVALUATING'
  | 'PAUSED'
  | 'RESUMED'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'FAILED'
  | 'EXPIRED';

// The Immutable Generated Blueprint
export interface Interview {
  id: string;
  userId: string;
  resumeId: string | null;
  title: string;
  company: string;
  role: string;
  interviewType: InterviewType;
  difficulty: InterviewDifficulty;
  experienceLevel: ExperienceLevel;
  language: string;
  duration: number; // legacy format (some fields from Phase 4 still exist)
  totalQuestions: number;
  completedQuestions: number;
  score: number | null;
  feedbackId: string | null;
  currentQuestion: number;
  elapsedSeconds: number;
  aiProvider: string;
  status: InterviewStatus;
  cameraEnabled?: boolean;
  recordingStarted?: boolean;
  recordingCompleted?: boolean;
  videoUrl?: string | null;
  videoSize?: number | null;
  videoDuration?: number | null;
  startedAt: Timestamp | any | null;
  completedAt: Timestamp | any | null;
  createdAt: Timestamp | any;
  updatedAt: Timestamp | any;
  
  // Phase 5 specific fields
  settings?: any;
  metadata?: any;
  questions?: any[]; // Generated questions
  resumeName?: string | null;
  interviewTier?: InterviewTier;
  stagePlan?: InterviewStageBudget[];
}

export interface InterviewQuestion {
  id: string;
  interviewId: string;
  order: number;
  question: string;
  expectedAnswer: string;
  options?: { id: string; text: string }[];
  correctOptionId?: string;
  explanation?: string;
  answer?: string;
  answerDuration?: number;
  score?: number | null;
  feedback?: string | null;
  status?: QuestionStatus;
  userAnswer?: string;
  aiFeedback?: string;
  aiScore?: number;
  answered?: boolean;
  skipped?: boolean;
  duration?: number;
  createdAt?: Timestamp | any;
}

// The Stateful Runtime Session
export interface InterviewSession {
  id: string;
  interviewId: string;
  userId: string;
  state: InterviewSessionState;
  progress: {
    currentQuestionIndex: number;
    totalQuestions: number;
    isComplete: boolean;
  };
  metrics: {
    totalDurationMs: number;
    activeDurationMs: number;
    pausedDurationMs: number;
    questionsAnswered: number;
    questionsSkipped: number;
    averageAnswerDurationMs: number;
  };
  settings: {
    allowSkip: boolean;
    allowPause: boolean;
    timeLimitPerQuestionMs?: number;
    totalTimeLimitMs?: number;
  };
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  completedAt?: string;
  timing?: SessionTimingState;
  stageState?: InterviewStageState;
  stagePlan?: InterviewStageBudget[];
}

export interface SessionAnswer {
  id: string;
  sessionId: string;
  questionId: string;
  answerText: string;
  startTime: string;
  endTime: string;
  durationMs: number;
  wordCount: number;
  questionIndex: number;
  stageId?: InterviewStageId;
  isFollowUp?: boolean;
  parentQuestionId?: string | null;
  turnId?: string;
  createdAt: string;
  updatedAt: string;
}

