import type { InterviewSession } from './interviewSession';

export type ConversationPhase =
  | 'PREPARING'
  | 'WELCOME'
  | 'WAITING_FOR_READY'
  | 'SELF_INTRO'
  | 'AI_SPEAKING'
  | 'LISTENING'
  | 'PROCESSING'
  | 'FOLLOW_UP'
  | 'NEXT_QUESTION'
  | 'COMPLETING'
  | 'EVALUATING'
  | 'COMPLETED'
  | 'PAUSED'
  | 'ERROR';

export interface ConversationTurnEntry {
  turnId: string;
  role: 'ai' | 'candidate';
  phase: ConversationPhase;
  text: string;
  questionId?: string;
  isFollowUp?: boolean;
  timestamp: string;
}

export interface ConversationState {
  phase: ConversationPhase;
  previousPhase?: ConversationPhase;
  currentQuestionId: string | null;
  currentQuestionText: string | null;
  currentQuestionIsFollowUp: boolean;
  askedQuestionIds: string[];
  followUpCountForCurrentQuestion: number;
  lastAiText: string;
  lastProcessedTurnId?: string;
  history: ConversationTurnEntry[];
  updatedAt: string;
}

export type ConversationalTurnAction =
  | 'INIT'
  | 'USER_RESPONSE'
  | 'REPEAT'
  | 'PAUSE'
  | 'RESUME'
  | 'END';

export interface ConversationalTurnRequest {
  action: ConversationalTurnAction;
  transcript?: string;
  turnId?: string;
  answerStartTime?: string;
  wordCount?: number;
}

export interface ConversationalTurnResponse {
  sessionId: string;
  phase: ConversationPhase;
  aiText: string;
  audioBase64: string | null;
  ttsAvailable: boolean;
  currentQuestion: {
    id: string;
    question: string;
    isFollowUp: boolean;
    index: number;
    total: number;
  } | null;
  progress: {
    questionsAsked: number;
    totalQuestions: number;
    isComplete: boolean;
  };
  reportPending: boolean;
  idempotentReplay: boolean;
  session: InterviewSession;
}

