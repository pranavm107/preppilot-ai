// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { renderHook, waitFor, act } from '@testing-library/react';
import { useResume, sanitizeResumeError } from '../../hooks/useResume';
import * as resumeService from '../../services/resumeService';

// Mock Clerk
vi.mock('@clerk/clerk-react', () => ({
  useUser: () => ({
    user: { id: 'test-user-123' },
  }),
  useAuth: () => ({
    getToken: vi.fn().mockResolvedValue('fake-token'),
  }),
}));

vi.mock('../../services/resumeService');

describe('useResume & sanitizeResumeError', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('sanitizeResumeError', () => {
    it('translates WebKit "Load failed" into an actionable user message', () => {
      const err = new TypeError('Load failed');
      const sanitized = sanitizeResumeError(err, 'Failed to fetch resumes');
      expect(sanitized).toBe('Unable to sync with resume service due to a network connection issue. Please check your connection and refresh.');
    });

    it('translates Chromium "Failed to fetch" into an actionable user message', () => {
      const err = new TypeError('Failed to fetch');
      const sanitized = sanitizeResumeError(err, 'Failed to fetch resumes');
      expect(sanitized).toBe('Unable to sync with resume service due to a network connection issue. Please check your connection and refresh.');
    });

    it('preserves specific server error messages', () => {
      const err = new Error('File exceeds the maximum size of 5MB.');
      const sanitized = sanitizeResumeError(err, 'Failed to upload resume');
      expect(sanitized).toBe('File exceeds the maximum size of 5MB.');
    });

    it('falls back to default fallback if err has no message', () => {
      const sanitized = sanitizeResumeError(null, 'Failed to fetch resumes');
      expect(sanitized).toBe('Failed to fetch resumes');
    });
  });

  describe('useResume hook error handling & state preservation', () => {
    it('loads resumes successfully on mount', async () => {
      const mockResumes = [
        { id: 'res-1', userId: 'test-user-123', metadata: { title: 'Resume 1' } },
        { id: 'res-2', userId: 'test-user-123', metadata: { title: 'Resume 2' } },
      ];
      vi.mocked(resumeService.getUserResumes).mockResolvedValueOnce(mockResumes as any);

      const { result } = renderHook(() => useResume());

      await waitFor(() => {
        expect(result.current.loading).toBe(false);
      });

      expect(result.current.resumes).toHaveLength(2);
      expect(result.current.error).toBeNull();
    });

    it('preserves existing resumes in state and sanitizes error when refresh fails', async () => {
      const mockResumes = [
        { id: 'res-1', userId: 'test-user-123', metadata: { title: 'Resume 1' } },
        { id: 'res-2', userId: 'test-user-123', metadata: { title: 'Resume 2' } },
      ];
      vi.mocked(resumeService.getUserResumes).mockResolvedValueOnce(mockResumes as any);

      const { result } = renderHook(() => useResume());

      await waitFor(() => {
        expect(result.current.resumes).toHaveLength(2);
      });

      // Subsequent refresh fails with WebKit Load failed
      vi.mocked(resumeService.getUserResumes).mockRejectedValueOnce(new TypeError('Load failed'));

      await act(async () => {
        await result.current.refreshResumes();
      });

      // Crucial: Existing resumes are preserved in state, but error is sanitized rather than raw 'Load failed'
      expect(result.current.resumes).toHaveLength(2);
      expect(result.current.error).toBe('Unable to sync with resume service due to a network connection issue. Please check your connection and refresh.');
    });
  });
});
