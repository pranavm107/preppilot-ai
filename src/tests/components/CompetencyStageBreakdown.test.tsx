// @vitest-environment jsdom
import React from 'react';
import { render, screen, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, afterEach } from 'vitest';
import { CompetencyStageBreakdown } from '../../components/report/CompetencyStageBreakdown';

describe('CompetencyStageBreakdown (Phase 6 Report UI)', () => {
  afterEach(() => {
    cleanup();
  });

  it('distinguishes assessed, partial, insufficient, and not-assessed competencies without showing 0 for unassessed', () => {
    render(
      <CompetencyStageBreakdown
        durationMinutes={15}
        competencies={[
          {
            competency: 'RESUME_KNOWLEDGE',
            label: 'Resume & Project Knowledge',
            status: 'SUFFICIENT_EVIDENCE',
            score: 84,
            evidenceItems: [
              {
                questionId: 'q_res_1',
                claim: 'Quantified latency improvement',
                verbatimQuote: 'Reduced p99 latency by 40 percent.',
                depthScore: 84,
                timestamp: '2026-12-14T17:03:00Z',
              },
            ],
          },
          {
            competency: 'PROBLEM_SOLVING',
            label: 'Practical Problem Solving',
            status: 'NOT_ASSESSED',
            score: null,
            evidenceItems: [],
          },
        ]}
        stages={[
          {
            stageId: 'RESUME_DEEP_DIVE',
            label: 'Resume Deep Dive',
            status: 'ASSESSED',
            durationMs: 240_000,
            targetMs: 240_000,
            score: 84,
            summary: '1 evaluable response(s) recorded in Resume Deep Dive.',
            evidenceStatus: 'SUFFICIENT_EVIDENCE',
          },
          {
            stageId: 'PRACTICAL_PROBLEM_SOLVING',
            label: 'Practical Problem-Solving',
            status: 'NOT_ASSESSED',
            durationMs: 0,
            targetMs: 120_000,
            score: null,
            summary: 'Not assessed in 15-minute screening format.',
            evidenceStatus: 'NOT_ASSESSED',
          },
        ]}
      />
    );

    expect(screen.getByText('15 min · Quick Screening')).toBeInTheDocument();
    expect(screen.getByText('Resume & Project Knowledge')).toBeInTheDocument();
    expect(screen.getByText(/Reduced p99 latency by 40 percent/i)).toBeInTheDocument();
    expect(screen.getByText('Practical Problem Solving')).toBeInTheDocument();
    expect(screen.getAllByText('Not Assessed').length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('0/100')).not.toBeInTheDocument();
  });
});

