import React, { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@clerk/clerk-react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  HelpCircle,
  Loader2,
  Sparkles,
  X,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useSubscriptionStore } from '@/stores/subscriptionStore';
import {
  completeApprovedUpgradeRequest,
  fetchMyUpgradeRequests,
  fetchPublicPlans,
  requestPlanUpgrade,
} from '@/services/subscriptionService';
import type {
  SubscriptionPlanConfig,
  UpgradeRequestRecord,
} from '@/types/subscription';

export const Upgrade: React.FC = () => {
  const navigate = useNavigate();
  const { getToken } = useAuth();
  const {
    subscription,
    plan: currentPlan,
    usage,
    loadSubscription,
    setSubscriptionDetails,
  } = useSubscriptionStore();

  const [plans, setPlans] = useState<SubscriptionPlanConfig[]>([]);
  const [upgradeRequests, setUpgradeRequests] = useState<UpgradeRequestRecord[]>([]);
  const [loadingPage, setLoadingPage] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const upgradeTriggerRef = useRef<HTMLButtonElement>(null);
  const [upgradeOutcome, setUpgradeOutcome] = useState<{
    type: 'activated' | 'payment_unavailable' | 'pending' | 'error';
    message: string;
  } | null>(null);

  // Lock background scroll and restore focus when dialog closes
  useEffect(() => {
    if (!confirmOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [confirmOpen]);

  const handleCloseConfirm = () => {
    if (submitting) return;
    setConfirmOpen(false);
    window.requestAnimationFrame(() => {
      upgradeTriggerRef.current?.focus();
    });
  };

  useEffect(() => {
    let mounted = true;
    const loadAll = async () => {
      setLoadingPage(true);
      setLoadError(null);
      try {
        const token = await getToken();
        const [publicPlans, subDetails, requests] = await Promise.all([
          fetchPublicPlans(),
          token ? loadSubscription(token) : Promise.resolve(null),
          token ? fetchMyUpgradeRequests(token).catch(() => []) : Promise.resolve([]),
        ]);
        if (!mounted) return;
        setPlans(publicPlans);
        setUpgradeRequests(requests);
        if (!subDetails && !subscription) {
          setLoadError('Unable to load your current subscription details.');
        }
      } catch (err: any) {
        if (mounted) {
          setLoadError(err?.message || 'Failed to load upgrade information.');
        }
      } finally {
        if (mounted) setLoadingPage(false);
      }
    };
    loadAll();
    return () => {
      mounted = false;
    };
  }, [getToken, loadSubscription]);

  const freePlan = plans.find((p) => p.planId === 'FREE');
  const proPlan = plans.find((p) => p.planId === 'PRO');

  const activePlanId = subscription?.planId || 'FREE';
  const isAlreadyPaid = activePlanId === 'PRO' || activePlanId === 'ENTERPRISE';
  const activeStatus = subscription?.status || 'ACTIVE';
  const latestRequest = upgradeRequests[0] || null;

  const handleConfirmUpgrade = async () => {
    setSubmitting(true);
    setUpgradeOutcome(null);
    try {
      const token = await getToken();
      if (!token) {
        setUpgradeOutcome({
          type: 'error',
          message: 'Your session has expired. Please sign in again.',
        });
        setConfirmOpen(false);
        return;
      }

      const result = await requestPlanUpgrade(token, 'PRO');
      if (result?.ok) {
        await loadSubscription(token);
        setUpgradeOutcome({
          type: 'activated',
          message: 'Congratulations! Welcome to PrepPilot Pro.',
        });
      }
      setConfirmOpen(false);
    } catch (err: any) {
      setConfirmOpen(false);
      if (err?.code === 'PAYMENT_NOT_CONFIGURED' || err?.status === 501) {
        setUpgradeOutcome({
          type: 'payment_unavailable',
          message:
            err?.message ||
            'Pro upgrades are not currently available because online payment processing is not configured.',
        });
      } else {
        setUpgradeOutcome({
          type: 'error',
          message: err?.message || 'Unable to process upgrade request.',
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleActivateApprovedRequest = async (requestId: string) => {
    setSubmitting(true);
    setUpgradeOutcome(null);
    try {
      const token = await getToken();
      if (!token) return;
      const updated = await completeApprovedUpgradeRequest(token, requestId);
      setSubscriptionDetails(updated);
      const requests = await fetchMyUpgradeRequests(token).catch(() => []);
      setUpgradeRequests(requests);
      setUpgradeOutcome({
        type: 'activated',
        message: 'Congratulations! Welcome to PrepPilot Pro.',
      });
    } catch (err: any) {
      setUpgradeOutcome({
        type: 'error',
        message: err?.message || 'Failed to activate approved upgrade.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingPage && !subscription) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          <p className="text-sm font-medium text-slate-600">
            Loading subscription &amp; plan details...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 pb-16 overflow-y-auto">
      {/* 1. Header */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-slate-200 px-4 sm:px-8 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 sm:gap-5 min-w-0">
          <Link to="/dashboard" className="shrink-0">
            <Logo className="h-6" />
          </Link>
          <Link
            to="/dashboard"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-slate-600 hover:text-slate-900 transition-colors"
          >
            <ArrowLeft size={15} />
            <span className="hidden sm:inline">Back to Dashboard</span>
            <span className="sm:hidden">Dashboard</span>
          </Link>
        </div>

        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          <Badge className="bg-slate-100 text-slate-800 border border-slate-200 rounded-full px-2.5 py-1 text-[11px] font-semibold">
            {currentPlan?.displayName || 'PrepPilot Free'} &bull; {activeStatus}
          </Badge>
          <Link
            to="/contact"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 hover:text-blue-600 transition-colors px-2 py-1 rounded-lg hover:bg-slate-100"
          >
            <HelpCircle size={15} />
            <span className="hidden sm:inline">Help &amp; Support</span>
          </Link>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 sm:pt-10 space-y-8">
        {/* 2. Upgrade Introduction */}
        <section className="text-center max-w-2xl mx-auto space-y-3">
          <Badge className="bg-blue-50 text-blue-700 border border-blue-200 rounded-full px-3 py-1 text-xs font-semibold gap-1.5">
            <Crown size={13} className="text-amber-500" />
            PrepPilot Pro Membership
          </Badge>
          <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
            Unlock Your Full Potential with PrepPilot Pro
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Take your interview preparation further with unlimited practice, advanced AI
            feedback, detailed performance insights, and personalized recommendations.
          </p>
        </section>

        {/* Outcome / Status Banners */}
        {loadError && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2.5"
          >
            <AlertCircle size={18} className="text-red-600 shrink-0" />
            <span>{loadError}</span>
          </div>
        )}

        {upgradeOutcome?.type === 'activated' && (
          <div
            role="status"
            className="p-6 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 space-y-3 shadow-xs"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 size={22} className="text-emerald-600 shrink-0" />
              <h2 className="text-lg font-bold">{upgradeOutcome.message}</h2>
            </div>
            <p className="text-sm text-emerald-800">
              Your subscription and entitlements have been updated across your workspace.
            </p>
            <Button
              type="button"
              onClick={() => navigate('/dashboard')}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl"
            >
              Back to Dashboard
            </Button>
          </div>
        )}

        {upgradeOutcome?.type === 'payment_unavailable' && (
          <div
            role="status"
            className="p-5 sm:p-6 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950 space-y-3 shadow-xs"
          >
            <div className="flex items-start gap-3">
              <AlertCircle size={20} className="text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1.5">
                <h2 className="text-base font-bold">Pro upgrades are not currently available.</h2>
                <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
                  {upgradeOutcome.message} Your <strong>{currentPlan?.displayName || 'PrepPilot Free'}</strong>{' '}
                  plan remains <strong>ACTIVE</strong> with all Free features intact.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2.5 pt-1">
              <Link to="/contact">
                <Button
                  type="button"
                  variant="outline"
                  className="rounded-xl bg-white border-amber-300 text-amber-900 hover:bg-amber-100/60 text-xs font-semibold"
                >
                  Contact Support
                </Button>
              </Link>
              <Button
                type="button"
                onClick={() => navigate('/dashboard')}
                className="rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
              >
                Back to Dashboard
              </Button>
            </div>
          </div>
        )}

        {upgradeOutcome?.type === 'error' && (
          <div
            role="alert"
            className="p-4 rounded-xl bg-red-50 border border-red-200 text-red-800 text-sm flex items-center gap-2.5"
          >
            <AlertCircle size={18} className="text-red-600 shrink-0" />
            <span>{upgradeOutcome.message}</span>
          </div>
        )}

        {latestRequest && latestRequest.status === 'PENDING' && (
          <div
            role="status"
            className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-blue-950 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <Clock size={18} className="text-blue-600 shrink-0" />
              <div>
                <p className="text-sm font-bold">
                  Upgrade Request Pending ({latestRequest.requestId})
                </p>
                <p className="text-xs text-blue-800">
                  Requested {latestRequest.requestedPlanId} • Your Free plan remains active while this request is reviewed.
                </p>
              </div>
            </div>
            <Badge className="bg-blue-100 text-blue-800 border-blue-200">PENDING</Badge>
          </div>
        )}

        {latestRequest && latestRequest.status === 'APPROVED' && !isAlreadyPaid && (
          <div
            role="status"
            className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5">
              <CheckCircle2 size={18} className="text-emerald-600 shrink-0" />
              <div>
                <p className="text-sm font-bold">Your Pro upgrade request is approved!</p>
                <p className="text-xs text-emerald-800">
                  Request {latestRequest.requestId} is ready for activation.
                </p>
              </div>
            </div>
            <Button
              type="button"
              onClick={() => handleActivateApprovedRequest(latestRequest.requestId)}
              disabled={submitting}
              className="bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold"
            >
              {submitting ? 'Activating...' : 'Activate PrepPilot Pro'}
            </Button>
          </div>
        )}

        {/* 3 & 4. Current Plan Card + Pro Plan Card */}
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          {/* Current Plan Card */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  Your Current Plan
                </span>
                <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-full text-[11px] font-bold">
                  {activeStatus}
                </Badge>
              </div>

              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {currentPlan?.displayName || 'PrepPilot Free'}
                </h2>
                <div className="flex items-baseline gap-1.5 mt-1">
                  <span className="text-3xl font-extrabold text-slate-900">
                    ₹{currentPlan?.price ?? 0}
                  </span>
                  <span className="text-xs text-slate-500">
                    / {currentPlan?.billingLabel || 'Free forever'}
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Monthly Interview Usage</span>
                  <span className="font-semibold text-slate-900">
                    {usage?.monthlyInterviewsUsed ?? 0} / {usage?.monthlyInterviewLimit ?? 'Unlimited'}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Resume Usage</span>
                  <span className="font-semibold text-slate-900">
                    {usage?.resumesUploaded ?? 0} / {usage?.resumeUploadLimit ?? 'Unlimited'}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Included Features
                </p>
                <ul className="space-y-2">
                  {(currentPlan?.features || freePlan?.features || []).map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-xs sm:text-sm text-slate-700">
                      <Check size={15} className="text-blue-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          {/* Pro Plan Card */}
          <div className="bg-white rounded-2xl border-2 border-indigo-500 shadow-lg p-6 flex flex-col justify-between space-y-5 relative overflow-hidden">
            <div className="absolute top-0 inset-x-0 h-1.5 bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600" />
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-indigo-600">
                  <Sparkles size={13} />
                  Recommended Upgrade
                </span>
                {proPlan?.badge && (
                  <Badge className="bg-indigo-600 text-white rounded-full text-[10px] font-bold">
                    {proPlan.badge}
                  </Badge>
                )}
              </div>

              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {proPlan?.displayName || 'PrepPilot Pro'}
                </h2>
                <div className="flex items-baseline gap-2 mt-1">
                  <span className="text-3xl font-extrabold text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-violet-600">
                    ₹{proPlan?.price ?? 0}
                  </span>
                  {proPlan?.originalPrice && (
                    <span className="text-sm font-semibold text-slate-400 line-through">
                      ₹{proPlan.originalPrice}
                    </span>
                  )}
                  <span className="text-xs text-slate-500">
                    / {proPlan?.billingLabel || 'Monthly'}
                  </span>
                </div>
                {proPlan?.description && (
                  <p className="text-xs text-slate-600 mt-1.5">{proPlan.description}</p>
                )}
              </div>

              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                  Pro Entitlements
                </p>
                <ul className="space-y-2">
                  {(proPlan?.features || []).map((feat) => (
                    <li key={feat} className="flex items-start gap-2 text-xs sm:text-sm text-slate-800 font-medium">
                      <Check size={15} className="text-indigo-600 shrink-0 mt-0.5" />
                      <span>{feat}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="pt-2">
              {isAlreadyPaid ? (
                <Button
                  type="button"
                  disabled
                  className="w-full h-11 rounded-xl bg-emerald-600 text-white font-semibold"
                >
                  {activePlanId} Plan Active
                </Button>
              ) : (
                <Button
                  ref={upgradeTriggerRef}
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  disabled={submitting || !proPlan}
                  className="w-full h-11 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white font-semibold shadow-sm gap-2"
                >
                  <span>Upgrade to PrepPilot Pro</span>
                  <ArrowRight size={16} />
                </Button>
              )}
            </div>
          </div>
        </section>

        {/* 5. Feature Comparison Table (derived from backend config) */}
        {freePlan && proPlan && (
          <section
            aria-label="Plan feature comparison"
            className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
          >
            <div className="px-6 py-4 border-b border-slate-100">
              <h2 className="text-base sm:text-lg font-bold text-slate-900">
                Free vs Pro Comparison
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Entitlements powered directly by PrepPilot plan configuration.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="py-3 px-6 font-bold text-slate-800">Capability</th>
                    <th className="py-3 px-6 font-bold text-slate-600 text-center">
                      {freePlan.name}
                    </th>
                    <th className="py-3 px-6 font-bold text-indigo-700 text-center bg-indigo-50/40">
                      {proPlan.name}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {[
                    {
                      label: 'Monthly AI Interviews',
                      free: freePlan.entitlements.monthlyInterviewLimit ?? 'Unlimited',
                      pro: proPlan.entitlements.monthlyInterviewLimit ?? 'Unlimited',
                    },
                    {
                      label: 'Resume Uploads',
                      free: freePlan.entitlements.resumeUploadLimit ?? 'Unlimited',
                      pro: proPlan.entitlements.resumeUploadLimit ?? 'Unlimited',
                    },
                    {
                      label: 'Advanced AI Feedback',
                      free: freePlan.entitlements.advancedAiFeedback,
                      pro: proPlan.entitlements.advancedAiFeedback,
                    },
                    {
                      label: 'Coding Interviews',
                      free: freePlan.entitlements.codingInterviews,
                      pro: proPlan.entitlements.codingInterviews,
                    },
                    {
                      label: 'Analytics Dashboard',
                      free: freePlan.entitlements.analyticsDashboard,
                      pro: proPlan.entitlements.analyticsDashboard,
                    },
                    {
                      label: 'Interview History Retention',
                      free: freePlan.entitlements.interviewHistoryDays
                        ? `${freePlan.entitlements.interviewHistoryDays} Days`
                        : 'Lifetime',
                      pro: proPlan.entitlements.interviewHistoryDays
                        ? `${proPlan.entitlements.interviewHistoryDays} Days`
                        : 'Lifetime',
                    },
                    {
                      label: 'Priority Support',
                      free: freePlan.entitlements.prioritySupport,
                      pro: proPlan.entitlements.prioritySupport,
                    },
                  ].map((row) => (
                    <tr key={row.label}>
                      <td className="py-3 px-6 font-medium text-slate-700">{row.label}</td>
                      <td className="py-3 px-6 text-center text-slate-600">
                        {typeof row.free === 'boolean' ? (
                          row.free ? (
                            <Check size={16} className="text-emerald-600 mx-auto" />
                          ) : (
                            <X size={16} className="text-slate-300 mx-auto" />
                          )
                        ) : (
                          row.free
                        )}
                      </td>
                      <td className="py-3 px-6 text-center font-semibold text-indigo-700 bg-indigo-50/20">
                        {typeof row.pro === 'boolean' ? (
                          row.pro ? (
                            <Check size={16} className="text-indigo-600 mx-auto" />
                          ) : (
                            <X size={16} className="text-slate-300 mx-auto" />
                          )
                        ) : (
                          row.pro
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
      </main>

      {/* Light-themed Upgrade Confirmation Modal */}
      <AlertDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          if (!open) handleCloseConfirm();
        }}
      >
        <AlertDialogContent
          overlayClassName="bg-slate-900/45 backdrop-blur-md"
          className="bg-white text-slate-900 border border-slate-200 rounded-2xl max-w-[480px] p-6 shadow-2xl"
        >
          <AlertDialogHeader className="text-left space-y-2">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-50 to-violet-50 border border-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <Crown size={18} className="text-indigo-600" />
              </div>
              <div>
                <AlertDialogTitle className="text-lg font-bold text-slate-900">
                  Confirm Plan Upgrade
                </AlertDialogTitle>
                <AlertDialogDescription className="text-xs sm:text-sm text-slate-500 mt-0.5">
                  Review your plan transition details before continuing.
                </AlertDialogDescription>
              </div>
            </div>
          </AlertDialogHeader>

          <div className="my-2 rounded-xl bg-slate-50 border border-slate-200/80 p-4 space-y-2.5 text-xs sm:text-sm">
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Current Plan</span>
              <span className="font-semibold text-slate-900">
                {currentPlan?.displayName || 'PrepPilot Free'}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Requested Plan</span>
              <span className="font-semibold text-indigo-700">
                {proPlan?.displayName || 'PrepPilot Pro'}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Price</span>
              <span className="font-semibold text-slate-900">
                ₹{proPlan?.price ?? 0}
                {proPlan?.originalPrice ? ` (Launch Offer, reg. ₹${proPlan.originalPrice})` : ''}
              </span>
            </div>
            <div className="flex justify-between gap-4">
              <span className="text-slate-500">Billing Cycle</span>
              <span className="font-semibold text-slate-900">
                {proPlan?.billingLabel || 'Monthly'}
              </span>
            </div>
          </div>

          <AlertDialogFooter className="bg-transparent border-t-0 p-0 m-0 pt-2 flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
            <AlertDialogCancel
              onClick={handleCloseConfirm}
              disabled={submitting}
              className="h-10 px-4 rounded-xl bg-white border border-slate-200 text-slate-700 hover:bg-slate-50 hover:text-slate-900 text-xs sm:text-sm font-semibold"
            >
              Cancel
            </AlertDialogCancel>
            <Button
              type="button"
              onClick={handleConfirmUpgrade}
              disabled={submitting}
              className="h-10 px-5 rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white text-xs sm:text-sm font-semibold gap-1.5 shadow-sm"
            >
              {submitting ? (
                <>
                  <Loader2 size={14} className="animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <span>Confirm Upgrade</span>
              )}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Upgrade;

