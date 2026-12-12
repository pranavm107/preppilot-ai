import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import { analyzeSmartSetupController } from '../../src/controllers/interviewController';
import * as smartSetupService from '../../src/services/interview/smartSetupService';

const mockGet = vi.fn();
const mockDoc = vi.fn(() => ({
  get: mockGet
}));
const mockCollection = vi.fn(() => ({
  doc: mockDoc
}));

vi.mock('../../src/config/firebaseAdmin', () => ({
  db: {
    collection: (col: string) => mockCollection(col)
  }
}));

vi.mock('../../src/services/interview/smartSetupService', () => ({
  analyzeSmartSetup: vi.fn()
}));

const app = express();
app.use(express.json());

app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader === 'Bearer valid-token') {
    (req as any).auth = () => ({ userId: 'user-123' });
  } else {
    (req as any).auth = () => ({ userId: null });
  }
  next();
});

app.post('/api/interviews/smart-setup', analyzeSmartSetupController);

describe('analyzeSmartSetupController', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns 401 with standardized error if unauthenticated', async () => {
    const res = await request(app)
      .post('/api/interviews/smart-setup')
      .send({ jobDescription: 'Frontend Dev' });

    expect(res.status).toBe(401);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'UNAUTHORIZED',
        message: 'Unauthorized'
      }
    });
  });

  it('returns 400 MISSING_INPUT when neither resume nor job description is provided', async () => {
    const res = await request(app)
      .post('/api/interviews/smart-setup')
      .set('Authorization', 'Bearer valid-token')
      .send({});

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'MISSING_INPUT',
        message: 'Must provide either a valid resume with extracted text or a job description.'
      }
    });
  });

  it('returns 400 INVALID_RESUME_ID when resume does not exist and no job description provided', async () => {
    mockGet.mockResolvedValueOnce({
      exists: false
    });

    const res = await request(app)
      .post('/api/interviews/smart-setup')
      .set('Authorization', 'Bearer valid-token')
      .send({ resumeId: 'non-existent' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'INVALID_RESUME_ID',
        message: 'The selected resume could not be found or does not belong to your account. Please select a valid resume or provide a job description.'
      }
    });
  });

  it('returns 400 RESUME_TEXT_MISSING when resume exists but has empty extracted text', async () => {
    mockGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({
        userId: 'user-123',
        analysis: {
          parsedText: '',
          normalizedText: ''
        }
      })
    });

    const res = await request(app)
      .post('/api/interviews/smart-setup')
      .set('Authorization', 'Bearer valid-token')
      .send({ resumeId: 'empty-resume' });

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'RESUME_TEXT_MISSING',
        message: 'The selected resume does not have extracted text. Please re-upload or reprocess your resume in Resume Manager, or provide a job description.'
      }
    });
  });

  it('returns 200 with result when job description is valid', async () => {
    const mockResult = {
      role: 'Full Stack Engineer',
      company: 'TechCorp',
      experienceLevel: 'Mid',
      recommendedInterviewType: 'Technical',
      recommendedDifficulty: 'Medium',
      recommendedQuestionCount: 5,
      skills: ['React', 'Node.js'],
      focusAreas: ['System Design'],
      reasoning: 'Strong backend focus.',
      confidence: 'High'
    };

    vi.mocked(smartSetupService.analyzeSmartSetup).mockResolvedValueOnce(mockResult as any);

    const res = await request(app)
      .post('/api/interviews/smart-setup')
      .set('Authorization', 'Bearer valid-token')
      .send({ jobDescription: 'Looking for a Senior React Engineer' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: mockResult
    });
    expect(smartSetupService.analyzeSmartSetup).toHaveBeenCalledWith(
      null,
      'Looking for a Senior React Engineer',
      'user-123'
    );
  });

  it('returns 200 with result when client provides pasted resumeText directly without stored resume', async () => {
    const mockResult = {
      role: 'Backend Engineer',
      company: 'DataFlow',
      experienceLevel: 'Senior',
      recommendedInterviewType: 'Technical',
      recommendedDifficulty: 'Hard',
      recommendedQuestionCount: 5,
      skills: ['Python', 'PostgreSQL'],
      focusAreas: ['Distributed Systems'],
      reasoning: 'Strong Python backend experience.',
      confidence: 'High'
    };

    vi.mocked(smartSetupService.analyzeSmartSetup).mockResolvedValueOnce(mockResult as any);

    const res = await request(app)
      .post('/api/interviews/smart-setup')
      .set('Authorization', 'Bearer valid-token')
      .send({ resumeText: 'Senior Backend Engineer with 6 years experience in Python, Django, PostgreSQL.' });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      data: mockResult
    });
    expect(smartSetupService.analyzeSmartSetup).toHaveBeenCalledWith(
      'Senior Backend Engineer with 6 years experience in Python, Django, PostgreSQL.',
      null,
      'user-123'
    );
  });

  it('safely uses pasted resumeText when selected resume has no extracted text', async () => {
    mockGet.mockResolvedValueOnce({
      exists: true,
      data: () => ({
        userId: 'user-123',
        analysis: {}
      })
    });

    const mockResult = {
      role: 'Full Stack Engineer',
      company: '',
      experienceLevel: 'Mid',
      recommendedInterviewType: 'Mixed',
      recommendedDifficulty: 'Medium',
      recommendedQuestionCount: 5,
      skills: ['React', 'Node.js'],
      focusAreas: ['Full Stack Development'],
      reasoning: 'Balanced web stack skills.',
      confidence: 'Medium'
    };

    vi.mocked(smartSetupService.analyzeSmartSetup).mockResolvedValueOnce(mockResult as any);

    const res = await request(app)
      .post('/api/interviews/smart-setup')
      .set('Authorization', 'Bearer valid-token')
      .send({
        resumeId: 'empty-text-resume',
        resumeText: 'Full stack developer proficient in React and Node.js.'
      });

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(smartSetupService.analyzeSmartSetup).toHaveBeenCalledWith(
      'Full stack developer proficient in React and Node.js.',
      null,
      'user-123'
    );
  });
});
