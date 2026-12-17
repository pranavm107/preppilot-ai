import React, { useEffect, useState } from 'react';
import { Clock, LogOut, Maximize, Minimize } from 'lucide-react';

export interface InterviewStudioHeaderProps {
  interviewTitle: string;
  role: string;
  company?: string;
  durationMinutes?: number;
  stageLabel: string;
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  elapsedLabel: string;
  onExitClick: () => void;
}

export const InterviewStudioHeader: React.FC<InterviewStudioHeaderProps> = ({
  interviewTitle,
  role,
  company,
  durationMinutes,
  stageLabel,
  connectionStatus,
  elapsedLabel,
  onExitClick,
}) => {
  const [isFullscreen, setIsFullscreen] = useState<boolean>(
    () => typeof document !== 'undefined' && Boolean(document.fullscreenElement)
  );
  const [fullscreenError, setFullscreenError] = useState<string | null>(null);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  const handleToggleFullscreen = async () => {
    setFullscreenError(null);
    if (typeof document === 'undefined') return;
    try {
      if (!document.fullscreenElement) {
        if (typeof document.documentElement?.requestFullscreen === 'function') {
          await document.documentElement.requestFullscreen();
        } else {
          setFullscreenError('Fullscreen not supported');
        }
      } else if (typeof document.exitFullscreen === 'function') {
        await document.exitFullscreen();
      }
    } catch {
      setFullscreenError('Fullscreen blocked by browser');
    }
  };

  const subtitle = company ? `${role} · ${company}` : role;

  const statusConfig = {
    connected: {
      dot: 'bg-emerald-500',
      pill: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      label: 'Live',
    },
    connecting: {
      dot: 'bg-blue-500 animate-pulse',
      pill: 'bg-blue-50 text-blue-700 border-blue-200',
      label: 'Connecting',
    },
    error: {
      dot: 'bg-rose-500',
      pill: 'bg-rose-50 text-rose-700 border-rose-200',
      label: 'Connection Error',
    },
    disconnected: {
      dot: 'bg-slate-400',
      pill: 'bg-[#F1F5F9] text-[#64748B] border-[#E2E8F0]',
      label: 'Standby',
    },
  }[connectionStatus];

  return (
    <header className="w-full shrink-0 bg-white/95 backdrop-blur-sm border-b border-[#E2E8F0] px-3 sm:px-5 py-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 z-20">
      {/* Left: Branding, Role/Company, Stage */}
      <div className="min-w-0 flex items-center gap-2 sm:gap-3 flex-wrap">
        <span className="text-xs sm:text-sm font-bold tracking-tight text-[#2563EB] shrink-0">
          PrepPilot AI
        </span>

        <span className="hidden sm:inline text-[#E2E8F0]" aria-hidden="true">|</span>

        <div className="min-w-0 flex items-baseline gap-1.5">
          <h1 className="text-xs sm:text-sm font-semibold text-[#172033] truncate">
            {interviewTitle}
          </h1>
          <p className="hidden sm:inline text-xs text-[#64748B] truncate max-w-[160px] lg:max-w-none">
            {subtitle}
          </p>
        </div>

        {typeof durationMinutes === 'number' && durationMinutes > 0 && (
          <span className="hidden lg:inline-flex px-2 py-0.5 rounded text-[11px] font-medium bg-[#F1F5F9] text-[#64748B] border border-[#E2E8F0]">
            {durationMinutes} min
          </span>
        )}

        <span
          className="px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-[#2563EB] border border-blue-200/80 truncate max-w-[170px] sm:max-w-[240px] lg:max-w-none"
          data-testid="studio-stage-indicator"
        >
          {stageLabel}
        </span>
      </div>

      {/* Right: Live status, Timer, Fullscreen toggle, Exit */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        <span
          className={`inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-medium px-2 py-0.5 rounded-full border ${statusConfig.pill}`}
          aria-label={`Connection status: ${statusConfig.label}`}
        >
          <span className={`w-1.5 h-1.5 rounded-full ${statusConfig.dot}`} />
          <span>{statusConfig.label}</span>
        </span>

        <div
          className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#F1F5F9] border border-[#E2E8F0] text-[#172033] font-mono text-xs"
          aria-label="Interview Timer"
        >
          <Clock size={13} className="text-[#64748B]" aria-hidden="true" />
          <span>{elapsedLabel}</span>
        </div>

        <button
          type="button"
          onClick={() => void handleToggleFullscreen()}
          aria-label={isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen'}
          aria-pressed={isFullscreen}
          title={fullscreenError || (isFullscreen ? 'Exit Full Screen' : 'Enter Full Screen')}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-[#172033] bg-white hover:bg-[#F1F5F9] border border-[#E2E8F0] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          {isFullscreen ? <Minimize size={13} className="text-[#64748B]" /> : <Maximize size={13} className="text-[#64748B]" />}
          <span className="hidden sm:inline">{isFullscreen ? 'Exit Full Screen' : 'Full Screen'}</span>
        </button>

        <button
          type="button"
          onClick={onExitClick}
          aria-label="Exit Interview"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium text-[#172033] bg-white hover:bg-[#F1F5F9] border border-[#E2E8F0] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]"
        >
          <LogOut size={13} className="text-[#64748B]" aria-hidden="true" />
          <span>Exit</span>
        </button>
      </div>
    </header>
  );
};
