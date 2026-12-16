import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  advanceStageState,
  computeTimingSnapshot,
  evaluateStageTransition,
  initializeSessionTiming,
  initializeStageState,
  pauseTiming,
  resolveSessionDurationMs,
  resumeTiming,
} from '../../src/services/runtime/stageTimingService';
import { getStageBudgetsForDuration } from '../../src/types/interview';
import {
  decideNextStageTurn,
  isDuplicatePrompt,
} from '../../src/services/adaptive/stageDecisionEngine';
import { aiGateway } from '../../src/services/ai/aiGateway';

describe('Phase 5: Server-Authoritative Timing & Stage Engine', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('resolves 15/30/45m durations and defaults legacy sessions to 30 minutes', () => {
    expect(resolveSessionDurationMs(null, null)).toBe(30 * 60_000);
    expect(resolveSessionDurationMs({ timing: undefined, settings: { allowSkip: false, allowPause: true } }, { settings: { durationMinutes: 15 } as any })).toBe(15 * 60_000);
    expect(resolveSessionDurationMs(null, { settings: { durationMinutes: 45 } as any })).toBe(45 * 60_000);
  });

  it('tracks active elapsed, pause/resume accounting, remaining time, and overtime', () => {
    const t0 = 1_000_000;
    let timing = initializeSessionTiming(30 * 60_000, t0);

    // 5 minutes active
    timing = computeTimingSnapshot(timing, false, t0 + 5 * 60_000);
    expect(timing.activeElapsedMs).toBe(5 * 60_000);
    expect(timing.remainingMs).toBe(25 * 60_000);
    expect(timing.isOvertime).toBe(false);

    // Pause for 10 minutes
    timing = pauseTiming(timing, t0 + 5 * 60_000);
    timing = resumeTiming(timing, t0 + 15 * 60_000);
    expect(timing.activeElapsedMs).toBe(5 * 60_000);
    expect(timing.pausedDurationMs).toBe(10 * 60_000);
    expect(timing.remainingMs).toBe(25 * 60_000);

    // Advance 26 more active minutes -> 31m active -> overtime
    timing = computeTimingSnapshot(timing, false, t0 + 41 * 60_000);
    expect(timing.activeElapsedMs).toBe(31 * 60_000);
    expect(timing.remainingMs).toBe(0);
    expect(timing.isOvertime).toBe(true);
  });

  it('transitions stages on soft cap and skips optional stage on 15m screening when time is tight', () => {
    const plan15 = getStageBudgetsForDuration(15);
    const t0 = 2_000_000;
    let stageState = initializeStageState(plan15, t0);
    // Move to ROLE_TECHNICAL (index 2)
    stageState = advanceStageState(stageState, plan15, 'ROLE_TECHNICAL', 'EVIDENCE_MET', t0 + 120_000);

    // Simulate 15m session with only 2.5 minutes remaining (below PRACTICAL_PROBLEM_SOLVING 2m + 1m wrap-up)
    const timing = {
      ...initializeSessionTiming(15 * 60_000, t0),
      activeElapsedMs: 12.5 * 60_000,
      remainingMs: 2.5 * 60_000,
    };

    const evalRes = evaluateStageTransition({
      stageState,
      stagePlan: plan15,
      timing,
      turnCountInStage: 2,
      nowMs: t0 + 120_000 + 4 * 60_000, // 4m target reached in ROLE_TECHNICAL
    });

    expect(evalRes.shouldTransition).toBe(true);
    expect(evalRes.skippedStages).toContain('PRACTICAL_PROBLEM_SOLVING');
    expect(evalRes.nextStageId).toBe('BEHAVIORAL');
  });

  it('triggers WRAP_UP_THRESHOLD jump to CANDIDATE_QA_OUTRO when remaining <= wrapUpThresholdMs', () => {
    const plan30 = getStageBudgetsForDuration(30);
    const t0 = 3_000_000;
    let stageState = initializeStageState(plan30, t0);
    stageState = advanceStageState(stageState, plan30, 'RESUME_DEEP_DIVE', 'EVIDENCE_MET', t0 + 180_000);

    const timing = {
      ...initializeSessionTiming(30 * 60_000, t0),
      activeElapsedMs: 28.5 * 60_000,
      remainingMs: 1.5 * 60_000,
    };

    const evalRes = evaluateStageTransition({
      stageState,
      stagePlan: plan30,
      timing,
      turnCountInStage: 1,
      nowMs: t0 + 28.5 * 60_000,
    });

    expect(evalRes.shouldTransition).toBe(true);
    expect(evalRes.nextStageId).toBe('CANDIDATE_QA_OUTRO');
    expect(evalRes.reason).toBe('WRAP_UP_THRESHOLD');
  });

  it('prevents duplicate prompts and falls back gracefully when AI Gateway fails', async () => {
    expect(
      isDuplicatePrompt('Explain how Redis handles locking.', [
        'Can you explain how Redis handles locking.',
      ])
    ).toBe(true);

    vi.spyOn(aiGateway, 'executeStructured').mockRejectedValueOnce(new Error('Provider timeout'));

    const res = await decideNextStageTurn({
      targetRole: 'Backend Engineer',
      targetCompany: 'Acme',
      experienceLevel: 'Senior',
      currentStageId: 'ROLE_TECHNICAL',
      shouldTransitionStage: false,
      remainingTimeMs: 15 * 60_000,
      currentQuestionText: 'Tell me about your caching layer.',
      candidateAnswer: 'We used Redis.',
      followUpCountForCurrentQuestion: 2,
      maxFollowUpsPerQuestion: 2,
      recentHistory: [],
      seedQuestionFallback: 'How do you design idempotent payment APIs?',
      askedTexts: ['Tell me about your caching layer.'],
    });

    expect(res.usedFallback).toBe(true);
    expect(res.action).toBe('NEW_QUESTION');
    expect(res.questionOnly).toBe('How do you design idempotent payment APIs?');
  });
});

