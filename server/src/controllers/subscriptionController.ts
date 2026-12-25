import { Request, Response } from 'express';
import { getAuth } from '@clerk/express';
import { PlanService } from '../services/subscription/planService';
import { SubscriptionError, SubscriptionService } from '../services/subscription/subscriptionService';

function getAuthenticatedUserId(req: Request): string | null {
  try {
    const auth = getAuth(req);
    if (auth?.userId) return auth.userId;
  } catch {
    // Fallback for test mocks that attach req.auth directly
  }
  const authReq = req as any;
  return (typeof authReq.auth === 'function' ? authReq.auth()?.userId : authReq.auth?.userId) ?? null;
}

export const getPublicPlans = async (_req: Request, res: Response) => {
  try {
    const plans = PlanService.getAllPlans();
    return res.json({ plans });
  } catch (error: any) {
    console.error('Error fetching plans:', error);
    return res.status(500).json({ error: 'Failed to load subscription plans' });
  }
};

export const getMySubscription = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  try {
    const details = await SubscriptionService.getSubscriptionDetails(userId, 'SIGNUP');
    return res.json(details);
  } catch (error: any) {
    if (error instanceof SubscriptionError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Error fetching user subscription:', error);
    return res.status(500).json({ error: 'Failed to fetch subscription details' });
  }
};

export const getMyFeatures = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  try {
    const details = await SubscriptionService.getSubscriptionDetails(userId, 'SIGNUP');
    return res.json({
      planId: details.subscription.planId,
      status: details.subscription.status,
      entitlements: details.entitlements,
      usage: details.usage,
      features: details.plan.features,
    });
  } catch (error: any) {
    if (error instanceof SubscriptionError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Error fetching user features:', error);
    return res.status(500).json({ error: 'Failed to fetch subscription entitlements' });
  }
};

export const activateFreePlan = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  try {
    const details = await SubscriptionService.getSubscriptionDetails(userId, 'SIGNUP');
    return res.status(details.isNewSubscription ? 201 : 200).json(details);
  } catch (error: any) {
    if (error instanceof SubscriptionError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Error activating free plan:', error);
    return res.status(500).json({ error: 'Failed to activate free subscription' });
  }
};

export const upgradeSubscription = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  const targetPlanId = typeof req.body?.planId === 'string' ? req.body.planId : '';
  if (!targetPlanId) {
    return res.status(400).json({ error: 'Target planId is required', code: 'MISSING_PLAN_ID' });
  }

  try {
    await SubscriptionService.initiateUpgrade(userId, targetPlanId);
    return res.status(200).json({ ok: true });
  } catch (error: any) {
    if (error instanceof SubscriptionError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Error upgrading subscription:', error);
    return res.status(500).json({ error: 'Failed to process upgrade request' });
  }
};

export const getMyUpgradeRequests = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  try {
    const requests = await SubscriptionService.getUpgradeRequests(userId);
    return res.json({ requests });
  } catch (error: any) {
    if (error instanceof SubscriptionError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Error fetching upgrade requests:', error);
    return res.status(500).json({ error: 'Failed to fetch upgrade requests' });
  }
};

export const completeApprovedUpgrade = async (req: Request, res: Response) => {
  const userId = getAuthenticatedUserId(req);
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized', code: 'UNAUTHORIZED' });
  }

  const requestId = typeof req.params?.requestId === 'string' ? req.params.requestId : '';
  try {
    const details = await SubscriptionService.completeApprovedUpgrade(userId, requestId);
    return res.json(details);
  } catch (error: any) {
    if (error instanceof SubscriptionError) {
      return res.status(error.statusCode).json({ error: error.message, code: error.code });
    }
    console.error('Error completing approved upgrade:', error);
    return res.status(500).json({ error: 'Failed to complete approved upgrade' });
  }
};

