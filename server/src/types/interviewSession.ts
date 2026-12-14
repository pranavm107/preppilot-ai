import type { ConversationState } from './conversationalInterview';

export enum InterviewSessionState {
  CREATED = 'CREATED',
  READY = 'READY',
  STARTED = 'STARTED',
  ASKING = 'ASKING',
  ANSWERING = 'ANSWERING',
  EVALUATING = 'EVALUATING',
  PAUSED = 'PAUSED',
  RESUMED = 'RESUMED',
  COMPLETED = 'COMPLETED',
  CANCELLED = 'CANCELLED',
  FAILED = 'FAILED',
  EXPIRED = 'EXPIRED'
}

export enum QuestionState {
  PENDING = 'PENDING',
  ACTIVE = 'ACTIVE',
  ANSWERED = 'ANSWERED',
  SKIPPED = 'SKIPPED',
  EXPIRED = 'EXPIRED'
}

export interface SessionAnswer {
  id: string;
  sessionId: string;
  questionId: string;
  answerText: string;
  startTime: string; // ISO String
  endTime: string; // ISO String
  durationMs: number;
  wordCount: number;
  questionIndex: number;
  createdAt: string;
  updatedAt: string;
}

export interface SessionMetrics {
  totalDurationMs: number;
  activeDurationMs: number;
  pausedDurationMs: number;
  questionsAnswered: number;
  questionsSkipped: number;
  averageAnswerDurationMs: number;
}

export interface SessionProgress {
  currentQuestionIndex: number;
  totalQuestions: number;
  isComplete: boolean;
}

export interface SessionEvent {
  id: string;
  sessionId: string;
  type: string; // e.g. 'Session Created', 'Interview Started', 'Paused'
  timestamp: string; // ISO String
  questionId?: string;
  metadata?: any;
}

export interface RuntimeSettings {
  allowSkip: boolean;
  allowPause: boolean;
  timeLimitPerQuestionMs?: number;
  totalTimeLimitMs?: number;
}

export interface InterviewSession {
  id: string;
  interviewId: string;
  userId: string;
  state: InterviewSessionState;
  progress: SessionProgress;
  metrics: SessionMetrics;
  settings: RuntimeSettings;
  createdAt: string; // ISO String
  updatedAt: string; // ISO String
  startedAt?: string; // ISO String
  completedAt?: string; // ISO String

  // Standardized analytics fields
  duration?: number;
  overallScore?: number;
  technicalScore?: number;
  communicationScore?: number;
  behavioralScore?: number;
  confidenceScore?: number;
  problemSolvingScore?: number;
  timeManagementScore?: number;
  questionsAnswered?: number;
  questionsSkipped?: number;
  totalQuestions?: number;
  difficulty?: "EASY" | "MEDIUM" | "HARD" | "MIXED";
  speechMetrics?: {
    fillerWords: number;
    fillerRatio: number;
    silenceDuration: number;
    silenceRatio: number;
    speakingSpeed: number;
  };
  skillScores?: {
    skill: string;
    score: number;
  }[];
  conversationState?: ConversationState;
}
