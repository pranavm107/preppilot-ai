import { describe, it, expect, vi, beforeEach } from 'vitest';
import {
  getResolvedCareerProfile,
  upsertUserCareerProfile,
} from '../../src/services/career/careerProfileService';
import { db } from '../../src/config/firebaseAdmin';

const mockDocGet = vi.fn();
const mockDocSet = vi.fn();
const mockWhereGet = vi.fn();

vi.mock('../../src/config/firebaseAdmin', () => ({
  db: {
    collection: vi.fn((name: string) => {
      if (name === 'resumes') {
        return {
          where: vi.fn(() => ({
            get: mockWhereGet,
          })),
          doc: vi.fn((id: string) => ({
            get: () => mockDocGet('resumes', id),
          })),
        };
      }
      return {
        doc: vi.fn((id: string) => ({
          get: () => mockDocGet(name, id),
          set: (data: any, opts: any) => mockDocSet(name, id, data, opts),
        })),
      };
    }),
  },
}));

describe('careerProfileService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockDocSet.mockResolvedValue(undefined);
  });

  it('resolves meaningful filenames from metadata.fileName and marks default resume', async () => {
    mockDocGet.mockImplementation(async (col: string) => {
      if (col === 'careerProfiles') return { exists: false };
      if (col === 'userSettings') return { exists: false };
      if (col === 'users') return { exists: true, data: () => ({ defaultResumeId: 'r2' }) };
      return { exists: false };
    });

    mockWhereGet.mockResolvedValue({
      empty: false,
      docs: [
        {
          id: 'r1',
          data: () => ({
            metadata: { fileName: 'Backend_CV.pdf' },
            analysis: { parsedText: 'Backend Engineer Node.js', skills: ['Node.js'], structuredResume: { recommendedRoles: ['Backend Engineer'] } },
          }),
        },
        {
          id: 'r2',
          data: () => ({
            originalFileName: 'ML_Resume.pdf',
            skills: ['Python', 'PyTorch'],
          }),
        },
      ],
    });

    const result = await getResolvedCareerProfile('user-1');

    expect(result.resumes).toHaveLength(2);
    expect(result.resumes[0]).toMatchObject({ id: 'r1', fileName: 'Backend_CV.pdf', hasAnalysis: true, isDefault: false });
    expect(result.resumes[1]).toMatchObject({ id: 'r2', fileName: 'ML_Resume.pdf', isDefault: true });
    expect(result.profile.selectedResumeId).toBe('r1');
  });

  it('rejects saving a resume that belongs to another user', async () => {
    mockDocGet.mockImplementation(async (col: string, id: string) => {
      if (col === 'resumes' && id === 'other-resume') {
        return { exists: true, data: () => ({ userId: 'someone-else' }) };
      }
      return { exists: false };
    });

    await expect(
      upsertUserCareerProfile('user-1', {
        targetRole: 'AI/ML Engineer',
        targetCompany: '',
        experienceLevel: 'Mid',
        technicalSkills: ['Python'],
        careerGoals: '',
        preferredInterviewType: 'Technical',
        selectedResumeId: 'other-resume',
      })
    ).rejects.toThrow('Unauthorized: Resume does not belong to the user');

    expect(mockDocSet).not.toHaveBeenCalled();
  });

  it('persists career profile and selectedResumeId under authenticated userId', async () => {
    mockDocGet.mockImplementation(async (col: string, id: string) => {
      if (col === 'resumes' && id === 'my-resume') {
        return { exists: true, data: () => ({ userId: 'user-1' }) };
      }
      return { exists: false };
    });

    const saved = await upsertUserCareerProfile('user-1', {
      targetRole: 'AI/ML Engineer',
      targetCompany: 'OpenAI',
      experienceLevel: 'Senior',
      technicalSkills: ['Python', 'PyTorch'],
      careerGoals: 'Prepare for ML systems interviews',
      preferredInterviewType: 'Technical',
      selectedResumeId: 'my-resume',
    });

    expect(saved.selectedResumeId).toBe('my-resume');
    expect(mockDocSet).toHaveBeenCalledWith(
      'careerProfiles',
      'user-1',
      expect.objectContaining({
        userId: 'user-1',
        profile: expect.objectContaining({
          targetRole: 'AI/ML Engineer',
          selectedResumeId: 'my-resume',
        }),
      }),
      { merge: true }
    );
  });

  it('follows exact resume selection priority (analyzed default > latest analyzed > unanalyzed default) and surfaces FAILED status', async () => {
    mockDocGet.mockImplementation(async (col: string) => {
      if (col === 'careerProfiles') return { exists: false };
      if (col === 'userSettings') return { exists: false };
      if (col === 'users') return { exists: true, data: () => ({ defaultResumeId: 'r-unanalyzed-default' }) };
      return { exists: false };
    });

    mockWhereGet.mockResolvedValue({
      empty: false,
      docs: [
        {
          id: 'r-unanalyzed-default',
          data: () => ({
            metadata: { fileName: 'Default_Unanalyzed.pdf' },
            status: { state: 'FAILED', error: { message: 'PDF download failed' } },
          }),
        },
        {
          id: 'r-analyzed',
          data: () => ({
            metadata: { fileName: 'Analyzed_CV.pdf' },
            status: { state: 'AI_COMPLETED' },
            analysis: { parsedText: 'Python ML', skills: ['Python'], structuredResume: { recommendedRoles: ['ML Engineer'] } },
          }),
        },
      ],
    });

    const result = await getResolvedCareerProfile('user-1');

    // Most recently uploaded analyzed resume takes precedence over unanalyzed default
    expect(result.profile.selectedResumeId).toBe('r-analyzed');
    expect(result.resumes.find(r => r.id === 'r-unanalyzed-default')).toMatchObject({
      analysisStatus: 'FAILED',
      analysisError: 'PDF download failed',
      isDefault: true,
    });
    expect(result.resumes.find(r => r.id === 'r-analyzed')).toMatchObject({
      analysisStatus: 'ANALYZED',
    });
  });

  it('never marks a resume ANALYZED without extracted text even if skills exist, and preserves earlier valid analysis when a retry fails', async () => {
    mockDocGet.mockImplementation(async (col: string) => {
      if (col === 'careerProfiles') return { exists: false };
      if (col === 'userSettings') return { exists: false };
      if (col === 'users') return { exists: false };
      return { exists: false };
    });

    mockWhereGet.mockResolvedValue({
      empty: false,
      docs: [
        {
          id: 'r-skills-no-text',
          data: () => ({
            metadata: { fileName: 'Partial_Failed.pdf' },
            status: { state: 'FAILED', error: { message: 'Storage unreachable' } },
            skills: ['Python'],
            analysis: {},
          }),
        },
        {
          id: 'r-preserved',
          data: () => ({
            metadata: { fileName: 'Preserved_Valid.pdf' },
            status: { state: 'FAILED', error: { message: 'Latest retry failed' } },
            analysis: {
              parsedText: 'Valid extracted text from earlier run',
              structuredResume: { recommendedRoles: ['ML Engineer'] },
              skills: ['PyTorch'],
            },
          }),
        },
      ],
    });

    const result = await getResolvedCareerProfile('user-1');

    expect(result.resumes.find(r => r.id === 'r-skills-no-text')).toMatchObject({
      analysisStatus: 'FAILED',
      hasAnalysis: false,
      skills: [],
      analysisError: 'Storage unreachable',
    });
    expect(result.resumes.find(r => r.id === 'r-preserved')).toMatchObject({
      analysisStatus: 'ANALYZED',
      hasAnalysis: true,
      latestAttemptFailed: true,
      latestAttemptError: 'Latest retry failed',
      skills: ['PyTorch'],
    });
  });
});

