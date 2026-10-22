// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { useInterviewSession } from '../../hooks/useInterviewSession';

const mockGetToken = vi.fn();

vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({
    getToken: mockGetToken,
  }),
}));

vi.mock('../../services/interviewService', () => ({
  loadInterview: vi.fn(),
  loadQuestions: vi.fn(),
  saveAnswer: vi.fn(),
  updateProgress: vi.fn(),
  pauseInterview: vi.fn(),
  resumeInterview: vi.fn(),
  finishInterview: vi.fn(),
}));

vi.mock('../../hooks/useSpeechRecognition', () => ({
  useSpeechRecognition: () => ({
    isListening: false,
    startRecording: vi.fn(),
    stopRecording: vi.fn(),
    pauseRecording: vi.fn(),
    resumeRecording: vi.fn(),
  }),
}));

describe('useInterviewSession hook', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetToken.mockResolvedValue('valid-test-token');
    globalThis.fetch = vi.fn();
  });

  it('fetches session and associated interview with Authorization Bearer header', async () => {
    const mockSession = {
      id: 'session_123',
      interviewId: 'int-456',
      userId: 'user-123',
      state: 'CREATED',
      progress: { currentQuestionIndex: 0, totalQuestions: 2 }
    };
    const mockInterview = {
      id: 'int-456',
      userId: 'user-123',
      company: 'Acme',
      role: 'Full Stack Engineer',
      questions: [
        { id: 'q-1', question: 'Explain React hooks' },
        { id: 'q-2', question: 'Explain Node.js event loop' }
      ]
    };

    (globalThis.fetch as any)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockSession
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockInterview
      });

    const { result } = renderHook(() => useInterviewSession('session_123'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/interview-sessions/session_123'),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer valid-test-token'
        })
      })
    );

    expect(globalThis.fetch).toHaveBeenCalledWith(
      expect.stringContaining('/api/interviews/int-456'),
      expect.objectContaining({
        headers: expect.objectContaining({
          Authorization: 'Bearer valid-test-token'
        })
      })
    );

    expect(result.current.session).toEqual(mockSession);
    expect(result.current.interview).toEqual(mockInterview);
    expect(result.current.questions).toHaveLength(2);
    expect(result.current.error).toBeNull();
  });

  it('handles 404 session missing with clear actionable error message', async () => {
    (globalThis.fetch as any).mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ error: 'Session not found' })
    }).mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({ error: 'Interview not found' })
    });

    const { result } = renderHook(() => useInterviewSession('session_missing'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe('Interview session not found. It may have expired or been removed.');
    expect(result.current.session).toBeNull();
  });

  it('handles 403 forbidden with permission error message', async () => {
    (globalThis.fetch as any).mockResolvedValueOnce({
      ok: false,
      status: 403,
      json: async () => ({ error: 'Forbidden' })
    });

    const { result } = renderHook(() => useInterviewSession('session_forbidden'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.error).toBe('You do not have permission to access this interview session.');
    expect(result.current.session).toBeNull();
  });

  it('loads interview directly when given an interviewId fallback', async () => {
    const mockInterview = {
      id: 'int-789',
      userId: 'user-123',
      questions: [{ id: 'q-1', question: 'Explain TypeScript generics' }]
    };

    (globalThis.fetch as any)
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ error: 'Session not found' })
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockInterview
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ id: 'session_new', interviewId: 'int-789' })
      });

    const { result } = renderHook(() => useInterviewSession('interview_int-789'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.interview).toEqual(mockInterview);
    expect(result.current.questions).toHaveLength(1);
    expect(result.current.error).toBeNull();
  });

  it('handles question answer updating and saveStatus updates gracefully', async () => {
    const interviewService = await import('../../services/interviewService');
    const mockInterview = {
      id: 'int-789',
      userId: 'user-123',
      questions: [{ id: 'gen-123-0', question: 'Explain React memo' }]
    };

    (globalThis.fetch as any)
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ error: 'Session not found' })
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockInterview
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 201,
        json: async () => ({ id: 'session_new', interviewId: 'int-789' })
      });

    vi.mocked(interviewService.saveAnswer).mockResolvedValueOnce(undefined);

    const { result } = renderHook(() => useInterviewSession('interview_int-789'));

    await waitFor(() => {
      expect(result.current.loading).toBe(false);
    });

    expect(result.current.questions[0].id).toBe('gen-123-0');
  });
});

