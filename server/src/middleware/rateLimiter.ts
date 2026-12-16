import type { Request, Response, NextFunction } from 'express';
import { getAuth } from '@clerk/express';

export interface RateLimiterOptions {
  windowMs: number;
  maxRequests: number;
  keyPrefix: string;
}

interface BucketEntry {
  count: number;
  resetAtMs: number;
}

/**
 * Lightweight in-memory sliding-window rate limiter keyed by Clerk userId (or IP fallback).
 * Returns HTTP 429 with Retry-After when exceeded.
 */
export function createRateLimiter(options: RateLimiterOptions) {
  const buckets = new Map<string, BucketEntry>();

  const middleware = (req: Request, res: Response, next: NextFunction) => {
    if (process.env.NODE_ENV === 'test' && process.env.ENABLE_RATE_LIMIT_IN_TEST !== 'true') {
      return next();
    }

    const nowMs = Date.now();
    let userId: string | null = null;
    try {
      userId = getAuth(req)?.userId ?? null;
    } catch {
      userId = null;
    }

    const identity = userId || req.ip || 'anonymous';
    const key = `${options.keyPrefix}:${identity}`;

    // Opportunistic cleanup when map grows
    if (buckets.size > 5000) {
      for (const [k, v] of buckets.entries()) {
        if (v.resetAtMs <= nowMs) buckets.delete(k);
      }
    }

    const existing = buckets.get(key);
    if (!existing || existing.resetAtMs <= nowMs) {
      buckets.set(key, { count: 1, resetAtMs: nowMs + options.windowMs });
      return next();
    }

    if (existing.count >= options.maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAtMs - nowMs) / 1000));
      res.setHeader('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        error: 'Too many requests. Please try again shortly.',
        code: 'RATE_LIMIT_EXCEEDED',
        retryAfterSeconds,
      });
    }

    existing.count += 1;
    return next();
  };

  middleware.reset = () => buckets.clear();
  return middleware;
}

export const interviewGenerationLimiter = createRateLimiter({
  keyPrefix: 'interview-gen',
  windowMs: 15 * 60_000,
  maxRequests: 15,
});

export const sessionCreateLimiter = createRateLimiter({
  keyPrefix: 'session-create',
  windowMs: 15 * 60_000,
  maxRequests: 25,
});

export const voiceTurnLimiter = createRateLimiter({
  keyPrefix: 'voice-turn',
  windowMs: 5 * 60_000,
  maxRequests: 120,
});

export const wsTicketLimiter = createRateLimiter({
  keyPrefix: 'ws-ticket',
  windowMs: 5 * 60_000,
  maxRequests: 30,
});

export const reportRetryLimiter = createRateLimiter({
  keyPrefix: 'report-retry',
  windowMs: 15 * 60_000,
  maxRequests: 15,
});

