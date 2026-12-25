import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Crown, Sparkles } from 'lucide-react';
import { useSubscriptionStore } from '@/stores/subscriptionStore';

export interface ProUpgradeCardProps {
  onNavigate?: () => void;
}

export const ProUpgradeCard: React.FC<ProUpgradeCardProps> = ({ onNavigate }) => {
  const { subscription, plan, usage } = useSubscriptionStore();

  const planId = subscription?.planId || 'FREE';
  const isPaidPlan = planId === 'PRO' || planId === 'ENTERPRISE';
  const displayName = plan?.displayName || 'PrepPilot Free';
  const statusLabel = subscription?.status || 'ACTIVE';

  if (isPaidPlan) {
    return (
      <div className="mx-3 mb-2 rounded-xl bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white p-2.5 shadow-sm border border-indigo-500/25 shrink-0">
        <div className="flex items-center justify-between gap-2 mb-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Crown size={13} className="text-amber-300 shrink-0" />
            <span className="font-bold text-xs text-white truncate">{displayName}</span>
          </div>
          <span className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 shrink-0">
            {statusLabel}
          </span>
        </div>
        <Link
          to="/settings"
          onClick={() => onNavigate?.()}
          className="w-full inline-flex items-center justify-center gap-1 rounded-lg bg-white/10 hover:bg-white/15 text-white text-[11px] font-semibold py-1.5 px-2.5 transition-colors"
        >
          <span>Manage Plan</span>
          <ArrowRight size={11} />
        </Link>
      </div>
    );
  }

  const interviewsUsed = usage?.monthlyInterviewsUsed ?? 0;
  const interviewLimit = usage?.monthlyInterviewLimit ?? 3;
  const resumesUsed = usage?.resumesUploaded ?? 0;
  const resumeLimit = usage?.resumeUploadLimit ?? 2;

  return (
    <div
      data-testid="sidebar-pro-card"
      className="relative mx-3 mb-2 rounded-xl bg-gradient-to-br from-slate-950 via-slate-900 to-indigo-950 text-white p-2.5 shadow-sm border border-indigo-500/20 overflow-hidden shrink-0"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-8 -right-8 h-20 w-20 rounded-full bg-violet-500/20 blur-xl"
      />

      <div className="relative z-10 flex flex-col gap-1.5">
        {/* Header: Icon + Plan Name + ACTIVE badge */}
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Sparkles size={12} className="text-blue-300 shrink-0" />
            <span className="font-semibold text-[11px] text-slate-100 truncate">
              {displayName}
            </span>
          </div>
          <span className="text-[9px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 shrink-0">
            {statusLabel}
          </span>
        </div>

        {/* Compact Usage Row */}
        <div className="flex items-center justify-between text-[10px] text-slate-300 bg-white/5 rounded-md px-2 py-1 tabular-nums">
          <span>Interviews: {interviewsUsed}/{interviewLimit}</span>
          <span className="text-slate-500">&bull;</span>
          <span>Resumes: {resumesUsed}/{resumeLimit}</span>
        </div>

        {/* Compact Upgrade Section */}
        <div className="pt-0.5">
          <div className="flex items-center gap-1.5">
            <Crown size={12} className="text-amber-300 shrink-0" />
            <span className="font-bold text-[11.5px] text-white tracking-tight">
              Unlock PrepPilot Pro
            </span>
          </div>
          <p className="text-[10.5px] text-slate-300 leading-snug mt-0.5">
            Unlimited practice and advanced AI insights.
          </p>
        </div>

        {/* Primary & Secondary Actions */}
        <div className="flex items-center gap-2 pt-0.5">
          <Link
            to="/upgrade"
            onClick={() => onNavigate?.()}
            className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-gradient-to-r from-blue-500 to-violet-500 hover:from-blue-400 hover:to-violet-400 text-white text-[11px] font-semibold py-1.5 px-2.5 shadow-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400"
          >
            <span>Explore Pro</span>
            <ArrowRight size={11} />
          </Link>
          <Link
            to="/pricing"
            onClick={() => onNavigate?.()}
            className="text-[10.5px] font-medium text-slate-300 hover:text-white transition-colors px-1.5 py-1 shrink-0"
          >
            View plans
          </Link>
        </div>
      </div>
    </div>
  );
};
