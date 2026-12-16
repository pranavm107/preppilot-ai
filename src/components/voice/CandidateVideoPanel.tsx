import React, { useState } from 'react';
import { Maximize2, Minimize2, User, VideoOff, ShieldAlert } from 'lucide-react';

export type CandidateCameraState = 'off' | 'permission_denied' | 'unavailable' | 'preview';

export interface CandidateVideoPanelProps {
  cameraState?: CandidateCameraState;
  candidateName?: string;
  isMicMuted?: boolean;
  videoRef?: React.RefObject<HTMLVideoElement | null>;
}

export const CandidateVideoPanel: React.FC<CandidateVideoPanelProps> = ({
  cameraState = 'off',
  candidateName = 'You',
  isMicMuted = false,
  videoRef,
}) => {
  const [expanded, setExpanded] = useState(false);

  return (
    <aside
      aria-label="Candidate Video Preview"
      data-camera-state={cameraState}
      className={`relative overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-md transition-all duration-200 ${
        expanded
          ? 'w-36 sm:w-64 lg:w-72 aspect-video'
          : 'w-28 sm:w-48 lg:w-56 aspect-video'
      }`}
    >
      {cameraState === 'preview' && videoRef ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="w-full h-full object-cover scale-x-[-1]"
        />
      ) : (
        <div className="w-full h-full flex flex-col items-center justify-center px-2 pt-1.5 pb-6 text-center bg-[#F1F5F9]">
          {cameraState === 'permission_denied' ? (
            <>
              <ShieldAlert size={16} className="text-amber-600 mb-1" aria-hidden="true" />
              <p className="text-[10px] sm:text-[11px] font-medium text-[#172033] leading-tight">
                Camera access denied
              </p>
              <p className="hidden sm:block text-[10px] text-[#64748B] mt-0.5">
                Audio-only mode active
              </p>
            </>
          ) : cameraState === 'unavailable' ? (
            <>
              <VideoOff size={16} className="text-[#64748B] mb-1" aria-hidden="true" />
              <p className="text-[10px] sm:text-[11px] font-medium text-[#172033] leading-tight">
                Camera unavailable
              </p>
            </>
          ) : (
            <>
              <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full bg-white border border-[#E2E8F0] flex items-center justify-center text-[#64748B] mb-1">
                <User size={15} aria-hidden="true" />
              </div>
              <p className="text-[10px] sm:text-[11px] font-medium text-[#64748B] leading-tight">
                Camera Off
              </p>
            </>
          )}
        </div>
      )}

      {/* Bottom bar: candidate name & resize control */}
      <div
        className={`absolute inset-x-0 bottom-0 px-2 py-1 flex items-center justify-between gap-1.5 ${
          cameraState === 'preview'
            ? 'bg-gradient-to-t from-slate-900/75 to-transparent text-white'
            : 'bg-white/95 border-t border-[#E2E8F0] text-[#172033]'
        }`}
      >
        <span className="text-[10px] sm:text-[11px] font-medium truncate">
          {candidateName}
          {isMicMuted ? ' · Muted' : ''}
        </span>
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-label={expanded ? 'Shrink candidate video' : 'Expand candidate video'}
          className={`p-0.5 rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB] ${
            cameraState === 'preview'
              ? 'text-white/90 hover:text-white hover:bg-white/20'
              : 'text-[#64748B] hover:text-[#172033] hover:bg-[#F1F5F9]'
          }`}
        >
          {expanded ? <Minimize2 size={11} /> : <Maximize2 size={11} />}
        </button>
      </div>
    </aside>
  );
};
