import { describe, it, expect, vi, beforeEach } from 'vitest';
import { processResume } from '../../src/services/resumeProcessingService';
import * as downloadUtil from '../../src/utils/downloadResume';
import * as pdfParser from '../../src/services/pdfParserService';
import * as normalizer from '../../src/services/resumeNormalizerService';
import * as validator from '../../src/services/structuredResumeValidator';
import * as aiService from '../../src/services/ai/resumeAnalysisService';

const mockGetDoc = vi.fn();
const mockUpdateDoc = vi.fn();
const mockGetDocs = vi.fn();

vi.mock('firebase/firestore', () => ({
  doc: vi.fn((_db: any, _col: string, id: string) => ({ id })),
  getDoc: (...args: any[]) => mockGetDoc(...args),
  updateDoc: (...args: any[]) => mockUpdateDoc(...args),
  collection: vi.fn(() => ({})),
  query: vi.fn(() => ({})),
  where: vi.fn(() => ({})),
  getDocs: (...args: any[]) => mockGetDocs(...args),
  serverTimestamp: vi.fn(() => 'SERVER_TS'),
}));

vi.mock('../../src/config/firebase.config', () => ({ db: {} }));
vi.mock('../../src/utils/downloadResume');
vi.mock('../../src/services/pdfParserService');
vi.mock('../../src/services/resumeNormalizerService');
vi.mock('../../src/services/structuredResumeValidator');
vi.mock('../../src/services/ai/resumeAnalysisService');
vi.mock('../../src/services/achievementRuleEngine', () => ({
  achievementRuleEngine: { evaluateAchievementEvent: vi.fn().mockResolvedValue(undefined) },
}));

describe('resumeProcessingService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUpdateDoc.mockResolvedValue(undefined);
    mockGetDocs.mockResolvedValue({ empty: true, docs: [] });
  });

  it('rejects processing when expectedUserId does not own the resume', async () => {
    mockGetDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ userId: 'owner-1', status: { state: 'UPLOADED' } }),
    });

    await expect(
      processResume('res-1', 'https://example.com/a.pdf', { expectedUserId: 'attacker-2' })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(mockUpdateDoc).not.toHaveBeenCalled();
  });

  it('prevents duplicate processing when already PROCESSING or AI_COMPLETED', async () => {
    mockGetDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ userId: 'u1', status: { state: 'PROCESSING' } }),
    });

    const res1 = await processResume('res-1', 'https://example.com/a.pdf');
    expect(res1).toMatchObject({ success: true, duplicate: true });
    expect(downloadUtil.downloadResume).not.toHaveBeenCalled();

    mockGetDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({
        userId: 'u1',
        status: { state: 'AI_COMPLETED' },
        analysis: { aiAnalysis: { atsScore: 85 } },
      }),
    });

    const res2 = await processResume('res-1', 'https://example.com/a.pdf');
    expect(res2).toMatchObject({ success: true, aiSuccess: true, duplicate: true });
    expect(downloadUtil.downloadResume).not.toHaveBeenCalled();
  });

  it('handles storage download failure and preserves any existing analysis', async () => {
    mockGetDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({
        userId: 'u1',
        status: { state: 'FAILED' },
        analysis: { parsedText: 'old text' },
      }),
    });
    vi.mocked(downloadUtil.downloadResume).mockRejectedValue(
      Object.assign(new Error('Storage unreachable'), { code: 'STORAGE_UNREACHABLE', retryable: true })
    );

    await expect(
      processResume('res-1', 'https://example.com/a.pdf', { force: true })
    ).rejects.toMatchObject({ code: 'STORAGE_UNREACHABLE', retryable: true });

    const lastUpdatePayload = mockUpdateDoc.mock.calls[mockUpdateDoc.mock.calls.length - 1][1];
    expect(lastUpdatePayload['status.state']).toBe('FAILED');
    expect(lastUpdatePayload).not.toHaveProperty('analysis.parsedText');
  });

  it('handles PDF extraction failure with structured error', async () => {
    mockGetDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ userId: 'u1', status: { state: 'UPLOADED' } }),
    });
    vi.mocked(downloadUtil.downloadResume).mockResolvedValue(Buffer.from('%PDF-1.4'));
    vi.mocked(pdfParser.parsePdf).mockRejectedValue(
      Object.assign(new Error('Password protected'), { code: 'PASSWORD_PROTECTED_PDF', retryable: false })
    );

    await expect(
      processResume('res-1', 'https://example.com/a.pdf')
    ).rejects.toMatchObject({ code: 'PASSWORD_PROTECTED_PDF', phase: 'PARSING' });
  });

  it('completes extraction, structuring, and AI analysis on valid PDF and supports force retry', async () => {
    mockGetDoc.mockResolvedValue({
      exists: () => true,
      data: () => ({ userId: 'u1', status: { state: 'FAILED' } }),
    });
    vi.mocked(downloadUtil.downloadResume).mockResolvedValue(Buffer.from('%PDF-1.4 valid'));
    vi.mocked(pdfParser.parsePdf).mockResolvedValue('Pranav Agneesh - AI/ML Engineer - Python PyTorch');
    vi.mocked(normalizer.normalizeResumeText).mockReturnValue({
      normalizedText: 'Pranav Agneesh AI ML Engineer Python PyTorch',
      normalizationStats: {},
      entities: {},
      sections: {},
      language: 'en',
      structuredResume: { skills: ['Python', 'PyTorch'], recommendedRoles: ['AI/ML Engineer'] },
      timings: { normalizeMs: 1, entityExtractionMs: 1, sectionDetectionMs: 1, structureMs: 1 },
    } as any);
    vi.mocked(validator.validateStructuredResume).mockReturnValue(undefined as any);
    vi.mocked(aiService.analyzeStructuredResume).mockResolvedValue({ atsScore: 90 } as any);

    const res = await processResume('res-1', 'https://example.com/a.pdf', {
      force: true,
      expectedUserId: 'u1',
    });

    expect(res).toMatchObject({ success: true, aiSuccess: true });
    const finalStatusUpdate = mockUpdateDoc.mock.calls.find(c => c[1]['status.state'] === 'AI_COMPLETED');
    expect(finalStatusUpdate).toBeDefined();
  });
});

