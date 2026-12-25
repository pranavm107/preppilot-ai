import { db } from '../../config/firebaseAdmin';
import { PlanService } from './planService';
import { SubscriptionError, SubscriptionService } from './subscriptionService';

export class EntitlementService {
  static async assertCanCreateInterview(userId: string): Promise<void> {
    const { subscription } = await SubscriptionService.ensureUserSubscription(userId, 'MIGRATION');
    const plan = PlanService.getRequiredPlan(subscription.planId);
    const limit = plan.entitlements.monthlyInterviewLimit;
    if (limit === null) return;

    const startOfMonth = new Date();
    startOfMonth.setUTCDate(1);
    startOfMonth.setUTCHours(0, 0, 0, 0);

    const interviewsSnap = await db.collection('interviews').where('userId', '==', userId).get();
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

    if (monthlyInterviewsUsed >= limit) {
      throw new SubscriptionError(
        `You have reached your monthly limit of ${limit} AI mock interviews on the ${plan.displayName} plan. Upgrade to Pro for unlimited interviews.`,
        403,
        'INTERVIEW_LIMIT_REACHED'
      );
    }
  }

  static async assertCanUploadResume(userId: string): Promise<void> {
    const { subscription } = await SubscriptionService.ensureUserSubscription(userId, 'MIGRATION');
    const plan = PlanService.getRequiredPlan(subscription.planId);
    const limit = plan.entitlements.resumeUploadLimit;
    if (limit === null) return;

    const resumesSnap = await db.collection('resumes').where('userId', '==', userId).get();
    const resumesUploaded = resumesSnap && !resumesSnap.empty ? resumesSnap.size : 0;

    if (resumesUploaded >= limit) {
      throw new SubscriptionError(
        `You have reached the ${plan.displayName} plan limit of ${limit} uploaded resumes. Upgrade to Pro for unlimited resume uploads.`,
        403,
        'RESUME_LIMIT_REACHED'
      );
    }
  }
}

