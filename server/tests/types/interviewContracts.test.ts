import { describe, it, expect } from 'vitest';
import {
  DEFAULT_INTERVIEW_DURATION_MINUTES,
  DEFAULT_INTERVIEW_TIER,
  INTERVIEW_STAGE_BUDGETS,
  INTERVIEW_TIER_DURATION_MAP,
  getDurationForTier,
  getStageBudgetsForDuration,
  getTierForDuration,
  type InterviewDurationMinutes,
  type InterviewStageId,
  type InterviewTier,
} from '../../src/types/interview';
import {
  INTERVIEW_STAGE_BUDGETS as FRONTEND_STAGE_BUDGETS,
  INTERVIEW_TIER_DURATION_MAP as FRONTEND_TIER_DURATION_MAP,
} from '../../../src/types/interview';

const EXPECTED_STAGE_ORDER: InterviewStageId[] = [
  'WELCOME_INTRO',
  'RESUME_DEEP_DIVE',
  'ROLE_TECHNICAL',
  'PRACTICAL_PROBLEM_SOLVING',
  'BEHAVIORAL',
  'CANDIDATE_QA_OUTRO',
];

describe('Interview Duration & Stage Contracts', () => {
  it('defines 30 minutes / STANDARD as defaults', () => {
    expect(DEFAULT_INTERVIEW_TIER).toBe('STANDARD');
    expect(DEFAULT_INTERVIEW_DURATION_MINUTES).toBe(30);
  });

  it('maps each InterviewTier to its exact duration and back', () => {
    const pairs: Array<[InterviewTier, InterviewDurationMinutes]> = [
      ['QUICK_SCREENING', 15],
      ['STANDARD', 30],
      ['ADVANCED_TECHNICAL', 45],
    ];

    for (const [tier, duration] of pairs) {
      expect(INTERVIEW_TIER_DURATION_MAP[tier]).toBe(duration);
      expect(getDurationForTier(tier)).toBe(duration);
      expect(getTierForDuration(duration)).toBe(tier);
    }

    expect(getTierForDuration(undefined)).toBe('STANDARD');
    expect(getTierForDuration(999)).toBe('STANDARD');
  });

  it.each<InterviewDurationMinutes>([15, 30, 45])(
    'defines 6 ordered stages summing to %i minutes with valid soft budgets',
    (durationMinutes) => {
      const stages = getStageBudgetsForDuration(durationMinutes);
      expect(stages).toHaveLength(6);
      expect(stages.map((s) => s.stageId)).toEqual(EXPECTED_STAGE_ORDER);
      expect(stages.map((s) => s.order)).toEqual([1, 2, 3, 4, 5, 6]);

      let totalTargetMs = 0;
      for (const stage of stages) {
        expect(stage.minMs).toBeGreaterThanOrEqual(0);
        expect(stage.minMs).toBeLessThanOrEqual(stage.targetMs);
        expect(stage.targetMs).toBeLessThanOrEqual(stage.maxMs);
        totalTargetMs += stage.targetMs;
      }

      expect(totalTargetMs).toBe(durationMinutes * 60_000);
    }
  );

  it('marks PRACTICAL_PROBLEM_SOLVING as optional on 15-minute screening', () => {
    const screening = getStageBudgetsForDuration(15);
    const problemSolving = screening.find((s) => s.stageId === 'PRACTICAL_PROBLEM_SOLVING');
    expect(problemSolving?.optional).toBe(true);
    expect(problemSolving?.minMs).toBe(0);
  });

  it('falls back to 30-minute budgets for missing or unrecognized durations and returns copies', () => {
    const fallback = getStageBudgetsForDuration(undefined);
    expect(fallback).toEqual(INTERVIEW_STAGE_BUDGETS[30]);

    const unrecognized = getStageBudgetsForDuration(25);
    expect(unrecognized).toEqual(INTERVIEW_STAGE_BUDGETS[30]);

    fallback[0].targetMs = 12345;
    expect(INTERVIEW_STAGE_BUDGETS[30][0].targetMs).toBe(180_000);
  });

  it('keeps frontend and backend tier/stage constants in exact sync', () => {
    expect(FRONTEND_TIER_DURATION_MAP).toEqual(INTERVIEW_TIER_DURATION_MAP);
    expect(FRONTEND_STAGE_BUDGETS).toEqual(INTERVIEW_STAGE_BUDGETS);
  });
});

