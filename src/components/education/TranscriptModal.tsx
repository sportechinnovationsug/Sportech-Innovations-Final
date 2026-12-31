import React, { useEffect, useState, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Printer,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { IssuedTranscript } from '../../types';
import { buildTranscriptSharePayload } from '../../utils/shareHelpers';
import { ShareContentModal } from '../common/ShareContentModal';
import { TranscriptDocumentView } from './TranscriptDocumentView';

interface TranscriptModalProps {
  isOpen: boolean;
  transcript: IssuedTranscript | null;
  isRegistering?: boolean;
  registrationError?: string | null;
  onClose: () => void;
  onVerifyTranscript?: (verificationId: string) => void;
}

export const TranscriptModal: React.FC<TranscriptModalProps> = ({
  isOpen,
  transcript,
  isRegistering = false,
  registrationError = null,
  onClose,
  onVerifyTranscript,
}) => {
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [copiedId, setCopiedId] = useState(false);
  const [showShare, setShowShare] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showShare) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose, showShare]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen && Boolean(transcript) });
  if (!isOpen || !transcript) return null;

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      // The PDF tool is downloaded only when needed (task 9.6b).
      const { downloadAcademicTranscriptPdf } = await import('../../utils/transcriptPdf');
      await downloadAcademicTranscriptPdf(transcript);
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleCopyId = async () => {
    try {
      await navigator.clipboard.writeText(transcript.verificationId);
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    } catch {
      // Clipboard API unavailable
    }
  };

  const handlePrint = () => {
    document.body.classList.add('printing-transcript');
    window.print();
    setTimeout(() => {
      document.body.classList.remove('printing-transcript');
    }, 500);
  };

  const sharePayload = buildTranscriptSharePayload(transcript);

  const modalNode = (
    <div
      id="sportech-transcript-modal-root"
      className="fixed inset-0 z-[105] bg-slate-950/80 backdrop-blur-xs overflow-y-auto p-3 sm:p-6 flex items-start justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Academic transcript" className="relative w-full max-w-5xl bg-slate-900 rounded-3xl border border-slate-700/80 shadow-2xl overflow-hidden my-auto animate-in fade-in zoom-in-95 duration-200">
        {/* Controls Header */}
        <div
          id="sportech-transcript-toolbar"
          className="px-4 sm:px-6 py-4 bg-slate-950 border-b border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-3 print:hidden"
        >
          <div className="space-y-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                  transcript.transcriptType === 'full'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                    : 'bg-blue-500/20 text-blue-300 border border-blue-400/30'
                }`}
              >
                {transcript.transcriptType === 'full' ? 'Full Transcript' : 'Partial Transcript'}
              </span>
              <span className="text-xs font-mono text-slate-300 tabular-nums">
                {transcript.verificationId}
              </span>
              {isRegistering ? (
                <span className="text-[11px] text-amber-300 flex items-center gap-1">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Syncing to Registry...</span>
                </span>
              ) : registrationError ? (
                <span className="text-[11px] text-red-300">{registrationError}</span>
              ) : (
                <span className="text-[11px] text-emerald-400 flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verified Registry Record</span>
                </span>
              )}
            </div>
            <h3 className="text-sm sm:text-base font-bold text-white min-w-0 wrap-break-word">
              {transcript.studentName} &mdash; {transcript.scopeLabel}
            </h3>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyId}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copiedId ? 'ID Copied' : 'Copy ID'}</span>
            </button>

            <button
              type="button"
              onClick={() => setShowShare(true)}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Share2 className="w-3.5 h-3.5 text-blue-300" />
              <span>Share</span>
            </button>

            {onVerifyTranscript && (
              <button
                type="button"
                onClick={() => onVerifyTranscript(transcript.verificationId)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verify</span>
              </button>
            )}

            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer shadow-sm transition-colors"
            >
              {downloadingPdf ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{downloadingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close transcript modal"
              className="w-8 h-8 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Preview Surface */}
        <div className="p-3 sm:p-6 bg-slate-100 max-h-[82vh] overflow-y-auto print:p-0 print:bg-white print:max-h-none print:overflow-visible">
          <TranscriptDocumentView transcript={transcript} />
        </div>
      </div>

      <ShareContentModal
        isOpen={showShare}
        payload={sharePayload}
        onClose={() => setShowShare(false)}
      />
    </div>
  );

  return createPortal(modalNode, document.body);
};
