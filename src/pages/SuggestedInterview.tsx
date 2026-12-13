import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUser, useAuth } from '@clerk/clerk-react';
import { API_BASE_URL } from '../config/api';
import SuggestedInterviewCard from '../components/interview/SuggestedInterviewCard';
import CareerProfileForm from '../components/interview/CareerProfileForm';
import { SuggestedInterviewValidationSchema } from '../types/recommendation';
import type {
  SuggestedInterview,
  SuggestionResponse,
  CareerProfilePreferences,
  CareerResumeSummary,
} from '../types/recommendation';
import { PageHeader } from '../components/dashboard/PageHeader';
import { Sparkles, AlertCircle, Loader2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

type SuggestionState =
  | { status: "loading" }
  | { status: "ready"; recommendation: SuggestedInterview }
  | { status: "incomplete_profile"; missingFields: string[]; message?: string }
  | { status: "career_profile_form"; missingFields: string[] }
  | { status: "api_error" }
  | { status: "auth_error" }
  | { status: "ai_error" };

const loadingMessages = [
  "Analyzing your profile...",
  "Reviewing interview performance...",
  "Preparing your recommendation..."
];

const SuggestedInterviewPage: React.FC = () => {
  const { isLoaded, user } = useUser();
  const { getToken } = useAuth();
  const navigate = useNavigate();
  
  const [state, setState] = useState<SuggestionState>({ status: "loading" });
  const [starting, setStarting] = useState(false);
  const [loadingTextIndex, setLoadingTextIndex] = useState(0);
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [retryingResume, setRetryingResume] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const [careerProfile, setCareerProfile] = useState<Partial<CareerProfilePreferences> | undefined>(undefined);
  const [careerResumes, setCareerResumes] = useState<CareerResumeSummary[]>([]);
  const [previousReadyRecommendation, setPreviousReadyRecommendation] = useState<SuggestedInterview | null>(null);
  
  const requestInProgress = useRef(false);

  // Animated loading messages
  useEffect(() => {
    if (state.status !== "loading") return;
    
    const interval = setInterval(() => {
      setLoadingTextIndex(prev => (prev + 1) % loadingMessages.length);
    }, 2500);
    
    return () => clearInterval(interval);
  }, [state.status]);

  const fetchRecommendation = async (resumeIdOverride?: string) => {
    if (!isLoaded || !user || requestInProgress.current) return;
    
    requestInProgress.current = true;
    setState({ status: "loading" });
    setLoadingTextIndex(0);

    try {
      const token = await getToken();
      const response = await fetch(`${API_BASE_URL}/api/interviews/suggest`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        credentials: 'include',
        body: JSON.stringify({ resumeId: resumeIdOverride })
      });

      if (response.status === 401) {
        setState({ status: "auth_error" });
        return;
      }

      if (!response.ok) {
        const errorData = await response.json().catch(() => null);
        if (errorData?.error?.code === 'AI_RECOMMENDATION_FAILED') {
          setState({ status: "ai_error" });
        } else {
          setState({ status: "api_error" });
        }
        return;
      }

      const data = await response.json() as SuggestionResponse;

      if (data.status === 'incomplete_profile') {
        setState({
          status: "incomplete_profile",
          missingFields: data.missingFields || ['targetRole'],
          message: data.message,
        });
      } else if (data.data?.suggestion) {
        const parsed = SuggestedInterviewValidationSchema.safeParse(data.data.suggestion);
        if (parsed.success) {
          setPreviousReadyRecommendation(parsed.data);
          setState({ status: "ready", recommendation: parsed.data });
        } else {
          setState({ status: "api_error" });
        }
      } else {
        setState({ status: "api_error" });
      }
    } catch (err: unknown) {
      setState({ status: "api_error" });
    } finally {
      requestInProgress.current = false;
    }
  };

  const openCareerProfileForm = async (missingFields: string[] = []) => {
    if (state.status === 'ready') {
      setPreviousReadyRecommendation(state.recommendation);
    }
    setProfileError(null);
    setStorageError(null);
    setState({ status: 'career_profile_form', missingFields });
    setProfileLoading(true);

    try {
      const token = await getToken();
      const res = await fetch(`${API_BASE_URL}/api/career/profile`, {
        headers: {
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
      });

      if (res.ok) {
        const payload = await res.json();
        if (payload?.data) {
          setCareerProfile(payload.data.profile);
          setCareerResumes(payload.data.resumes || []);
          if (Array.isArray(payload.data.missingFields)) {
            setState({
              status: 'career_profile_form',
              missingFields: payload.data.missingFields,
            });
          }
        }
      }
    } catch {
      // Fall back to empty/default form if pre-fetch fails
    } finally {
      setProfileLoading(false);
    }
  };

  const handleSaveCareerProfile = async (profileInput: CareerProfilePreferences) => {
    setProfileSaving(true);
    setProfileError(null);

    try {
      const token = await getToken();
      const res = await fetch(`${API_BASE_URL}/api/career/profile`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify(profileInput),
      });

      if (res.status === 401) {
        setState({ status: 'auth_error' });
        return;
      }

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || 'Failed to save career profile');
      }

      setCareerProfile(profileInput);
      await fetchRecommendation(profileInput.selectedResumeId || undefined);
    } catch (err: any) {
      setProfileError(err?.message || 'Could not save your career profile. Please try again.');
    } finally {
      setProfileSaving(false);
    }
  };

  const handleRetryResumeAnalysis = async (resumeId: string) => {
    setRetryingResume(true);
    setProfileError(null);
    try {
      const token = await getToken();
      const res = await fetch(`${API_BASE_URL}/api/resumes/${encodeURIComponent(resumeId)}/reanalyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        credentials: 'include',
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const isStorageErr =
          data?.code === 'STORAGE_UNREACHABLE' ||
          data?.code === 'STORAGE_DOWNLOAD_FAILED' ||
          (data?.message || '').toLowerCase().includes('storage');
        if (isStorageErr) {
          setStorageError(
            data?.message ||
              'Resume storage is currently unreachable. Previously analyzed resumes remain usable, or you can continue with profile-only personalization.'
          );
          return;
        }
        throw new Error(data?.message || 'Failed to retry resume analysis.');
      }

      // Clear stale storage error only after a confirmed successful storage/reanalyze operation
      setStorageError(null);

      // Refresh resumes list while preserving current career profile fields
      const profileRes = await fetch(`${API_BASE_URL}/api/career/profile`, {
        headers: { 'Authorization': `Bearer ${token}` },
        credentials: 'include',
      });
      if (profileRes.ok) {
        const payload = await profileRes.json();
        if (payload?.data?.resumes) {
          setCareerResumes(payload.data.resumes);
        }
      }
    } catch (err: any) {
      const msg = err?.message || 'Could not retry resume analysis. You can still save for profile-only personalization.';
      if (msg.toLowerCase().includes('storage') || msg.toLowerCase().includes('fetch')) {
        setStorageError(msg);
      } else {
        setProfileError(msg);
      }
    } finally {
      setRetryingResume(false);
    }
  };

  useEffect(() => {
    if (!isLoaded || !user) return;
    fetchRecommendation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, user]);

  const handleStart = async () => {
    if (!user?.id || state.status !== "ready" || starting) return;
    const recommendation = state.recommendation;
    
    try {
      setStarting(true);

      // We only send useRecommendation: true. The backend handles the rest securely.
      const token = await getToken();
      const response = await fetch(`${API_BASE_URL}/api/interviews/generate`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        credentials: 'include',
        body: JSON.stringify({
          useRecommendation: true,
          targetRole: recommendation.targetRole,
          targetCompany: recommendation.targetCompany ?? '',
          interviewType: recommendation.interviewType,
          difficulty: recommendation.difficulty,
          candidateExperienceLevel: recommendation.experienceLevel,
          totalQuestions: recommendation.questionCount,
          durationMinutes: recommendation.durationMinutes,
          resumeId: recommendation.resumeId || null
        })
      });

      if (!response.ok) {
        throw new Error('Failed to start recommended interview.');
      }

      const responseData = await response.json();

      if (responseData.id) {
        const interviewId = responseData.id;
        
        // Follow existing pattern: generate interview, then create session
        const sessionResponse = await fetch(`${API_BASE_URL}/api/interview-sessions`, {
          method: 'POST',
          headers: { 
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${token}`
          },
          credentials: 'include',
          body: JSON.stringify({
            interviewId: interviewId
          })
        });

        if (sessionResponse.ok) {
          const sessionData = await sessionResponse.json();
          navigate(`/session/${sessionData.id}`);
          return;
        } else {
          throw new Error('Failed to create interview session');
        }
      } else {
        throw new Error('Invalid response from generation endpoint');
      }

    } catch (err: unknown) {
      console.error(err);
      alert('Failed to start interview. Please try again.');
    } finally {
      setStarting(false);
    }
  };

  const handleCustomize = () => {
    if (state.status !== "ready") return;
    const recommendation = state.recommendation;

    navigate('/generate', {
      state: {
        recommendation: {
          targetRole: recommendation.targetRole,
          targetCompany: recommendation.targetCompany ?? '',
          interviewType: recommendation.interviewType,
          difficulty: recommendation.difficulty,
          experienceLevel: recommendation.experienceLevel,
          questionCount: recommendation.questionCount,
          durationMinutes: recommendation.durationMinutes,
          focusAreas: recommendation.focusAreas ?? []
        }
      }
    });
  };

  if (!isLoaded) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="pb-12 max-w-4xl mx-auto space-y-4 sm:space-y-5">
      <PageHeader 
        title="AI Recommended Interview" 
        description="Get a personalized interview plan tailored to your career profile, skills, resume, and practice activity."
        icon={Sparkles}
      />
      
      <motion.div 
        initial={{ opacity: 0, y: 15 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, delay: 0.1 }}
        className="w-full"
      >
        {state.status === "loading" && (
          <div className="bg-white p-8 text-center rounded-xl border border-slate-200/90 shadow-xs flex flex-col items-center justify-center space-y-4 min-h-[260px]">
            <Loader2 size={36} className="text-blue-600 animate-spin" />
            <div className="h-6 overflow-hidden relative w-full max-w-sm">
              <AnimatePresence mode="wait">
                <motion.p 
                  key={loadingTextIndex}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  transition={{ duration: 0.25 }}
                  className="text-xs sm:text-sm font-medium text-slate-700 absolute inset-0 text-center"
                >
                  {loadingMessages[loadingTextIndex]}
                </motion.p>
              </AnimatePresence>
            </div>
          </div>
        )}

        {state.status === "api_error" && (
          <div className="bg-white p-8 text-center rounded-xl border border-slate-200/90 shadow-xs flex flex-col items-center justify-center space-y-3 min-h-[260px]">
            <AlertCircle size={36} className="text-rose-500 mb-1" />
            <h3 className="text-base font-semibold text-slate-800">API Error</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">We couldn't generate your recommendation.</p>
            <button 
              onClick={() => fetchRecommendation()}
              className="mt-3 px-5 h-8.5 bg-red-600 text-white font-medium text-xs sm:text-sm rounded-lg hover:bg-red-700 transition-colors shadow-xs cursor-pointer"
            >
              Try Again
            </button>
          </div>
        )}

        {state.status === "auth_error" && (
          <div className="bg-white p-8 text-center rounded-xl border border-slate-200/90 shadow-xs flex flex-col items-center justify-center space-y-3 min-h-[260px]">
            <AlertCircle size={36} className="text-slate-400 mb-1" />
            <h3 className="text-base font-semibold text-slate-800">Authentication Error</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">Your session has expired.</p>
            <button 
              onClick={() => navigate('/sign-in')}
              className="mt-3 px-5 h-8.5 bg-blue-600 text-white font-medium text-xs sm:text-sm rounded-lg hover:bg-blue-700 transition-colors shadow-xs cursor-pointer"
            >
              Sign In Again
            </button>
          </div>
        )}

        {state.status === "ai_error" && (
          <div className="bg-white p-8 text-center rounded-xl border border-slate-200/90 shadow-xs flex flex-col items-center justify-center space-y-3 min-h-[260px]">
            <Sparkles size={36} className="text-slate-300 mb-1" />
            <h3 className="text-base font-semibold text-slate-800">AI Unavailable</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">We couldn't prepare an AI recommendation right now.</p>
            <button 
              onClick={() => navigate('/generate')}
              className="mt-3 px-5 h-8.5 bg-blue-600 text-white font-medium text-xs sm:text-sm rounded-lg hover:bg-blue-700 transition-colors shadow-xs cursor-pointer"
            >
              Create Custom Interview
            </button>
          </div>
        )}

        {state.status === "incomplete_profile" && (
          <div className="bg-white p-8 text-center rounded-xl border border-slate-200/90 shadow-xs flex flex-col items-center justify-center space-y-3 min-h-[260px]">
            <Sparkles size={36} className="text-amber-400 mb-1" />
            <h3 className="text-base font-semibold text-slate-800">Complete Your Career Profile</h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {state.message || 'We need a little more information (such as your target job role) to create a personalized interview.'}
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 mt-3">
              <button
                onClick={() => openCareerProfileForm(state.missingFields)}
                className="px-5 h-9 bg-amber-500 text-white font-medium text-xs sm:text-sm rounded-lg hover:bg-amber-600 transition-colors shadow-xs cursor-pointer"
              >
                Complete Profile
              </button>
              <button
                onClick={() => navigate('/generate')}
                className="px-4 h-9 text-slate-600 font-medium text-xs sm:text-sm hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                Create Custom Interview
              </button>
            </div>
          </div>
        )}

        {state.status === "career_profile_form" && (
          <CareerProfileForm
            initialProfile={careerProfile}
            resumes={careerResumes}
            missingFields={state.missingFields}
            loading={profileLoading}
            saving={profileSaving}
            retryingResume={retryingResume}
            error={profileError}
            storageError={storageError}
            onSave={handleSaveCareerProfile}
            onRetryResumeAnalysis={handleRetryResumeAnalysis}
            onDismissStorageError={() => setStorageError(null)}
            onCancel={
              previousReadyRecommendation
                ? () => setState({ status: 'ready', recommendation: previousReadyRecommendation })
                : undefined
            }
          />
        )}

        {state.status === "ready" && state.recommendation && (
          <SuggestedInterviewCard 
            recommendation={state.recommendation}
            onStart={handleStart}
            onCustomize={handleCustomize}
            onUpdateRecommendation={(updated) => {
              setPreviousReadyRecommendation(updated);
              setState({ status: 'ready', recommendation: updated });
            }}
            onEditProfile={() => openCareerProfileForm([])}
            loading={starting}
          />
        )}
      </motion.div>
    </div>
  );
};

export default SuggestedInterviewPage;
