import React from 'react';
import {
  CheckCircle2,
  Circle,
  Lock,
  Upload,
  FileText,
  Sparkles,
  Play,
  Award,
  PartyPopper,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useNavigate } from 'react-router-dom';
import type { DashboardData } from '../../store/useAppStore';
import type { OnboardingProgressResponse } from '../../services/profileService';

interface GettingStartedChecklistProps {
  metadata?: DashboardData['metadata'];
  progressData?: OnboardingProgressResponse | null;
  showRemainingOnly?: boolean;
}

const DEFAULT_STEPS = [
  { id: 'UPLOAD_RESUME', completed: false, enabled: true },
  { id: 'ANALYZE_RESUME', completed: false, enabled: false },
  { id: 'GENERATE_INTERVIEW', completed: false, enabled: false },
  { id: 'COMPLETE_INTERVIEW', completed: false, enabled: false },
  { id: 'VIEW_FEEDBACK', completed: false, enabled: false },
];

export const GettingStartedChecklist: React.FC<GettingStartedChecklistProps> = ({
  metadata,
  progressData,
  showRemainingOnly = false,
}) => {
  const navigate = useNavigate();

  const onboardingProgress =
    progressData?.onboardingProgress || (metadata as any)?.onboardingProgress;
  const latestDraftInterviewId =
    progressData?.latestDraftInterviewId || (metadata as any)?.latestDraftInterviewId;
  const latestCompletedReportId =
    progressData?.latestCompletedReportId || (metadata as any)?.latestCompletedReportId;

  const stepConfig: Record<
    string,
    {
      title: string;
      description: string;
      lockedReason: string;
      ctaLabel: string;
      icon: React.ElementType;
      action: () => void;
    }
  > = {
    UPLOAD_RESUME: {
      title: 'Upload Resume',
      description: 'Upload a PDF resume so PrepPilot AI can tailor questions to your background.',
      lockedReason: '',
      ctaLabel: 'Upload',
      icon: Upload,
      action: () => navigate('/resume'),
    },
    ANALYZE_RESUME: {
      title: 'AI Resume Analysis',
      description: 'Run AI analysis to extract skills, strengths, and role recommendations.',
      lockedReason: 'Complete Upload Resume first.',
      ctaLabel: 'Analyze',
      icon: FileText,
      action: () => navigate('/resume'),
    },
    GENERATE_INTERVIEW: {
      title: 'Generate Interview',
      description: 'Create a custom or recommended mock interview session.',
      lockedReason: 'Complete AI Resume Analysis first.',
      ctaLabel: 'Generate',
      icon: Sparkles,
      action: () => navigate('/generate'),
    },
    COMPLETE_INTERVIEW: {
      title: 'Complete Interview',
      description: 'Finish your mock interview session to record your responses.',
      lockedReason: 'Generate an interview first.',
      ctaLabel: latestDraftInterviewId ? 'Resume' : 'Start',
      icon: Play,
      action: () => {
        if (latestDraftInterviewId) {
          navigate(`/session/${latestDraftInterviewId}`);
        } else {
          navigate('/history');
        }
      },
    },
    VIEW_FEEDBACK: {
      title: 'View AI Feedback',
      description: 'Open your generated interview report to review scores and insights.',
      lockedReason: 'Complete an interview first.',
      ctaLabel: 'View Report',
      icon: Award,
      action: () => {
        if (latestCompletedReportId) {
          navigate(`/report/${latestCompletedReportId}`);
        } else {
          navigate('/history');
        }
      },
    },
  };

  const steps = onboardingProgress?.steps?.length
    ? onboardingProgress.steps
    : DEFAULT_STEPS;
  const totalSteps = onboardingProgress?.totalSteps || steps.length || 5;
  const completedCount = onboardingProgress?.completedCount ?? 0;
  const progressPercent =
    progressData?.percentage ??
    (totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0);
  const allCompleted = completedCount === totalSteps && totalSteps > 0;
  const visibleSteps = showRemainingOnly
    ? steps.filter((s: any) => !s.completed)
    : steps;

  return (
    <section
      aria-label="Getting Started"
      className="bg-white rounded-xl shadow-xs border border-slate-200 p-4 sm:p-5"
    >
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between mb-4 gap-3">
        <div>
          <h2 className="text-base sm:text-lg font-bold text-slate-900 mb-0.5">
            Getting Started
          </h2>
          <p className="text-xs sm:text-sm text-slate-500">
            Complete these steps to unlock the full potential of PrepPilot AI.
          </p>
        </div>

        <div className="flex flex-col items-start sm:items-end shrink-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="text-xs font-semibold text-slate-700">
              {completedCount} / {totalSteps} Completed
            </span>
            <span
              data-testid="getting-started-percentage"
              className="text-[11px] font-bold px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-100 tabular-nums"
            >
              {progressPercent}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={progressPercent}
            aria-valuemin={0}
            aria-valuemax={100}
            className="w-32 sm:w-36 h-1.5 bg-slate-100 rounded-full overflow-hidden"
          >
            <div
              className="h-full bg-blue-600 rounded-full transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {allCompleted && (
        <div
          role="status"
          className="mb-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center gap-3"
        >
          <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
            <PartyPopper size={16} />
          </div>
          <p className="text-xs sm:text-sm font-semibold text-emerald-900">
            Great work! You have completed your PrepPilot getting-started journey.
          </p>
        </div>
      )}

      <div className="space-y-2.5">
        {visibleSteps.map((step: any) => {
          const config = stepConfig[step.id];
          if (!config) return null;

          const isCurrentStep = step.enabled && !step.completed;
          const isLocked = !step.enabled && !step.completed;
          const Icon = config.icon;

          return (
            <div
              key={step.id}
              className={`flex items-center justify-between gap-3 p-3 rounded-lg border transition-colors ${
                step.completed
                  ? 'bg-emerald-50/40 border-emerald-100'
                  : isCurrentStep
                    ? 'bg-blue-50/30 border-blue-100 shadow-2xs'
                    : 'bg-slate-50/60 border-slate-100'
              }`}
            >
              <div className="flex items-start sm:items-center gap-3 min-w-0">
                {step.completed ? (
                  <CheckCircle2
                    size={18}
                    aria-label="Completed"
                    className="text-emerald-600 shrink-0 mt-0.5 sm:mt-0"
                  />
                ) : isLocked ? (
                  <Lock
                    size={16}
                    aria-label="Locked"
                    className="text-slate-400 shrink-0 mt-0.5 sm:mt-0"
                  />
                ) : (
                  <Circle
                    size={18}
                    aria-label="Pending"
                    className="text-blue-500 shrink-0 mt-0.5 sm:mt-0"
                  />
                )}

                <div
                  className={`p-1.5 rounded-md shrink-0 ${
                    step.completed
                      ? 'bg-emerald-100/70 text-emerald-700'
                      : isCurrentStep
                        ? 'bg-blue-100 text-blue-600'
                        : 'bg-white border border-slate-200/70 text-slate-400'
                  }`}
                >
                  <Icon size={14} />
                </div>

                <div className="min-w-0">
                  <p
                    className={`font-semibold text-xs sm:text-sm ${
                      step.completed
                        ? 'text-emerald-900'
                        : isCurrentStep
                          ? 'text-slate-900'
                          : 'text-slate-600'
                    }`}
                  >
                    {config.title}
                  </p>
                  <p className="text-[11px] sm:text-xs text-slate-500 mt-0.5">
                    {isLocked && config.lockedReason
                      ? config.lockedReason
                      : config.description}
                  </p>
                </div>
              </div>

              <div className="shrink-0">
                {step.completed ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={config.action}
                    className="rounded-lg text-xs h-7.5 px-3 font-medium border-emerald-200 text-emerald-800 hover:bg-emerald-100/50 bg-white"
                  >
                    Review
                  </Button>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    onClick={config.action}
                    disabled={isLocked}
                    className={`shadow-2xs rounded-lg text-xs h-7.5 px-3 font-semibold ${
                      isCurrentStep
                        ? 'bg-blue-600 hover:bg-blue-700 text-white'
                        : 'bg-slate-200 text-slate-500 hover:bg-slate-200 cursor-not-allowed'
                    }`}
                  >
                    {isLocked ? 'Locked' : config.ctaLabel}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
