export type AITask =
  | 'RESUME_ANALYSIS'
  | 'SMART_SETUP'
  | 'INTERVIEW_QUESTIONS_LEGACY'
  | 'CONVERSATIONAL_ADAPTIVE_TURN'
  | 'FOLLOW_UP_EVALUATION'
  | 'CONVERSATION_MEMORY_EXTRACTION'
  | 'READINESS_CLASSIFICATION'
  | 'REPORT_QUESTION_EVALUATION'
  | 'REPORT_COMPETENCY_EVIDENCE'
  | 'REPORT_RECOMMENDATIONS'
  | 'REPORT_SUMMARY'
  | (string & {});

export type OutputMode = 'text' | 'json';

export interface TokenUsage {
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
}

export interface TaskConfig {
  defaultProvider: string;
  defaultModel: string;
  fallbackModels?: string[];
  fallbackProvider?: string;
  fallbackProviderModel?: string;
  maxTokens: number;
  timeoutMs: number;
  maxRetries: number;
  outputMode: OutputMode;
  temperature?: number;
  cacheable?: boolean;
  cacheTtlMs?: number;
  cacheScope?: 'USER' | 'GLOBAL';
  promptVersion?: string;
  maxConcurrency?: number;
  rateLimitRpm?: number;
  tokenBudgetPerCall?: number;
}

export interface AIGatewayRequest<T = any> {
  task: AITask;
  prompt: string;
  systemPrompt?: string;
  userId?: string | null;
  outputMode?: OutputMode;
  maxTokens?: number;
  timeoutMs?: number;
  maxRetries?: number;
  temperature?: number;
  model?: string;
  provider?: string;
  fallbackProvider?: string;
  fallbackProviderModel?: string;
  validator?: (parsed: any) => T;
  signal?: AbortSignal;
  bypassCache?: boolean;
  cacheScope?: 'USER' | 'GLOBAL';
  promptVersion?: string;
}

export interface AIGatewayResponse<T = any> {
  data: T;
  rawText: string;
  provider: string;
  model: string;
  usage: TokenUsage;
  durationMs: number;
  attempts: number;
  fallbackUsed: boolean;
  cached?: boolean;
  retryCount?: number;
  estimatedCostUsd?: number | null;
}

export type TelemetryEventType =
  | 'LOGICAL_REQUEST'
  | 'CACHE_HIT'
  | 'COALESCED'
  | 'SUCCESS'
  | 'ERROR'
  | 'REJECTED';

export interface TelemetryEvent {
  timestamp: string;
  userId: string;
  task: string;
  provider: string;
  model: string;
  eventType?: TelemetryEventType;
  promptTokens: number | null;
  completionTokens: number | null;
  totalTokens: number | null;
  estimatedCostUsd?: number | null;
  durationMs: number;
  status: 'SUCCESS' | 'ERROR';
  attemptCount: number;
  retryCount?: number;
  fallbackUsed: boolean;
  errorCategory: string | null;
  cacheHit?: boolean;
  coalesced?: boolean;
  rejectionReason?: string | null;
}
