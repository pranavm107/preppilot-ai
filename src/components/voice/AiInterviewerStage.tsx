import React from 'react';
import { Bot, Mic, Loader2, PauseCircle, AlertCircle, Sparkles } from 'lucide-react';
import type { AudioState, ConversationalQuestionInfo } from '../../hooks/useVoiceInterview';

interface AiInterviewerStageProps {
  audioState: AudioState;
  conversationalPhase: string | null;
  isSpeaking: boolean;
  isListening: boolean;
  isMuted: boolean;
  aiText: string;
  currentQuestion: ConversationalQuestionInfo | null;
  ttsAvailable?: boolean;
}

function getStageStatusMeta(
  audioState: AudioState,
  phase: string | null,
  isMuted: boolean
): { label: string; badgeClass: string; ringClass: string } {
  if (phase === 'COMPLETED' || phase === 'COMPLETING') {
    return {
      label: 'Completing Interview',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      ringClass: 'border-emerald-300 bg-emerald-50',
    };
  }
  if (audioState === 'PAUSED' || phase === 'PAUSED') {
    return {
      label: isMuted ? 'Microphone Muted' : 'Paused',
      badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
      ringClass: 'border-amber-200 bg-amber-50/60',
    };
  }
  if (audioState === 'ERROR') {
    return {
      label: 'Connection Issue',
      badgeClass: 'bg-rose-50 text-rose-700 border-rose-200',
      ringClass: 'border-rose-200 bg-rose-50/60',
    };
  }
  if (audioState === 'AI_SPEAKING') {
    return {
      label: phase === 'FOLLOW_UP' ? 'AI Speaking · Follow-Up' : 'AI Speaking',
      badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      ringClass: 'border-indigo-300 bg-indigo-50/70',
    };
  }
  if (audioState === 'LISTENING') {
    return {
      label: phase === 'WAITING_FOR_READY' ? 'Listening · Ready Check' : 'Listening',
      badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      ringClass: 'border-emerald-300 bg-emerald-50/60',
    };
  }
  if (audioState === 'PROCESSING') {
    return {
      label: 'Processing Response',
      badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
      ringClass: 'border-blue-200 bg-blue-50/60',
    };
  }
  return {
    label: 'Preparing Voice Session',
    badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
    ringClass: 'border-slate-200 bg-slate-50',
  };
}

export const AiInterviewerStage: React.FC<AiInterviewerStageProps> = ({
  audioState,
  conversationalPhase,
  isSpeaking,
  isListening,
  isMuted,
  aiText,
  currentQuestion,
  ttsAvailable = true,
}) => {
  const statusMeta = getStageStatusMeta(audioState, conversationalPhase, isMuted);
  const displayPrompt = aiText || currentQuestion?.question || 'Preparing your interview session...';

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-6 sm:p-8 shadow-xs space-y-6">
      {/* Avatar & Status Row */}
      <div className="flex flex-col items-center text-center space-y-4">
        <div className="relative flex items-center justify-center">
          {(isSpeaking || isListening) && (
            <span
              className={`absolute w-28 h-28 rounded-full animate-ping opacity-20 ${
                isSpeaking ? 'bg-indigo-500' : 'bg-emerald-500'
              }`}
            />
          )}
          <div
            className={`relative z-10 w-24 h-24 rounded-full border-2 flex items-center justify-center transition-colors duration-300 ${statusMeta.ringClass}`}
          >
            {audioState === 'PROCESSING' || audioState === 'PREPARING' ? (
              <Loader2 size={32} className="text-blue-600 animate-spin" />
            ) : audioState === 'PAUSED' ? (
              <PauseCircle size={32} className="text-amber-600" />
            ) : audioState === 'ERROR' ? (
              <AlertCircle size={32} className="text-rose-600" />
            ) : isListening && !isSpeaking ? (
              <Mic size={32} className="text-emerald-600" />
            ) : (
              <Bot size={34} className={isSpeaking ? 'text-indigo-600' : 'text-blue-600'} />
            )}
          </div>
        </div>

        {/* Status Indicator Pill */}
        <div
          className={`inline-flex items-center gap-2 px-3.5 py-1 rounded-full border text-xs font-semibold ${statusMeta.badgeClass}`}
          role="status"
          aria-live="polite"
        >
          {isSpeaking && (
            <span className="flex items-end gap-0.5 h-3" aria-hidden="true">
              <span className="w-0.5 h-2 bg-indigo-600 rounded-full animate-pulse" />
              <span className="w-0.5 h-3 bg-indigo-600 rounded-full animate-pulse" />
              <span className="w-0.5 h-1.5 bg-indigo-600 rounded-full animate-pulse" />
            </span>
          )}
          {isListening && !isSpeaking && (
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
          )}
          <span>{statusMeta.label}</span>
        </div>
      </div>

      {/* Current AI Prompt / Question */}
      <div className="bg-slate-50/90 border border-slate-200/80 rounded-xl p-5 sm:p-6 space-y-2.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            AI Interviewer
          </span>
          {currentQuestion?.isFollowUp && (
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
              <Sparkles size={11} />
              Follow-Up
            </span>
          )}
        </div>
        <p className="text-base sm:text-lg font-medium text-slate-900 leading-relaxed">
          {displayPrompt}
        </p>
        {!ttsAvailable && aiText && (
          <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-1.5">
            Audio playback is temporarily unavailable. You can read the prompt above and continue speaking or use text fallback.
          </p>
        )}
      </div>
    </div>
  );
};

