import { describe, it, expect, vi, beforeEach } from 'vitest';
import express from 'express';
import request from 'supertest';

const { mockCreateCustomToken, mockClerkAuth } = vi.hoisted(() => ({
  mockCreateCustomToken: vi.fn(),
  mockClerkAuth: { userId: 'user_clerk_123' as string | null },
}));

vi.mock('../../src/config/firebaseAdmin', () => ({}));

vi.mock('firebase-admin/auth', () => ({
  getAuth: () => ({
    createCustomToken: mockCreateCustomToken,
  }),
}));

vi.mock('@clerk/express', () => ({
  requireAuth: () => (req: any, res: any, next: any) => {
    if (!mockClerkAuth.userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    return next();
  },
  getAuth: () => ({ userId: mockClerkAuth.userId }),
}));

import authRoutes from '../../src/routes/authRoutes';

describe('authRoutes POST /api/auth/firebase-token', () => {
  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);

  beforeEach(() => {
    vi.clearAllMocks();
    mockClerkAuth.userId = 'user_clerk_123';
    mockCreateCustomToken.mockResolvedValue('firebase-custom-token-abc');
  });

  it('rejects unauthenticated requests with 401', async () => {
    mockClerkAuth.userId = null;
    const res = await request(app).post('/api/auth/firebase-token');
    expect(res.status).toBe(401);
    expect(mockCreateCustomToken).not.toHaveBeenCalled();
  });

  it('mints a Firebase custom token for the authenticated Clerk userId', async () => {
    const res = await request(app).post('/api/auth/firebase-token');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ token: 'firebase-custom-token-abc' });
    expect(mockCreateCustomToken).toHaveBeenCalledWith('user_clerk_123');
  });
});

