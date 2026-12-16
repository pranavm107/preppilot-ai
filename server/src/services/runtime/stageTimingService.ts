import {
  DEFAULT_INTERVIEW_DURATION_MINUTES,
  getStageBudgetsForDuration,
  type Interview,
  type InterviewStageBudget,
  type InterviewStageId,
} from '../../types/interview';
import type {
  InterviewSession,
  InterviewStageState,
  SessionTimingState,
  StageTransitionReason,
} from '../../types/interviewSession';

const MINUTE_MS = 60_000;

export function getWrapUpThresholdMs(targetDurationMs: number): number {
  return targetDurationMs <= 15 * MINUTE_MS ? 1 * MINUTE_MS : 2 * MINUTE_MS;
}

export function resolveSessionDurationMs(
  session?: Pick<InterviewSession, 'timing' | 'settings'> | null,
  interview?: Pick<Interview, 'settings'> & { duration?: number } | null
): number {
  if (session?.timing?.targetDurationMs && session.timing.targetDurationMs > 0) {
    return session.timing.targetDurationMs;
  }
  const settingsMinutes = interview?.settings?.durationMinutes;
  if (typeof settingsMinutes === 'number' && settingsMinutes > 0) {
    return settingsMinutes * MINUTE_MS;
  }
  if (typeof interview?.duration === 'number' && interview.duration > 0) {
    return interview.duration * MINUTE_MS;
  }
  if (session?.settings?.totalTimeLimitMs && session.settings.totalTimeLimitMs > 0) {
    return session.settings.totalTimeLimitMs;
  }
  return DEFAULT_INTERVIEW_DURATION_MINUTES * MINUTE_MS;
}

export function initializeSessionTiming(
  targetDurationMs: number,
  nowMs: number = Date.now()
): SessionTimingState {
  return {
    targetDurationMs,
    startedAtMs: nowMs,
    lastResumedAtMs: nowMs,
    activeElapsedMs: 0,
    pausedDurationMs: 0,
    remainingMs: targetDurationMs,
    wrapUpThresholdMs: getWrapUpThresholdMs(targetDurationMs),
    serverNowMs: nowMs,
    isOvertime: false,
  };
}

export function computeTimingSnapshot(
  timing: SessionTimingState,
  isPaused: boolean,
  nowMs: number = Date.now()
): SessionTimingState {
  const startedAtMs = timing.startedAtMs ?? nowMs;
  let activeElapsedMs = timing.activeElapsedMs;

  if (!isPaused && typeof timing.lastResumedAtMs === 'number') {
    activeElapsedMs += Math.max(0, nowMs - timing.lastResumedAtMs);
  }

  const totalWallMs = Math.max(activeElapsedMs, nowMs - startedAtMs);
  const pausedDurationMs = isPaused
    ? Math.max(timing.pausedDurationMs, totalWallMs - activeElapsedMs)
    : timing.pausedDurationMs;

  const remainingMs = Math.max(0, timing.targetDurationMs - activeElapsedMs);

  const result: SessionTimingState = {
    ...timing,
    startedAtMs,
    activeElapsedMs,
    pausedDurationMs,
    remainingMs,
    serverNowMs: nowMs,
    isOvertime: activeElapsedMs > timing.targetDurationMs,
  };
  if (isPaused) {
    delete result.lastResumedAtMs;
  } else {
    result.lastResumedAtMs = nowMs;
  }
  return result;
}

export function pauseTiming(
  timing: SessionTimingState,
  nowMs: number = Date.now()
): SessionTimingState {
  const snapshot = computeTimingSnapshot(timing, false, nowMs);
  const paused: SessionTimingState = { ...snapshot };
  delete paused.lastResumedAtMs;
  return paused;
}

export function resumeTiming(
  timing: SessionTimingState,
  nowMs: number = Date.now()
): SessionTimingState {
  const startedAtMs = timing.startedAtMs ?? nowMs;
  const totalWallMs = Math.max(timing.activeElapsedMs, nowMs - startedAtMs);
  const pausedDurationMs = Math.max(timing.pausedDurationMs, totalWallMs - timing.activeElapsedMs);
  const remainingMs = Math.max(0, timing.targetDurationMs - timing.activeElapsedMs);

  return {
    ...timing,
    startedAtMs,
    lastResumedAtMs: nowMs,
    pausedDurationMs,
    remainingMs,
    serverNowMs: nowMs,
    isOvertime: timing.activeElapsedMs > timing.targetDurationMs,
  };
}

export function initializeStageState(
  stagePlan: InterviewStageBudget[],
  nowMs: number = Date.now()
): InterviewStageState {
  const plan = stagePlan.length > 0 ? stagePlan : getStageBudgetsForDuration(DEFAULT_INTERVIEW_DURATION_MINUTES);
  const first = plan[0];
  const nowIso = new Date(nowMs).toISOString();

  return {
    currentStageId: first.stageId,
    currentStageIndex: 0,
    stageStartedAt: nowIso,
    stageElapsedMs: 0,
    stageRemainingMs: first.targetMs,
    minMs: first.minMs,
    targetMs: first.targetMs,
    maxMs: first.maxMs,
    pendingTransition: false,
    completedStages: [],
    stageHistory: [
      {
        stageId: first.stageId,
        startedAt: nowIso,
        elapsedMs: 0,
        targetMs: first.targetMs,
      },
    ],
  };
}

export function refreshStageElapsed(
  stageState: InterviewStageState,
  nowMs: number = Date.now()
): InterviewStageState {
  const stageStartMs = new Date(stageState.stageStartedAt).getTime();
  const stageElapsedMs = Number.isFinite(stageStartMs) ? Math.max(0, nowMs - stageStartMs) : 0;
  const stageRemainingMs = Math.max(0, stageState.targetMs - stageElapsedMs);
  return {
    ...stageState,
    stageElapsedMs,
    stageRemainingMs,
  };
}

export interface StageTransitionEvaluation {
  shouldTransition: boolean;
  nextStageId: InterviewStageId | null;
  reason?: StageTransitionReason;
  skippedStages: InterviewStageId[];
}

/**
 * Evaluates whether the interview should transition to the next stage after a candidate
 * finishes their current turn. Stage budgets are soft targets: an ongoing turn is never
 * cut off mid-sentence, and optional stages may be skipped when remaining time is tight.
 */
export function evaluateStageTransition(params: {
  stageState: InterviewStageState;
  stagePlan: InterviewStageBudget[];
  timing: SessionTimingState;
  turnCountInStage: number;
  evidenceSufficient?: boolean;
  nowMs?: number;
}): StageTransitionEvaluation {
  const {
    stageState,
    stagePlan,
    timing,
    turnCountInStage,
    evidenceSufficient = false,
    nowMs = Date.now(),
  } = params;

  const refreshed = refreshStageElapsed(stageState, nowMs);
  const currentIdx = stagePlan.findIndex((s) => s.stageId === refreshed.currentStageId);
  if (currentIdx === -1 || currentIdx >= stagePlan.length - 1) {
    return { shouldTransition: false, nextStageId: null, skippedStages: [] };
  }

  // 1. Global wrap-up threshold: jump directly to CANDIDATE_QA_OUTRO
  if (
    timing.remainingMs <= timing.wrapUpThresholdMs &&
    refreshed.currentStageId !== 'CANDIDATE_QA_OUTRO'
  ) {
    const outroIdx = stagePlan.findIndex((s) => s.stageId === 'CANDIDATE_QA_OUTRO');
    if (outroIdx > currentIdx) {
      const skipped = stagePlan.slice(currentIdx + 1, outroIdx).map((s) => s.stageId);
      return {
        shouldTransition: true,
        nextStageId: 'CANDIDATE_QA_OUTRO',
        reason: 'WRAP_UP_THRESHOLD',
        skippedStages: skipped,
      };
    }
  }

  const pickNextStage = (): { nextStageId: InterviewStageId; skippedStages: InterviewStageId[] } => {
    const skippedStages: InterviewStageId[] = [];
    for (let i = currentIdx + 1; i < stagePlan.length; i++) {
      const candidate = stagePlan[i];
      if (
        candidate.optional &&
        timing.remainingMs < candidate.targetMs + timing.wrapUpThresholdMs
      ) {
        skippedStages.push(candidate.stageId);
        continue;
      }
      return { nextStageId: candidate.stageId, skippedStages };
    }
    return { nextStageId: stagePlan[stagePlan.length - 1].stageId, skippedStages };
  };

  // 2. Soft max budget reached -> transition after current turn completes
  if (refreshed.stageElapsedMs >= refreshed.maxMs) {
    const { nextStageId, skippedStages } = pickNextStage();
    return {
      shouldTransition: true,
      nextStageId,
      reason: 'TIME_BUDGET_SOFT_CAP',
      skippedStages,
    };
  }

  // 3. Target budget reached with at least 1 exchange in this stage
  if (refreshed.stageElapsedMs >= refreshed.targetMs && turnCountInStage >= 1) {
    const { nextStageId, skippedStages } = pickNextStage();
    return {
      shouldTransition: true,
      nextStageId,
      reason: 'TIME_BUDGET_SOFT_CAP',
      skippedStages,
    };
  }

  // 4. Sufficient evidence gathered and minimum stage time satisfied
  if (evidenceSufficient && refreshed.stageElapsedMs >= refreshed.minMs) {
    const { nextStageId, skippedStages } = pickNextStage();
    return {
      shouldTransition: true,
      nextStageId,
      reason: 'EVIDENCE_MET',
      skippedStages,
    };
  }

  return { shouldTransition: false, nextStageId: null, skippedStages: [] };
}

export function advanceStageState(
  stageState: InterviewStageState,
  stagePlan: InterviewStageBudget[],
  nextStageId: InterviewStageId,
  reason: StageTransitionReason,
  nowMs: number = Date.now()
): InterviewStageState {
  const nowIso = new Date(nowMs).toISOString();
  const refreshed = refreshStageElapsed(stageState, nowMs);
  const nextIdx = stagePlan.findIndex((s) => s.stageId === nextStageId);
  const nextBudget = nextIdx >= 0 ? stagePlan[nextIdx] : stagePlan[stagePlan.length - 1];

  const updatedHistory = refreshed.stageHistory.map((entry, idx) =>
    idx === refreshed.stageHistory.length - 1 && !entry.completedAt
      ? {
          ...entry,
          completedAt: nowIso,
          elapsedMs: refreshed.stageElapsedMs,
          transitionReason: reason,
        }
      : entry
  );

  updatedHistory.push({
    stageId: nextBudget.stageId,
    startedAt: nowIso,
    elapsedMs: 0,
    targetMs: nextBudget.targetMs,
  });

  const completedStages = Array.from(
    new Set([...refreshed.completedStages, refreshed.currentStageId])
  );

  return {
    currentStageId: nextBudget.stageId,
    currentStageIndex: nextIdx >= 0 ? nextIdx : refreshed.currentStageIndex + 1,
    stageStartedAt: nowIso,
    stageElapsedMs: 0,
    stageRemainingMs: nextBudget.targetMs,
    minMs: nextBudget.minMs,
    targetMs: nextBudget.targetMs,
    maxMs: nextBudget.maxMs,
    pendingTransition: false,
    completedStages,
    stageHistory: updatedHistory,
  };
}
