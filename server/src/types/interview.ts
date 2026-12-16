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
  /** True when stage may be compressed or skipped if earlier stages require more time (e.g. 15m screening). */
  optional?: boolean;
}

const MINUTE_MS = 60_000;

export const INTERVIEW_STAGE_BUDGETS: Record<InterviewDurationMinutes, InterviewStageBudget[]> = {
  15: [
    {
      stageId: "WELCOME_INTRO",
      label: "Welcome & Self-Introduction",
      order: 1,
      minMs: 1 * MINUTE_MS,
      targetMs: 2 * MINUTE_MS,
      maxMs: 3 * MINUTE_MS,
    },
    {
      stageId: "RESUME_DEEP_DIVE",
      label: "Resume Deep Dive",
      order: 2,
      minMs: 3 * MINUTE_MS,
      targetMs: 4 * MINUTE_MS,
      maxMs: 5 * MINUTE_MS,
    },
    {
      stageId: "ROLE_TECHNICAL",
      label: "Role-Specific Technical",
      order: 3,
      minMs: 3 * MINUTE_MS,
      targetMs: 4 * MINUTE_MS,
      maxMs: 5 * MINUTE_MS,
    },
    {
      stageId: "PRACTICAL_PROBLEM_SOLVING",
      label: "Practical Problem-Solving",
      order: 4,
      minMs: 0,
      targetMs: 2 * MINUTE_MS,
      maxMs: 3 * MINUTE_MS,
      optional: true,
    },
    {
      stageId: "BEHAVIORAL",
      label: "Behavioral Assessment",
      order: 5,
      minMs: 1 * MINUTE_MS,
      targetMs: 1.5 * MINUTE_MS,
      maxMs: 2 * MINUTE_MS,
    },
    {
      stageId: "CANDIDATE_QA_OUTRO",
      label: "Candidate Questions & Outro",
      order: 6,
      minMs: 1 * MINUTE_MS,
      targetMs: 1.5 * MINUTE_MS,
      maxMs: 2 * MINUTE_MS,
    },
  ],
  30: [
    {
      stageId: "WELCOME_INTRO",
      label: "Welcome & Self-Introduction",
      order: 1,
      minMs: 2 * MINUTE_MS,
      targetMs: 3 * MINUTE_MS,
      maxMs: 4 * MINUTE_MS,
    },
    {
      stageId: "RESUME_DEEP_DIVE",
      label: "Resume Deep Dive",
      order: 2,
      minMs: 4 * MINUTE_MS,
      targetMs: 6 * MINUTE_MS,
      maxMs: 8 * MINUTE_MS,
    },
    {
      stageId: "ROLE_TECHNICAL",
      label: "Role-Specific Technical",
      order: 3,
      minMs: 5 * MINUTE_MS,
      targetMs: 7 * MINUTE_MS,
      maxMs: 9 * MINUTE_MS,
    },
    {
      stageId: "PRACTICAL_PROBLEM_SOLVING",
      label: "Practical Problem-Solving",
      order: 4,
      minMs: 4 * MINUTE_MS,
      targetMs: 6 * MINUTE_MS,
      maxMs: 8 * MINUTE_MS,
    },
    {
      stageId: "BEHAVIORAL",
      label: "Behavioral Assessment",
      order: 5,
      minMs: 3 * MINUTE_MS,
      targetMs: 4 * MINUTE_MS,
      maxMs: 5 * MINUTE_MS,
    },
    {
      stageId: "CANDIDATE_QA_OUTRO",
      label: "Candidate Questions & Outro",
      order: 6,
      minMs: 2 * MINUTE_MS,
      targetMs: 4 * MINUTE_MS,
      maxMs: 5 * MINUTE_MS,
    },
  ],
  45: [
    {
      stageId: "WELCOME_INTRO",
      label: "Welcome & Self-Introduction",
      order: 1,
      minMs: 2 * MINUTE_MS,
      targetMs: 3 * MINUTE_MS,
      maxMs: 4 * MINUTE_MS,
    },
    {
      stageId: "RESUME_DEEP_DIVE",
      label: "Resume Deep Dive",
      order: 2,
      minMs: 6 * MINUTE_MS,
      targetMs: 9 * MINUTE_MS,
      maxMs: 11 * MINUTE_MS,
    },
    {
      stageId: "ROLE_TECHNICAL",
      label: "Role-Specific Technical",
      order: 3,
      minMs: 10 * MINUTE_MS,
      targetMs: 13 * MINUTE_MS,
      maxMs: 16 * MINUTE_MS,
    },
    {
      stageId: "PRACTICAL_PROBLEM_SOLVING",
      label: "Practical Problem-Solving",
      order: 4,
      minMs: 8 * MINUTE_MS,
      targetMs: 11 * MINUTE_MS,
      maxMs: 14 * MINUTE_MS,
    },
    {
      stageId: "BEHAVIORAL",
      label: "Behavioral Assessment",
      order: 5,
      minMs: 3 * MINUTE_MS,
      targetMs: 5 * MINUTE_MS,
      maxMs: 7 * MINUTE_MS,
    },
    {
      stageId: "CANDIDATE_QA_OUTRO",
      label: "Candidate Questions & Outro",
      order: 6,
      minMs: 3 * MINUTE_MS,
      targetMs: 4 * MINUTE_MS,
      maxMs: 5 * MINUTE_MS,
    },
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

export type InterviewSection = "RESUME" | "ROLE" | "COMPANY" | "BEHAVIORAL";

export type InterviewQuestionType =
  | "TECHNICAL"
  | "BEHAVIORAL"
  | "SYSTEM_DESIGN"
  | "CODING"
  | "HR";

export type InterviewDifficulty = "EASY" | "MEDIUM" | "HARD";

export interface InterviewQuestionSource {
  resumeWeight: number;
  roleWeight: number;
  companyWeight: number;
  behavioralWeight: number;
}

export interface InterviewQuestion {
  id?: string;
  section: InterviewSection;
  type: InterviewQuestionType;
  difficulty: InterviewDifficulty;
  question: string;
  expectedTopics: string[];
  skillsEvaluated: string[];
  followUps: string[];
  options?: { id: string; text: string }[];
  correctOptionId?: string;
  explanation?: string;
  estimatedTime?: number; // in minutes
  source?: InterviewQuestionSource;
}

export interface InterviewSettings {
  durationMinutes: number; // e.g. 15, 30, 45
  interviewTier?: InterviewTier;
  totalQuestions: number; // derived or explicitly set
  targetRole: string;
  targetCompany: string;
  jobDescription?: string | null;
  candidateExperienceLevel: "Student" | "Junior" | "Mid" | "Senior" | "Lead";
  interviewType?: "Technical" | "HR" | "Behavioral" | "Mixed" | "MCQ";
  difficulty?: "EASY" | "MEDIUM" | "HARD";
  atsScore?: number; // Optional
}

export interface InterviewMetadata {
  promptVersion: string;
  plannerVersion: string;
  validatorVersion: string;
  profileVersion: string;
  model: string;
  generationTimeMs: number;
  tokenUsage?: {
    promptTokens: number;
    completionTokens: number;
    totalTokens: number;
  };
  questionDistribution: {
    resume: number;
    role: number;
    company: number;
    behavioral: number;
  };
  resumeHash: string;
  createdAt: string;
}

export interface InterviewAnalytics {
  resumeCoveragePercent: number;
  skillCoveragePercent: number;
  difficultyAlignmentPercent: number;
  roleAlignmentPercent: number;
  companyAlignmentPercent: number;
  questionDiversityPercent: number;
}

export interface Interview {
  id?: string;
  userId?: string;
  resumeId: string | null;
  company: string;
  role: string;
  difficulty: "EASY" | "MEDIUM" | "HARD" | "MIXED";
  settings: InterviewSettings;
  metadata: InterviewMetadata;
  blueprint?: any; // Will be InterviewBlueprint
  stagePlan?: InterviewStageBudget[];
  coverage?: any;
  analytics?: InterviewAnalytics;
  questions: InterviewQuestion[];
}

export interface InterviewGenerationResponse {
  title: string;
  estimatedDuration: number;
  questions: Omit<InterviewQuestion, "id" | "source">[];
}
