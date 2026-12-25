import { PUBLIC_PLAN_ORDER, SUBSCRIPTION_PLANS } from '../../config/plans';
import { PlanEntitlements, PlanId, SubscriptionPlanConfig } from '../../types/subscription';

export class PlanService {
  static getAllPlans(): SubscriptionPlanConfig[] {
    return PUBLIC_PLAN_ORDER.map((planId) => SUBSCRIPTION_PLANS[planId]);
  }

  static getPlanById(planId: string): SubscriptionPlanConfig | null {
    const normalized = planId?.toUpperCase() as PlanId;
    return SUBSCRIPTION_PLANS[normalized] ?? null;
  }

  static getRequiredPlan(planId: PlanId): SubscriptionPlanConfig {
    return SUBSCRIPTION_PLANS[planId];
  }

  static getEntitlements(planId: PlanId): PlanEntitlements {
    return (SUBSCRIPTION_PLANS[planId] ?? SUBSCRIPTION_PLANS.FREE).entitlements;
  }
}

