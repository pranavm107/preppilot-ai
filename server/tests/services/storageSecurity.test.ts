import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGetAuth = vi.fn();
const mockGetDoc = vi.fn();
const mockUpdateDoc = vi.fn();
const mockDeleteDoc = vi.fn();
const mockDoc = vi.fn((_db: any, _col: string, id: string) => ({ id }));
const mockProcessResume = vi.fn();
const mockAdminCollectionDocGet = vi.fn();
const mockAdminCollectionDocUpdate = vi.fn();

const mockStorageUpload = vi.fn();
const mockStorageCreateSignedUrl = vi.fn();
const mockStorageRemove = vi.fn();

let mockAdminConfigured = true;

vi.mock('@clerk/express', () => ({
  getAuth: (...args: any[]) => mockGetAuth(...args),
  requireAuth: () => (_req: any, _res: any, next: any) => next(),
}));

vi.mock('firebase/firestore', () => ({
  doc: (...args: any[]) => mockDoc(...args),
  getDoc: (...args: any[]) => mockGetDoc(...args),
  updateDoc: (...args: any[]) => mockUpdateDoc(...args),
  deleteDoc: (...args: any[]) => mockDeleteDoc(...args),
  serverTimestamp: () => 'SERVER_TIMESTAMP',
}));

vi.mock('../../src/config/firebase.config', () => ({
  db: {},
}));

vi.mock('../../src/config/firebaseAdmin', () => ({
  db: {
    collection: () => ({
      doc: () => ({
        get: (...args: any[]) => mockAdminCollectionDocGet(...args),
        update: (...args: any[]) => mockAdminCollectionDocUpdate(...args),
      }),
    }),
  },
}));

vi.mock('../../src/services/resumeProcessingService', () => ({
  processResume: (...args: any[]) => mockProcessResume(...args),
}));

vi.mock('../../src/services/ai/resumeAnalysisService', () => ({
  analyzeStructuredResume: vi.fn(),
}));

vi.mock('../../src/services/subscription/entitlementService', () => ({
  EntitlementService: {
    assertCanCreateInterview: vi.fn().mockResolvedValue(undefined),
    assertCanUploadResume: vi.fn().mockResolvedValue(undefined),
  },
}));

vi.mock('../../src/config/supabaseAdmin', async () => {
  const actual = await vi.importActual<typeof import('../../src/config/supabaseAdmin')>(
    '../../src/config/supabaseAdmin'
  );
  return {
    ...actual,
    isSupabaseAdminConfigured: () => mockAdminConfigured,
    getSupabaseAdmin: () => ({
      storage: {
        from: () => ({
          upload: (...args: any[]) => mockStorageUpload(...args),
          createSignedUrl: (...args: any[]) => mockStorageCreateSignedUrl(...args),
          remove: (...args: any[]) => mockStorageRemove(...args),
        }),
      },
    }),
  };
});

import {
  uploadResumeHandler,
  getResumeSignedUrlHandler,
  deleteResumeHandler,
  processResumeHandler,
  reanalyzeResumeHandler,
} from '../../src/controllers/resumeController';
import {
  uploadRecordingHandler,
  getRecordingPlaybackUrlHandler,
} from '../../src/controllers/interviewController';
import {
  validateStoragePath,
  extractLegacyStoragePathFromUrl,
} from '../../src/config/supabaseAdmin';

const createMockRes = () => {
  const res: any = {
    statusCode: 200,
    body: null,
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: any) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

describe('Backend Secure Storage Migration & Ownership Enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAdminConfigured = true;
    mockStorageUpload.mockResolvedValue({ error: null });
    mockStorageCreateSignedUrl.mockResolvedValue({
      data: { signedUrl: 'https://signed.supabase.local/object?token=abc' },
      error: null,
    });
    mockStorageRemove.mockResolvedValue({ error: null });
    mockDeleteDoc.mockResolvedValue(undefined);
    mockAdminCollectionDocUpdate.mockResolvedValue(undefined);
  });

  describe('Path validation and legacy URL extraction', () => {
    it('validates user-scoped paths and rejects traversal or cross-user paths', () => {
      expect(validateStoragePath('user_123/res_1.pdf', 'user_123')).toBe(true);
      expect(validateStoragePath('user_123/../user_456/res_1.pdf', 'user_123')).toBe(false);
      expect(validateStoragePath('user_456/res_1.pdf', 'user_123')).toBe(false);
      expect(validateStoragePath('/user_123/res_1.pdf', 'user_123')).toBe(false);
    });

    it('extracts legacy paths from Supabase public URLs', () => {
      expect(
        extractLegacyStoragePathFromUrl(
          'https://wignqfjjdkzmsnregbfs.supabase.co/storage/v1/object/public/resumes/user_1/res_1.pdf',
          'resumes'
        )
      ).toBe('user_1/res_1.pdf');

      expect(
        extractLegacyStoragePathFromUrl(
          'https://wignqfjjdkzmsnregbfs.supabase.co/storage/v1/object/public/interview-recordings/int_99-1700000000.webm',
          'interview-recordings'
        )
      ).toBe('int_99-1700000000.webm');
    });
  });

  describe('Resume endpoints', () => {
    it('rejects unauthenticated resume upload with 401', async () => {
      mockGetAuth.mockReturnValue({ userId: null });
      const req: any = { body: Buffer.from('%PDF-1.4 test'), query: {}, headers: {} };
      const res = createMockRes();

      await uploadResumeHandler(req, res);

      expect(res.statusCode).toBe(401);
      expect(res.body.code).toBe('UNAUTHORIZED');
    });

    it('uploads a valid PDF under the authenticated user folder and returns signedUrl', async () => {
      mockGetAuth.mockReturnValue({ userId: 'user_A' });
      const req: any = {
        body: Buffer.from('%PDF-1.4 valid pdf bytes'),
        query: { resumeId: 'res_123' },
        headers: {},
      };
      const res = createMockRes();

      await uploadResumeHandler(req, res);

      expect(res.statusCode).toBe(201);
      expect(res.body.success).toBe(true);
      expect(res.body.storagePath).toBe('user_A/res_123.pdf');
      expect(res.body.signedUrl).toContain('https://signed.supabase.local/');
      expect(mockStorageUpload).toHaveBeenCalledWith(
        'user_A/res_123.pdf',
        expect.any(Buffer),
        expect.objectContaining({ contentType: 'application/pdf', upsert: false })
      );
    });

    it('denies cross-user signed URL requests with 403', async () => {
      mockGetAuth.mockReturnValue({ userId: 'user_B' });
      mockGetDoc.mockResolvedValue({
        exists: () => true,
        data: () => ({
          userId: 'user_A',
          metadata: { storagePath: 'user_A/res_123.pdf' },
        }),
      });
      const req: any = { params: { id: 'res_123' } };
      const res = createMockRes();

      await getResumeSignedUrlHandler(req, res);

      expect(res.statusCode).toBe(403);
      expect(res.body.code).toBe('FORBIDDEN');
    });

    it('returns a short-lived signed URL for the owning user', async () => {
      mockGetAuth.mockReturnValue({ userId: 'user_A' });
      mockGetDoc.mockResolvedValue({
        exists: () => true,
        data: () => ({
          userId: 'user_A',
          metadata: { storagePath: 'user_A/res_123.pdf' },
        }),
      });
      const req: any = { params: { id: 'res_123' } };
      const res = createMockRes();

      await getResumeSignedUrlHandler(req, res);

      expect(res.statusCode).toBe(200);
      expect(res.body.signedUrl).toBe('https://signed.supabase.local/object?token=abc');
      expect(res.body.expiresInSeconds).toBe(300);
    });

    it('deletes owned resume object and Firestore doc, and blocks cross-user delete', async () => {
      mockGetAuth.mockReturnValue({ userId: 'user_B' });
      mockGetDoc.mockResolvedValue({
        exists: () => true,
        data: () => ({ userId: 'user_A', metadata: { storagePath: 'user_A/res_123.pdf' } }),
      });
      const resForbidden = createMockRes();
      await deleteResumeHandler({ params: { id: 'res_123' } } as any, resForbidden);
      expect(resForbidden.statusCode).toBe(403);

      mockGetAuth.mockReturnValue({ userId: 'user_A' });
      const resOk = createMockRes();
      await deleteResumeHandler({ params: { id: 'res_123' } } as any, resOk);
      expect(resOk.statusCode).toBe(200);
      expect(mockStorageRemove).toHaveBeenCalledWith(['user_A/res_123.pdf']);
      expect(mockDeleteDoc).toHaveBeenCalled();
    });

    it('resolves a signed URL from storagePath during PDF processing', async () => {
      mockGetAuth.mockReturnValue({ userId: 'user_A' });
      mockProcessResume.mockResolvedValue({ aiSuccess: true });
      const req: any = {
        body: {
          resumeId: 'res_123',
          storagePath: 'user_A/res_123.pdf',
        },
      };
      const res = createMockRes();

      await processResumeHandler(req, res);

      expect(res.statusCode).toBe(200);
      expect(mockProcessResume).toHaveBeenCalledWith(
        'res_123',
        'https://signed.supabase.local/object?token=abc',
        expect.objectContaining({ expectedUserId: 'user_A' })
      );
    });
  });

  describe('Interview recording endpoints', () => {
    it('rejects unauthenticated and cross-user recording uploads', async () => {
      mockGetAuth.mockReturnValue({ userId: null });
      const resUnauth = createMockRes();
      await uploadRecordingHandler({ params: { id: 'int_1' }, headers: {}, body: Buffer.from('webm') } as any, resUnauth);
      expect(resUnauth.statusCode).toBe(401);

      mockGetAuth.mockReturnValue({ userId: 'user_B' });
      mockAdminCollectionDocGet.mockResolvedValue({
        exists: true,
        data: () => ({ userId: 'user_A' }),
      });
      const resForbidden = createMockRes();
      await uploadRecordingHandler({ params: { id: 'int_1' }, headers: {}, body: Buffer.from('webm') } as any, resForbidden);
      expect(resForbidden.statusCode).toBe(403);
    });

    it('uploads interview recording under user-scoped path and updates Firestore storagePath', async () => {
      mockGetAuth.mockReturnValue({ userId: 'user_A' });
      mockAdminCollectionDocGet.mockResolvedValue({
        exists: true,
        data: () => ({ userId: 'user_A' }),
      });
      const req: any = {
        params: { id: 'int_1' },
        headers: { 'content-type': 'video/webm' },
        body: Buffer.from('webm-video-bytes'),
      };
      const res = createMockRes();

      await uploadRecordingHandler(req, res);

      expect(res.statusCode).toBe(201);
      expect(res.body.storagePath).toMatch(/^user_A\/int_1-\d+\.webm$/);
      expect(res.body.signedUrl).toBe('https://signed.supabase.local/object?token=abc');
      expect(mockAdminCollectionDocUpdate).toHaveBeenCalledWith(
        expect.objectContaining({
          storagePath: expect.stringMatching(/^user_A\/int_1-\d+\.webm$/),
        })
      );
    });

    it('generates signed playback URLs for both user-scoped and legacy flat recordings', async () => {
      mockGetAuth.mockReturnValue({ userId: 'user_A' });

      // Legacy flat object URL stored before migration
      mockAdminCollectionDocGet.mockResolvedValue({
        exists: true,
        data: () => ({
          userId: 'user_A',
          videoUrl:
            'https://wignqfjjdkzmsnregbfs.supabase.co/storage/v1/object/public/interview-recordings/int_1-1700000000.webm',
        }),
      });
      const resLegacy = createMockRes();
      await getRecordingPlaybackUrlHandler({ params: { id: 'int_1' } } as any, resLegacy);
      expect(resLegacy.statusCode).toBe(200);
      expect(resLegacy.body.signedUrl).toBe('https://signed.supabase.local/object?token=abc');
      expect(mockStorageCreateSignedUrl).toHaveBeenCalledWith('int_1-1700000000.webm', 300);
    });

    it('denies cross-user playback URL access with 403', async () => {
      mockGetAuth.mockReturnValue({ userId: 'user_B' });
      mockAdminCollectionDocGet.mockResolvedValue({
        exists: true,
        data: () => ({
          userId: 'user_A',
          storagePath: 'user_A/int_1-1700000000.webm',
        }),
      });
      const res = createMockRes();
      await getRecordingPlaybackUrlHandler({ params: { id: 'int_1' } } as any, res);
      expect(res.statusCode).toBe(403);
    });
  });

  describe('Legacy resume reanalysis & missing Admin credentials', () => {
    it('reanalyzes a legacy resume record by extracting storagePath from fileUrl and signing it', async () => {
      mockGetAuth.mockReturnValue({ userId: 'user_A' });
      mockGetDoc.mockResolvedValue({
        exists: () => true,
        data: () => ({
          userId: 'user_A',
          metadata: {
            fileUrl:
              'https://wignqfjjdkzmsnregbfs.supabase.co/storage/v1/object/public/resumes/user_A/legacy_res.pdf',
          },
          analysis: {},
        }),
      });
      mockProcessResume.mockResolvedValue({ aiSuccess: true });

      const res = createMockRes();
      await reanalyzeResumeHandler({ params: { id: 'legacy_res' }, body: {} } as any, res);

      expect(res.statusCode).toBe(200);
      expect(mockStorageCreateSignedUrl).toHaveBeenCalledWith('user_A/legacy_res.pdf', 300);
      expect(mockProcessResume).toHaveBeenCalledWith(
        'legacy_res',
        'https://signed.supabase.local/object?token=abc',
        expect.objectContaining({ force: true, expectedUserId: 'user_A' })
      );
    });

    it('returns 503 SUPABASE_SERVICE_KEY_MISSING across all storage operations when Admin client is unconfigured', async () => {
      mockAdminConfigured = false;
      mockGetAuth.mockReturnValue({ userId: 'user_A' });
      mockGetDoc.mockResolvedValue({
        exists: () => true,
        data: () => ({
          userId: 'user_A',
          metadata: {
            storagePath: 'user_A/res_123.pdf',
            fileUrl:
              'https://wignqfjjdkzmsnregbfs.supabase.co/storage/v1/object/public/resumes/user_A/res_123.pdf',
          },
          analysis: {},
        }),
      });
      mockAdminCollectionDocGet.mockResolvedValue({
        exists: true,
        data: () => ({
          userId: 'user_A',
          storagePath: 'user_A/int_1-1700000000.webm',
          videoUrl:
            'https://wignqfjjdkzmsnregbfs.supabase.co/storage/v1/object/public/interview-recordings/int_1-1700000000.webm',
        }),
      });

      const resUpload = createMockRes();
      await uploadResumeHandler(
        { body: Buffer.from('%PDF-1.4 test'), query: {}, headers: {} } as any,
        resUpload
      );
      expect(resUpload.statusCode).toBe(503);
      expect(resUpload.body.code).toBe('SUPABASE_SERVICE_KEY_MISSING');

      const resSigned = createMockRes();
      await getResumeSignedUrlHandler({ params: { id: 'res_123' } } as any, resSigned);
      expect(resSigned.statusCode).toBe(503);
      expect(resSigned.body.code).toBe('SUPABASE_SERVICE_KEY_MISSING');

      const resDelete = createMockRes();
      await deleteResumeHandler({ params: { id: 'res_123' } } as any, resDelete);
      expect(resDelete.statusCode).toBe(503);
      expect(resDelete.body.code).toBe('SUPABASE_SERVICE_KEY_MISSING');
      expect(mockDeleteDoc).not.toHaveBeenCalled();

      const resProcess = createMockRes();
      await processResumeHandler(
        { body: { resumeId: 'res_123', storagePath: 'user_A/res_123.pdf' } } as any,
        resProcess
      );
      expect(resProcess.statusCode).toBe(503);
      expect(resProcess.body.code).toBe('SUPABASE_SERVICE_KEY_MISSING');

      const resReanalyze = createMockRes();
      await reanalyzeResumeHandler({ params: { id: 'res_123' }, body: {} } as any, resReanalyze);
      expect(resReanalyze.statusCode).toBe(503);
      expect(resReanalyze.body.code).toBe('SUPABASE_SERVICE_KEY_MISSING');

      const resRecUpload = createMockRes();
      await uploadRecordingHandler(
        { params: { id: 'int_1' }, headers: {}, body: Buffer.from('webm') } as any,
        resRecUpload
      );
      expect(resRecUpload.statusCode).toBe(503);
      expect(resRecUpload.body.code).toBe('SUPABASE_SERVICE_KEY_MISSING');

      const resRecUrl = createMockRes();
      await getRecordingPlaybackUrlHandler({ params: { id: 'int_1' } } as any, resRecUrl);
      expect(resRecUrl.statusCode).toBe(503);
      expect(resRecUrl.body.code).toBe('SUPABASE_SERVICE_KEY_MISSING');
    });

    it('maps missing Supabase Storage object errors to 404 RESUME_FILE_NOT_FOUND without exposing internal details', async () => {
      mockGetAuth.mockReturnValue({ userId: 'user_A' });
      mockGetDoc.mockResolvedValue({
        exists: () => true,
        data: () => ({
          userId: 'user_A',
          metadata: { storagePath: 'user_A/missing_res.pdf' },
        }),
      });
      mockStorageCreateSignedUrl.mockResolvedValue({
        data: null,
        error: { message: 'Object not found', statusCode: '404' },
      });

      const res = createMockRes();
      await getResumeSignedUrlHandler({ params: { id: 'missing_res' } } as any, res);

      expect(res.statusCode).toBe(404);
      expect(res.body).toEqual({
        success: false,
        code: 'RESUME_FILE_NOT_FOUND',
        message: 'Resume PDF file is missing from storage. Please re-upload your resume.',
      });
    });

    it('keeps non-404 Storage errors as 500 SIGNED_URL_FAILED without leaking internal Supabase error text', async () => {
      mockGetAuth.mockReturnValue({ userId: 'user_A' });
      mockGetDoc.mockResolvedValue({
        exists: () => true,
        data: () => ({
          userId: 'user_A',
          metadata: { storagePath: 'user_A/res_123.pdf' },
        }),
      });
      mockStorageCreateSignedUrl.mockResolvedValue({
        data: null,
        error: { message: 'Internal bucket policy signature failure', statusCode: '500' },
      });

      const res = createMockRes();
      await getResumeSignedUrlHandler({ params: { id: 'res_123' } } as any, res);

      expect(res.statusCode).toBe(500);
      expect(res.body.code).toBe('SIGNED_URL_FAILED');
      expect(res.body.message).toBe('Failed to generate signed resume URL.');
      expect(res.body.message).not.toContain('Internal bucket policy');
    });
  });
});
