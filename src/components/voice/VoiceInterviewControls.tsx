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
  VideoOff,
  Video,
} from 'lucide-react';
import type { AudioState } from '../../hooks/useVoiceInterview';

interface VoiceInterviewControlsProps {
  audioState: AudioState;
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  isSpeaking: boolean;
  isMuted: boolean;
  isPaused: boolean;
  isCameraOn?: boolean;
  cameraAvailable?: boolean;
  showTranscript: boolean;
  showTextFallback: boolean;
  onToggleMute: () => void;
  onToggleCamera?: () => void;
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
  isCameraOn = false,
  cameraAvailable = false,
  showTranscript,
  showTextFallback,
  onToggleMute,
  onToggleCamera,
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
    <div className="bg-white/95 backdrop-blur-sm border border-[#E2E8F0] rounded-2xl px-2.5 sm:px-4 py-1.5 sm:py-2 shadow-md inline-flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 max-w-full">
      {/* Mute / Unmute */}
      <button
        type="button"
        onClick={onToggleMute}
        disabled={connectionStatus !== 'connected'}
        aria-label={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
        title={isMuted ? 'Unmute Microphone' : 'Mute Microphone'}
        aria-pressed={isMuted}
        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
          isMuted
            ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
            : 'bg-[#F1F5F9] text-[#172033] border border-[#E2E8F0] hover:bg-slate-200/70'
        }`}
      >
        {isMuted ? <MicOff size={15} /> : <Mic size={15} />}
        <span className="hidden sm:inline">{isMuted ? 'Unmute' : 'Mute'}</span>
      </button>

      {/* Camera Toggle */}
      <button
        type="button"
        onClick={onToggleCamera}
        disabled={!cameraAvailable || !onToggleCamera}
        aria-label={isCameraOn ? 'Turn Camera Off' : 'Turn Camera On'}
        title={isCameraOn ? 'Turn Camera Off' : 'Turn Camera On'}
        aria-pressed={isCameraOn}
        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
          isCameraOn
            ? 'bg-blue-50 text-[#2563EB] border border-blue-200 hover:bg-blue-100/70'
            : 'bg-[#F1F5F9] text-[#172033] border border-[#E2E8F0] hover:bg-slate-200/70'
        }`}
      >
        {isCameraOn ? <Video size={15} /> : <VideoOff size={15} />}
        <span className="hidden sm:inline">{isCameraOn ? 'Camera On' : 'Camera Off'}</span>
      </button>

      {/* Repeat Question */}
      <button
        type="button"
        onClick={onRepeatQuestion}
        disabled={isProcessing || isSpeaking}
        aria-label="Repeat Question"
        title="Repeat Question"
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium bg-[#F1F5F9] text-[#172033] border border-[#E2E8F0] hover:bg-slate-200/70 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        <RotateCcw size={15} />
        <span className="hidden md:inline">Repeat</span>
      </button>

      {/* Manual Interrupt (visible when AI is speaking) */}
      {isSpeaking && (
        <button
          type="button"
          onClick={onInterruptAi}
          aria-label="Interrupt AI"
          title="Interrupt AI"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium bg-[#2563EB] text-white hover:bg-blue-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <Hand size={15} />
          <span>Interrupt</span>
        </button>
      )}

      {/* Pause / Resume */}
      <button
        type="button"
        onClick={onTogglePause}
        disabled={isProcessing}
        aria-label={isPaused ? 'Resume Interview' : 'Pause Interview'}
        title={isPaused ? 'Resume Interview' : 'Pause Interview'}
        aria-pressed={isPaused}
        className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium bg-[#F1F5F9] text-[#172033] border border-[#E2E8F0] hover:bg-slate-200/70 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
      >
        {isPaused ? <Play size={15} /> : <Pause size={15} />}
        <span className="hidden md:inline">{isPaused ? 'Resume' : 'Pause'}</span>
      </button>

      {/* Transcript Toggle */}
      <button
        type="button"
        onClick={onToggleTranscript}
        aria-expanded={showTranscript}
        aria-label={showTranscript ? 'Hide Transcript' : 'Show Transcript'}
        title={showTranscript ? 'Hide Transcript' : 'Show Transcript'}
        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
          showTranscript
            ? 'bg-blue-50 text-[#2563EB] border-blue-200'
            : 'bg-[#F1F5F9] text-[#172033] border-[#E2E8F0] hover:bg-slate-200/70'
        }`}
      >
        <FileText size={15} />
        <span className="hidden lg:inline">{showTranscript ? 'Hide Transcript' : 'Transcript'}</span>
      </button>

      {/* Text Fallback Toggle */}
      <button
        type="button"
        onClick={onToggleTextFallback}
        aria-expanded={showTextFallback}
        aria-label={showTextFallback ? 'Hide Text Input' : 'Type Fallback'}
        title={showTextFallback ? 'Hide Text Input' : 'Type Response'}
        className={`inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium border transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
          showTextFallback
            ? 'bg-blue-50 text-[#2563EB] border-blue-200'
            : 'bg-[#F1F5F9] text-[#172033] border-[#E2E8F0] hover:bg-slate-200/70'
        }`}
      >
        <Keyboard size={15} />
        <span className="hidden lg:inline">{showTextFallback ? 'Hide Text' : 'Type'}</span>
      </button>

      {/* Retry Connection (when errored or disconnected) */}
      {(connectionStatus === 'error' || audioState === 'ERROR') && (
        <button
          type="button"
          onClick={onRetryConnection}
          aria-label="Retry Connection"
          title="Retry Connection"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-xl text-xs font-medium bg-[#2563EB] text-white hover:bg-blue-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <RefreshCw size={15} />
          <span>Retry</span>
        </button>
      )}

      {/* End Interview (red styling reserved strictly for ending) */}
      <button
        type="button"
        onClick={onEndInterview}
        aria-label="End Interview"
        title="End Interview"
        className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500"
      >
        <PhoneOff size={15} />
        <span>End Interview</span>
      </button>
    </div>
  );
};
