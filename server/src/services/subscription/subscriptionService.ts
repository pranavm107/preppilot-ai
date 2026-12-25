import { db } from '../../config/firebaseAdmin';
import {
  PlanId,
  SubscriptionSource,
  SubscriptionWithPlanResponse,
  UpgradeRequestRecord,
  UsageSummary,
  UserSubscriptionRecord,
} from '../../types/subscription';
import { PlanService } from './planService';

const SUBSCRIPTIONS_COLLECTION = 'subscriptions';
const USERS_COLLECTION = 'users';
const UPGRADE_REQUESTS_COLLECTION = 'upgradeRequests';

function toIsoString(value: any, fallback: string): string {
  if (!value) return fallback;
  if (typeof value === 'string') return value;
  if (typeof value.toDate === 'function') return value.toDate().toISOString();
  if (value instanceof Date) return value.toISOString();
  return fallback;
}

function mapLegacyUserPlan(userPlan: unknown): PlanId | null {
  if (typeof userPlan !== 'string') return null;
  const upper = userPlan.trim().toUpperCase();
  if (upper === 'PRO') return 'PRO';
  if (upper === 'ENTERPRISE') return 'ENTERPRISE';
  if (upper === 'FREE') return 'FREE';
  return null;
}

function toUserPlanLabel(planId: PlanId): 'Free' | 'Pro' | 'Enterprise' {
  if (planId === 'PRO') return 'Pro';
  if (planId === 'ENTERPRISE') return 'Enterprise';
  return 'Free';
}

export class SubscriptionError extends Error {
  statusCode: number;
  code: string;

  constructor(message: string, statusCode = 400, code = 'SUBSCRIPTION_ERROR') {
    super(message);
    this.name = 'SubscriptionError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export class SubscriptionService {
  /**
   * Atomically retrieves the user's subscription or provisions a FREE subscription
   * if none exists. Safe against concurrent calls and never downgrades existing
   * Pro or Enterprise records.
   */
  static async ensureUserSubscription(
    userId: string,
    source: SubscriptionSource = 'SIGNUP'
  ): Promise<{ subscription: UserSubscriptionRecord; isNewSubscription: boolean }> {
    if (!userId) {
      throw new SubscriptionError('User ID is required', 401, 'UNAUTHORIZED');
    }

    const subRef = db.collection(SUBSCRIPTIONS_COLLECTION).doc(userId);
    const userRef = db.collection(USERS_COLLECTION).doc(userId);

    // Fast path: read existing subscription without a write transaction
    const quickSnap = await subRef.get();
    if (quickSnap.exists) {
      const nowIso = new Date().toISOString();
      const data = quickSnap.data() || {};
      const planId: PlanId = (data.planId as PlanId) || 'FREE';
      const plan = PlanService.getRequiredPlan(planId);

      const existingRecord: UserSubscriptionRecord = {
        subscriptionId: data.subscriptionId || quickSnap.id,
        userId: data.userId || userId,
        planId,
        status: data.status || 'ACTIVE',
        billingCycle: data.billingCycle || plan.billingCycle,
        price: typeof data.price === 'number' ? data.price : plan.price,
        currency: data.currency || 'INR',
        activatedAt: toIsoString(data.activatedAt, nowIso),
        expiresAt: data.expiresAt ? toIsoString(data.expiresAt, nowIso) : null,
        createdAt: toIsoString(data.createdAt, nowIso),
        updatedAt: toIsoString(data.updatedAt, nowIso),
        source: data.source || 'SIGNUP',
      };

      return { subscription: existingRecord, isNewSubscription: false };
    }

    return db.runTransaction(async (tx) => {
      const [subSnap, userSnap] = await Promise.all([tx.get(subRef), tx.get(userRef)]);
      const nowIso = new Date().toISOString();

      if (subSnap.exists) {
        const data = subSnap.data() || {};
        const planId: PlanId = (data.planId as PlanId) || 'FREE';
        const plan = PlanService.getRequiredPlan(planId);

        const existingRecord: UserSubscriptionRecord = {
          subscriptionId: data.subscriptionId || subSnap.id,
          userId: data.userId || userId,
          planId,
          status: data.status || 'ACTIVE',
          billingCycle: data.billingCycle || plan.billingCycle,
          price: typeof data.price === 'number' ? data.price : plan.price,
          currency: data.currency || 'INR',
          activatedAt: toIsoString(data.activatedAt, nowIso),
          expiresAt: data.expiresAt ? toIsoString(data.expiresAt, nowIso) : null,
          createdAt: toIsoString(data.createdAt, nowIso),
          updatedAt: toIsoString(data.updatedAt, nowIso),
          source: data.source || 'SIGNUP',
        };

        return { subscription: existingRecord, isNewSubscription: false };
      }

      // Check if an existing legacy user already has a higher plan on their user doc
      const userData = userSnap.exists ? userSnap.data() : null;
      const legacyPlan = mapLegacyUserPlan(userData?.plan);
      const effectivePlanId: PlanId =
        legacyPlan === 'PRO' || legacyPlan === 'ENTERPRISE' ? legacyPlan : 'FREE';
      const effectiveSource: SubscriptionSource = source;

      const plan = PlanService.getRequiredPlan(effectivePlanId);

      const newRecord: UserSubscriptionRecord = {
        subscriptionId: `sub_${userId}`,
        userId,
        planId: effectivePlanId,
        status: 'ACTIVE',
        billingCycle: plan.billingCycle,
        price: plan.price,
        currency: plan.currency,
        activatedAt: nowIso,
        expiresAt: null,
        createdAt: nowIso,
        updatedAt: nowIso,
        source: effectiveSource,
      };

      tx.set(subRef, newRecord);

      if (userSnap.exists) {
        tx.update(userRef, {
          plan: toUserPlanLabel(effectivePlanId),
          subscriptionId: newRecord.subscriptionId,
          updatedAt: nowIso,
        });
      }

      return { subscription: newRecord, isNewSubscription: true };
    });
  }

  /**
   * Computes current-month interview usage and active resume count from Firestore.
   */
  static async getUsageSummary(userId: string, planId: PlanId): Promise<UsageSummary> {
    const entitlements = PlanService.getEntitlements(planId);
    const startOfMonth = new Date();
    startOfMonth.setUTCDate(1);
    startOfMonth.setUTCHours(0, 0, 0, 0);

    const [interviewsSnap, resumesSnap] = await Promise.all([
      db.collection('interviews').where('userId', '==', userId).get(),
      db.collection('resumes').where('userId', '==', userId).get(),
    ]);

    let monthlyInterviewsUsed = 0;
    if (interviewsSnap && !interviewsSnap.empty) {
      for (const doc of interviewsSnap.docs) {
        const createdAt = doc.data()?.createdAt;
        const createdDate =
          typeof createdAt?.toDate === 'function'
            ? createdAt.toDate()
            : createdAt
              ? new Date(createdAt)
              : null;
        if (createdDate && !Number.isNaN(createdDate.getTime()) && createdDate >= startOfMonth) {
          monthlyInterviewsUsed += 1;
        }
      }
    }

    const resumesUploaded = resumesSnap && !resumesSnap.empty ? resumesSnap.size : 0;

    return {
      monthlyInterviewsUsed,
      monthlyInterviewLimit: entitlements.monthlyInterviewLimit,
      resumesUploaded,
      resumeUploadLimit: entitlements.resumeUploadLimit,
    };
  }

  /**
   * Returns the authenticated user's active subscription, plan metadata,
   * entitlements, and current usage.
   */
  static async getSubscriptionDetails(
    userId: string,
    source: SubscriptionSource = 'SIGNUP'
  ): Promise<SubscriptionWithPlanResponse> {
    const { subscription, isNewSubscription } = await this.ensureUserSubscription(userId, source);
    const plan = PlanService.getRequiredPlan(subscription.planId);
    const entitlements = plan.entitlements;
    const usage = await this.getUsageSummary(userId, subscription.planId);

    return {
      subscription,
      plan,
      entitlements,
      usage,
      isNewSubscription,
    };
  }

  /**
   * Handles upgrade initiation safely. Never simulates payment or grants Pro/Enterprise
   * without a verified payment gateway or enterprise sales process.
   */
  static async initiateUpgrade(userId: string, targetPlanId: string): Promise<never> {
    const plan = PlanService.getPlanById(targetPlanId);
    if (!plan) {
      throw new SubscriptionError('Invalid target subscription plan.', 400, 'INVALID_PLAN');
    }

    if (plan.planId === 'FREE') {
      throw new SubscriptionError(
        'Cannot downgrade to Free via the upgrade endpoint.',
        400,
        'INVALID_TRANSITION'
      );
    }

    if (plan.planId === 'ENTERPRISE') {
      throw new SubscriptionError(
        'Enterprise plans require contacting our sales team.',
        400,
        'CONTACT_SALES_REQUIRED'
      );
    }

    // Ensure user already has a valid subscription record
    const { subscription } = await this.ensureUserSubscription(userId);
    if (subscription.planId === 'PRO' && subscription.status === 'ACTIVE') {
      throw new SubscriptionError(
        'Your account already has an active Pro subscription.',
        409,
        'ALREADY_SUBSCRIBED'
      );
    }

    // No payment gateway (Stripe/Razorpay) is configured on this server.
    // Never simulate payment success or self-assign Pro.
    throw new SubscriptionError(
      'Pro upgrades are not currently available because online payment processing is not configured.',
      501,
      'PAYMENT_NOT_CONFIGURED'
    );
  }

  /**
   * Lists upgrade requests belonging strictly to the authenticated user.
   */
  static async getUpgradeRequests(userId: string): Promise<UpgradeRequestRecord[]> {
    if (!userId) {
      throw new SubscriptionError('User ID is required', 401, 'UNAUTHORIZED');
    }

    const snap = await db
      .collection(UPGRADE_REQUESTS_COLLECTION)
      .where('userId', '==', userId)
      .get();

    if (!snap || snap.empty) return [];

    return snap.docs
      .map((doc) => {
        const d = doc.data() || {};
        return {
          requestId: d.requestId || doc.id,
          userId: d.userId,
          currentPlanId: d.currentPlanId || 'FREE',
          requestedPlanId: d.requestedPlanId || 'PRO',
          status: d.status || 'PENDING',
          ...(d.reason ? { reason: d.reason } : {}),
          createdAt: toIsoString(d.createdAt, new Date().toISOString()),
          updatedAt: toIsoString(d.updatedAt, new Date().toISOString()),
        } as UpgradeRequestRecord;
      })
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  /**
   * Completes an upgrade ONLY if a backend-controlled upgrade request has already
   * been marked APPROVED for the authenticated user. Never accepts client-supplied
   * pricing or plan transitions.
   */
  static async completeApprovedUpgrade(
    userId: string,
    requestId: string
  ): Promise<SubscriptionWithPlanResponse> {
    if (!userId) {
      throw new SubscriptionError('User ID is required', 401, 'UNAUTHORIZED');
    }
    if (!requestId) {
      throw new SubscriptionError('Request ID is required', 400, 'MISSING_REQUEST_ID');
    }

    const reqRef = db.collection(UPGRADE_REQUESTS_COLLECTION).doc(requestId);
    const subRef = db.collection(SUBSCRIPTIONS_COLLECTION).doc(userId);
    const userRef = db.collection(USERS_COLLECTION).doc(userId);

    await db.runTransaction(async (tx) => {
      const [reqSnap, subSnap, userSnap] = await Promise.all([
        tx.get(reqRef),
        tx.get(subRef),
        tx.get(userRef),
      ]);

      if (!reqSnap.exists) {
        throw new SubscriptionError('Upgrade request not found.', 404, 'REQUEST_NOT_FOUND');
      }

      const reqData = reqSnap.data() || {};
      if (reqData.userId !== userId) {
        throw new SubscriptionError('Forbidden', 403, 'FORBIDDEN');
      }

      if (reqData.status !== 'APPROVED') {
        throw new SubscriptionError(
          `Upgrade request cannot be completed while status is ${reqData.status}.`,
          409,
          'REQUEST_NOT_APPROVED'
        );
      }

      const targetPlan = PlanService.getPlanById(reqData.requestedPlanId);
      if (!targetPlan || targetPlan.planId !== 'PRO') {
        throw new SubscriptionError('Invalid target plan on upgrade request.', 400, 'INVALID_PLAN');
      }

      const nowIso = new Date().toISOString();
      const updatedSub: UserSubscriptionRecord = {
        subscriptionId: subSnap.exists ? subSnap.data()?.subscriptionId || `sub_${userId}` : `sub_${userId}`,
        userId,
        planId: 'PRO',
        status: 'ACTIVE',
        billingCycle: targetPlan.billingCycle,
        price: targetPlan.price,
        currency: targetPlan.currency,
        activatedAt: nowIso,
        expiresAt: null,
        createdAt: subSnap.exists ? toIsoString(subSnap.data()?.createdAt, nowIso) : nowIso,
        updatedAt: nowIso,
        source: 'UPGRADE',
      };

      tx.set(subRef, updatedSub, { merge: true });
      tx.update(reqRef, { status: 'COMPLETED', updatedAt: nowIso });
      if (userSnap.exists) {
        tx.update(userRef, { plan: 'Pro', updatedAt: nowIso });
      }
    });

    return this.getSubscriptionDetails(userId, 'UPGRADE');
  }
}

