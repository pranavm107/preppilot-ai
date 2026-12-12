import { describe, it, expect, vi, beforeEach } from 'vitest';

vi.mock('../../config/firebase.config', () => ({
  db: {},
}));

import {
  uploadResumeFile,
  getSignedResumeUrl,
  deleteResumeFile,
} from '../../services/resumeService';
import {
  uploadInterviewVideo,
  getRecordingPlaybackUrl,
} from '../../services/interviewService';

describe('Frontend Storage Migration Services', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('uploads resume through authenticated backend endpoint', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        storagePath: 'user_1/res_1.pdf',
        signedUrl: 'https://signed.example/res_1.pdf',
      }),
    } as Response);

    const file = new File(['%PDF-1.4 test'], 'resume.pdf', { type: 'application/pdf' });
    const storagePath = await uploadResumeFile(file, 'user_1', 'res_1', 'clerk-jwt-123');

    expect(storagePath).toBe('user_1/res_1.pdf');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/resumes/upload?resumeId=res_1'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer clerk-jwt-123',
        }),
      })
    );
  });

  it('fetches signed resume URL for previewing without using public bucket URLs', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        signedUrl: 'https://signed.example/preview?token=xyz',
      }),
    } as Response);

    const signedUrl = await getSignedResumeUrl('res_1', 'clerk-jwt-123');

    expect(signedUrl).toBe('https://signed.example/preview?token=xyz');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/resumes/res_1/signed-url'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer clerk-jwt-123' },
      })
    );
  });

  it('deletes resume via authenticated backend endpoint', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ success: true }),
    } as Response);

    await deleteResumeFile('res_1', 'clerk-jwt-123');

    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/resumes/res_1'),
      expect.objectContaining({
        method: 'DELETE',
        headers: { Authorization: 'Bearer clerk-jwt-123' },
      })
    );
  });

  it('uploads interview recording via authenticated backend endpoint and returns storagePath', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        storagePath: 'user_1/int_9-1700000000.webm',
        signedUrl: 'https://signed.example/int_9.webm',
      }),
    } as Response);

    const blob = new Blob(['webm-bytes'], { type: 'video/webm' });
    const result = await uploadInterviewVideo(blob, 'int_9', 'clerk-jwt-123');

    expect(result.storagePath).toBe('user_1/int_9-1700000000.webm');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/interviews/int_9/recording-upload'),
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer clerk-jwt-123',
        }),
      })
    );
  });

  it('fetches signed interview recording playback URL', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({
        success: true,
        signedUrl: 'https://signed.example/playback?token=abc',
      }),
    } as Response);

    const url = await getRecordingPlaybackUrl('int_9', 'clerk-jwt-123');

    expect(url).toBe('https://signed.example/playback?token=abc');
    expect(fetchMock).toHaveBeenCalledWith(
      expect.stringContaining('/api/interviews/int_9/recording-url'),
      expect.objectContaining({
        method: 'GET',
        headers: { Authorization: 'Bearer clerk-jwt-123' },
      })
    );
  });
});
