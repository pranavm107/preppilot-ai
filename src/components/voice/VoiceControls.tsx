import React from 'react';
import { Mic, MicOff, PhoneOff, Loader2, RotateCcw, Check, SkipForward } from 'lucide-react';
import type { InterviewState, MicPermissionState } from '../../hooks/useVoiceInterview';

interface VoiceControlsProps {
  isVoiceMode: boolean;
  isSpeaking: boolean;
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  permissionState?: MicPermissionState;
  interviewState: InterviewState;
  isMuted: boolean;
  micPermissionDenied?: boolean;
  onStartVoice: () => void;
  onStopVoice: () => void;
  onStartAnswer: () => void;
  onFinishAnswer: () => void;
  onRestartAnswer: () => void;
  onNextQuestion: () => void;
  onToggleMute: () => void;
  onReplayQuestion: () => void;
  onInterruptAi?: () => void;
  onRetryConnection?: () => void;
  isLastQuestion: boolean;
}

export const VoiceControls: React.FC<VoiceControlsProps> = ({
  isVoiceMode,
  isSpeaking,
  connectionStatus,
  permissionState = 'IDLE',
  interviewState,
  isMuted,
  micPermissionDenied = false,
  onStartVoice,
  onStopVoice,
  onStartAnswer,
  onFinishAnswer,
  onRestartAnswer,
  onNextQuestion,
  onToggleMute,
  onReplayQuestion,
  onInterruptAi,
  onRetryConnection,
  isLastQuestion
}) => {
  const isRequesting = permissionState === 'REQUESTING_PERMISSION' || connectionStatus === 'connecting';

  if (!isVoiceMode) {
    return (
      <div className="flex justify-center mt-6">
        <button
          onClick={onStartVoice}
          disabled={isRequesting}
          className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-full font-medium hover:bg-blue-700 transition-colors shadow-lg disabled:opacity-60 disabled:cursor-not-allowed"
        >
          {isRequesting ? <Loader2 size={20} className="animate-spin" /> : <Mic size={20} />}
          {isRequesting ? 'Requesting Microphone...' : 'Start Voice Mode'}
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center gap-3 mt-6">
      <div className="flex items-center justify-center gap-4">
        <div className="relative group">
        <button
          onClick={onReplayQuestion}
          disabled={connectionStatus !== 'connected' || isSpeaking}
          className={`p-4 rounded-full transition-all duration-300 ${
            isSpeaking 
              ? 'bg-indigo-100 text-indigo-600 shadow-[0_0_15px_rgba(79,70,229,0.3)] scale-105' 
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200 disabled:opacity-50'
          }`}
          aria-label="Replay Question"
        >
          <div className={`transition-transform duration-700 ${isSpeaking ? '-rotate-180 opacity-80' : ''}`}>
            {isSpeaking ? <Loader2 size={24} className="animate-spin" /> : <RotateCcw size={24} />}
          </div>
        </button>
        <div className="absolute -top-10 left-1/2 transform -translate-x-1/2 bg-slate-800 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          Replay Question
        </div>
      </div>

      {isSpeaking && onInterruptAi && (
        <button
          onClick={onInterruptAi}
          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-full hover:bg-indigo-100 text-sm font-medium transition-colors"
          aria-label="Interrupt AI"
        >
          <Mic size={16} />
          Tap to Interrupt
        </button>
      )}

      {connectionStatus === 'error' && onRetryConnection && (
        <button
          onClick={onRetryConnection}
          className="flex items-center gap-2 px-5 py-2.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-full hover:bg-amber-100 text-sm font-medium transition-colors"
          aria-label="Retry Connection"
        >
          <RotateCcw size={16} />
          Retry Connection
        </button>
      )}

      {(interviewState === 'LISTENING' || interviewState === 'PAUSED') && (
        <div className="relative group">
          <button
            onClick={onRestartAnswer}
            className="p-4 rounded-full bg-amber-100 text-amber-700 hover:bg-amber-200 transition-colors"
            aria-label="Restart Answer"
          >
            <RotateCcw size={24} />
          </button>
          <div className="absolute -top-10 left-1/2 transform -translate-x-1/2 bg-slate-800 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
            Restart Answer
          </div>
        </div>
      )}

      {interviewState === 'READY' && (
        <button
          onClick={onStartAnswer}
          className="flex items-center gap-2 px-8 py-4 bg-emerald-500 text-white rounded-full hover:bg-emerald-600 font-medium transition-colors shadow-lg"
          aria-label="Start Answer"
        >
          <Mic size={24} />
          Start Answer
        </button>
      )}

      {isSpeaking && onInterruptAi && (
        <button
          onClick={onInterruptAi}
          className="flex items-center gap-2 px-5 py-2.5 bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-full hover:bg-indigo-100 text-sm font-medium transition-colors"
          aria-label="Interrupt AI"
        >
          <Mic size={16} />
          Tap to Interrupt
        </button>
      )}

      {connectionStatus === 'error' && onRetryConnection && (
        <button
          onClick={onRetryConnection}
          className="flex items-center gap-2 px-5 py-2.5 bg-amber-50 text-amber-700 border border-amber-200 rounded-full hover:bg-amber-100 text-sm font-medium transition-colors"
          aria-label="Retry Connection"
        >
          <RotateCcw size={16} />
          Retry Connection
        </button>
      )}

      {(interviewState === 'LISTENING' || interviewState === 'PAUSED') && (
        <button
          onClick={onFinishAnswer}
          className="flex items-center gap-2 px-8 py-4 bg-blue-600 text-white rounded-full hover:bg-blue-700 font-medium transition-colors shadow-lg"
          aria-label="Finish Answer"
        >
          <Check size={24} />
          Finish Answer
        </button>
      )}

      {(interviewState === 'SUBMITTING' || interviewState === 'SCORING' || interviewState === 'NEXT_QUESTION' || interviewState === 'GENERATING_REPORT') && (
        <button
          disabled
          className="flex items-center gap-2 px-8 py-4 bg-slate-200 text-slate-500 rounded-full font-medium transition-colors"
        >
          <Loader2 size={24} className="animate-spin" />
          {interviewState === 'GENERATING_REPORT' ? 'Generating Report...' : 'Processing...'}
        </button>
      )}

      {interviewState === 'SHOW_FEEDBACK' && (
        <button
          onClick={onNextQuestion}
          className="flex items-center gap-2 px-8 py-4 bg-indigo-600 text-white rounded-full hover:bg-indigo-700 font-medium transition-colors shadow-lg"
        >
          {isLastQuestion ? <Check size={24} /> : <SkipForward size={24} />}
          {isLastQuestion ? 'Finish Interview' : 'Next Question'}
        </button>
      )}

      <div className="relative group">
        <button
          onClick={onToggleMute}
          disabled={connectionStatus !== 'connected'}
          className={`p-4 rounded-full transition-colors shadow-sm ${
            isMuted ? 'bg-amber-100 text-amber-600 hover:bg-amber-200' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          } disabled:opacity-50`}
          aria-label={isMuted ? "Unmute Microphone" : "Mute Microphone"}
        >
          {isMuted ? <MicOff size={24} /> : <Mic size={24} />}
        </button>
        <div className="absolute -top-10 left-1/2 transform -translate-x-1/2 bg-slate-800 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          {isMuted ? "Unmute Microphone" : "Mute Microphone"}
        </div>
      </div>

      <div className="relative group">
        <button
          onClick={onStopVoice}
          className="p-4 rounded-full bg-rose-100 text-rose-600 hover:bg-rose-200 transition-colors shadow-sm"
          aria-label="Stop Voice Mode"
        >
          <PhoneOff size={24} />
        </button>
        <div className="absolute -top-10 left-1/2 transform -translate-x-1/2 bg-slate-800 text-white text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          Stop Voice Mode
        </div>
      </div>
      </div>

      {/* Connection & Permission Status Indicator (non-overlapping inline row) */}
      <div className="flex items-center justify-center gap-2 text-xs font-medium pt-1">
        {connectionStatus === 'connected' && (
          <><div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" /><span className="text-emerald-600">Voice Connected</span></>
        )}
        {permissionState === 'REQUESTING_PERMISSION' && (
          <><Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /><span className="text-blue-600">Requesting Microphone Permission...</span></>
        )}
        {permissionState !== 'REQUESTING_PERMISSION' && connectionStatus === 'connecting' && (
          <><Loader2 className="w-3.5 h-3.5 animate-spin text-blue-500" /><span className="text-blue-600">Connecting...</span></>
        )}
        {(permissionState === 'PERMISSION_DENIED' || permissionState === 'PERMISSION_BLOCKED' || micPermissionDenied) && (
          <><div className="w-2 h-2 rounded-full bg-rose-500" /><span className="text-rose-600">Microphone Permission Denied</span></>
        )}
        {permissionState === 'MICROPHONE_NOT_FOUND' && (
          <><div className="w-2 h-2 rounded-full bg-rose-500" /><span className="text-rose-600">No Microphone Found</span></>
        )}
        {permissionState === 'MICROPHONE_IN_USE' && (
          <><div className="w-2 h-2 rounded-full bg-rose-500" /><span className="text-rose-600">Microphone In Use</span></>
        )}
        {permissionState === 'SECURE_CONTEXT_REQUIRED' && (
          <><div className="w-2 h-2 rounded-full bg-rose-500" /><span className="text-rose-600">HTTPS Required</span></>
        )}
        {permissionState === 'AUDIO_INITIALIZATION_FAILED' && (
          <><div className="w-2 h-2 rounded-full bg-rose-500" /><span className="text-rose-600">Audio Setup Failed</span></>
        )}
        {permissionState === 'MICROPHONE_UNAVAILABLE' && (
          <><div className="w-2 h-2 rounded-full bg-rose-500" /><span className="text-rose-600">Microphone Unavailable</span></>
        )}
        {connectionStatus === 'error' && !micPermissionDenied && permissionState === 'CONNECTION_ERROR' && (
          <><div className="w-2 h-2 rounded-full bg-rose-500" /><span className="text-rose-600">Connection Error</span></>
        )}
        {connectionStatus === 'disconnected' &&
          permissionState !== 'REQUESTING_PERMISSION' &&
          !micPermissionDenied &&
          !['PERMISSION_DENIED', 'PERMISSION_BLOCKED', 'MICROPHONE_NOT_FOUND', 'MICROPHONE_IN_USE', 'SECURE_CONTEXT_REQUIRED', 'AUDIO_INITIALIZATION_FAILED', 'MICROPHONE_UNAVAILABLE', 'CONNECTION_ERROR'].includes(permissionState) && (
          <><div className="w-2 h-2 rounded-full bg-slate-400" /><span className="text-slate-600">Disconnected</span></>
        )}
      </div>
    </div>
  );
};
