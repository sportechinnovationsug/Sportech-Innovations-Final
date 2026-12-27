import React, { useEffect, useRef } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { AlertCircle, AlertTriangle, HelpCircle, X } from 'lucide-react';

interface ConfirmDialogModalProps {
  isOpen: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'warning' | 'primary';
  isProcessing?: boolean;
  /** Small line above the title: which service is asking, and about what. */
  serviceName?: string;
  topic?: string;
  onConfirm: () => void;
  onClose: () => void;
}

export const ConfirmDialogModal: React.FC<ConfirmDialogModalProps> = ({
  isOpen,
  title,
  message,
  confirmLabel = 'Confirm Delete',
  cancelLabel = 'Cancel',
  variant = 'danger',
  isProcessing = false,
  serviceName = 'Sportech Education',
  topic,
  onConfirm,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isProcessing) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isProcessing, onClose]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen });
  if (!isOpen) return null;

  const isDanger = variant === 'danger';
  const isWarning = variant === 'warning';

  const IconComp = isDanger ? AlertCircle : isWarning ? AlertTriangle : HelpCircle;

  const iconWellClasses = isDanger
    ? 'bg-red-50 text-[#D92D20] ring-1 ring-red-200/80'
    : isWarning
    ? 'bg-amber-50 text-amber-600 ring-1 ring-amber-200/80'
    : 'bg-[#EEF2FF] text-[#245BFF] ring-1 ring-blue-200/80';

  const subtitleClass = isDanger
    ? 'text-[#D92D20]'
    : isWarning
    ? 'text-amber-700'
    : 'text-[#245BFF]';

  const subtitleLabel = isDanger
    ? 'Confirm Removal'
    : isWarning
    ? 'Action Confirmation'
    : 'Confirm Action';

  const confirmBtnClasses = isDanger
    ? 'bg-[#D92D20] hover:bg-red-700 text-white'
    : isWarning
    ? 'bg-amber-600 hover:bg-amber-700 text-white'
    : 'bg-[#245BFF] hover:bg-[#1A46D6] text-white';

  return (
    <div
      className="fixed inset-0 z-[108] flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm transition-opacity duration-150"
      onClick={() => {
        if (!isProcessing) onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-white rounded-2xl shadow-[0_24px_64px_-12px_rgba(15,23,42,0.28)] ring-1 ring-slate-900/10 overflow-hidden text-slate-900"
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-dialog-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-start justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div
              className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${iconWellClasses}`}
            >
              <IconComp className="w-5 h-5" />
            </div>

            <div className="min-w-0 pt-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                <span>{serviceName}</span>
                <span aria-hidden="true">·</span>
                <span className={subtitleClass}>{topic || subtitleLabel}</span>
              </div>
              <h3
                id="confirm-dialog-title"
                className="text-base sm:text-lg font-bold text-slate-900 tracking-tight leading-snug mt-1"
              >
                {title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
            aria-label="Close dialog"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-4 sm:px-6 py-4 sm:py-5">
          <p className="text-sm text-slate-600 leading-relaxed wrap-break-word">
            {message}
          </p>
        </div>

        <div className="px-4 sm:px-6 py-3.5 sm:py-4 bg-slate-50/75 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isProcessing}
            className="min-h-[40px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isProcessing}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold transition-colors shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${confirmBtnClasses}`}
          >
            {isProcessing && (
              <span className="inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
            )}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
