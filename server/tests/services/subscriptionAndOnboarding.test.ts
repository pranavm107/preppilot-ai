import { describe, it, expect, vi, beforeEach } from 'vitest';
import request from 'supertest';
import express from 'express';

// In-memory Firestore mock supporting transactions, doc(), get(), set(), update(), where()
const store: Record<string, Record<string, any>> = {
  interviewProfiles: undefined,
  users: {},
  subscriptions: {},
  userProfiles: {},
  careerProfiles: {},
  interviews: {},
  interviewSessions: {},
  interviewReports: {},
  upgradeRequests: {},
  resumes: {},
};

function makeDocRef(collectionName: string, docId: string) {
  return {
    id: docId,
    _collection: collectionName,
    get: async () => {
      const data = store[collectionName]?.[docId];
      return {
        exists: data !== undefined,
        id: docId,
        data: () => (data ? { ...data } : undefined),
      };
    },
    set: async (data: any, opts?: { merge?: boolean }) => {
      if (!store[collectionName]) store[collectionName] = {};
      if (opts?.merge && store[collectionName][docId]) {
        store[collectionName][docId] = { ...store[collectionName][docId], ...data };
      } else {
        store[collectionName][docId] = { ...data };
      }
    },
    update: async (data: any) => {
      if (!store[collectionName]?.[docId]) {
        throw new Error(`Document ${collectionName}/${docId} does not exist`);
      }
      store[collectionName][docId] = { ...store[collectionName][docId], ...data };
    },
  };
}

vi.mock('../../src/config/firebaseAdmin', () => ({
  db: {
    collection: (name: string) => ({
      doc: (id: string) => makeDocRef(name, id),
      where: (field: string, _op: string, value: any) => ({
        get: async () => {
          const docs = Object.entries(store[name] || {})
            .filter(([, v]) => v?.[field] === value)
            .map(([id, v]) => ({
              id,
              data: () => ({ ...v }),
            }));
          return {
            empty: docs.length === 0,
            size: docs.length,
            docs,
          };
        },
      }),
    }),
    runTransaction: async (fn: (tx: any) => Promise<any>) => {
      const tx = {
        get: async (ref: any) => ref.get(),
        set: (ref: any, data: any, opts?: any) => ref.set(data, opts),
        update: (ref: any, data: any) => ref.update(data),
      };
      return fn(tx);
    },
  },
}));

// Mock Clerk middleware for route tests
vi.mock('@clerk/express', () => ({
  requireAuth: () => (req: any, res: any, next: any) => {
    const authHeader = req.headers.authorization;
    if (authHeader === 'Bearer user-a') {
      req.auth = () => ({ userId: 'user-a' });
      return next();
    }
    if (authHeader === 'Bearer user-b') {
      req.auth = () => ({ userId: 'user-b' });
      return next();
    }
    return res.status(401).json({ error: 'Unauthorized' });
  },
  getAuth: (req: any) => (typeof req.auth === 'function' ? req.auth() : req.auth),
}));

import { SubscriptionService, SubscriptionError } from '../../src/services/subscription/subscriptionService';
import { EntitlementService } from '../../src/services/subscription/entitlementService';
import { ProfileService } from '../../src/services/profile/profileService';
import subscriptionRoutes from '../../src/routes/subscriptionRoutes';
import profileRoutes from '../../src/routes/profileRoutes';
import onboardingRoutes from '../../src/routes/onboardingRoutes';
import { OnboardingProgressService } from '../../src/services/onboarding/onboardingProgressService';

const app = express();
app.use(express.json());
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/profile', profileRoutes);
app.use('/api/onboarding', onboardingRoutes);

describe('Subscription, Provisioning & Onboarding Backend', () => {
  beforeEach(() => {
    store.users = {};
    store.subscriptions = {};
    store.userProfiles = {};
    store.careerProfiles = {};
    store.interviews = {};
    store.interviewSessions = {};
    store.interviewReports = {};
    store.upgradeRequests = {};
    store.resumes = {};
  });

  it('1. new registration automatically creates a FREE active subscription', async () => {
    const result = await ProfileService.provisionAuthenticatedUser('user-new', {
      email: 'new@example.com',
      fullName: 'New User',
    });

    expect(result.isNewUser).toBe(true);
    expect(result.isNewSubscription).toBe(true);
    expect(result.subscription.planId).toBe('FREE');
    expect(result.subscription.status).toBe('ACTIVE');
    expect(result.subscription.price).toBe(0);
    expect(result.subscription.currency).toBe('INR');
    expect(result.subscription.expiresAt).toBeNull();
    expect(result.subscription.source).toBe('SIGNUP');
    expect(result.profile.isOnboarded).toBe(false);
  });

  it('2. subscription creation is idempotent across repeated calls', async () => {
    const first = await SubscriptionService.ensureUserSubscription('user-1', 'SIGNUP');
    const second = await SubscriptionService.ensureUserSubscription('user-1', 'SIGNUP');

    expect(first.isNewSubscription).toBe(true);
    expect(second.isNewSubscription).toBe(false);
    expect(second.subscription.subscriptionId).toBe(first.subscription.subscriptionId);
    expect(Object.keys(store.subscriptions)).toHaveLength(1);
  });

  it('3. existing users without subscriptions receive FREE while preserving profile data', async () => {
    store.users['legacy-user'] = {
      id: 'legacy-user',
      name: 'Legacy User',
      email: 'legacy@example.com',
      plan: 'Free',
      interviewCount: 2,
      isOnboarded: true,
    };

    const result = await ProfileService.provisionAuthenticatedUser('legacy-user');

    expect(result.isNewUser).toBe(false);
    expect(result.subscription.planId).toBe('FREE');
    expect(result.subscription.source).toBe('MIGRATION');
    expect(store.users['legacy-user'].interviewCount).toBe(2);
    expect(store.users['legacy-user'].isOnboarded).toBe(true);
  });

  it('4 & 5. existing valid Pro subscriptions are preserved and never downgraded', async () => {
    store.subscriptions['pro-user'] = {
      subscriptionId: 'sub_pro_123',
      userId: 'pro-user',
      planId: 'PRO',
      status: 'ACTIVE',
      billingCycle: 'MONTHLY',
      price: 0,
      currency: 'INR',
      activatedAt: '2026-01-01T00:00:00.000Z',
      expiresAt: null,
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      source: 'PROMO',
    };

    const result = await SubscriptionService.ensureUserSubscription('pro-user', 'SIGNUP');
    expect(result.isNewSubscription).toBe(false);
    expect(result.subscription.planId).toBe('PRO');
    expect(result.subscription.subscriptionId).toBe('sub_pro_123');
  });

  it('6. unauthenticated subscription and profile requests return 401', async () => {
    const subRes = await request(app).get('/api/subscriptions/me');
    const profRes = await request(app).get('/api/profile/me');
    const onbRes = await request(app).post('/api/onboarding/complete').send({});

    expect(subRes.status).toBe(401);
    expect(profRes.status).toBe(401);
    expect(onbRes.status).toBe(401);
  });

  it('7. users can only access their own subscription regardless of query/body parameters', async () => {
    await SubscriptionService.ensureUserSubscription('user-b', 'SIGNUP');
    store.subscriptions['user-b'].planId = 'PRO';

    const res = await request(app)
      .get('/api/subscriptions/me?userId=user-b')
      .set('Authorization', 'Bearer user-a');

    expect(res.status).toBe(200);
    expect(res.body.subscription.userId).toBe('user-a');
    expect(res.body.subscription.planId).toBe('FREE');
  });

  it('8. users cannot assign themselves Pro or Enterprise via upgrade endpoint', async () => {
    const proRes = await request(app)
      .post('/api/subscriptions/upgrade')
      .set('Authorization', 'Bearer user-a')
      .send({ planId: 'PRO' });

    expect(proRes.status).toBe(501);
    expect(proRes.body.code).toBe('PAYMENT_NOT_CONFIGURED');

    const entRes = await request(app)
      .post('/api/subscriptions/upgrade')
      .set('Authorization', 'Bearer user-a')
      .send({ planId: 'ENTERPRISE' });

    expect(entRes.status).toBe(400);
    expect(entRes.body.code).toBe('CONTACT_SALES_REQUIRED');

    const meRes = await request(app)
      .get('/api/subscriptions/me')
      .set('Authorization', 'Bearer user-a');
    expect(meRes.body.subscription.planId).toBe('FREE');
  });

  it('10. profile setup persists and completes onboarding via backend endpoints', async () => {
    const putRes = await request(app)
      .put('/api/profile/me')
      .set('Authorization', 'Bearer user-a')
      .send({
        fullName: 'Aarav Sharma',
        targetRole: 'Backend Engineer',
        technicalSkills: ['Node.js', 'TypeScript'],
        onboardingStep: 4,
      });

    expect(putRes.status).toBe(200);
    expect(putRes.body.profile.fullName).toBe('Aarav Sharma');
    expect(putRes.body.profile.onboardingStep).toBe(4);
    expect(putRes.body.profile.isOnboarded).toBe(false);

    const completeRes = await request(app)
      .post('/api/onboarding/complete')
      .set('Authorization', 'Bearer user-a')
      .send({});

    expect(completeRes.status).toBe(200);
    expect(completeRes.body.isOnboarded).toBe(true);
    expect(completeRes.body.profile.isOnboarded).toBe(true);
  });

  it('14. Free plan limits are enforced by EntitlementService', async () => {
    await SubscriptionService.ensureUserSubscription('free-user', 'SIGNUP');

    const nowIso = new Date().toISOString();
    store.interviews['i1'] = { userId: 'free-user', createdAt: nowIso };
    store.interviews['i2'] = { userId: 'free-user', createdAt: nowIso };
    store.interviews['i3'] = { userId: 'free-user', createdAt: nowIso };

    await expect(EntitlementService.assertCanCreateInterview('free-user')).rejects.toThrow(
      SubscriptionError
    );

    store.resumes['r1'] = { userId: 'free-user' };
    store.resumes['r2'] = { userId: 'free-user' };

    await expect(EntitlementService.assertCanUploadResume('free-user')).rejects.toThrow(
      SubscriptionError
    );
  });

  it('13 & 6. GET /api/onboarding/progress rejects unauthenticated requests and derives progress from Firestore', async () => {
    const unauthRes = await request(app).get('/api/onboarding/progress');
    expect(unauthRes.status).toBe(401);

    // 0/5 for brand new user
    const emptyRes = await request(app)
      .get('/api/onboarding/progress?userId=other-user')
      .set('Authorization', 'Bearer user-a');
    expect(emptyRes.status).toBe(200);
    expect(emptyRes.body.completedCount).toBe(0);
    expect(emptyRes.body.percentage).toBe(0);

    // Step 1: Resume uploaded
    store.resumes['r1'] = { userId: 'user-a' };
    let progress = await OnboardingProgressService.getProgress('user-a');
    expect(progress.steps.resumeUploaded).toBe(true);
    expect(progress.steps.resumeAnalyzed).toBe(false);
    expect(progress.completedCount).toBe(1);
    expect(progress.percentage).toBe(20);

    // Step 2: Resume analyzed
    store.resumes['r1'] = { userId: 'user-a', analysis: { structuredResume: { skills: ['TS'] } } };
    progress = await OnboardingProgressService.getProgress('user-a');
    expect(progress.steps.resumeAnalyzed).toBe(true);
    expect(progress.completedCount).toBe(2);

    // Step 3: Interview generated
    store.interviews['i1'] = { userId: 'user-a' };
    progress = await OnboardingProgressService.getProgress('user-a');
    expect(progress.steps.interviewGenerated).toBe(true);
    expect(progress.completedCount).toBe(3);
    expect(progress.percentage).toBe(60);

    // Step 4: Interview completed
    store.interviewSessions['s1'] = { userId: 'user-a', state: 'COMPLETED' };
    progress = await OnboardingProgressService.getProgress('user-a');
    expect(progress.steps.interviewCompleted).toBe(true);
    expect(progress.completedCount).toBe(4);

    // Step 5: Newly generated unviewed report does not complete step 5 until viewedAt is set
    store.interviewReports['rep1'] = { userId: 'user-a', sessionId: 's1', viewedAt: null };
    progress = await OnboardingProgressService.getProgress('user-a');
    expect(progress.steps.feedbackViewed).toBe(false);

    store.interviewReports['rep1'] = {
      userId: 'user-a',
      sessionId: 's1',
      viewedAt: '2026-01-01T00:00:00.000Z',
    };
    progress = await OnboardingProgressService.getProgress('user-a');
    expect(progress.steps.feedbackViewed).toBe(true);
    expect(progress.completedCount).toBe(5);
    expect(progress.percentage).toBe(100);
  });

  it('11 & 12. upgrade requests enforce ownership, reject PENDING, and activate APPROVED upgrades', async () => {
    await SubscriptionService.ensureUserSubscription('user-a', 'SIGNUP');

    store.upgradeRequests['req-other'] = {
      requestId: 'req-other',
      userId: 'user-b',
      currentPlanId: 'FREE',
      requestedPlanId: 'PRO',
      status: 'APPROVED',
    };
    store.upgradeRequests['req-pending'] = {
      requestId: 'req-pending',
      userId: 'user-a',
      currentPlanId: 'FREE',
      requestedPlanId: 'PRO',
      status: 'PENDING',
    };
    store.upgradeRequests['req-approved'] = {
      requestId: 'req-approved',
      userId: 'user-a',
      currentPlanId: 'FREE',
      requestedPlanId: 'PRO',
      status: 'APPROVED',
    };

    // Unauthenticated rejected
    const unauth = await request(app).get('/api/subscriptions/upgrade-requests');
    expect(unauth.status).toBe(401);

    // List only own requests
    const listRes = await request(app)
      .get('/api/subscriptions/upgrade-requests')
      .set('Authorization', 'Bearer user-a');
    expect(listRes.status).toBe(200);
    expect(listRes.body.requests).toHaveLength(2);

    // Cannot complete another user's request
    const forbiddenRes = await request(app)
      .post('/api/subscriptions/upgrade-requests/req-other/complete')
      .set('Authorization', 'Bearer user-a');
    expect(forbiddenRes.status).toBe(403);

    // Cannot complete PENDING request
    const pendingRes = await request(app)
      .post('/api/subscriptions/upgrade-requests/req-pending/complete')
      .set('Authorization', 'Bearer user-a');
    expect(pendingRes.status).toBe(409);

    // Approved request activates PRO
    const okRes = await request(app)
      .post('/api/subscriptions/upgrade-requests/req-approved/complete')
      .set('Authorization', 'Bearer user-a');
    expect(okRes.status).toBe(200);
    expect(okRes.body.subscription.planId).toBe('PRO');
    expect(okRes.body.subscription.status).toBe('ACTIVE');
  });

  it('first-login tracking distinguishes first login from subsequent logins and acknowledges completion banner', async () => {
    // 1. First provisioning -> loginCount = 1 -> isFirstLogin = true
    await ProfileService.provisionAuthenticatedUser('user-a', {
      email: 'a@example.com',
      fullName: 'User A',
    });
    let progress = await OnboardingProgressService.getProgress('user-a');
    expect(progress.isFirstLogin).toBe(true);
    expect(progress.completionBannerSeen).toBe(false);

    // 2. Subsequent login -> loginCount = 2 -> isFirstLogin = false
    await ProfileService.provisionAuthenticatedUser('user-a');
    progress = await OnboardingProgressService.getProgress('user-a');
    expect(progress.isFirstLogin).toBe(false);

    // 3. Acknowledge completion banner
    const unauth = await request(app).post('/api/onboarding/acknowledge-completion');
    expect(unauth.status).toBe(401);

    const ackRes = await request(app)
      .post('/api/onboarding/acknowledge-completion')
      .set('Authorization', 'Bearer user-a');
    expect(ackRes.status).toBe(200);
    expect(ackRes.body.completionBannerSeen).toBe(true);

    progress = await OnboardingProgressService.getProgress('user-a');
    expect(progress.completionBannerSeen).toBe(true);
  });
});

