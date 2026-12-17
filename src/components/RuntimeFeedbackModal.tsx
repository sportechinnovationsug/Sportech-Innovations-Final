import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Info,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { RuntimeAlert } from '../utils/runtimeMonitor';

interface RuntimeFeedbackModalProps {
  alerts: RuntimeAlert[];
  onAction: (alertItem: RuntimeAlert) => Promise<void> | void;
  onDismiss: (id: string) => void;
  onDismissAll: () => void;
}

export const RuntimeFeedbackModal: React.FC<RuntimeFeedbackModalProps> = ({
  alerts,
  onAction,
  onDismiss,
  onDismissAll,
}) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [runningAction, setRunningAction] = useState(false);

  useEffect(() => {
    if (alerts.length === 0) {
      setActiveIndex(0);
      return;
    }
    if (activeIndex >= alerts.length) {
      setActiveIndex(0);
    }
  }, [alerts.length, activeIndex]);

  const currentAlert = alerts[activeIndex] || alerts[0];

  useEffect(() => {
    if (!currentAlert) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onDismiss(currentAlert.id);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [currentAlert, onDismiss]);

  if (!currentAlert) return null;

  const isError = currentAlert.severity === 'error';
  const isInfo = currentAlert.severity === 'info';

  const IconComp = isError ? AlertCircle : isInfo ? Info : AlertTriangle;

  const iconWellClasses = isError
    ? 'bg-red-50 text-[#D92D20] ring-1 ring-red-200/80'
    : isInfo
    ? 'bg-[#EEF2FF] text-[#245BFF] ring-1 ring-blue-200/80'
    : 'bg-amber-50 text-amber-600 ring-1 ring-amber-200/80';

  const severityTextClass = isError
    ? 'text-[#D92D20]'
    : isInfo
    ? 'text-[#245BFF]'
    : 'text-amber-700';

  const severityLabel = isError
    ? 'Error Notice'
    : isInfo
    ? 'Notice'
    : 'Action Required';

  const showUserActionButton =
    Boolean(currentAlert.actionType) && currentAlert.actionType !== 'external_link';

  const handleRunAction = async () => {
    setRunningAction(true);
    try {
      await onAction(currentAlert);
    } catch {
      // Action errors are cleanly contained and do not crash the modal
    } finally {
      setRunningAction(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm transition-opacity duration-150"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="runtime-feedback-modal-title"
      aria-describedby="runtime-feedback-modal-desc"
      onClick={() => onDismiss(currentAlert.id)}
    >
      <div
        className="relative w-full max-w-md max-h-[calc(100dvh-1.5rem)] overflow-y-auto bg-white rounded-2xl shadow-[0_24px_64px_-12px_rgba(15,23,42,0.28)] ring-1 ring-slate-900/10 text-slate-900 transition-transform duration-150"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Zone */}
        <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-slate-100 flex items-start justify-between gap-3 sm:gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${iconWellClasses}`}
            >
              <IconComp className="w-5 h-5" />
            </div>

            <div className="min-w-0 pt-0.5">
              <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-semibold text-slate-500 tabular-nums">
                <span>Sportech Education</span>
                <span aria-hidden="true">·</span>
                <span className={severityTextClass}>{severityLabel}</span>
                {alerts.length > 1 && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>
                      {activeIndex + 1} of {alerts.length}
                    </span>
                  </>
                )}
              </div>

              <h3
                id="runtime-feedback-modal-title"
                className="text-base font-bold text-slate-900 tracking-tight leading-snug mt-1"
              >
                {currentAlert.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onDismiss(currentAlert.id)}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
            aria-label={`Close ${currentAlert.title}`}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Zone: Concise Plain-Language User Feedback Only */}
        <div id="runtime-feedback-modal-desc" className="px-4 sm:px-6 py-5">
          <p className="text-sm text-slate-700 leading-relaxed wrap-break-word">
            {currentAlert.message}
          </p>
        </div>

        {/* Footer Zone */}
        <div className="px-4 sm:px-6 py-3.5 bg-slate-50/75 border-t border-slate-100 flex flex-col-reverse sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {alerts.length > 1 && (
              <>
                <div className="inline-flex items-center rounded-xl border border-slate-200 bg-white p-0.5">
                  <button
                    type="button"
                    onClick={() =>
                      setActiveIndex((prev) => (prev - 1 + alerts.length) % alerts.length)
                    }
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#245BFF]"
                    aria-label="Previous notice"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="px-2 text-xs font-semibold text-slate-700 tabular-nums">
                    {activeIndex + 1}/{alerts.length}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveIndex((prev) => (prev + 1) % alerts.length)}
                    className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-[#245BFF]"
                    aria-label="Next notice"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onDismissAll}
                  className="px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-200/60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  Clear all
                </button>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => onDismiss(currentAlert.id)}
              className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF] ${
                showUserActionButton
                  ? 'border border-slate-200 bg-white hover:bg-slate-100 text-slate-700'
                  : 'bg-[#245BFF] hover:bg-[#1A46D6] text-white shadow-xs'
              }`}
            >
              {showUserActionButton ? 'Dismiss' : 'OK, Got It'}
            </button>

            {showUserActionButton && (
              <button
                type="button"
                disabled={runningAction}
                onClick={handleRunAction}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
              >
                {currentAlert.actionType === 'clear_cache' ? (
                  <Trash2 className="w-3.5 h-3.5" />
                ) : (
                  <RefreshCw className={`w-3.5 h-3.5 ${runningAction ? 'animate-spin' : ''}`} />
                )}
                <span>{currentAlert.actionLabel || 'Try Again'}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
