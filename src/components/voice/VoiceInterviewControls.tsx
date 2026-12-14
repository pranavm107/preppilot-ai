import React from 'react';
import {
  Mic,
  MicOff,
  RotateCcw,
  Hand,
  Pause,
  Play,
  PhoneOff,
  FileText,
  Keyboard,
  RefreshCw,
} from 'lucide-react';
import type { AudioState } from '../../hooks/useVoiceInterview';

interface VoiceInterviewControlsProps {
  audioState: AudioState;
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  isSpeaking: boolean;
  isMuted: boolean;
  isPaused: boolean;
  showTranscript: boolean;
  showTextFallback: boolean;
  onToggleMute: () => void;
  onRepeatQuestion: () => void;
  onInterruptAi: () => void;
  onTogglePause: () => void;
  onEndInterview: () => void;
  onToggleTranscript: () => void;
  onToggleTextFallback: () => void;
  onRetryConnection: () => void;
}

export const VoiceInterviewControls: React.FC<VoiceInterviewControlsProps> = ({
  audioState,
  connectionStatus,
  isSpeaking,
  isMuted,
  isPaused,
  showTranscript,
  showTextFallback,
  onToggleMute,
  onRepeatQuestion,
  onInterruptAi,
  onTogglePause,
  onEndInterview,
  onToggleTranscript,
  onToggleTextFallback,
  onRetryConnection,
}) => {
  const isProcessing = audioState === 'PROCESSING';

  return (
    <div className="bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-5 shadow-xs space-y-4">
      {/* Primary Voice Control Bar */}
      <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
        {/* Mute / Unmute */}
        <button
          type="button"
          onClick={onToggleMute}
          disabled={connectionStatus !== 'connected'}
          aria-label={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
            isMuted
              ? 'bg-amber-50 text-amber-700 border border-amber-200 hover:bg-amber-100'
              : 'bg-slate-100 text-slate-800 hover:bg-slate-200'
          }`}
        >
          {isMuted ? <MicOff size={16} /> : <Mic size={16} />}
          <span>{isMuted ? 'Unmute' : 'Mute'}</span>
        </button>

        {/* Repeat Question */}
        <button
          type="button"
          onClick={onRepeatQuestion}
          disabled={isProcessing || isSpeaking}
          aria-label="Repeat Question"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 text-slate-800 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <RotateCcw size={16} />
          <span>Repeat</span>
        </button>

        {/* Manual Interrupt (visible when AI is speaking) */}
        {isSpeaking && (
          <button
            type="button"
            onClick={onInterruptAi}
            aria-label="Interrupt AI"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-indigo-600 text-white hover:bg-indigo-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <Hand size={16} />
            <span>Interrupt</span>
          </button>
        )}

        {/* Pause / Resume */}
        <button
          type="button"
          onClick={onTogglePause}
          disabled={isProcessing}
          aria-label={isPaused ? 'Resume Interview' : 'Pause Interview'}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-slate-100 text-slate-800 hover:bg-slate-200 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          {isPaused ? <Play size={16} /> : <Pause size={16} />}
          <span>{isPaused ? 'Resume' : 'Pause'}</span>
        </button>

        {/* Retry Connection (when errored or disconnected) */}
        {(connectionStatus === 'error' || audioState === 'ERROR') && (
          <button
            type="button"
            onClick={onRetryConnection}
            aria-label="Retry Connection"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-blue-600 text-white hover:bg-blue-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <RefreshCw size={16} />
            <span>Retry Connection</span>
          </button>
        )}

        {/* End Interview */}
        <button
          type="button"
          onClick={onEndInterview}
          aria-label="End Interview"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
        >
          <PhoneOff size={16} />
          <span>End Interview</span>
        </button>
      </div>

      {/* Secondary Row: Mic Status + Transcript Toggle + Text Fallback Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              connectionStatus === 'connected' && !isMuted
                ? 'bg-emerald-500'
                : isMuted
                ? 'bg-amber-500'
                : connectionStatus === 'error'
                ? 'bg-rose-500'
                : 'bg-slate-400'
            }`}
          />
          <span>
            {connectionStatus === 'connected'
              ? isMuted
                ? 'Microphone muted'
                : 'Microphone active'
              : connectionStatus === 'connecting'
              ? 'Connecting voice...'
              : connectionStatus === 'error'
              ? 'Voice connection unavailable'
              : 'Voice disconnected'}
          </span>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleTranscript}
            aria-expanded={showTranscript}
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
          >
            <FileText size={14} />
            <span>{showTranscript ? 'Hide Transcript' : 'Show Transcript'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTextFallback}
            aria-expanded={showTextFallback}
            className="inline-flex items-center gap-1.5 text-slate-600 hover:text-slate-900 font-medium cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 rounded"
          >
            <Keyboard size={14} />
            <span>{showTextFallback ? 'Hide Text Input' : 'Type Fallback'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
