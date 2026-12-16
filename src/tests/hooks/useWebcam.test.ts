// @vitest-environment jsdom
import { renderHook, act, cleanup } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useWebcam } from '../../hooks/useWebcam';

describe('useWebcam (Phase 4 Video-Only Optional Camera)', () => {
  const mockTrackStop = vi.fn();
  const mockGetUserMedia = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    mockGetUserMedia.mockResolvedValue({
      getTracks: () => [{ stop: mockTrackStop, onended: null }],
      getVideoTracks: () => [{ stop: mockTrackStop, onended: null }],
      getAudioTracks: () => [],
    });

    Object.defineProperty(navigator, 'mediaDevices', {
      value: { getUserMedia: mockGetUserMedia },
      writable: true,
      configurable: true,
    });
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('does not request camera permission on mount and uses audio: false when started', async () => {
    const { result } = renderHook(() => useWebcam({ audio: false }));

    expect(mockGetUserMedia).not.toHaveBeenCalled();
    expect(result.current.cameraStatus).toBe('off');
    expect(result.current.isCameraEnabled).toBe(false);

    await act(async () => {
      await result.current.startCamera();
    });

    expect(mockGetUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        audio: false,
        video: expect.objectContaining({ facingMode: 'user' }),
      })
    );
    expect(result.current.cameraStatus).toBe('preview');
    expect(result.current.isCameraEnabled).toBe(true);
  });

  it('handles NotAllowedError as permission_denied without throwing', async () => {
    mockGetUserMedia.mockRejectedValueOnce(
      Object.assign(new Error('Permission denied'), { name: 'NotAllowedError' })
    );

    const { result } = renderHook(() => useWebcam({ audio: false }));

    await act(async () => {
      await result.current.startCamera();
    });

    expect(result.current.cameraStatus).toBe('permission_denied');
    expect(result.current.isCameraEnabled).toBe(false);
    expect(result.current.error).toBe('Camera permission denied');
  });

  it('handles NotFoundError as unavailable', async () => {
    mockGetUserMedia.mockRejectedValueOnce(
      Object.assign(new Error('No camera'), { name: 'NotFoundError' })
    );

    const { result } = renderHook(() => useWebcam({ audio: false }));

    await act(async () => {
      await result.current.startCamera();
    });

    expect(result.current.cameraStatus).toBe('unavailable');
    expect(result.current.isCameraEnabled).toBe(false);
  });

  it('stops all video tracks on stopCamera and unmount', async () => {
    const { result, unmount } = renderHook(() => useWebcam({ audio: false }));

    await act(async () => {
      await result.current.startCamera();
    });
    expect(result.current.isCameraEnabled).toBe(true);

    act(() => {
      result.current.stopCamera();
    });

    expect(mockTrackStop).toHaveBeenCalledTimes(1);
    expect(result.current.cameraStatus).toBe('off');
    expect(result.current.isCameraEnabled).toBe(false);

    await act(async () => {
      await result.current.startCamera();
    });
    unmount();
    expect(mockTrackStop).toHaveBeenCalledTimes(2);
  });
});

