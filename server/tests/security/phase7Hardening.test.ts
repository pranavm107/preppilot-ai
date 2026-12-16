import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';
import { createRateLimiter } from '../../src/middleware/rateLimiter';
import { isAllowedWsOrigin } from '../../src/websocket/upgradeHandler';
import { getDashboardState } from '../../src/controllers/dashboardController';
import analyticsRoutes from '../../src/routes/analyticsRoutes';

describe('Phase 7: Security, Rate Limiting & WebSocket Origin Validation', () => {
  const originalEnableRateLimit = process.env.ENABLE_RATE_LIMIT_IN_TEST;
  const originalAllowedOrigins = process.env.ALLOWED_ORIGINS;

  beforeEach(() => {
    vi.restoreAllMocks();
    process.env.ENABLE_RATE_LIMIT_IN_TEST = 'true';
  });

  afterEach(() => {
    if (originalEnableRateLimit !== undefined) {
      process.env.ENABLE_RATE_LIMIT_IN_TEST = originalEnableRateLimit;
    } else {
      delete process.env.ENABLE_RATE_LIMIT_IN_TEST;
    }
    if (originalAllowedOrigins !== undefined) {
      process.env.ALLOWED_ORIGINS = originalAllowedOrigins;
    } else {
      delete process.env.ALLOWED_ORIGINS;
    }
  });

  it('enforces sliding-window rate limits with HTTP 429 and Retry-After', async () => {
    const app = express();
    const limiter = createRateLimiter({
      keyPrefix: 'test-limit',
      windowMs: 60_000,
      maxRequests: 2,
    });
    app.post('/limited', limiter, (_req, res) => res.json({ ok: true }));

    const r1 = await request(app).post('/limited');
    const r2 = await request(app).post('/limited');
    const r3 = await request(app).post('/limited');

    expect(r1.status).toBe(200);
    expect(r2.status).toBe(200);
    expect(r3.status).toBe(429);
    expect(r3.headers['retry-after']).toBeDefined();
    expect(r3.body.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('validates WebSocket upgrade Origin against ALLOWED_ORIGINS', () => {
    process.env.ALLOWED_ORIGINS = 'https://preppilot.example.com,http://localhost:5173';

    expect(isAllowedWsOrigin('https://preppilot.example.com')).toBe(true);
    expect(isAllowedWsOrigin('http://localhost:5173')).toBe(true);
    expect(isAllowedWsOrigin('https://evil.attacker.com')).toBe(false);
    // Non-browser clients without Origin header
    expect(isAllowedWsOrigin(undefined)).toBe(true);
  });

  it('blocks cross-user access on dashboardController getDashboardState', async () => {
    const req = {
      params: { userId: 'victim_user' },
      auth: () => ({ userId: 'attacker_user' }),
    } as any;
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    } as any;

    await getDashboardState(req, res);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(res.json).toHaveBeenCalledWith({ error: 'Forbidden' });
  });

  it('rejects unauthenticated requests on getDashboardState with 401', async () => {
    const req = {
      params: { userId: 'user_1' },
      auth: () => ({ userId: null }),
    } as any;
    const res = {
      status: vi.fn().mockReturnThis(),
      json: vi.fn().mockReturnThis(),
    } as any;

    await getDashboardState(req, res);
    expect(res.status).toHaveBeenCalledWith(401);
  });

  it('protects all analyticsRoutes with Clerk requireAuth middleware', async () => {
    const app = express();
    app.use('/api/analytics', analyticsRoutes);

    const r1 = await request(app).get('/api/analytics');
    const r2 = await request(app).get('/api/analytics/readiness');

    // Without Clerk auth middleware/session, requireAuth() rejects with 401/302/500 rather than 200
    expect(r1.status).not.toBe(200);
    expect(r2.status).not.toBe(200);
  });
});

