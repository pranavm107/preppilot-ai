// @vitest-environment jsdom
import { renderHook, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useVoiceInterview } from '../../hooks/useVoiceInterview';

vi.mock('@clerk/clerk-react', () => ({
  useAuth: () => ({
    getToken: vi.fn().mockResolvedValue('fake-token'),
  }),
}));

class MockWebSocket {
  static OPEN = 1;
  readyState = 1;
  onopen: (() => void) | null = null;
  onmessage: ((e: any) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: ((e: any) => void) | null = null;
  close = vi.fn();
  send = vi.fn();
  constructor(public url: string) {
    setTimeout(() => {
      this.onopen?.();
    }, 0);
  }
}

describe('useVoiceInterview - Microphone Permission State Machine & Error Handling', () => {
  const mockStopTrack = vi.fn();
  const mockStream = {
    getTracks: () => [{ stop: mockStopTrack }],
    getAudioTracks: () => [{ enabled: true, stop: mockStopTrack }],
  } as unknown as MediaStream;

  const mockDisconnect = vi.fn();
  const mockConnect = vi.fn();
  const mockCloseAudio = vi.fn().mockResolvedValue(undefined);

  beforeEach(() => {
    vi.clearAllMocks();

    Object.defineProperty(window, 'isSecureContext', { value: true, writable: true, configurable: true });
    Object.defineProperty(navigator, 'mediaDevices', {
      value: {
        getUserMedia: vi.fn().mockResolvedValue(mockStream),
      },
      writable: true,
      configurable: true,
    });
    Object.defineProperty(navigator, 'permissions', {
      value: {
        query: vi.fn().mockResolvedValue({ state: 'prompt' }),
      },
      writable: true,
      configurable: true,
    });

    (globalThis as any).AudioContext = vi.fn().mockImplementation(function (this: any) {
      this.createMediaStreamSource = vi.fn(() => ({ connect: mockConnect }));
      this.createScriptProcessor = vi.fn(() => ({
        connect: mockConnect,
        disconnect: mockDisconnect,
        onaudioprocess: null,
      }));
      this.destination = {};
      this.close = mockCloseAudio;
    });

    (globalThis as any).WebSocket = MockWebSocket;
    globalThis.fetch = vi.fn().mockImplementation(async (url: string) => ({
      ok: true,
      status: 200,
      json: async () => (typeof url === 'string' && url.includes('/ws-ticket') ? { ticket: 'test-ws-ticket' } : {}),
    }) as any);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. transitions to READY / connected when permission is granted', async () => {
    const { result } = renderHook(() => useVoiceInterview('sess-1'));

    expect(result.current.permissionState).toBe('IDLE');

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
    expect(result.current.permissionState).toBe('READY');
    expect(result.current.connectionStatus).toBe('connected');
    expect(result.current.micPermissionDenied).toBe(false);
    expect(result.current.errorDetails).toBeNull();
  });

  it('2. handles NotAllowedError as PERMISSION_DENIED with browser instructions without opening WebSocket', async () => {
    const err = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    (navigator.mediaDevices.getUserMedia as any).mockRejectedValueOnce(err);

    const { result } = renderHook(() => useVoiceInterview('sess-1'));

    await act(async () => {
      await result.current.startVoice();
    });

    expect(result.current.permissionState).toBe('PERMISSION_DENIED');
    expect(result.current.micPermissionDenied).toBe(true);
    expect(result.current.errorDetails?.message).toContain('Microphone access is currently blocked.');
    expect(result.current.errorDetails?.showBrowserInstructions).toBe(true);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it('3. handles permanently blocked permission as PERMISSION_BLOCKED', async () => {
    (navigator.permissions.query as any).mockResolvedValueOnce({ state: 'denied' });
    const err = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    (navigator.mediaDevices.getUserMedia as any).mockRejectedValueOnce(err);

    const { result } = renderHook(() => useVoiceInterview('sess-1'));

    await act(async () => {
      await result.current.startVoice();
    });

    expect(result.current.permissionState).toBe('PERMISSION_BLOCKED');
    expect(result.current.micPermissionDenied).toBe(true);
    expect(result.current.errorDetails?.title).toContain('Blocked');
  });

  it('4. differentiates NotFoundError as MICROPHONE_NOT_FOUND', async () => {
    const err = Object.assign(new Error('Requested device not found'), { name: 'NotFoundError' });
    (navigator.mediaDevices.getUserMedia as any).mockRejectedValueOnce(err);

    const { result } = renderHook(() => useVoiceInterview('sess-1'));

    await act(async () => {
      await result.current.startVoice();
    });

    expect(result.current.permissionState).toBe('MICROPHONE_NOT_FOUND');
    expect(result.current.micPermissionDenied).toBe(false);
    expect(result.current.errorDetails?.title).toBe('No Microphone Found');
  });

  it('5. differentiates NotReadableError as MICROPHONE_IN_USE', async () => {
    const err = Object.assign(new Error('Could not start audio source'), { name: 'NotReadableError' });
    (navigator.mediaDevices.getUserMedia as any).mockRejectedValueOnce(err);

    const { result } = renderHook(() => useVoiceInterview('sess-1'));

    await act(async () => {
      await result.current.startVoice();
    });

    expect(result.current.permissionState).toBe('MICROPHONE_IN_USE');
    expect(result.current.micPermissionDenied).toBe(false);
    expect(result.current.errorDetails?.title).toContain('In Use');
  });

  it('6. detects insecure context as SECURE_CONTEXT_REQUIRED', async () => {
    Object.defineProperty(window, 'isSecureContext', { value: false, writable: true, configurable: true });
    const originalLoc = window.location;
    Object.defineProperty(window, 'location', {
      value: { ...originalLoc, hostname: 'example.com' },
      writable: true,
      configurable: true,
    });

    const { result } = renderHook(() => useVoiceInterview('sess-1'));

    await act(async () => {
      await result.current.startVoice();
    });

    expect(result.current.permissionState).toBe('SECURE_CONTEXT_REQUIRED');
    expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();

    Object.defineProperty(window, 'location', { value: originalLoc, writable: true, configurable: true });
  });

  it('7. handles AudioContext failure as AUDIO_INITIALIZATION_FAILED and cleans up stream tracks', async () => {
    (globalThis as any).AudioContext = vi.fn().mockImplementation(function () {
      throw new Error('AudioContext failed');
    });

    const { result } = renderHook(() => useVoiceInterview('sess-1'));

    await act(async () => {
      await result.current.startVoice();
    });

    expect(result.current.permissionState).toBe('AUDIO_INITIALIZATION_FAILED');
    expect(result.current.micPermissionDenied).toBe(false);
    expect(mockStopTrack).toHaveBeenCalled();
  });

  it('8. handles WebSocket/backend failure as CONNECTION_ERROR without claiming mic permission error', async () => {
    globalThis.fetch = vi.fn().mockResolvedValueOnce({ ok: false, status: 503 } as any);

    const { result } = renderHook(() => useVoiceInterview('sess-1'));

    await act(async () => {
      await result.current.startVoice();
    });

    expect(result.current.permissionState).toBe('CONNECTION_ERROR');
    expect(result.current.connectionStatus).toBe('error');
    expect(result.current.micPermissionDenied).toBe(false);
    expect(mockStopTrack).toHaveBeenCalled();
  });

  it('9. Try Again succeeds after permission is enabled', async () => {
    const err = Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' });
    (navigator.mediaDevices.getUserMedia as any)
      .mockRejectedValueOnce(err)
      .mockResolvedValueOnce(mockStream);

    const { result } = renderHook(() => useVoiceInterview('sess-1'));

    await act(async () => {
      await result.current.startVoice();
    });
    expect(result.current.permissionState).toBe('PERMISSION_DENIED');

    await act(async () => {
      await result.current.startVoice();
    });
    expect(result.current.permissionState).toBe('READY');
    expect(result.current.connectionStatus).toBe('connected');
    expect(result.current.errorDetails).toBeNull();
  });

  it('10. repeated concurrent startVoice calls do not create duplicate permission requests', async () => {
    let resolveMic: (s: MediaStream) => void = () => {};
    (navigator.mediaDevices.getUserMedia as any).mockReturnValue(
      new Promise<MediaStream>(resolve => {
        resolveMic = resolve;
      })
    );

    const { result } = renderHook(() => useVoiceInterview('sess-1'));

    await act(async () => {
      const p1 = result.current.startVoice();
      const p2 = result.current.startVoice();
      resolveMic(mockStream);
      await Promise.all([p1, p2]);
    });

    expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('13. cleans up microphone stream tracks when unmounted', async () => {
    const { result, unmount } = renderHook(() => useVoiceInterview('sess-1'));

    await act(async () => {
      await result.current.startVoice();
    });

    unmount();

    expect(mockStopTrack).toHaveBeenCalled();
    expect(mockDisconnect).toHaveBeenCalled();
  });
});

