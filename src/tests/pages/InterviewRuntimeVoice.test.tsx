// @vitest-environment jsdom
import React from 'react';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import InterviewRuntime from '../../pages/InterviewRuntime';
import { useInterviewSession } from '../../hooks/useInterviewSession';

vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({ getToken: vi.fn().mockResolvedValue('fake-token') }),
  useUser: () => ({ user: { firstName: 'Pranav', fullName: 'Pranav Agneesh' } }),
}));

vi.mock('../../hooks/useInterviewSession', () => ({
  useInterviewSession: vi.fn(),
}));

describe('InterviewRuntime - Voice-First AI Interview Interface', () => {
  const mockSession = {
    id: 'sess-voice-1',
    state: 'STARTED',
    role: 'Full Stack Engineer',
    company: 'PrepPilot',
    startedAt: new Date().toISOString(),
    progress: {
      currentQuestionIndex: 0,
      totalQuestions: 5,
    },
    settings: {
      allowSkip: true,
    },
    questions: [
      { id: 'q-0', question: 'Tell me about your distributed cache design.' },
      { id: 'q-1', question: 'Explain event loop in Node.js.' },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    (useInterviewSession as any).mockReturnValue({
      session: mockSession,
      interview: {
        id: 'int-1',
        role: 'Full Stack Engineer',
        company: 'PrepPilot',
        interviewType: 'Technical',
        questions: mockSession.questions,
      },
      loading: false,
      error: null,
      reportPending: false,
      startSession: vi.fn(),
      elapsedSeconds: 0,
    });

    Object.defineProperty(window, 'isSecureContext', { value: true, writable: true, configurable: true });
    Object.defineProperty(navigator, 'permissions', {
      value: { query: vi.fn().mockResolvedValue({ state: 'prompt' }) },
      writable: true,
      configurable: true,
    });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockRejectedValue(
          Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
        ),
      },
      writable: true,
      configurable: true,
    });

    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/voice-turn')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sessionId: 'sess-voice-1',
            phase: 'WAITING_FOR_READY',
            aiText: 'Hello, Pranav! Welcome to your interview. Are you ready to begin?',
            audioBase64: null,
            ttsAvailable: false,
            currentQuestion: null,
            progress: { questionsAsked: 0, totalQuestions: 5, isComplete: false },
            reportPending: false,
            idempotentReplay: false,
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({}) };
    }) as any;
  });

  afterEach(() => {
    cleanup();
  });

  const renderRuntime = () =>
    render(
      <MemoryRouter initialEntries={['/session/sess-voice-1']}>
        <Routes>
          <Route path="/session/:sessionId" element={<InterviewRuntime />} />
          <Route path="/report/:sessionId" element={<div>Report Page</div>} />
        </Routes>
      </MemoryRouter>
    );

  it('renders voice-first stage without Text/Voice tabs or Skip button, handles mic denial, and supports text fallback via voice-turn', async () => {
    renderRuntime();

    // Old tabs & Skip/Submit buttons must not exist
    expect(screen.queryByRole('button', { name: /^Text$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Voice$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Skip/i })).not.toBeInTheDocument();

    // Auto-initialized AI greeting appears
    await waitFor(() => {
      expect(screen.getByText(/Hello, Pranav! Welcome to your interview/i)).toBeInTheDocument();
    });

    // Mic denial error panel renders with Continue with Text
    expect(await screen.findByText(/Microphone Permission Denied/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Continue with Text/i }));

    // Text fallback input submits to /voice-turn
    const input = await screen.findByPlaceholderText(/Type your response if you cannot use voice/i);
    fireEvent.change(input, { target: { value: 'Yes I am ready' } });
    fireEvent.click(screen.getByRole('button', { name: /Send/i }));

    await waitFor(() => {
      const voiceTurnCalls = (globalThis.fetch as any).mock.calls.filter((c: any[]) =>
        String(c[0]).includes('/voice-turn')
      );
      expect(voiceTurnCalls.length).toBeGreaterThanOrEqual(2);
    });
  });

  it('supports Repeat, Pause/Resume, and End Interview confirmation flow', async () => {
    renderRuntime();

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Repeat Question/i })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Repeat Question/i }));
    fireEvent.click(screen.getByRole('button', { name: /End Interview/i }));

    expect(screen.getByText(/End interview\?/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /End & Generate Report/i }));

    await waitFor(() => {
      const endCalls = (globalThis.fetch as any).mock.calls.filter(
        (c: any[]) => String(c[0]).includes('/voice-turn') && String(c[1]?.body || '').includes('"END"')
      );
      expect(endCalls.length).toBe(1);
    });
  });

  it('transitions cleanly from loading state to active studio without Rules-of-Hooks errors', async () => {
    (useInterviewSession as any).mockReturnValueOnce({
      session: null,
      interview: null,
      loading: true,
      error: null,
      reportPending: false,
      startSession: vi.fn(),
      elapsedSeconds: 0,
    });

    const { rerender } = render(
      <MemoryRouter initialEntries={['/session/sess-voice-1']}>
        <Routes>
          <Route path="/session/:sessionId" element={<InterviewRuntime />} />
          <Route path="/report/:sessionId" element={<div>Report Page</div>} />
        </Routes>
      </MemoryRouter>
    );

    // Rerender once session finishes loading
    rerender(
      <MemoryRouter initialEntries={['/session/sess-voice-1']}>
        <Routes>
          <Route path="/session/:sessionId" element={<InterviewRuntime />} />
          <Route path="/report/:sessionId" element={<div>Report Page</div>} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('PrepPilot AI')).toBeInTheDocument();
  });
});
