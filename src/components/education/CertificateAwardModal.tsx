import React, { useEffect, useState, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  Award,
  Check,
  Copy,
  Download,
  Loader2,
  Printer,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import { Course, IssuedCertificate, ServiceId } from '../../types';
import { BrandingConfig } from '../../utils/branding';
import {
  buildCertificateVerificationId,
  resolveCertificateBranding,
  SAMPLE_CERTIFICATE_COURSES,
} from '../../utils/certificateConfig';
import { buildCertificateSharePayload } from '../../utils/shareHelpers';
import { ShareButton } from '../common/ShareButton';
import { CertificateAwardView } from './CertificateAwardView';

export interface CertificateAwardModalProps {
  isOpen: boolean;
  onClose: () => void;
  course: Course;
  recipientName: string;
  recipientEmail?: string;
  userId: string;
  completedUnitsCount?: number;
  totalUnitsCount?: number;
  approvedScorePercent?: number | null;
  approvedGradeLetter?: string | null;
  issuedAtIso?: string;
  brandingOverride?: BrandingConfig;
  isAdminPreview?: boolean;
  onChangePreviewAcademy?: (serviceId: ServiceId) => void;
  issuedCertificate?: IssuedCertificate | null;
  registrySyncing?: boolean;
  registryError?: string | null;
  onVerifyCertificate?: (certId: string) => void;
}

const PREVIEW_ACADEMIES: { id: ServiceId; label: string }[] = [
  { id: 'code-academy', label: 'Code Academy' },
  { id: 'athlete-education', label: 'Athlete Academy' },
  { id: 'coach-education', label: 'Coaches Academy' },
  { id: 'referees-academy', label: 'Referees Academy' },
];

export const CertificateAwardModal: React.FC<CertificateAwardModalProps> = ({
  isOpen,
  onClose,
  course,
  recipientName,
  recipientEmail,
  userId,
  completedUnitsCount,
  totalUnitsCount,
  approvedScorePercent,
  approvedGradeLetter,
  issuedAtIso,
  brandingOverride,
  isAdminPreview = false,
  onChangePreviewAcademy,
  issuedCertificate,
  registrySyncing = false,
  registryError = null,
  onVerifyCertificate,
}) => {
  const [downloading, setDownloading] = useState(false);
  const [copiedId, setCopiedId] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    const cleanupPrintClass = () => {
      document.body.classList.remove('printing-certificate');
    };
    window.addEventListener('afterprint', cleanupPrintClass);
    return () => {
      window.removeEventListener('afterprint', cleanupPrintClass);
      cleanupPrintClass();
    };
  }, []);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen });
  if (!isOpen) return null;

  const verificationId =
    issuedCertificate?.verificationId ||
    buildCertificateVerificationId(course.serviceId, userId, course.id);
  const effectiveIssuedAt = issuedCertificate?.issuedAt || issuedAtIso;
  const effectiveStatus: 'active' | 'revoked' | 'syncing' | 'preview' | undefined = isAdminPreview
    ? 'preview'
    : issuedCertificate?.status
    ? issuedCertificate.status
    : registrySyncing
    ? 'syncing'
    : undefined;

  const module = issuedCertificate?.moduleTitle ? issuedCertificate : null;
  const awardTitle = module?.moduleTitle || course.title;

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      // The PDF tool is downloaded only when needed (task 9.6b).
      const { downloadCertificateAwardPdf } = await import('../../utils/certificatePdf');
      await downloadCertificateAwardPdf({
        module,
        course,
        recipientName: issuedCertificate?.recipientName || recipientName,
        recipientEmail,
        userId: issuedCertificate?.userId || userId,
        completedUnitsCount: issuedCertificate?.completedUnitsCount ?? completedUnitsCount,
        totalUnitsCount: issuedCertificate?.totalUnitsCount ?? totalUnitsCount,
        approvedScorePercent: issuedCertificate?.approvedScorePercent ?? approvedScorePercent,
        approvedGradeLetter: issuedCertificate?.approvedGradeLetter ?? approvedGradeLetter,
        issuedAtIso: effectiveIssuedAt,
        brandingOverride,
        verificationIdOverride: verificationId,
        registryStatus: issuedCertificate?.status,
        securityFingerprint: issuedCertificate?.securityFingerprint,
        isPreviewSample: isAdminPreview,
      });
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyId = () => {
    navigator.clipboard
      ?.writeText(verificationId)
      .then(() => {
        setCopiedId(true);
        window.setTimeout(() => setCopiedId(false), 2200);
      })
      .catch(() => {});
  };

  const handlePrint = () => {
    document.body.classList.add('printing-certificate');
    window.print();
    window.setTimeout(() => {
      document.body.classList.remove('printing-certificate');
    }, 1500);
  };

  const handleOpenVerify = (certId: string) => {
    if (!onVerifyCertificate) return;
    onClose();
    onVerifyCertificate(certId);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-5 bg-slate-950/70 backdrop-blur-xs animate-in fade-in"
      onClick={onClose}
      ref={dialogRef}
        role="dialog"
      aria-modal="true"
      aria-label="Certificate Award Viewer"
    >
      <div
        className="relative w-full max-w-5xl max-h-[calc(100dvh-1.25rem)] flex flex-col bg-[#faf8f5] border border-stone-200 rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Control Bar */}
        <div className="shrink-0 bg-white border-b border-stone-200 px-4 py-3 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#EEF2FF] text-[#245BFF] flex items-center justify-center shrink-0">
              <Award className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-extrabold text-slate-950 min-w-0 wrap-break-word">
                  {isAdminPreview
                    ? 'Certificate Award Brand Preview'
                    : module
                    ? 'Module certificate'
                    : 'Certificate of completion'}
                </h3>
                {!isAdminPreview && issuedCertificate?.status === 'active' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold">
                    <ShieldCheck className="w-3 h-3" />
                    <span>Registered</span>
                  </span>
                )}
                {!isAdminPreview && issuedCertificate?.status === 'revoked' && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-[10px] font-bold">
                    <ShieldAlert className="w-3 h-3" />
                    <span>Revoked</span>
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 min-w-0 wrap-break-word">
                {awardTitle}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isAdminPreview && onChangePreviewAcademy && (
              <div className="flex items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-stone-200">
                {PREVIEW_ACADEMIES.map((acad) => {
                  const active = course.serviceId === acad.id;
                  return (
                    <button
                      key={acad.id}
                      type="button"
                      onClick={() => onChangePreviewAcademy(acad.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-[#245BFF] shadow-xs'
                          : 'text-slate-600 hover:text-slate-950'
                      }`}
                    >
                      {acad.label}
                    </button>
                  );
                })}
              </div>
            )}

            {!isAdminPreview && onVerifyCertificate && (
              <button
                type="button"
                onClick={() => handleOpenVerify(verificationId)}
                className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                title="Verify this certificate in the public registry"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verify Authenticity</span>
              </button>
            )}

            {!isAdminPreview && (
              <ShareButton
                payload={buildCertificateSharePayload({
                  verificationId,
                  courseTitle: awardTitle,
                  recipientName: issuedCertificate?.recipientName || recipientName,
                  academyName: resolveCertificateBranding(course.serviceId, brandingOverride).academyDisplayName,
                  serviceId: course.serviceId,
                })}
                label="Share"
                variant="light"
                size="sm"
                title="Share verified certificate"
              />
            )}

            <button
              type="button"
              onClick={handleCopyId}
              className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-stone-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Copy Verification ID"
            >
              {copiedId ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700">Copied ID</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-500" />
                  <span>Copy ID</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-700 border border-stone-200 text-xs font-semibold hidden sm:flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Print</span>
            </button>

            <button
              type="button"
              disabled={downloading}
              onClick={handleDownloadPdf}
              className="px-4 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {downloading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>Generating PDF...</span>
                </>
              ) : (
                <>
                  <Download className="w-3.5 h-3.5" />
                  <span>Download PDF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close certificate viewer"
              className="p-2 rounded-xl text-slate-400 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Registry Error Notice (if any) */}
        {registryError && !isAdminPreview && (
          <div className="shrink-0 px-6 py-2 bg-amber-50 border-b border-amber-200 text-xs text-amber-800 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{registryError}</span>
          </div>
        )}

        {/* Scrollable Certificate Canvas Stage */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-6 md:p-8">
          <div className="max-w-4xl mx-auto">
            <CertificateAwardView
              module={module}
              course={course}
              recipientName={issuedCertificate?.recipientName || recipientName}
              userId={issuedCertificate?.userId || userId}
              completedUnitsCount={issuedCertificate?.completedUnitsCount ?? completedUnitsCount}
              totalUnitsCount={issuedCertificate?.totalUnitsCount ?? totalUnitsCount}
              approvedScorePercent={issuedCertificate?.approvedScorePercent ?? approvedScorePercent}
              approvedGradeLetter={issuedCertificate?.approvedGradeLetter ?? approvedGradeLetter}
              issuedAtIso={effectiveIssuedAt}
              brandingOverride={brandingOverride}
              verificationIdOverride={verificationId}
              registryStatus={effectiveStatus}
              securityFingerprint={issuedCertificate?.securityFingerprint}
              revokedReason={issuedCertificate?.revokedReason}
              onOpenVerifyPortal={onVerifyCertificate ? handleOpenVerify : undefined}
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export { SAMPLE_CERTIFICATE_COURSES };
