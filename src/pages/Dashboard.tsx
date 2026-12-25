import React, { useCallback, useEffect, useState } from 'react';
import { useAuth, useUser } from '@clerk/clerk-react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Trophy,
  Target,
  FileText,
  Star,
  Sparkles,
  History,
  BrainCircuit,
  Upload,
  BarChart3,
  Code2,
  Compass,
  CheckCircle2,
  X,
  AlertCircle,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Link } from 'react-router-dom';

import { StatCard } from '../components/dashboard/StatCard';
import { QuickActionCard } from '../components/dashboard/QuickActionCard';
import { RecommendationCard } from '../components/dashboard/RecommendationCard';
import { AnalyticsCard } from '../components/dashboard/AnalyticsCard';
import { AchievementCard } from '../components/dashboard/AchievementCard';
import { AIAssistantWidget } from '../components/dashboard/AIAssistantWidget';
import { GettingStartedChecklist } from '../components/dashboard/GettingStartedChecklist';
import { ContinueLearningCard } from '../components/dashboard/ContinueLearningCard';
import { RecommendedInterviewCard } from '../components/dashboard/RecommendedInterviewCard';
import { InterviewCategoriesList } from '../components/dashboard/InterviewCategoriesList';
import { RecentActivityCard } from '../components/dashboard/RecentActivityCard';

import { useAppStore } from '../store/useAppStore';
import {
  acknowledgeOnboardingCompletion,
  fetchOnboardingProgress,
  type OnboardingProgressResponse,
} from '../services/profileService';

const OnboardingDashboardView = ({
  metadata,
  progressData,
  showRemainingOnly,
}: {
  metadata?: any;
  progressData?: OnboardingProgressResponse | null;
  showRemainingOnly: boolean;
}) => (
  <motion.div
    key={showRemainingOnly ? 'incomplete-onboarding' : 'first-login-onboarding'}
    initial={{ opacity: 0, y: 12 }}
    animate={{ opacity: 1, y: 0 }}
    exit={{ opacity: 0, y: -12 }}
    className="space-y-5 sm:space-y-6"
  >
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 sm:gap-6">
      <div className="lg:col-span-2">
        <GettingStartedChecklist
          metadata={metadata}
          progressData={progressData}
          showRemainingOnly={showRemainingOnly}
        />
      </div>
      <div>
        <RecommendationCard recommendations={metadata?.recommendations} />
      </div>
    </div>

    <InterviewCategoriesList />

    <div>
      <h2 className="text-base sm:text-lg font-bold text-slate-900 mb-3 sm:mb-4">
        Quick Actions
      </h2>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <QuickActionCard title="Generate" description="Start a mock interview" icon={Sparkles} to="/generate" colorClass="bg-blue-50 text-blue-600" />
        <QuickActionCard title="Resume" description="Manage your resumes" icon={FileText} to="/resume" colorClass="bg-indigo-50 text-indigo-600" />
        <QuickActionCard title="History" description="Review past sessions" icon={History} to="/history" colorClass="bg-purple-50 text-purple-600" />
        <QuickActionCard title="Coding" description="Practice coding problems" icon={Code2} to="/coding" colorClass="bg-sky-50 text-sky-600" />
        <QuickActionCard title="Career Coach" description="Get career advice" icon={Compass} to="/career" colorClass="bg-amber-50 text-amber-600" />
      </div>
    </div>
  </motion.div>
);

const CompletedUserDashboard = ({ metadata }: { metadata?: any }) => {
  const stats = metadata?.stats || {
    averageScore: 0,
    totalResumes: 0,
    completedInterviews: 0,
    currentStreak: 0,
  };
  const hasScoredInterviews =
    typeof stats.scoredInterviewsCount === 'number'
      ? stats.scoredInterviewsCount > 0
      : (metadata?.performanceData?.length ?? 0) > 0 || stats.averageScore > 0;
  const avgScoreStr = hasScoredInterviews ? `${stats.averageScore}%` : '—';
  const streakLabel = `${stats.currentStreak} ${stats.currentStreak === 1 ? 'Day' : 'Days'}`;
  const completedLabel = `${stats.completedInterviews} ${stats.completedInterviews === 1 ? 'Interview' : 'Interviews'}`;
  const activeResume = metadata?.activeResume;

  return (
    <motion.div
      key="completed-user-dashboard"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -12 }}
      className="space-y-5 sm:space-y-6"
    >
      {/* Continue active interview if one is in progress */}
      <ContinueLearningCard metadata={metadata} />

      {/* 1. Interview Performance Overview */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 items-stretch">
        <StatCard
          title="Overall Score"
          value={avgScoreStr}
          icon={Trophy}
          delay={0.05}
          description={hasScoredInterviews ? 'Average evaluation score' : 'Awaiting evaluated report'}
        />
        <StatCard
          title="Resume Uploaded"
          value={`${stats.totalResumes} Active`}
          icon={FileText}
          delay={0.1}
          description={activeResume?.hasAnalysis ? 'AI analysis complete' : 'Ready for analysis'}
        />
        <StatCard
          title="Interviews Completed"
          value={`${stats.completedInterviews}`}
          icon={Target}
          delay={0.15}
          description={completedLabel}
        />
        <StatCard
          title="Current Streak"
          value={streakLabel}
          icon={Star}
          delay={0.2}
          description="Consecutive active days"
        />
      </div>

      {/* 2. Row 2: Recent Sessions & Trend (left) + AI Recommendation & Resume Insights (right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <div className="lg:col-span-7 space-y-5 sm:space-y-6 min-w-0">
          <RecentActivityCard recentInterviews={metadata?.recentInterviews} />
          <AnalyticsCard performanceData={metadata?.performanceData} trend={stats.scoreTrend} />
        </div>

        <div className="lg:col-span-5 space-y-5 sm:space-y-6 min-w-0">
          <RecommendationCard recommendations={metadata?.recommendations} />

          {/* Resume & Career Insights */}
          <div className="bg-white rounded-xl shadow-xs border border-slate-200 p-4 sm:p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <BrainCircuit size={17} className="text-indigo-600 shrink-0" />
                <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                  Resume &amp; Career Insights
                </h3>
              </div>
              <Link
                to="/career"
                className="text-xs font-semibold text-blue-600 hover:underline shrink-0"
              >
                Career Coach
              </Link>
            </div>
            {activeResume ? (
              <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-xs space-y-1">
                <p className="font-semibold text-slate-900 truncate">
                  {activeResume.filename}
                </p>
                <p className="text-slate-500">
                  Analysis: {activeResume.hasAnalysis ? 'Completed' : 'Pending'}
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Upload a resume to unlock tailored career insights.
              </p>
            )}
            <Link to="/resume" className="block">
              <Button variant="outline" size="sm" className="w-full rounded-lg text-xs">
                Manage Resumes
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* 3. Row 3: Next Steps + Achievements & Goals */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <div className="lg:col-span-5 min-w-0">
          <RecommendedInterviewCard recentInterviews={metadata?.recentInterviews} />
        </div>
        <div className="lg:col-span-7 min-w-0">
          <AchievementCard achievements={metadata?.achievements} stats={stats} />
        </div>
      </div>

      {/* 4. Full-Width Quick Actions in Natural Document Flow */}
      <section aria-label="Quick Actions">
        <h2 className="text-base sm:text-lg font-bold text-slate-900 mb-3">
          Quick Actions
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 items-stretch">
          <QuickActionCard title="Generate Interview" description="Custom role & skills" icon={Sparkles} to="/generate" colorClass="bg-blue-50 text-blue-600" />
          <QuickActionCard title="Upload Resume" description="Update your CV" icon={Upload} to="/resume" colorClass="bg-indigo-50 text-indigo-600" />
          <QuickActionCard title="View History" description="Review past reports" icon={History} to="/history" colorClass="bg-purple-50 text-purple-600" />
          <QuickActionCard title="Practice Coding" description="Algorithm challenges" icon={Code2} to="/coding" colorClass="bg-sky-50 text-sky-600" />
          <QuickActionCard title="Analytics" description="Performance trends" icon={BarChart3} to="/analytics" colorClass="bg-emerald-50 text-emerald-600" />
        </div>
      </section>
    </motion.div>
  );
};

const Dashboard: React.FC = () => {
  const { user, isLoaded } = useUser();
  const { getToken } = useAuth();
  const { dashboardData, loading, fetchDashboardData } = useAppStore();
  const [progressData, setProgressData] = useState<OnboardingProgressResponse | null>(null);
  const [progressLoading, setProgressLoading] = useState<boolean>(true);
  const [progressError, setProgressError] = useState<string | null>(null);
  const [bannerDismissed, setBannerDismissed] = useState<boolean>(false);

  const loadAll = useCallback(async () => {
    if (!isLoaded || !user?.id) return;
    setProgressLoading(true);
    setProgressError(null);
    try {
      const token = await getToken();
      await fetchDashboardData(user.id, token);
      if (token) {
        const data = await fetchOnboardingProgress(token);
        setProgressData(data);
      }
    } catch (err: any) {
      setProgressError(err?.message || 'Unable to verify onboarding progress.');
    } finally {
      setProgressLoading(false);
    }
  }, [isLoaded, user?.id, fetchDashboardData, getToken]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleDismissCompletionBanner = async () => {
    setBannerDismissed(true);
    setProgressData((prev) => (prev ? { ...prev, completionBannerSeen: true } : prev));
    try {
      const token = await getToken();
      if (token) {
        await acknowledgeOnboardingCompletion(token);
      }
    } catch {
      // Non-blocking
    }
  };

  if (!isLoaded || (loading && !dashboardData) || (progressLoading && !progressData && !dashboardData)) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600" />
      </div>
    );
  }

  if (progressError && !progressData && !dashboardData) {
    return (
      <div className="max-w-lg mx-auto mt-12 bg-white rounded-2xl border border-slate-200 p-6 text-center space-y-4 shadow-xs">
        <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
        <h2 className="text-base font-bold text-slate-900">Unable to load dashboard state</h2>
        <p className="text-xs sm:text-sm text-slate-600">{progressError}</p>
        <Button onClick={loadAll} className="bg-blue-600 hover:bg-blue-700 text-white rounded-xl gap-2">
          <RefreshCw size={14} />
          Retry
        </Button>
      </div>
    );
  }

  const isOnboardingComplete = Boolean(
    progressData?.isOnboardingComplete ??
      progressData?.onboardingProgress?.isCompleted ??
      dashboardData?.metadata?.onboardingProgress?.isCompleted
  );

  const isFirstLogin = Boolean(progressData?.isFirstLogin ?? false);
  const showOneTimeCompletionBanner =
    isOnboardingComplete &&
    progressData?.completionBannerSeen === false &&
    !bannerDismissed;

  const firstName = user?.firstName || 'there';

  const heading = isOnboardingComplete
    ? `Welcome back, ${firstName}.`
    : isFirstLogin
      ? "Welcome to PrepPilot AI! Let's prepare you for your next career opportunity."
      : 'Continue your preparation journey.';

  const subtitle = isOnboardingComplete
    ? 'Your preparation journey is progressing. Continue improving your interview skills.'
    : isFirstLogin
      ? 'Complete these steps to personalize your AI interview preparation experience.'
      : 'Pick up where you left off — your completed steps are saved.';

  return (
    <div className="space-y-5 sm:space-y-6 pb-20">
      {/* Header Section */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-3 mb-4 sm:mb-5">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight mb-0.5">
            {heading}
          </h1>
          <p className="text-slate-500 text-xs sm:text-sm">{subtitle}</p>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <Link to="/generate">
            <Button className="bg-blue-600 text-white hover:bg-blue-700 shadow-2xs rounded-lg px-3.5 h-8.5 text-xs font-semibold flex items-center gap-1.5">
              <Sparkles size={14} />
              Generate Interview
            </Button>
          </Link>
          <Link to="/resume">
            <Button variant="outline" className="bg-white border-slate-200 text-slate-700 hover:text-slate-900 hover:bg-slate-50 shadow-2xs rounded-lg px-3.5 h-8.5 text-xs font-semibold flex items-center gap-1.5">
              <Upload size={14} />
              Upload Resume
            </Button>
          </Link>
        </div>
      </div>

      {/* One-Time Workspace Ready Banner (shown once when onboarding completes) */}
      {showOneTimeCompletionBanner && (
        <div
          role="status"
          className="rounded-xl bg-emerald-50 border border-emerald-200 p-4 sm:p-5 flex items-start justify-between gap-4 shadow-2xs"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm sm:text-base font-bold text-emerald-950">
                Congratulations! Your PrepPilot workspace is ready.
              </h2>
              <p className="text-xs sm:text-sm text-emerald-800 mt-0.5 leading-relaxed">
                Your profile, resume, and interview preparation journey are set up. Start
                practising, improve your skills, and work towards your next opportunity.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleDismissCompletionBanner}
            aria-label="Dismiss completion notice"
            className="p-1 rounded-md text-emerald-700 hover:bg-emerald-100 transition-colors shrink-0"
          >
            <X size={16} />
          </button>
        </div>
      )}

      <AnimatePresence mode="wait">
        {isOnboardingComplete ? (
          <CompletedUserDashboard metadata={dashboardData?.metadata} />
        ) : (
          <OnboardingDashboardView
            metadata={dashboardData?.metadata}
            progressData={progressData}
            showRemainingOnly={!isFirstLogin && (progressData?.completedCount ?? 0) > 0}
          />
        )}
      </AnimatePresence>

      <AIAssistantWidget />
    </div>
  );
};

export default Dashboard;
