import React from 'react';
import { AlertCircle, Loader2, RefreshCw, MessageSquare } from 'lucide-react';
import { BROWSER_MIC_INSTRUCTIONS, type VoiceErrorDetails } from '../../utils/voicePermissions';

interface VoiceErrorPanelProps {
  errorDetails: VoiceErrorDetails;
  isRequesting: boolean;
  connectionStatus: 'disconnected' | 'connecting' | 'connected' | 'error';
  onRetry: () => void;
  onContinueWithText: () => void;
}

export const VoiceErrorPanel: React.FC<VoiceErrorPanelProps> = ({
  errorDetails,
  isRequesting,
  connectionStatus,
  onRetry,
  onContinueWithText,
}) => {
  return (
    <div
      role="alert"
      className="mt-4 bg-rose-50/90 border border-rose-200 rounded-xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-rose-900 font-semibold text-sm">
                {errorDetails.title}
              </h4>
              {connectionStatus === 'error' && (
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200">
                  Service Disconnected
                </span>
              )}
            </div>
            <p className="text-rose-700 text-xs sm:text-sm leading-relaxed">
              {errorDetails.message}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 shrink-0">
          <button
            type="button"
            onClick={onContinueWithText}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 text-white rounded-lg text-xs sm:text-sm font-medium hover:bg-blue-700 transition-colors shadow-xs cursor-pointer"
          >
            <MessageSquare size={14} />
            Continue with Text
          </button>
          <button
            type="button"
            onClick={onRetry}
            disabled={isRequesting}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-white text-slate-700 border border-slate-200 rounded-lg text-xs sm:text-sm font-medium hover:bg-slate-50 transition-colors disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {isRequesting ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                Requesting Permission...
              </>
            ) : (
              <>
                <RefreshCw size={14} />
                Try Again
              </>
            )}
          </button>
        </div>
      </div>

      {errorDetails.guidance.length > 0 && (
        <ul className="list-disc list-inside text-xs text-rose-800/90 space-y-1 pl-1">
          {errorDetails.guidance.map((step, i) => (
            <li key={i}>{step}</li>
          ))}
        </ul>
      )}

      {errorDetails.showBrowserInstructions && (
        <div className="bg-white/80 border border-rose-200/80 rounded-lg p-3 space-y-1.5">
          <p className="text-[11px] font-semibold text-slate-700 uppercase tracking-wider">
            How to allow microphone access
          </p>
          <ul className="space-y-1 text-xs text-slate-600">
            {BROWSER_MIC_INSTRUCTIONS.map(item => (
              <li key={item.browser}>
                <strong className="text-slate-800">{item.browser}:</strong> {item.steps}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default VoiceErrorPanel;

