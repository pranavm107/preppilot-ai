import { describe, it, expect } from 'vitest';
import {
  getDefaultSeedQuestionCount,
  InterviewConfigValidationError,
  resolveInterviewConfiguration,
} from '../../src/services/interview/interviewConfigValidator';
import { buildStagePlan, planInterview } from '../../src/services/interview/questionPlanner';
import { buildFinalPrompt } from '../../src/services/interview/promptBuilder';
import type { InterviewDurationMinutes, InterviewSettings } from '../../src/types/interview';

describe('Interview Configuration & Stage Planning (Phase 2)', () => {
  it('defaults to STANDARD / 30 minutes for legacy requests omitting both fields', () => {
    expect(resolveInterviewConfiguration({})).toEqual({
      interviewTier: 'STANDARD',
      durationMinutes: 30,
    });
  });

  it('resolves all three supported tiers and durations consistently', () => {
    expect(resolveInterviewConfiguration({ interviewTier: 'QUICK_SCREENING' })).toEqual({
      interviewTier: 'QUICK_SCREENING',
      durationMinutes: 15,
    });
    expect(resolveInterviewConfiguration({ interviewTier: 'STANDARD' })).toEqual({
      interviewTier: 'STANDARD',
      durationMinutes: 30,
    });
    expect(resolveInterviewConfiguration({ interviewTier: 'ADVANCED_TECHNICAL' })).toEqual({
      interviewTier: 'ADVANCED_TECHNICAL',
      durationMinutes: 45,
    });
    expect(resolveInterviewConfiguration({ durationMinutes: 15 })).toEqual({
      interviewTier: 'QUICK_SCREENING',
      durationMinutes: 15,
    });
    expect(resolveInterviewConfiguration({ durationMinutes: 45 })).toEqual({
      interviewTier: 'ADVANCED_TECHNICAL',
      durationMinutes: 45,
    });
  });

  it('rejects invalid durations, invalid tiers, and mismatched tier/duration combinations', () => {
    expect(() => resolveInterviewConfiguration({ durationMinutes: 20 })).toThrow(
      InterviewConfigValidationError
    );
    expect(() => resolveInterviewConfiguration({ durationMinutes: '30' })).toThrow(
      InterviewConfigValidationError
    );
    expect(() => resolveInterviewConfiguration({ interviewTier: 'ULTRA' })).toThrow(
      InterviewConfigValidationError
    );
    expect(() =>
      resolveInterviewConfiguration({
        interviewTier: 'QUICK_SCREENING',
        durationMinutes: 45,
      })
    ).toThrow(InterviewConfigValidationError);
  });

  it('derives appropriate default seed question counts per duration', () => {
    expect(getDefaultSeedQuestionCount(15)).toBe(3);
    expect(getDefaultSeedQuestionCount(30)).toBe(5);
    expect(getDefaultSeedQuestionCount(45)).toBe(6);
  });

  it.each<InterviewDurationMinutes>([15, 30, 45])(
    'builds a 6-stage plan for %i-minute interviews using resume & JD context',
    (durationMinutes) => {
      const settings: InterviewSettings = {
        durationMinutes,
        interviewTier:
          durationMinutes === 15
            ? 'QUICK_SCREENING'
            : durationMinutes === 45
              ? 'ADVANCED_TECHNICAL'
              : 'STANDARD',
        totalQuestions: getDefaultSeedQuestionCount(durationMinutes),
        targetRole: 'Senior Backend Engineer',
        targetCompany: 'Acme Corp',
        jobDescription: 'Build distributed Node.js and PostgreSQL services at scale.',
        candidateExperienceLevel: 'Senior',
        interviewType: 'Technical',
        difficulty: 'HARD',
      };

      const structuredResume = {
        skills: ['Node.js', 'TypeScript', 'PostgreSQL'],
        projects: [{ name: 'Payment Gateway', description: 'High-throughput API' }],
        experience: [{ company: 'FinTech Co', role: 'Backend Engineer' }],
      };

      const stagePlan = buildStagePlan(settings, structuredResume);
      expect(stagePlan).toHaveLength(6);
      expect(stagePlan.reduce((sum, s) => sum + s.targetMs, 0)).toBe(durationMinutes * 60_000);

      if (durationMinutes === 15) {
        const problemSolving = stagePlan.find((s) => s.stageId === 'PRACTICAL_PROBLEM_SOLVING');
        expect(problemSolving?.optional).toBe(true);
        expect(problemSolving?.minMs).toBe(0);
      }

      const blueprint = planInterview(settings, structuredResume);
      expect(blueprint.duration).toBe(durationMinutes);
      expect(blueprint.stagePlan).toEqual(stagePlan);
      expect(blueprint.resumeCoverage.targetProjects).toContain('Payment Gateway');

      const prompt = buildFinalPrompt(settings, blueprint, structuredResume);
      expect(prompt).toContain('JOB DESCRIPTION CONTEXT:');
      expect(prompt).toContain('distributed Node.js and PostgreSQL services');
    }
  );
});

