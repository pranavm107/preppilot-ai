// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useVoiceInterview, resampleFloat32ToInt16Pcm } from '../../hooks/useVoiceInterview';

vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({ getToken: vi.fn().mockResolvedValue('clerk-jwt-token') }),
}));

class MockWebSocket {
  static OPEN = 1;
  static instances: MockWebSocket[] = [];
  readyState = MockWebSocket.OPEN;
  url: string;
  protocols?: string | string[];
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: ((e: any) => void) | null = null;
  send = vi.fn();
  close = vi.fn();

  constructor(url: string, protocols?: string | string[]) {
    this.url = url;
    this.protocols = protocols;
    MockWebSocket.instances.push(this);
    queueMicrotask(() => this.onopen?.());
  }

  emitMessage(payload: any) {
    this.onmessage?.({ data: JSON.stringify(payload) });
  }
}

class MockAudio {
  static instances: MockAudio[] = [];
  src: string;
  currentTime = 0;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  pause = vi.fn();
  play = vi.fn().mockResolvedValue(undefined);

  constructor(src: string) {
    this.src = src;
    MockAudio.instances.push(this);
  }
}

describe('useVoiceInterview - Phase 2 Automatic Listening, Turn Detection & Barge-In', () => {
  const mockStopTrack = vi.fn();
  const mockAudioTrack = { enabled: true, stop: mockStopTrack, onended: null as (() => void) | null };
  const mockStream = {
    getAudioTracks: () => [mockAudioTrack],
    getTracks: () => [mockAudioTrack],
  } as unknown as MediaStream;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.clearAllMocks();
    MockWebSocket.instances = [];
    MockAudio.instances = [];
    mockAudioTrack.enabled = true;

    Object.defineProperty(window, 'isSecureContext', { value: true, writable: true, configurable: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue(mockStream),
      },
      writable: true,
      configurable: true,
    });
    Object.defineProperty(navigator, 'permissions', {
      value: { query: vi.fn().mockResolvedValue({ state: 'granted' }) },
      writable: true,
      configurable: true,
    });

    (globalThis as any).AudioContext = vi.fn().mockImplementation(function (this: any) {
      this.createMediaStreamSource = vi.fn(() => ({ connect: vi.fn() }));
      this.createScriptProcessor = vi.fn(() => ({
        connect: vi.fn(),
        disconnect: vi.fn(),
        onaudioprocess: null,
      }));
      this.destination = {};
      this.close = vi.fn().mockResolvedValue(undefined);
    });

    (globalThis as any).WebSocket = MockWebSocket;
    (globalThis as any).Audio = MockAudio;
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('requests echo-cancelled mic, connects via ticket subprotocol, plays AI greeting, and enters LISTENING automatically', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/ws-ticket')) {
        return { ok: true, status: 200, json: async () => ({ ticket: 'ws_ticket_1' }) };
      }
      if (url.includes('/voice-turn')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sessionId: 'sess_1',
            phase: 'WAITING_FOR_READY',
            aiText: 'Hello! Are you ready to begin?',
            audioBase64: 'ZmFrZS1hdWRpbw==',
            ttsAvailable: true,
            currentQuestion: null,
            progress: { questionsAsked: 0, totalQuestions: 2, isComplete: false },
            reportPending: false,
            idempotentReplay: false,
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    }) as any;

    const { result } = renderHook(() =>
      useVoiceInterview('sess_1', { autoTurnProcessing: true, silenceDebounceMs: 500 })
    );

    await act(async () => {
      await result.current.startVoice();
    });

    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledWith({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
    expect(MockWebSocket.instances[0].protocols).toEqual(['ticket.ws_ticket_1']);
    expect(result.current.connectionStatus).toBe('connected');

    await act(async () => {
      await result.current.initConversation();
    });

    expect(result.current.isSpeaking).toBe(true);
    expect(result.current.audioState).toBe('AI_SPEAKING');
    expect(MockAudio.instances).toHaveLength(1);

    // Simulate AI audio finishing -> automatically transitions to LISTENING
    await act(async () => {
      MockAudio.instances[0].onended?.();
    });

    expect(result.current.isSpeaking).toBe(false);
    expect(result.current.isListening).toBe(true);
    expect(result.current.audioState).toBe('LISTENING');
  });

  it('automatically submits candidate speech after silence debounce and prevents duplicate turn submissions', async () => {
    let voiceTurnCalls = 0;
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/ws-ticket')) {
        return { ok: true, status: 200, json: async () => ({ ticket: 'ws_ticket_2' }) };
      }
      if (url.includes('/voice-turn')) {
        voiceTurnCalls += 1;
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sessionId: 'sess_1',
            phase: 'SELF_INTRO',
            aiText: 'Great! Could you introduce yourself?',
            audioBase64: null,
            ttsAvailable: false,
            currentQuestion: null,
            progress: { questionsAsked: 0, totalQuestions: 2, isComplete: false },
            reportPending: false,
            idempotentReplay: false,
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    }) as any;

    const { result } = renderHook(() =>
      useVoiceInterview('sess_1', { autoTurnProcessing: true, silenceDebounceMs: 500 })
    );

    await act(async () => {
      await result.current.startVoice();
    });

    const ws = MockWebSocket.instances[0];
    await act(async () => {
      ws.emitMessage({ type: 'USER_STARTED' });
      ws.emitMessage({ type: 'TRANSCRIPT', data: { transcript: 'Yes I am ready', isFinal: true } });
    });

    expect(result.current.transcript).toBe('Yes I am ready');

    // Trigger silence debounce + extra USER_PAUSED -> should submit only once
    await act(async () => {
      ws.emitMessage({ type: 'USER_PAUSED' });
      vi.advanceTimersByTime(600);
    });

    expect(voiceTurnCalls).toBe(1);
    expect(result.current.conversationalPhase).toBe('SELF_INTRO');
    // TTS unavailable fallback still enters LISTENING
    expect(result.current.audioState).toBe('LISTENING');
  });

  it('supports barge-in interruption on candidate speech and cancels active AI audio immediately', async () => {
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/ws-ticket')) {
        return { ok: true, status: 200, json: async () => ({ ticket: 'ws_ticket_3' }) };
      }
      if (url.includes('/voice-turn')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sessionId: 'sess_1',
            phase: 'NEXT_QUESTION',
            aiText: 'Tell me about your distributed systems project.',
            audioBase64: 'ZmFrZS1hdWRpbw==',
            ttsAvailable: true,
            currentQuestion: { id: 'q_1', question: 'Tell me about your distributed systems project.', isFollowUp: false, index: 0, total: 2 },
            progress: { questionsAsked: 1, totalQuestions: 2, isComplete: false },
            reportPending: false,
            idempotentReplay: false,
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    }) as any;

    const { result } = renderHook(() =>
      useVoiceInterview('sess_1', { autoTurnProcessing: true, silenceDebounceMs: 500 })
    );

    await act(async () => {
      await result.current.startVoice();
      await result.current.initConversation();
    });

    expect(result.current.isSpeaking).toBe(true);
    const activeAudio = MockAudio.instances[0];

    // Candidate interrupts while AI is speaking
    await act(async () => {
      MockWebSocket.instances[0].emitMessage({ type: 'USER_STARTED' });
    });

    expect(activeAudio.pause).toHaveBeenCalled();
    expect(result.current.isSpeaking).toBe(false);
    expect(result.current.isListening).toBe(true);
    expect(result.current.audioState).toBe('LISTENING');
  });

  it('handles mute/unmute, repeat question, ticket refresh on reconnect, expired ticket error, and completion cleanup', async () => {
    let ticketCount = 0;
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/ws-ticket')) {
        ticketCount += 1;
        if (ticketCount === 2) {
          return { ok: false, status: 401, json: async () => ({ error: 'Expired' }) };
        }
        return { ok: true, status: 200, json: async () => ({ ticket: `ticket_${ticketCount}` }) };
      }
      if (url.includes('/voice-turn')) {
        const body = JSON.parse((globalThis.fetch as any).mock.calls.at(-1)[1].body);
        if (body.action === 'END') {
          return {
            ok: true,
            status: 200,
            json: async () => ({
              sessionId: 'sess_1',
              phase: 'COMPLETED',
              aiText: 'Thank you for your time!',
              audioBase64: null,
              ttsAvailable: false,
              currentQuestion: null,
              progress: { questionsAsked: 2, totalQuestions: 2, isComplete: true },
              reportPending: false,
              idempotentReplay: false,
            }),
          };
        }
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sessionId: 'sess_1',
            phase: 'NEXT_QUESTION',
            aiText: 'Repeated question.',
            audioBase64: null,
            ttsAvailable: false,
            currentQuestion: null,
            progress: { questionsAsked: 1, totalQuestions: 2, isComplete: false },
            reportPending: false,
            idempotentReplay: false,
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    }) as any;

    const onSessionCompleted = vi.fn();
    const { result, unmount } = renderHook(() =>
      useVoiceInterview('sess_1', { autoTurnProcessing: true, onSessionCompleted })
    );

    await act(async () => {
      await result.current.startVoice();
    });
    expect(MockWebSocket.instances[0].protocols).toEqual(['ticket.ticket_1']);

    // Mute/Unmute
    act(() => {
      result.current.toggleMute();
    });
    expect(result.current.isMuted).toBe(true);
    expect(mockAudioTrack.enabled).toBe(false);

    act(() => {
      result.current.toggleMute();
    });
    expect(result.current.isMuted).toBe(false);
    expect(mockAudioTrack.enabled).toBe(true);

    // Repeat prompt
    await act(async () => {
      await result.current.repeatCurrentPrompt();
    });
    expect(result.current.currentAiText).toBe('Repeated question.');

    // Reconnect attempt hits 401 ticket failure -> CONNECTION_ERROR
    await act(async () => {
      await result.current.startVoice();
    });
    expect(result.current.connectionStatus).toBe('error');
    expect(result.current.audioState).toBe('ERROR');

    // Reconnect attempt 3 succeeds with fresh ticket_3
    await act(async () => {
      await result.current.startVoice();
    });
    expect(MockWebSocket.instances[1].protocols).toEqual(['ticket.ticket_3']);
    expect(result.current.connectionStatus).toBe('connected');

    // End conversation -> cleans up mic & WS
    await act(async () => {
      await result.current.endConversation();
    });
    expect(onSessionCompleted).toHaveBeenCalledTimes(1);
    expect(mockStopTrack).toHaveBeenCalled();

    unmount();
  });

  it('resamples 48kHz and 44.1kHz Float32 audio to 16kHz Int16 PCM and suppresses outbound mic PCM while AI is speaking', async () => {
    const pcm48 = new Float32Array(4800).fill(0.25);
    const outFrom48 = resampleFloat32ToInt16Pcm(pcm48, 48000, 16000);
    expect(outFrom48.length).toBe(1600);
    expect(outFrom48[0]).toBeGreaterThan(0);

    const pcm44 = new Float32Array(4410).fill(-0.25);
    const outFrom44 = resampleFloat32ToInt16Pcm(pcm44, 44100, 16000);
    expect(outFrom44.length).toBe(1600);
    expect(outFrom44[0]).toBeLessThan(0);

    let capturedProcessor: any = null;
    (globalThis as any).AudioContext = vi.fn().mockImplementation(function (this: any) {
      this.sampleRate = 48000;
      this.state = 'running';
      this.createMediaStreamSource = vi.fn(() => ({ connect: vi.fn() }));
      this.createGain = vi.fn(() => ({ gain: { value: 1 }, connect: vi.fn() }));
      this.createScriptProcessor = vi.fn(() => {
        capturedProcessor = { connect: vi.fn(), disconnect: vi.fn(), onaudioprocess: null };
        return capturedProcessor;
      });
      this.destination = {};
      this.close = vi.fn().mockResolvedValue(undefined);
    });

    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => {
      if (url.includes('/ws-ticket')) {
        return { ok: true, status: 200, json: async () => ({ ticket: 'ws_ticket_resample' }) };
      }
      if (url.includes('/voice-turn')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            sessionId: 'sess_1',
            phase: 'WAITING_FOR_READY',
            aiText: 'Hello!',
            audioBase64: 'ZmFrZS1hdWRpbw==',
            ttsAvailable: true,
            currentQuestion: null,
            progress: { questionsAsked: 0, totalQuestions: 2, isComplete: false },
            reportPending: false,
            idempotentReplay: false,
          }),
        };
      }
      return { ok: true, status: 200, json: async () => ({ success: true }) };
    }) as any;

    const { result } = renderHook(() =>
      useVoiceInterview('sess_1', { autoTurnProcessing: true })
    );

    await act(async () => {
      await result.current.startVoice();
      await result.current.initConversation();
    });

    const ws = MockWebSocket.instances[0];
    ws.send.mockClear();

    // While AI is speaking, quiet room echo should NOT be sent to Deepgram
    act(() => {
      capturedProcessor.onaudioprocess({
        inputBuffer: { getChannelData: () => new Float32Array(4096).fill(0.01) },
      });
    });
    expect(ws.send).not.toHaveBeenCalled();

    // After AI finishes speaking, mic PCM is resampled (4096 * 16000 / 48000 = 1365 samples) and sent
    await act(async () => {
      MockAudio.instances[0].onended?.();
    });
    act(() => {
      capturedProcessor.onaudioprocess({
        inputBuffer: { getChannelData: () => new Float32Array(4096).fill(0.05) },
      });
    });
    expect(ws.send).toHaveBeenCalledTimes(1);
    const sentBytes = ws.send.mock.calls[0][0].byteLength;
    expect(sentBytes).toBe(Math.round(4096 / 3) * 2);
  });
});

