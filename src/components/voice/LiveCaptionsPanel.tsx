import React, { useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, MessageSquare, X } from 'lucide-react';
import type { ConversationTurnEntry } from '../../../server/src/types/conversationalInterview';

export interface LiveCaptionsPanelProps {
  liveTranscript: string;
  isListening: boolean;
  statusText?: string;
  history: ConversationTurnEntry[];
  isHistoryOpen: boolean;
  onToggleHistory: () => void;
}

export const LiveCaptionsPanel: React.FC<LiveCaptionsPanelProps> = ({
  liveTranscript,
  isListening,
  statusText,
  history,
  isHistoryOpen,
  onToggleHistory,
}) => {
  const scrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isHistoryOpen && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [history.length, liveTranscript, isHistoryOpen]);

  return (
    <>
      {/* Compact Live Caption Overlay */}
      <section
        aria-label="Conversation Captions and Transcript"
        className="bg-white/95 backdrop-blur-sm border border-[#E2E8F0] rounded-xl shadow-xs px-3 sm:px-3.5 py-2 sm:py-2.5 flex items-center justify-between gap-2.5 sm:gap-3"
      >
        <div className="min-w-0 flex-1" aria-live="polite">
          <div className="flex items-center gap-2 mb-0.5">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#64748B] whitespace-nowrap shrink-0">
              {isListening ? 'You (Live)' : 'Live Captions'}
            </span>
            {statusText && (
              <span className="hidden sm:inline text-[10px] text-[#2563EB] truncate">{statusText}</span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-[#172033] leading-snug line-clamp-2 sm:truncate">
            {liveTranscript ? (
              liveTranscript
            ) : (
              <span className="text-[#64748B]">
                {isListening
                  ? 'Listening — speak naturally when ready...'
                  : 'Your spoken or typed response will appear here.'}
              </span>
            )}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleHistory}
          aria-expanded={isHistoryOpen}
          aria-label={isHistoryOpen ? 'Collapse transcript history' : 'Expand transcript history'}
          className="inline-flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium text-[#172033] bg-[#F1F5F9] hover:bg-slate-200/70 border border-[#E2E8F0] transition-colors shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <MessageSquare size={12} className="text-[#64748B]" aria-hidden="true" />
          <span>Transcript ({history.length})</span>
          {isHistoryOpen ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
        </button>
      </section>

      {/* Non-shrinking Slide-Over Transcript Drawer */}
      {isHistoryOpen && (
        <aside
          aria-label="Transcript History Drawer"
          className="fixed top-12 right-0 bottom-16 w-full sm:w-96 z-30 bg-white border-l border-[#E2E8F0] shadow-xl flex flex-col"
        >
          <div className="px-4 py-3 border-b border-[#E2E8F0] flex items-center justify-between">
            <span className="text-xs font-semibold text-[#172033]">
              Conversation Transcript ({history.length})
            </span>
            <button
              type="button"
              onClick={onToggleHistory}
              aria-label="Close transcript drawer"
              className="p-1 rounded-md text-[#64748B] hover:text-[#172033] hover:bg-[#F1F5F9] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
            >
              <X size={15} />
            </button>
          </div>
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 bg-[#F8FAFC]"
          >
            {history.length === 0 ? (
              <p className="text-xs text-[#64748B] text-center py-6">
                Conversation history will appear here as the interview progresses.
              </p>
            ) : (
              history.map((entry, idx) => {
                const isAi = entry.role === 'ai';
                return (
                  <div
                    key={`${entry.turnId}-${entry.role}-${idx}`}
                    className={`flex flex-col gap-0.5 rounded-xl px-3 py-2 text-xs sm:text-sm ${
                      isAi
                        ? 'bg-white border border-[#E2E8F0] text-[#172033]'
                        : 'bg-blue-50/70 border border-blue-200/80 text-[#172033] ml-4'
                    }`}
                  >
                    <span
                      className={`text-[10px] font-semibold uppercase tracking-wider ${
                        isAi ? 'text-[#2563EB]' : 'text-emerald-700'
                      }`}
                    >
                      {isAi ? 'PrepPilot AI' : 'You'}
                    </span>
                    <p className="leading-relaxed">{entry.text}</p>
                  </div>
                );
              })
            )}
          </div>
        </aside>
      )}
    </>
  );
};
