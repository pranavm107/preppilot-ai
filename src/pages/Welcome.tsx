import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@clerk/clerk-react';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { Logo } from '@/components/Logo';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { useSubscriptionStore } from '@/stores/subscriptionStore';

export const Welcome: React.FC = () => {
  const navigate = useNavigate();
  const { getToken } = useAuth();
  const { subscription, plan, loading, error, loadSubscription, saveProfile } =
    useSubscriptionStore();
  const [continuing, setContinuing] = useState(false);

  useEffect(() => {
    const ensureLoaded = async () => {
      if (subscription && plan) return;
      const token = await getToken();
      if (token) {
        await loadSubscription(token);
      }
    };
    ensureLoaded();
  }, [subscription, plan, getToken, loadSubscription]);

  const handleSetupAccount = async () => {
    setContinuing(true);
    try {
      const token = await getToken();
      if (token) {
        await saveProfile(token, { welcomeSeen: true });
      }
    } catch {
      // Non-blocking: still allow entering onboarding
    } finally {
      setContinuing(false);
      navigate('/onboarding');
    }
  };

  if (loading && !subscription) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="flex flex-col items-center gap-3 text-center">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
          <p className="text-sm font-medium text-slate-600">
            Activating your PrepPilot Free subscription...
          </p>
        </div>
      </div>
    );
  }

  if (error && !subscription) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 text-center shadow-sm space-y-4">
          <p className="text-base font-bold text-slate-900">
            Unable to verify subscription status
          </p>
          <p className="text-sm text-slate-600">{error}</p>
          <Button
            onClick={async () => {
              const token = await getToken();
              if (token) await loadSubscription(token);
            }}
            className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl"
          >
            Retry Activation Check
          </Button>
        </div>
      </div>
    );
  }

  const displayPlanName = plan?.displayName || 'PrepPilot Free';
  const displayPrice = plan ? `₹${plan.price}` : '₹0';
  const displayStatus = subscription?.status === 'ACTIVE' ? 'Active' : subscription?.status || 'Active';
  const displayBilling = plan?.billingLabel || 'Free forever';
  const features = plan?.features || [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between py-8 px-4 sm:px-6 lg:px-8 overflow-y-auto">
      <div className="max-w-3xl w-full mx-auto">
        <div className="flex items-center justify-between mb-8">
          <Link to="/dashboard" className="inline-flex items-center">
            <Logo className="h-7" />
          </Link>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
            <ShieldCheck size={14} className="text-blue-600" />
            Account provisioned
          </span>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: 'easeOut' }}
          className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden"
        >
          {/* Top accent */}
          <div className="h-1.5 w-full bg-gradient-to-r from-blue-600 via-indigo-600 to-violet-600" />

          <div className="p-6 sm:p-10 space-y-8">
            {/* Hero Header */}
            <div className="space-y-3 text-center sm:text-left">
              <motion.div
                initial={{ scale: 0.92, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.1, duration: 0.25 }}
                className="inline-flex items-center gap-1.5"
              >
                <Badge className="bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-50 px-3 py-1 rounded-full text-xs font-semibold gap-1.5">
                  <CheckCircle2 size={13} className="text-emerald-600" />
                  Subscription Activated
                </Badge>
              </motion.div>

              <h1 className="text-3xl sm:text-4xl font-extrabold text-slate-900 tracking-tight">
                Congratulations!
              </h1>
              <h2 className="text-lg sm:text-xl font-semibold text-blue-700">
                Your PrepPilot Free plan is now active.
              </h2>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-2xl">
                Welcome to PrepPilot AI. Your AI-powered interview preparation journey starts
                here. Practise, improve your skills, and prepare confidently for your next
                opportunity.
              </p>
            </div>

            {/* Subscription Summary & Entitlements */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                    Subscription Summary
                  </span>
                  <Sparkles size={15} className="text-violet-600" />
                </div>

                <dl className="space-y-2.5 text-sm">
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/70">
                    <dt className="text-slate-500">Plan</dt>
                    <dd className="font-semibold text-slate-900">{displayPlanName}</dd>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/70">
                    <dt className="text-slate-500">Price</dt>
                    <dd className="font-semibold text-slate-900">{displayPrice}</dd>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-200/70">
                    <dt className="text-slate-500">Status</dt>
                    <dd className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      {displayStatus}
                    </dd>
                  </div>
                  <div className="flex items-center justify-between py-1">
                    <dt className="text-slate-500">Billing</dt>
                    <dd className="font-semibold text-slate-900">{displayBilling}</dd>
                  </div>
                </dl>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-3.5">
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block">
                  Features Available
                </span>
                <ul className="space-y-2.5">
                  {features.map((feature) => (
                    <li
                      key={feature}
                      className="flex items-start gap-2.5 text-sm text-slate-700"
                    >
                      <CheckCircle2
                        size={16}
                        className="text-blue-600 shrink-0 mt-0.5"
                      />
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
              <Button
                type="button"
                size="lg"
                onClick={handleSetupAccount}
                disabled={continuing}
                className="w-full sm:w-auto bg-gradient-to-r from-blue-600 to-violet-600 hover:from-blue-700 hover:to-violet-700 text-white rounded-xl px-7 h-11 font-semibold shadow-sm gap-2"
              >
                {continuing ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    <span>Preparing setup...</span>
                  </>
                ) : (
                  <>
                    <span>Set Up My Account</span>
                    <ArrowRight size={16} />
                  </>
                )}
              </Button>

              <Link
                to="/features"
                className="w-full sm:w-auto inline-flex items-center justify-center px-5 h-11 rounded-xl text-sm font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
              >
                Explore PrepPilot Features
              </Link>
            </div>
          </div>
        </motion.div>
      </div>

      <p className="text-center text-xs text-slate-400 mt-8">
        PrepPilot AI &bull; Your subscription can be viewed anytime in Settings.
      </p>
    </div>
  );
};

export default Welcome;

