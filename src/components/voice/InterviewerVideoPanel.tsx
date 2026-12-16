import React from 'react';
import type { AudioState, ConversationalQuestionInfo } from '../../hooks/useVoiceInterview';

export type OrbVisualState = 'idle' | 'listening' | 'processing' | 'speaking' | 'paused' | 'error';

export interface InterviewerVideoPanelProps {
  audioState: AudioState;
  conversationalPhase: string | null;
  isSpeaking: boolean;
  isListening: boolean;
  isMuted: boolean;
  aiText: string;
  currentQuestion: ConversationalQuestionInfo | null;
  ttsAvailable?: boolean;
  audioLevel?: number;
  bottomOverlay?: React.ReactNode;
}

export function resolveOrbVisualState({
  audioState,
  conversationalPhase,
  isSpeaking,
  isListening,
}: {
  audioState: AudioState;
  conversationalPhase: string | null;
  isSpeaking: boolean;
  isListening: boolean;
}): OrbVisualState {
  if (audioState === 'ERROR' || conversationalPhase === 'ERROR') {
    return 'error';
  }
  if (audioState === 'PAUSED' || conversationalPhase === 'PAUSED') {
    return 'paused';
  }
  if (audioState === 'PROCESSING' || conversationalPhase === 'PROCESSING') {
    return 'processing';
  }
  if (isSpeaking || audioState === 'AI_SPEAKING' || conversationalPhase === 'AI_SPEAKING') {
    return 'speaking';
  }
  if (isListening || audioState === 'LISTENING' || conversationalPhase === 'LISTENING') {
    return 'listening';
  }
  return 'idle';
}

const STATE_METADATA: Record<
  OrbVisualState,
  {
    label: string;
    badgeClass: string;
    dotClass: string;
  }
> = {
  idle: {
    label: 'Ready',
    badgeClass: 'bg-white/90 text-[#64748B] border-[#E2E8F0]',
    dotClass: 'bg-[#64748B]',
  },
  listening: {
    label: 'Listening to you...',
    badgeClass: 'bg-white/95 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500 animate-pulse motion-reduce:animate-none',
  },
  processing: {
    label: 'Thinking...',
    badgeClass: 'bg-white/90 text-[#172033] border-[#E2E8F0]',
    dotClass: 'bg-[#64748B] animate-pulse motion-reduce:animate-none',
  },
  speaking: {
    label: 'AI Interviewer Speaking',
    badgeClass: 'bg-white/95 text-[#2563EB] border-blue-200',
    dotClass: 'bg-[#2563EB] animate-pulse motion-reduce:animate-none',
  },
  paused: {
    label: 'Interview Paused',
    badgeClass: 'bg-white/95 text-amber-700 border-amber-200',
    dotClass: 'bg-amber-500',
  },
  error: {
    label: 'Connection Issue',
    badgeClass: 'bg-white/95 text-rose-700 border-rose-200',
    dotClass: 'bg-rose-500',
  },
};

export const InterviewerVideoPanel: React.FC<InterviewerVideoPanelProps> = ({
  audioState,
  conversationalPhase,
  isSpeaking,
  isListening,
  isMuted,
  aiText,
  currentQuestion,
  ttsAvailable = true,
  audioLevel = 0,
  bottomOverlay,
}) => {
  const orbState = resolveOrbVisualState({
    audioState,
    conversationalPhase,
    isSpeaking,
    isListening,
  });

  const meta = STATE_METADATA[orbState];
  const label = orbState === 'listening' && isMuted ? 'Microphone Muted' : meta.label;
  const clampedLevel = Math.min(1, Math.max(0, audioLevel));

  return (
    <section
      aria-label="AI Interviewer Stage"
      data-orb-state={orbState}
      className="relative w-full h-full overflow-hidden bg-[#F1F5F9] select-text"
    >
      {/* Realistic Human Interviewer in a Bright Modern Office */}
      <img
        src="/images/interviewer-portrait.jpg"
        alt="Professional interviewer seated in a bright modern office"
        className="w-full h-full object-cover object-[50%_20%]"
      />

      {/* Subtle bottom scrim so translucent white subtitles remain crisp */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-slate-900/20 via-slate-900/5 to-transparent"
      />

      {/* Honest Interviewer Presence & Voice State Pill (top-left) */}
      <div className="absolute top-3 left-3 right-36 sm:right-auto sm:top-4 sm:left-5 z-10 flex items-center gap-2">
        <div
          className={`inline-flex items-center gap-2 px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-full text-[11px] sm:text-xs font-medium border backdrop-blur-md shadow-xs transition-colors duration-200 motion-reduce:transition-none max-w-full ${meta.badgeClass}`}
        >
          <span className={`w-2 h-2 rounded-full shrink-0 ${meta.dotClass}`} />
          <span className="font-semibold text-[#172033] shrink-0">Interviewer</span>
          <span className="text-[#CBD5E1] shrink-0" aria-hidden="true">·</span>
          <span className="truncate">{label}</span>

          {orbState === 'speaking' && (
            <span className="inline-flex items-end gap-0.5 h-3 ml-0.5 shrink-0" aria-hidden="true">
              <span
                className="w-0.5 rounded-full bg-[#2563EB] transition-all duration-100 motion-reduce:transition-none"
                style={{ height: `${Math.max(25, Math.round(clampedLevel * 100))}%` }}
              />
              <span
                className="w-0.5 rounded-full bg-[#2563EB] transition-all duration-100 motion-reduce:transition-none"
                style={{ height: `${Math.max(45, Math.round(Math.min(1, clampedLevel * 1.25) * 100))}%` }}
              />
              <span
                className="w-0.5 rounded-full bg-[#2563EB] transition-all duration-100 motion-reduce:transition-none"
                style={{ height: `${Math.max(30, Math.round(clampedLevel * 90))}%` }}
              />
            </span>
          )}
        </div>
      </div>

      {/* Bottom-Left Subtitle & Live Captions Stack (full-width on mobile, clear of PiP on sm+) */}
      <div className="absolute bottom-3 left-3 right-3 sm:bottom-5 sm:left-5 sm:right-64 md:right-72 lg:right-80 z-10 max-w-2xl flex flex-col gap-2">
        <div
          data-testid="interviewer-subtitle"
          className="bg-white/92 backdrop-blur-md border border-[#E2E8F0] rounded-xl px-3 py-2 sm:px-4 sm:py-3 shadow-sm text-left"
        >
          <div className="flex items-center gap-2 mb-0.5 sm:mb-1">
            <span className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-[#2563EB]">
              Interviewer
            </span>
            {currentQuestion?.isFollowUp && (
              <span className="inline-block px-2 py-0.5 text-[10px] font-medium rounded-full bg-blue-50 text-[#2563EB] border border-blue-200">
                Follow-up Question
              </span>
            )}
          </div>
          <p className="text-[13px] sm:text-[15px] font-medium text-[#172033] leading-relaxed">
            {aiText || 'Connecting to your interviewer...'}
          </p>
          {!ttsAvailable && (
            <p className="mt-1 text-[11px] text-[#64748B]">
              Voice playback unavailable — reading question text.
            </p>
          )}
        </div>

        {bottomOverlay}
      </div>
    </section>
  );
};
