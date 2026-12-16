import {
  DEFAULT_INTERVIEW_DURATION_MINUTES,
  DEFAULT_INTERVIEW_TIER,
  INTERVIEW_TIER_DURATION_MAP,
  type InterviewDurationMinutes,
  type InterviewTier,
  getDurationForTier,
  getTierForDuration,
} from '../../types/interview';

export interface ResolvedInterviewConfig {
  interviewTier: InterviewTier;
  durationMinutes: InterviewDurationMinutes;
}

export class InterviewConfigValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InterviewConfigValidationError';
  }
}

const VALID_DURATIONS = new Set<number>([15, 30, 45]);
const VALID_TIERS = new Set<string>(Object.keys(INTERVIEW_TIER_DURATION_MAP));

/**
 * Validates and resolves interviewTier and durationMinutes, applying the 30-minute
 * Standard Interview default for legacy requests that omit both fields.
 */
export function resolveInterviewConfiguration(input: {
  durationMinutes?: unknown;
  interviewTier?: unknown;
}): ResolvedInterviewConfig {
  const { durationMinutes, interviewTier } = input;

  if (interviewTier !== undefined && interviewTier !== null) {
    if (typeof interviewTier !== 'string' || !VALID_TIERS.has(interviewTier)) {
      throw new InterviewConfigValidationError(
        'Invalid interviewTier. Supported values: QUICK_SCREENING, STANDARD, ADVANCED_TECHNICAL.'
      );
    }
  }

  if (durationMinutes !== undefined && durationMinutes !== null) {
    if (typeof durationMinutes !== 'number' || !VALID_DURATIONS.has(durationMinutes)) {
      throw new InterviewConfigValidationError(
        'Invalid durationMinutes. Supported values: 15, 30, 45.'
      );
    }
  }

  const hasTier = typeof interviewTier === 'string';
  const hasDuration = typeof durationMinutes === 'number';

  if (hasTier && hasDuration) {
    const typedTier = interviewTier as InterviewTier;
    const typedDuration = durationMinutes as InterviewDurationMinutes;
    if (getDurationForTier(typedTier) !== typedDuration) {
      throw new InterviewConfigValidationError(
        `Mismatched interviewTier (${typedTier}) and durationMinutes (${typedDuration}).`
      );
    }
    return { interviewTier: typedTier, durationMinutes: typedDuration };
  }

  if (hasTier) {
    const typedTier = interviewTier as InterviewTier;
    return {
      interviewTier: typedTier,
      durationMinutes: getDurationForTier(typedTier),
    };
  }

  if (hasDuration) {
    const typedDuration = durationMinutes as InterviewDurationMinutes;
    return {
      interviewTier: getTierForDuration(typedDuration),
      durationMinutes: typedDuration,
    };
  }

  return {
    interviewTier: DEFAULT_INTERVIEW_TIER,
    durationMinutes: DEFAULT_INTERVIEW_DURATION_MINUTES,
  };
}

/**
 * Derives a default seed question count when a client relies on duration-based planning
 * without specifying an explicit totalQuestions count.
 */
export function getDefaultSeedQuestionCount(durationMinutes: InterviewDurationMinutes): number {
  if (durationMinutes === 15) return 3;
  if (durationMinutes === 45) return 6;
  return 5;
}

