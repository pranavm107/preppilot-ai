import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth, useUser } from '@clerk/clerk-react';
import { useInterviewSession } from '../hooks/useInterviewSession';
import { useVoiceInterview } from '../hooks/useVoiceInterview';
import { useWebcam } from '../hooks/useWebcam';
import { InterviewerVideoPanel } from '../components/voice/InterviewerVideoPanel';
import { InterviewStudioHeader } from '../components/voice/InterviewStudioHeader';
import { CandidateVideoPanel } from '../components/voice/CandidateVideoPanel';
import { LiveCaptionsPanel } from '../components/voice/LiveCaptionsPanel';
import { VoiceInterviewControls } from '../components/voice/VoiceInterviewControls';
import { VoiceErrorPanel } from '../components/voice/VoiceErrorPanel';
import type { ConversationPhase, ConversationTurnEntry } from '../../server/src/types/conversationalInterview';
import {
  getStageBudgetsForDuration,
  type InterviewStageBudget,
  type InterviewStageState,
  type SessionTimingState,
} from '../types/interview';
import { API_BASE_URL } from '../config/api';
import {
  Loader2,
  Play,
  CheckCircle2,
  Mic,
  Briefcase,
  Building,
  Layers,
  Clock,
  Volume2,
  Send,
  Sparkles,
} from 'lucide-react';
import { InterviewAnalyticsPanel } from '../components/interview/analytics/InterviewAnalyticsPanel';
import { useUiStore } from '../stores/uiStore';

const useTimerLabel = (params: {
  timing?: { remainingMs: number; serverNowMs: number } | null;
  isPaused: boolean;
  startedAt?: string;
  isComplete?: boolean;
  fallbackElapsedSeconds?: number;
}): string => {
  const { timing, isPaused, startedAt, isComplete, fallbackElapsedSeconds = 0 } = params;
  const [displaySeconds, setDisplaySeconds] = useState(0);

  useEffect(() => {
    if (isComplete) return;

    if (timing) {
      const anchoredAt = Date.now();
      const baseRemainingSec = Math.max(0, Math.floor(timing.remainingMs / 1000));
      setDisplaySeconds(baseRemainingSec);
      if (isPaused) return;

      const interval = setInterval(() => {
        const deltaSec = Math.floor((Date.now() - anchoredAt) / 1000);
        setDisplaySeconds(Math.max(0, baseRemainingSec - deltaSec));
      }, 1000);
      return () => clearInterval(interval);
    }

    let interval: ReturnType<typeof setInterval>;
    if (startedAt) {
      const start = new Date(startedAt).getTime();
      const update = () => setDisplaySeconds(Math.max(0, Math.floor((Date.now() - start) / 1000)));
      update();
      interval = setInterval(update, 1000);
    } else {
      setDisplaySeconds(fallbackElapsedSeconds);
      interval = setInterval(() => setDisplaySeconds((prev) => prev + 1), 1000);
    }
    return () => clearInterval(interval);
  }, [timing, isPaused, startedAt, isComplete, fallbackElapsedSeconds]);

  const m = Math.floor(displaySeconds / 60);
  const s = displaySeconds % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
};

const InterviewRuntime: React.FC = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const navigate = useNavigate();
  const { user } = useUser();
  const { getToken } = useAuth();
  const setFocusMode = useUiStore((state) => state.setFocusMode);

  const {
    session,
    interview,
    liveEvaluation,
    loading,
    error,
    reportPending: sessionReportPending,
    decision,
    difficulty,
    remainingQuestions,
    remainingTime,
    confidence,
    adaptiveResult,
    communicationAnalytics,
    speechTimeline,
    analyticsError,
    loadingAnalytics,
    startSession,
    elapsedSeconds,
  } = useInterviewSession(sessionId);

  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [isStarting, setIsStarting] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [fallbackInput, setFallbackInput] = useState('');
  const [isCompletedLocal, setIsCompletedLocal] = useState(false);
  const [localReportPending, setLocalReportPending] = useState(false);
  const [turnHistory, setTurnHistory] = useState<ConversationTurnEntry[]>([]);
  const [recoveredTiming, setRecoveredTiming] = useState<SessionTimingState | null>(null);
  const [recoveredStageState, setRecoveredStageState] = useState<InterviewStageState | null>(null);
  const hasAutoStartedRef = useRef(false);
  const hasRecoveredStateRef = useRef(false);

  const webcam = useWebcam({ audio: false });

  const voice = useVoiceInterview(session?.id, {
    autoTurnProcessing: true,
    candidateName: user?.firstName || user?.fullName || undefined,
    onTurnComplete: (res) => {
      const serverSession = (res as { session?: { conversationState?: { history?: ConversationTurnEntry[] } } }).session;
      if (serverSession?.conversationState?.history) {
        setTurnHistory(serverSession.conversationState.history);
      } else if (res.aiText) {
        setTurnHistory((prev) => [
          ...prev,
          {
            turnId: `ai-${Date.now()}`,
            role: 'ai',
            phase: res.phase as ConversationPhase,
            text: res.aiText,
            timestamp: new Date().toISOString(),
          },
        ]);
      }
    },
    onSessionCompleted: (res) => {
      setIsCompletedLocal(true);
      setLocalReportPending(res.reportPending);
    },
  });

  const isSessionActive =
    session?.state === 'STARTED' || session?.state === 'ASKING' || session?.state === 'PAUSED';
  const isSessionComplete =
    isCompletedLocal ||
    session?.state === 'COMPLETED' ||
    voice.conversationalPhase === 'COMPLETED';
  const effectiveReportPending = localReportPending || sessionReportPending;

  useEffect(() => {
    if (isSessionActive && !isSessionComplete) {
      setFocusMode(true);
    } else {
      setFocusMode(false);
    }
    return () => setFocusMode(false);
  }, [isSessionActive, isSessionComplete, setFocusMode]);

  // Recover authoritative timing, stage, and history on page refresh/reconnect
  useEffect(() => {
    if (!session?.id || !isSessionActive || isSessionComplete || hasRecoveredStateRef.current) {
      return;
    }
    hasRecoveredStateRef.current = true;
    void (async () => {
      try {
        const token = await getToken();
        const resp = await fetch(`${API_BASE_URL}/api/interview-sessions/${session.id}/state`, {
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        if (!resp.ok) return;
        const data = (await resp.json()) as {
          timing?: SessionTimingState;
          stageState?: InterviewStageState;
          conversationState?: { history?: ConversationTurnEntry[] };
        };
        if (data.timing) setRecoveredTiming(data.timing);
        if (data.stageState) setRecoveredStageState(data.stageState);
        if (data.conversationState?.history?.length) {
          setTurnHistory((prev) => (prev.length > 0 ? prev : data.conversationState!.history!));
        }
      } catch {
        // Non-fatal: voice-turn will sync authoritative state on next turn
      }
    })();
  }, [session?.id, isSessionActive, isSessionComplete, getToken]);

  // Close Exit confirmation modal on Escape
  useEffect(() => {
    if (!showExitConfirm) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowExitConfirm(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showExitConfirm]);

  // Automatically initialize voice + conversation when entering an active session
  useEffect(() => {
    if (
      session?.id &&
      isSessionActive &&
      !isSessionComplete &&
      !hasAutoStartedRef.current
    ) {
      hasAutoStartedRef.current = true;
      void (async () => {
        await voice.startVoice();
        await voice.initConversation();
      })();
    }
  }, [session?.id, isSessionActive, isSessionComplete, voice]);

  const { stopCamera } = webcam;

  useEffect(() => {
    if (isSessionComplete) {
      stopCamera();
    }
  }, [isSessionComplete, stopCamera]);

  const isPaused = voice.conversationalPhase === 'PAUSED' || voice.audioState === 'PAUSED';
  const effectiveTiming = voice.timing || recoveredTiming || session?.timing || null;
  const elapsedLabel = useTimerLabel({
    timing: effectiveTiming,
    isPaused,
    startedAt: session?.startedAt,
    isComplete: isSessionComplete,
    fallbackElapsedSeconds: elapsedSeconds,
  });

  useEffect(() => {
    if (isSessionComplete && !effectiveReportPending && session?.id) {
      const timer = setTimeout(() => {
        navigate(`/report/${session.id}`);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [isSessionComplete, effectiveReportPending, session?.id, navigate]);

  const handleStart = async () => {
    if (loading || isStarting) return;
    setIsStarting(true);
    try {
      await startSession();
    } finally {
      setIsStarting(false);
    }
  };

  const handleEndInterview = async () => {
    setShowExitConfirm(false);
    webcam.stopCamera();
    await voice.endConversation();
    setIsCompletedLocal(true);
  };

  const handleTogglePause = async () => {
    if (voice.conversationalPhase === 'PAUSED' || voice.audioState === 'PAUSED') {
      await voice.resumeConversation();
    } else {
      await voice.pauseConversation();
    }
  };

  const handleFallbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = fallbackInput.trim();
    if (!trimmed || voice.audioState === 'PROCESSING') return;
    setFallbackInput('');
    await voice.submitTurn(trimmed);
  };

  if (loading && !session) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="animate-spin text-blue-600" size={32} />
      </div>
    );
  }

  if (error || !session || !interview) {
    return (
      <div className="p-8 text-center text-rose-600">
        <p>Failed to load interview session.</p>
        <p className="text-sm opacity-70">{error}</p>
        <button
          onClick={() => navigate('/dashboard')}
          className="mt-4 px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-sm font-medium"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  const getInterviewTitle = (type: string) => {
    if (!type) return 'AI Mock Interview';
    const lower = type.toLowerCase();
    if (lower.includes('technical')) return 'Technical Interview';
    if (lower.includes('behavioral')) return 'Behavioral Interview';
    if (lower.includes('resume')) return 'Resume-Based Interview';
    if (lower.includes('hr')) return 'HR Interview';
    return `${type} Interview`;
  };

  const interviewTitle = getInterviewTitle(interview.interviewType || '');
  const interviewSubtitle = interview.company
    ? `${interview.role} · ${interview.company}`
    : interview.role;

  const totalQuestions =
    voice.progress?.totalQuestions ?? session.progress?.totalQuestions ?? interview.questions?.length ?? 1;
  const questionsAsked =
    voice.progress?.questionsAsked ??
    Math.max(0, (session.progress?.currentQuestionIndex ?? 0) + (isSessionActive ? 1 : 0));
  const progressPercent =
    totalQuestions > 0 ? Math.min(100, Math.max(0, (questionsAsked / totalQuestions) * 100)) : 0;

  const configuredDuration =
    (interview as any)?.settings?.durationMinutes ||
    (typeof interview.duration === 'number' && interview.duration > 0 ? interview.duration : 30);
  const stagePlan: InterviewStageBudget[] =
    session.stagePlan || (interview as any)?.stagePlan || getStageBudgetsForDuration(configuredDuration);
  const effectiveStageState = voice.stageState || recoveredStageState || session.stageState;
  const currentStageId = effectiveStageState?.currentStageId;
  const activeStage = currentStageId
    ? stagePlan.find((s) => s.stageId === currentStageId)
    : stagePlan[0];
  const stageLabel = activeStage
    ? `Stage ${activeStage.order} of ${stagePlan.length} · ${activeStage.label}`
    : 'Stage 1 of 6 · Welcome & Self-Introduction';

  const effectiveHistory =
    turnHistory.length > 0
      ? turnHistory
      : ((session as any)?.conversationState?.history as ConversationTurnEntry[] | undefined) || [];

  const exitConfirmModal = showExitConfirm && (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="exit-dialog-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 backdrop-blur-sm p-4"
    >
      <div className="bg-white rounded-2xl p-5 sm:p-6 max-w-sm w-full shadow-xl border border-[#E2E8F0]">
        <h3 id="exit-dialog-title" className="text-lg font-bold text-[#172033] mb-1.5">
          End interview?
        </h3>
        <p className="text-sm text-[#64748B] mb-6">
          We will save your completed responses and generate your evaluation report.
        </p>
        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            onClick={() => setShowExitConfirm(false)}
            className="w-full py-2.5 px-4 bg-[#2563EB] text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition-colors cursor-pointer"
          >
            Continue Interview
          </button>
          <button
            type="button"
            onClick={handleEndInterview}
            className="w-full py-2.5 px-4 bg-rose-50 text-rose-700 border border-rose-200 text-sm font-semibold rounded-xl hover:bg-rose-100 transition-colors cursor-pointer"
          >
            End &amp; Generate Report
          </button>
        </div>
      </div>
    </div>
  );

  if (isSessionActive && !isSessionComplete) {
    return (
      <div
        data-testid="fullscreen-interview-studio"
        className="fixed inset-0 w-screen h-dvh overflow-hidden bg-[#F8FAFC] text-[#172033] flex flex-col z-40"
      >
        {exitConfirmModal}

        {/* Compact Top Bar + Subtle Horizontal Progress Indicator */}
        <InterviewStudioHeader
          interviewTitle={interviewTitle}
          role={interview.role}
          company={interview.company}
          durationMinutes={configuredDuration}
          stageLabel={stageLabel}
          connectionStatus={voice.connectionStatus}
          elapsedLabel={elapsedLabel}
          onExitClick={() => setShowExitConfirm(true)}
        />
        <div
          className="w-full h-1 bg-[#E2E8F0] shrink-0"
          role="progressbar"
          aria-valuenow={questionsAsked}
          aria-valuemin={0}
          aria-valuemax={totalQuestions}
          aria-label="Interview Progress"
        >
          <div
            className="h-full bg-[#2563EB] transition-all duration-500"
            style={{ width: `${progressPercent}%` }}
          />
        </div>

        {/* Main Full-Screen Interview Stage (~80% visual area) */}
        <main className="flex-1 relative min-h-0 overflow-hidden bg-[#F8FAFC]">
          {voice.timeWarning && (
            <div
              role="status"
              className="absolute top-3 left-1/2 -translate-x-1/2 z-20 bg-amber-50 border border-amber-200 text-amber-800 rounded-full px-4 py-1.5 text-xs font-medium shadow-xs max-w-[90%]"
            >
              {voice.timeWarning.message}
            </div>
          )}

          {/* Voice Error Floating Overlay */}
          {voice.errorDetails && (
            <div className="absolute top-3 left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:w-full sm:max-w-xl z-30 space-y-2">
              <VoiceErrorPanel
                errorDetails={voice.errorDetails}
                isRequesting={voice.permissionState === 'REQUESTING_PERMISSION'}
                connectionStatus={voice.connectionStatus}
                onRetry={() => void voice.startVoice()}
                onContinueWithText={() => {
                  voice.stopVoice();
                  setShowTextFallback(true);
                }}
              />
            </div>
          )}

          {/* Full-Bleed Human Interviewer Stage + Bottom-Left Subtitle & Live Captions Stack */}
          <InterviewerVideoPanel
            audioState={voice.audioState}
            conversationalPhase={voice.conversationalPhase}
            isSpeaking={voice.isSpeaking}
            isListening={voice.isListening}
            isMuted={voice.isMuted}
            aiText={voice.currentAiText}
            currentQuestion={voice.currentQuestion}
            ttsAvailable={true}
            audioLevel={voice.audioLevel}
            bottomOverlay={
              <LiveCaptionsPanel
                liveTranscript={voice.transcript}
                isListening={voice.isListening}
                statusText={
                  voice.audioState === 'PROCESSING'
                    ? 'Processing your response...'
                    : voice.isListening
                    ? 'Speak naturally — auto-submits on pause.'
                    : undefined
                }
                history={effectiveHistory}
                isHistoryOpen={showTranscript}
                onToggleHistory={() => setShowTranscript((prev) => !prev)}
              />
            }
          />

          {/* Independent Floating Candidate Picture-in-Picture (top-right on mobile, bottom-right on sm+) */}
          <div className="absolute top-3 right-3 sm:top-auto sm:bottom-5 sm:right-5 z-20">
            <CandidateVideoPanel
              cameraState={webcam.cameraStatus}
              candidateName={user?.firstName || 'You'}
              isMicMuted={voice.isMuted}
              videoRef={webcam.videoRef}
            />
          </div>
        </main>

        {/* Dedicated Bottom Interaction Area: Text Fallback (when open) + Floating Video-Call Control Bar */}
        <footer className="shrink-0 py-2.5 px-3 flex flex-col items-center gap-2 bg-[#F8FAFC] border-t border-[#E2E8F0] z-20">
          {showTextFallback && (
            <form
              onSubmit={handleFallbackSubmit}
              data-testid="text-fallback-panel"
              className="w-full max-w-2xl bg-white border border-[#E2E8F0] rounded-xl px-3 py-2.5 shadow-sm space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="text-fallback-input" className="text-xs font-semibold text-[#172033]">
                  Text Fallback Response
                </label>
                <span className="text-[11px] text-[#64748B] hidden sm:inline">
                  Uses the same interviewer state
                </span>
              </div>
              <div className="flex gap-2">
                <input
                  id="text-fallback-input"
                  type="text"
                  value={fallbackInput}
                  onChange={(e) => setFallbackInput(e.target.value)}
                  placeholder="Type your response if you cannot use voice..."
                  className="min-w-0 flex-1 px-3 py-1.5 text-sm bg-[#F8FAFC] text-[#172033] placeholder:text-[#64748B] border border-[#E2E8F0] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
                <button
                  type="submit"
                  disabled={!fallbackInput.trim() || voice.audioState === 'PROCESSING'}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-[#2563EB] text-white text-xs sm:text-sm font-semibold rounded-lg hover:bg-blue-700 disabled:opacity-50 cursor-pointer shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
                >
                  <Send size={14} />
                  <span>Send</span>
                </button>
              </div>
            </form>
          )}
          <VoiceInterviewControls
            audioState={voice.audioState}
            connectionStatus={voice.connectionStatus}
            isSpeaking={voice.isSpeaking}
            isMuted={voice.isMuted}
            isPaused={isPaused}
            isCameraOn={webcam.isCameraEnabled}
            cameraAvailable={true}
            showTranscript={showTranscript}
            showTextFallback={showTextFallback}
            onToggleMute={voice.toggleMute}
            onToggleCamera={() => void webcam.toggleCamera()}
            onRepeatQuestion={() => void voice.repeatCurrentPrompt()}
            onInterruptAi={voice.interruptAiSpeech}
            onTogglePause={() => void handleTogglePause()}
            onEndInterview={() => setShowExitConfirm(true)}
            onToggleTranscript={() => setShowTranscript((prev) => !prev)}
            onToggleTextFallback={() => setShowTextFallback((prev) => !prev)}
            onRetryConnection={() => void voice.startVoice()}
          />
        </footer>
      </div>
    );
  }

  return (
    <div className="flex flex-col lg:flex-row min-h-full">
      {exitConfirmModal}

      {/* Main Column (CREATED & COMPLETED states) */}
      <div
        className={`flex-1 ${
          liveEvaluation ? 'lg:w-2/3' : 'w-full'
        } overflow-y-auto pb-10 px-4 sm:px-6 lg:px-8 py-4 sm:py-5`}
      >
        <div className="max-w-3xl mx-auto flex flex-col space-y-4 sm:space-y-5">
          <header className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200/90 rounded-2xl px-4 sm:px-5 py-3.5 shadow-2xs">
            <div className="min-w-0">
              <div className="flex items-center gap-2 mb-0.5">
                <span className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider text-blue-600">
                  <Sparkles size={12} />
                  PrepPilot AI
                </span>
              </div>
              <h1 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight truncate">
                {interviewTitle}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 truncate">{interviewSubtitle}</p>
            </div>
          </header>

          {/* CREATED State: Pre-Interview Start Card */}
          {session.state === 'CREATED' && !isSessionComplete && (
            <div className="bg-white rounded-2xl p-6 sm:p-8 shadow-xs border border-slate-200">
              <div className="max-w-lg mx-auto space-y-6">
                <div className="text-center space-y-2.5">
                  <div className="w-12 h-12 bg-blue-50 rounded-xl flex items-center justify-center mx-auto border border-blue-100 text-blue-600 shadow-2xs">
                    <Play size={20} className="ml-0.5" />
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
                    Your next opportunity starts here.
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-md mx-auto">
                    Every great interview begins with preparation. Take a deep breath, trust what you know, and give it your best.
                  </p>
                </div>

                <div className="bg-slate-50/80 border border-slate-200/80 rounded-xl p-3.5 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-left">
                  {interview.role && (
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Briefcase size={15} className="text-blue-600 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-slate-500">Role</p>
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate" title={interview.role}>
                          {interview.role}
                        </p>
                      </div>
                    </div>
                  )}

                  {interview.company && (
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Building size={15} className="text-indigo-600 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-slate-500">Company</p>
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate" title={interview.company}>
                          {interview.company}
                        </p>
                      </div>
                    </div>
                  )}

                  {typeof interview.interviewType === 'string' && interview.interviewType.trim().length > 0 && (
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Layers size={15} className="text-blue-600 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-slate-500">Interview Type</p>
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                          {interview.interviewType.trim()}
                        </p>
                      </div>
                    </div>
                  )}

                  {typeof interview.duration === 'number' && Number.isFinite(interview.duration) && interview.duration > 0 && (
                    <div className="flex items-start gap-2.5 min-w-0">
                      <Clock size={15} className="text-indigo-600 mt-0.5 shrink-0" />
                      <div className="min-w-0">
                        <p className="text-[11px] font-medium text-slate-500">Estimated Duration</p>
                        <p className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                          {interview.duration} minutes
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                <div className="space-y-2.5 px-1 text-left">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Quick Preparation Checklist
                  </p>
                  <ul className="space-y-2.5">
                    <li className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600">
                      <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <Volume2 size={14} />
                      </span>
                      <span>Find a quiet and comfortable place.</span>
                    </li>
                    <li className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600">
                      <span className="w-6 h-6 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                        <Mic size={14} />
                      </span>
                      <span>Make sure your microphone and internet connection are ready.</span>
                    </li>
                    <li className="flex items-center gap-2.5 text-xs sm:text-sm text-slate-600">
                      <span className="w-6 h-6 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
                        <CheckCircle2 size={14} />
                      </span>
                      <span>Speak naturally—your AI interviewer listens and responds in real time.</span>
                    </li>
                  </ul>
                </div>

                <div className="pt-1 text-center">
                  <button
                    type="button"
                    onClick={handleStart}
                    disabled={loading || isStarting}
                    aria-busy={loading || isStarting}
                    className="inline-flex items-center justify-center px-7 py-2.5 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 text-sm shadow-xs w-full sm:w-auto transition-all disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                  >
                    {loading || isStarting ? (
                      <>
                        <Loader2 className="animate-spin inline mr-1.5" size={16} />
                        Starting...
                      </>
                    ) : (
                      <>
                        <Play size={15} className="mr-1.5" />
                        Start My Interview
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* COMPLETED State */}
          {isSessionComplete && effectiveReportPending && (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 shadow-xs">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-2">
                Interview Completed Successfully!
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mb-5 max-w-md mx-auto">
                Your answers have been safely saved. However, AI report generation encountered an issue.
              </p>
              <button
                type="button"
                onClick={() => navigate(`/report/${session.id}`)}
                className="px-5 py-2.5 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 text-xs sm:text-sm shadow-xs transition-colors cursor-pointer"
              >
                Retry Generate Report
              </button>
            </div>
          )}

          {isSessionComplete && !effectiveReportPending && (
            <div className="bg-white rounded-2xl p-8 text-center border border-slate-200 shadow-xs">
              <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto mb-3" />
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 mb-2">
                Interview Completed!
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mb-4">
                Generating your detailed report...
              </p>
              <div className="flex justify-center items-center gap-2 mb-6">
                <Loader2 className="animate-spin text-blue-600" size={18} />
                <span className="text-xs sm:text-sm font-medium text-slate-500">
                  Redirecting to results...
                </span>
              </div>
              <button
                type="button"
                onClick={() => navigate(`/report/${session.id}`)}
                className="px-5 py-2.5 bg-blue-600 text-white font-semibold rounded-xl hover:bg-blue-700 text-xs sm:text-sm shadow-xs transition-colors cursor-pointer"
              >
                View Report Now
              </button>
            </div>
          )}

        </div>
      </div>

      {/* Right side: Analytics Panel */}
      {liveEvaluation && (
        <div className="w-full lg:w-1/3 h-full border-t lg:border-t-0 border-slate-200 bg-slate-50">
          <InterviewAnalyticsPanel
            evaluation={liveEvaluation}
            decision={decision}
            difficulty={difficulty}
            remainingQuestions={remainingQuestions}
            remainingTime={remainingTime}
            confidence={confidence}
            adaptiveResult={adaptiveResult}
            communicationAnalytics={communicationAnalytics}
            speechTimeline={speechTimeline}
            isLoading={loadingAnalytics || (loading && !liveEvaluation)}
            error={analyticsError}
            hasStarted={isSessionActive}
          />
        </div>
      )}
    </div>
  );
};

export default InterviewRuntime;
