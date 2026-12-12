/**
 * @vitest-environment jsdom
 */
import React from 'react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, act, cleanup, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import CodingWorkspace from '../../pages/CodingWorkspace';
import CodingProblemDetails from '../../pages/CodingProblemDetails';
import * as integrityApiService from '../../services/coding/integrityApiService';
import * as clerkReact from '@clerk/clerk-react';
import * as codingFrontendService from '../../services/codingFrontendService';

// Mock dependencies
vi.mock('@clerk/clerk-react', () => ({
  useAuth: vi.fn(),
  UserButton: () => <div data-testid="user-button" />,
}));

vi.mock('@monaco-editor/react', () => {
  return {
    default: function DummyEditor() {
      return <div data-testid="editor" />;
    }
  };
});

vi.mock('../../services/coding/integrityApiService', () => ({
  createServerIntegritySession: vi.fn(),
  getServerIntegritySession: vi.fn(),
  processServerIntegritySignal: vi.fn(),
  endServerIntegritySession: vi.fn(),
  heartbeatServerIntegritySession: vi.fn(),
}));

vi.mock('../../services/codingFrontendService', () => ({
  codingFrontendService: {
    getProblemBySlug: vi.fn(),
    executeCode: vi.fn(),
    runTests: vi.fn(),
    submitCode: vi.fn(),
    analyzeCode: vi.fn(),
  }
}));

describe('CodingWorkspace - C16 Heartbeat Lifecycle', () => {
  const mockGetToken = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();

    (clerkReact.useAuth as any).mockReturnValue({
      getToken: mockGetToken,
    });

    mockGetToken.mockResolvedValue('fake-token');

    (codingFrontendService.codingFrontendService.getProblemBySlug as any).mockResolvedValue({
      id: 'p1',
      title: 'Valid Anagram',
      difficulty: 'EASY',
      description: 'Test description',
      examples: [],
      constraints: []
    });

    // Mock document fullscreen API to allow integrity session to start
    Object.defineProperty(document, 'fullscreenEnabled', { value: true, writable: true, configurable: true });
    document.exitFullscreen = vi.fn().mockResolvedValue(undefined);
    Element.prototype.requestFullscreen = vi.fn().mockResolvedValue(undefined);

    // Mock localStorage
    const localStorageMock = (function () {
      let store: Record<string, string> = {};
      return {
        getItem(key: string) {
          return store[key] || null;
        },
        setItem(key: string, value: string) {
          store[key] = value;
        },
        clear() {
          store = {};
        },
        removeItem(key: string) {
          delete store[key];
        },
      };
    })();
    Object.defineProperty(window, 'localStorage', {
      value: localStorageMock,
      writable: true
    });
  });

  afterEach(() => {
    cleanup();
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it('starts heartbeat only when session is ACTIVE and cleans up on unmount', async () => {
    (integrityApiService.createServerIntegritySession as any).mockResolvedValue({
      sessionId: 'session-123',
      status: 'ACTIVE',
      strikeCount: 0,
      maxStrikes: 3
    });

    (integrityApiService.heartbeatServerIntegritySession as any).mockResolvedValue({
      sessionId: 'session-123',
      status: 'ACTIVE',
      strikeCount: 0,
      maxStrikes: 3,
      lastHeartbeatAt: new Date().toISOString(),
      isStale: false
    });

    const { unmount } = render(
      <MemoryRouter initialEntries={['/coding/problem/valid-anagram']}>
        <Routes>
          <Route path="/coding/problem/:slug" element={<CodingWorkspace />} />
        </Routes>
      </MemoryRouter>
    );

    // Wait for problem to load
    const titleElements = await screen.findAllByText('Valid Anagram');
    expect(titleElements.length).toBeGreaterThan(0);

    vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'clearInterval', 'clearTimeout'] });

    // Ensure no heartbeat yet
    expect(integrityApiService.heartbeatServerIntegritySession).not.toHaveBeenCalled();

    // Mandatory consent modal is already open
    const checkbox = screen.getByRole('checkbox');
    act(() => {
      checkbox.click();
    });

    const confirmBtn = screen.getByText(/Start Session/i);
    await act(async () => {
      confirmBtn.click();
    });

    // Verify session started
    expect(integrityApiService.createServerIntegritySession).toHaveBeenCalled();

    // Advance 30 seconds
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });

    expect(integrityApiService.heartbeatServerIntegritySession).toHaveBeenCalledTimes(1);
    expect(integrityApiService.heartbeatServerIntegritySession).toHaveBeenCalledWith('session-123', 'fake-token');

    // Advance another 30s
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });

    expect(integrityApiService.heartbeatServerIntegritySession).toHaveBeenCalledTimes(2);

    // Unmount
    unmount();

    // Advance 30s after unmount
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });

    // Should not have been called a third time
    expect(integrityApiService.heartbeatServerIntegritySession).toHaveBeenCalledTimes(2);
  });

  it('prevents overlapping heartbeat requests', async () => {
    (integrityApiService.createServerIntegritySession as any).mockResolvedValue({
      sessionId: 'session-123',
      status: 'ACTIVE',
      strikeCount: 0,
      maxStrikes: 3
    });

    let resolveHeartbeat: (val: any) => void = () => {};
    const heartbeatPromise = new Promise(resolve => {
      resolveHeartbeat = resolve;
    });

    (integrityApiService.heartbeatServerIntegritySession as any).mockReturnValue(heartbeatPromise);

    render(
      <MemoryRouter initialEntries={['/coding/problem/valid-anagram']}>
        <Routes>
          <Route path="/coding/problem/:slug" element={<CodingWorkspace />} />
        </Routes>
      </MemoryRouter>
    );

    const titleElements = await screen.findAllByText('Valid Anagram');
    expect(titleElements.length).toBeGreaterThan(0);

    vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'clearInterval', 'clearTimeout'] });

    // Start session from mandatory consent modal
    act(() => screen.getByRole('checkbox').click());
    await act(async () => screen.getByText(/Start Session/i).click());

    // Trigger first heartbeat
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });

    expect(integrityApiService.heartbeatServerIntegritySession).toHaveBeenCalledTimes(1);

    // Trigger second heartbeat while first is pending
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });

    // Should still only be 1 because isHeartbeating lock is true
    expect(integrityApiService.heartbeatServerIntegritySession).toHaveBeenCalledTimes(1);

    // Resolve first heartbeat
    await act(async () => {
      resolveHeartbeat({
        sessionId: 'session-123',
        status: 'ACTIVE',
        strikeCount: 0,
        maxStrikes: 3
      });
    });

    // Trigger third heartbeat (now unlocked)
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });

    expect(integrityApiService.heartbeatServerIntegritySession).toHaveBeenCalledTimes(2);
  });

  it('ignores network errors silently without crashing', async () => {
    (integrityApiService.createServerIntegritySession as any).mockResolvedValue({
      sessionId: 'session-123',
      status: 'ACTIVE',
      strikeCount: 0,
      maxStrikes: 3
    });

    (integrityApiService.heartbeatServerIntegritySession as any).mockRejectedValue(new Error('Network error'));

    render(
      <MemoryRouter initialEntries={['/coding/problem/valid-anagram']}>
        <Routes>
          <Route path="/coding/problem/:slug" element={<CodingWorkspace />} />
        </Routes>
      </MemoryRouter>
    );

    const titleElements = await screen.findAllByText('Valid Anagram');
    expect(titleElements.length).toBeGreaterThan(0);

    vi.useFakeTimers({ toFake: ['setInterval', 'setTimeout', 'clearInterval', 'clearTimeout'] });

    // Start session from mandatory consent modal
    act(() => screen.getByRole('checkbox').click());
    await act(async () => screen.getByText(/Start Session/i).click());

    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    // Trigger heartbeat which fails
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });

    expect(consoleSpy).toHaveBeenCalledWith('Heartbeat failed', expect.any(Error));
    
    // UI should still be active, lock should be released
    await act(async () => {
      vi.advanceTimersByTime(30000);
    });

    expect(integrityApiService.heartbeatServerIntegritySession).toHaveBeenCalledTimes(2);
    
    consoleSpy.mockRestore();
  });
});

describe('CodingWorkspace - Mandatory Integrity Mode Gate & Exit Confirmation', () => {
  const mockGetToken = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    (clerkReact.useAuth as any).mockReturnValue({ getToken: mockGetToken });
    mockGetToken.mockResolvedValue('fake-token');

    (codingFrontendService.codingFrontendService.getProblemBySlug as any).mockResolvedValue({
      id: 'p1',
      slug: 'valid-anagram',
      title: 'Valid Anagram',
      difficulty: 'EASY',
      topics: ['Strings'],
      description: 'Test description',
      examples: [],
      constraints: [],
    });

    Object.defineProperty(document, 'fullscreenEnabled', { value: true, writable: true, configurable: true });
    Object.defineProperty(document, 'fullscreenElement', { value: null, writable: true, configurable: true });
    document.exitFullscreen = vi.fn().mockImplementation(async () => {
      Object.defineProperty(document, 'fullscreenElement', { value: null, writable: true, configurable: true });
    });
    Element.prototype.requestFullscreen = vi.fn().mockImplementation(async function (this: Element) {
      Object.defineProperty(document, 'fullscreenElement', { value: this, writable: true, configurable: true });
    });

    (integrityApiService.createServerIntegritySession as any).mockResolvedValue({
      sessionId: 'session-123',
      status: 'ACTIVE',
      strikeCount: 0,
      maxStrikes: 3,
    });
    (integrityApiService.endServerIntegritySession as any).mockResolvedValue({
      sessionId: 'session-123',
      status: 'ENDED',
      strikeCount: 0,
      maxStrikes: 3,
    });
    (integrityApiService.processServerIntegritySignal as any).mockResolvedValue({
      signalAccepted: true,
      duplicate: false,
      session: {
        sessionId: 'session-123',
        status: 'ACTIVE',
        strikeCount: 0,
        maxStrikes: 3,
      },
    });
  });

  afterEach(() => {
    cleanup();
  });

  const renderFlow = (initialEntry = '/coding/problem/valid-anagram/workspace') => {
    return render(
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/coding/problem/:slug" element={<CodingProblemDetails />} />
          <Route path="/coding/problem/:slug/workspace" element={<CodingWorkspace />} />
        </Routes>
      </MemoryRouter>
    );
  };

  const activateSession = async () => {
    await screen.findByText('Enter Integrity Mode');
    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Start Session/i }));
    });
    await screen.findByText(/Integrity Mode Active/i);
  };

  it('Start Coding opens the mandatory consent modal and keeps editor locked before consent', async () => {
    renderFlow('/coding/problem/valid-anagram');

    const startCodingBtn = await screen.findByRole('button', { name: /Start Coding/i });
    fireEvent.click(startCodingBtn);

    expect(await screen.findByText('Enter Integrity Mode')).toBeInTheDocument();
    expect(screen.getByTestId('editor-locked')).toBeInTheDocument();
    expect(screen.queryByTestId('editor')).not.toBeInTheDocument();

    expect(screen.getByRole('button', { name: /^Run$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Test$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^AI Review$/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /^Submit$/i })).toBeDisabled();
  });

  it('Start Session remains disabled without acknowledgement and Cancel returns to problem details', async () => {
    renderFlow('/coding/problem/valid-anagram/workspace');

    await screen.findByText('Enter Integrity Mode');
    const startBtn = screen.getByRole('button', { name: /Start Session/i });
    expect(startBtn).toBeDisabled();

    fireEvent.click(screen.getByRole('checkbox'));
    expect(startBtn).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: /Cancel/i }));
    expect(await screen.findByRole('button', { name: /Start Coding/i })).toBeInTheDocument();
  });

  it('successful consent activates the session, requests fullscreen, and unlocks editor and actions', async () => {
    renderFlow('/coding/problem/valid-anagram/workspace');
    await activateSession();

    expect(Element.prototype.requestFullscreen).toHaveBeenCalledTimes(1);
    expect(integrityApiService.createServerIntegritySession).toHaveBeenCalledWith('valid-anagram', 'python', 'fake-token');
    expect(screen.getByTestId('editor')).toBeInTheDocument();
    expect(screen.getByText(/Fullscreen Active/i)).toBeInTheDocument();

    expect(screen.getByRole('button', { name: /^Run$/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^Test$/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^AI Review$/i })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^Submit$/i })).toBeEnabled();
  });

  it('fullscreen failure does not falsely activate the session and allows retry', async () => {
    (Element.prototype.requestFullscreen as any).mockRejectedValueOnce(new Error('Permission denied'));

    renderFlow('/coding/problem/valid-anagram/workspace');
    await screen.findByText('Enter Integrity Mode');

    fireEvent.click(screen.getByRole('checkbox'));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Start Session/i }));
    });

    expect(await screen.findByText(/Permission denied/i)).toBeInTheDocument();
    expect(integrityApiService.createServerIntegritySession).not.toHaveBeenCalled();
    expect(screen.getByTestId('editor-locked')).toBeInTheDocument();
    expect(screen.queryByText(/Integrity Mode Active/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Try Again/i })).toBeEnabled();
  });

  it('fullscreen exit and Escape display exit confirmation modal without ending session', async () => {
    renderFlow('/coding/problem/valid-anagram/workspace');
    await activateSession();

    // Simulate browser exiting fullscreen
    act(() => {
      Object.defineProperty(document, 'fullscreenElement', { value: null, writable: true, configurable: true });
      document.dispatchEvent(new Event('fullscreenchange'));
    });

    expect(await screen.findByText('End Integrity Session?')).toBeInTheDocument();
    expect(screen.getByText(/Your coding session is currently active\. Ending Integrity Mode will terminate the assessment session\. Your saved progress will be retained\./i)).toBeInTheDocument();
    expect(integrityApiService.endServerIntegritySession).not.toHaveBeenCalled();

    // Continue Coding preserves the session and offers Re-enter Fullscreen
    fireEvent.click(screen.getByRole('button', { name: /Continue Coding/i }));
    await waitFor(() => {
      expect(screen.queryByText('End Integrity Session?')).not.toBeInTheDocument();
    });
    expect(screen.getByText(/Integrity Mode Active/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Re-enter Fullscreen/i })).toBeInTheDocument();

    // Pressing Escape also opens confirmation
    act(() => {
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(await screen.findByText('End Integrity Session?')).toBeInTheDocument();
  });

  it('End Session terminates the session exactly once and prevents duplicate requests', async () => {
    let resolveEnd: (val: any) => void = () => {};
    (integrityApiService.endServerIntegritySession as any).mockReturnValue(
      new Promise((resolve) => {
        resolveEnd = resolve;
      })
    );

    renderFlow('/coding/problem/valid-anagram/workspace');
    await activateSession();

    fireEvent.click(screen.getByRole('button', { name: /End Session/i }));
    expect(await screen.findByText('End Integrity Session?')).toBeInTheDocument();

    const confirmEndBtn = screen.getAllByRole('button', { name: /End Session/i }).find(btn => btn.closest('[role="dialog"]'))!;

    // Trigger duplicate clicks rapidly
    fireEvent.click(confirmEndBtn);
    fireEvent.click(confirmEndBtn);

    await waitFor(() => {
      expect(integrityApiService.endServerIntegritySession).toHaveBeenCalledTimes(1);
    });
    expect(integrityApiService.endServerIntegritySession).toHaveBeenCalledWith('session-123', 'fake-token');

    await act(async () => {
      resolveEnd({ sessionId: 'session-123', status: 'ENDED', strikeCount: 0, maxStrikes: 3 });
    });

    expect(document.exitFullscreen).toHaveBeenCalled();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Start Coding/i })).toBeInTheDocument();
    });
  });

  it('Run, Test, AI Review, and Submit actions work after activation', async () => {
    (codingFrontendService.codingFrontendService.executeCode as any).mockResolvedValue({
      status: 'COMPLETED',
      stdout: 'hello world',
    });
    (codingFrontendService.codingFrontendService.runTests as any).mockResolvedValue({
      status: 'ACCEPTED',
      passedTests: 1,
      totalTests: 1,
      score: 100,
      executionTimeMs: 12,
      testResults: [],
    });
    (codingFrontendService.codingFrontendService.analyzeCode as any).mockResolvedValue({
      explanation: 'Good solution',
      correctnessIssues: [],
      complexity: { time: 'O(n)', space: 'O(1)', reasoning: 'Linear' },
      readability: 'Clean',
      suggestions: [],
    });
    (codingFrontendService.codingFrontendService.submitCode as any).mockResolvedValue({
      status: 'ACCEPTED',
      passedTests: 3,
      totalTests: 3,
      score: 100,
      executionTimeMs: 20,
      testResults: [],
    });

    renderFlow('/coding/problem/valid-anagram/workspace');
    await activateSession();

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Run$/i }));
    });
    expect(codingFrontendService.codingFrontendService.executeCode).toHaveBeenCalledWith(
      'fake-token',
      expect.objectContaining({ sessionId: 'session-123' })
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Test$/i }));
    });
    expect(codingFrontendService.codingFrontendService.runTests).toHaveBeenCalledWith(
      'fake-token',
      'valid-anagram',
      expect.any(String),
      'python',
      'session-123'
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^AI Review$/i }));
    });
    expect(codingFrontendService.codingFrontendService.analyzeCode).toHaveBeenCalledWith(
      'fake-token',
      'valid-anagram',
      expect.any(String),
      'python',
      'session-123'
    );

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /^Submit$/i }));
    });
    expect(codingFrontendService.codingFrontendService.submitCode).toHaveBeenCalledWith(
      'fake-token',
      'valid-anagram',
      expect.any(String),
      'python',
      'session-123'
    );
  });
});
