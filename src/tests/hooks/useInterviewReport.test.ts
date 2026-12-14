// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useInterviewReport } from '../../hooks/useInterviewReport';

vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({ getToken: vi.fn().mockResolvedValue('clerk-report-jwt') }),
}));

describe('useInterviewReport - Auth & Retry Recovery', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sends Authorization Bearer token when fetching report and supports retryReport recovery', async () => {
    let callCount = 0;
    globalThis.fetch = vi.fn().mockImplementation(async (url: string, init?: RequestInit) => {
      callCount += 1;
      expect((init?.headers as Record<string, string>)?.Authorization).toBe('Bearer clerk-report-jwt');

      if (callCount === 1) {
        return {
          ok: false,
          status: 500,
          json: async () => ({ error: 'Temporary AI evaluation timeout' }),
        };
      }
      if (url.includes('/retry')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            id: 'rep_1',
            sessionId: 'sess_1',
            overallEvaluation: { overallScore: 84, summary: 'Strong technical depth.' },
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }) as any;

    const { result } = renderHook(() => useInterviewReport('sess_1'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });
    expect(result.current.error).toBe('Temporary AI evaluation timeout');
    expect(result.current.report).toBeNull();

    await act(async () => {
      await result.current.retryReport();
    });

    expect(result.current.error).toBeNull();
    expect(result.current.report?.id).toBe('rep_1');
  });
});

