import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';
import { createNewSession, getSession } from '../../src/controllers/interviewSessionController';
import * as sessionStorageService from '../../src/services/runtime/sessionStorageService';
import * as interviewStorageService from '../../src/services/interview/interviewStorageService';
import * as sessionService from '../../src/services/runtime/sessionService';

vi.mock('../../src/services/runtime/sessionStorageService', () => ({
  createInterviewSession: vi.fn(),
  getInterviewSessionById: vi.fn(),
  updateInterviewSession: vi.fn(),
  deleteInterviewSession: vi.fn()
}));

vi.mock('../../src/services/interview/interviewStorageService', () => ({
  getInterviewById: vi.fn(),
  saveInterview: vi.fn(),
  deleteInterview: vi.fn()
}));

vi.mock('../../src/services/runtime/sessionService', () => ({
  initializeSession: vi.fn(),
  startSession: vi.fn(),
  submitAnswer: vi.fn(),
  proceedToNextQuestion: vi.fn(),
  skipQuestion: vi.fn()
}));

vi.mock('../../src/services/runtime/eventLogger', () => ({
  logSessionEvent: vi.fn()
}));

const app = express();
app.use(express.json());

app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader === 'Bearer valid-token') {
    (req as any).auth = () => ({ userId: 'user-123' });
  } else if (authHeader === 'Bearer other-token') {
    (req as any).auth = () => ({ userId: 'other-user' });
  } else {
    (req as any).auth = () => ({ userId: null });
  }
  next();
});

app.post('/api/interview-sessions', createNewSession);
app.get('/api/interview-sessions/:id', getSession);

describe('interviewSessionController', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('createNewSession', () => {
    it('returns 400 when interviewId or userId is missing', async () => {
      const res = await request(app)
        .post('/api/interview-sessions')
        .set('Authorization', 'Bearer valid-token')
        .send({});

      expect(res.status).toBe(400);
      expect(res.body.error).toContain('Missing interviewId or unauthorized');
    });

    it('returns 404 when interview is not found', async () => {
      vi.mocked(interviewStorageService.getInterviewById).mockResolvedValueOnce(null);

      const res = await request(app)
        .post('/api/interview-sessions')
        .set('Authorization', 'Bearer valid-token')
        .send({ interviewId: 'non-existent-interview' });

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Interview not found');
    });

    it('returns 201 with initialized session on success', async () => {
      const mockInterview = {
        id: 'int-123',
        userId: 'user-123',
        questions: [{ id: 'q-1', question: 'Tell me about yourself' }]
      };
      const mockSession = {
        id: 'session_123',
        interviewId: 'int-123',
        userId: 'user-123',
        state: 'CREATED',
        progress: { currentQuestionIndex: -1, totalQuestions: 1, isComplete: false }
      };

      vi.mocked(interviewStorageService.getInterviewById).mockResolvedValueOnce(mockInterview as any);
      vi.mocked(sessionService.initializeSession).mockResolvedValueOnce(mockSession as any);

      const res = await request(app)
        .post('/api/interview-sessions')
        .set('Authorization', 'Bearer valid-token')
        .send({ interviewId: 'int-123' });

      expect(res.status).toBe(201);
      expect(res.body).toEqual(mockSession);
      expect(sessionService.initializeSession).toHaveBeenCalledWith('int-123', 'user-123', mockInterview);
    });
  });

  describe('getSession', () => {
    it('returns 401 when user is unauthenticated', async () => {
      const res = await request(app)
        .get('/api/interview-sessions/session_123');

      expect(res.status).toBe(401);
      expect(res.body.error).toBe('Unauthorized');
    });

    it('returns 404 when session does not exist', async () => {
      vi.mocked(sessionStorageService.getInterviewSessionById).mockResolvedValueOnce(null);

      const res = await request(app)
        .get('/api/interview-sessions/session_missing')
        .set('Authorization', 'Bearer valid-token');

      expect(res.status).toBe(404);
      expect(res.body.error).toBe('Session not found');
    });

    it('returns 403 when session belongs to a different user', async () => {
      vi.mocked(sessionStorageService.getInterviewSessionById).mockResolvedValueOnce({
        id: 'session_123',
        interviewId: 'int-123',
        userId: 'someone-else',
        state: 'CREATED'
      } as any);

      const res = await request(app)
        .get('/api/interview-sessions/session_123')
        .set('Authorization', 'Bearer valid-token');

      expect(res.status).toBe(403);
      expect(res.body.error).toBe('Forbidden');
    });

    it('returns 200 with session when user is authorized owner', async () => {
      const mockSession = {
        id: 'session_123',
        interviewId: 'int-123',
        userId: 'user-123',
        state: 'CREATED',
        progress: { currentQuestionIndex: 0, totalQuestions: 5, isComplete: false }
      };

      vi.mocked(sessionStorageService.getInterviewSessionById).mockResolvedValueOnce(mockSession as any);

      const res = await request(app)
        .get('/api/interview-sessions/session_123')
        .set('Authorization', 'Bearer valid-token');

      expect(res.status).toBe(200);
      expect(res.body).toEqual(mockSession);
    });
  });
});
