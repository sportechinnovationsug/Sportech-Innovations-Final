import { courseTerms } from '../../utils/academicStructure';
import { certificateSubcategory } from '../../utils/educationLevels';
import React, { useEffect, useState } from 'react';
import { ExternalLink, Loader2, QrCode, ShieldAlert, ShieldCheck } from 'lucide-react';
import { Course, IssuedCertificate } from '../../types';
import {
  BrandingConfig,
  ServiceBranding,
  getCustomBranding,
  getLogoTransformStyle,
  subscribeToBrandingChanges,
} from '../../utils/branding';
import {
  buildCertificateVerificationId,
  certificateWords,
  formatSportDisciplineLabel,
  resolveCertificateBranding,
} from '../../utils/certificateConfig';
import { generateCertificateQrDataUrl } from '../../utils/qrCodeHelper';
import { safeFormatDate } from '../../utils/safeHelpers';
import { SingleLineSlogan } from '../SportechLogo';

export type CertificateModule = Pick<IssuedCertificate, 'moduleTitle' | 'moduleCode' | 'moduleTerm'>;

export interface CertificateAwardViewProps {
  /** For the certificate of one module. */
  module?: CertificateModule | null;
  course: Course;
  recipientName: string;
  userId: string;
  completedUnitsCount?: number;
  totalUnitsCount?: number;
  approvedScorePercent?: number | null;
  approvedGradeLetter?: string | null;
  issuedAtIso?: string;
  brandingOverride?: BrandingConfig;
  verificationIdOverride?: string;
  registryStatus?: 'active' | 'revoked' | 'syncing' | 'preview';
  securityFingerprint?: string;
  revokedReason?: string;
  onOpenVerifyPortal?: (certId: string) => void;
  className?: string;
}

const CertificateCrest: React.FC<{
  branding: ServiceBranding;
  displayLabel: string;
  ringGradientClass: string;
  labelColorClass: string;
}> = ({ branding, displayLabel, ringGradientClass, labelColorClass }) => {
  const fitMode = branding.objectFit || 'contain';
  const objectFitClass =
    fitMode === 'cover'
      ? 'object-cover object-center'
      : fitMode === 'fill'
      ? 'object-fill object-center'
      : 'object-contain object-center';
  const innerPadClass = fitMode === 'contain' ? 'p-[9%]' : 'p-0';
  const logoTransformStyle = getLogoTransformStyle(
    branding.logoScale,
    branding.offsetX,
    branding.offsetY
  );

  return (
    <div className="flex flex-col items-center text-center w-36 sm:w-44 mx-auto">
      <div
        className={`relative z-10 hover:z-40 origin-center will-change-transform transition-all duration-300 ease-out hover:scale-[1.6] hover:shadow-[0_18px_36px_-8px_rgba(15,23,42,0.35)] hover:ring-4 hover:ring-white rounded-full p-[3px] ${ringGradientClass} shadow-sm shrink-0 inline-flex items-center justify-center`}
      >
        <div
          className={`w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-white ${innerPadClass} flex items-center justify-center overflow-hidden shadow-inner`}
        >
          <img
            src={branding.logoUrl}
            alt={displayLabel}
            style={logoTransformStyle}
            className={`block w-full h-full ${objectFitClass} origin-center select-none`}
          />
        </div>
      </div>

      <div className={`mt-2 text-[10px] font-extrabold uppercase tracking-wider leading-tight ${labelColorClass}`}>
        {displayLabel}
      </div>

      <div className="mt-0.5 w-full min-w-0 px-1">
        <SingleLineSlogan
          text={branding.slogan}
          align="center"
          maxFontSize={9.5}
          minFontSize={6}
          className="text-red-700 font-serif italic font-semibold"
        />
      </div>
    </div>
  );
};

const CornerFiligree: React.FC<{
  position: 'tl' | 'tr' | 'bl' | 'br';
  goldHex: string;
}> = ({ position, goldHex }) => {
  const posClass =
    position === 'tl'
      ? 'top-2.5 left-2.5'
      : position === 'tr'
      ? 'top-2.5 right-2.5 rotate-90'
      : position === 'br'
      ? 'bottom-2.5 right-2.5 rotate-180'
      : 'bottom-2.5 left-2.5 -rotate-90';

  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 40 40"
      className={`pointer-events-none absolute w-7 h-7 sm:w-9 sm:h-9 ${posClass}`}
    >
      <path d="M2 34 V2 H34" fill="none" stroke={goldHex} strokeWidth="2" />
      <path d="M8 26 V8 H26" fill="none" stroke="#0F172A" strokeWidth="1.2" />
      <circle cx="8" cy="8" r="2.2" fill={goldHex} />
    </svg>
  );
};

export const CertificateAwardView: React.FC<CertificateAwardViewProps> = ({
  module,
  course,
  recipientName,
  userId,
  completedUnitsCount,
  totalUnitsCount,
  approvedScorePercent,
  approvedGradeLetter,
  issuedAtIso,
  brandingOverride,
  verificationIdOverride,
  registryStatus,
  securityFingerprint,
  revokedReason,
  onOpenVerifyPortal,
  className = '',
}) => {
  const [liveBranding, setLiveBranding] = useState<BrandingConfig>(() => getCustomBranding());
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    return subscribeToBrandingChanges((updated) => {
      setLiveBranding(updated);
    });
  }, []);

  const effectiveConfig = brandingOverride || liveBranding;
  const resolved = resolveCertificateBranding(course.serviceId, effectiveConfig);
  const { global: globalBrand, academy: academyBrand, theme, globalDisplayName, academyDisplayName } =
    resolved;

  const verificationId =
    verificationIdOverride || buildCertificateVerificationId(course.serviceId, userId, course.id);

  useEffect(() => {
    let active = true;
    generateCertificateQrDataUrl(verificationId, { width: 260 })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [verificationId]);

  const words = certificateWords(theme, course.title, module);
  const issuedDate = safeFormatDate(
    issuedAtIso || new Date(),
    'en-GB',
    new Date().toLocaleDateString('en-GB')
  );
  const sportDiscipline = formatSportDisciplineLabel(course.sportId);

  const metadataItems: string[] = [
    theme.academyDefaultName,
    certificateSubcategory(course) ? `${course.category} · ${course.subcategory}` : course.category,
    sportDiscipline ? `Sport: ${sportDiscipline}` : '',
    course.level ? `Level: ${course.level}` : '',
    course.duration && !module?.moduleTitle ? `Duration: ${course.duration}` : '',
  ].filter(Boolean);

  const performanceItems: string[] = [];
  if (
    typeof completedUnitsCount === 'number' &&
    typeof totalUnitsCount === 'number' &&
    totalUnitsCount > 0
  ) {
    performanceItems.push(`Parts completed: ${completedUnitsCount} of ${totalUnitsCount}`);
  }
  if (!module?.moduleTitle && courseTerms(course)) {
    performanceItems.push(courseTerms(course));
  }
  if (typeof approvedScorePercent === 'number' && Number.isFinite(approvedScorePercent)) {
    performanceItems.push(
      approvedGradeLetter
        ? `Approved Standing: ${approvedScorePercent}% (Grade ${approvedGradeLetter})`
        : `Approved Standing: ${approvedScorePercent}%`
    );
  }

  return (
    <article
      aria-label={`${words.heading} for ${words.title}`}
      className={`certificate-printable-sheet relative bg-[#FCFBF7] text-slate-900 rounded-xl border-2 border-slate-900 shadow-2xl p-2 sm:p-3 ${className}`}
    >
      {/* Inner Gold + Academy Hairline Architectural Frame */}
      <div
        className="relative rounded-lg border px-4 py-6 sm:px-9 sm:py-8 md:px-11 md:py-9"
        style={{ borderColor: theme.goldHex }}
      >
        <div
          className="pointer-events-none absolute inset-1.5 rounded-md border"
          style={{ borderColor: `${theme.accentHex}33` }}
        />

        <CornerFiligree position="tl" goldHex={theme.goldHex} />
        <CornerFiligree position="tr" goldHex={theme.goldHex} />
        <CornerFiligree position="bl" goldHex={theme.goldHex} />
        <CornerFiligree position="br" goldHex={theme.goldHex} />

        {/* 1. DUAL-BRANDED INSTITUTIONAL MASTHEAD (General App + Specific Academy Logo) */}
        <header
          className="relative z-10 rounded-lg border border-stone-200/80 px-3 py-4 sm:px-6 sm:py-5"
          style={{ backgroundColor: theme.tintBgHex }}
        >
          <div className="grid grid-cols-1 md:grid-cols-12 items-center gap-4 md:gap-3">
            {/* Left Crest: General App (Sportech Education) */}
            <div className="md:col-span-3 flex justify-center">
              <CertificateCrest
                branding={globalBrand}
                displayLabel={globalDisplayName}
                ringGradientClass="bg-linear-to-tr from-blue-600 via-sky-400 to-red-500"
                labelColorClass="text-slate-900"
              />
            </div>

            {/* Center Institutional Authority */}
            <div className="md:col-span-6 text-center space-y-1 px-2">
              <div
                className="text-[10px] font-extrabold uppercase tracking-[0.22em]"
                style={{ color: theme.goldHex }}
              >
                Sportech Innovations · Kampala, Uganda
              </div>
              <div className="text-sm sm:text-base font-extrabold tracking-wide text-slate-950 uppercase">
                {globalDisplayName}
              </div>
              <div
                className="text-xs sm:text-sm font-bold tracking-tight"
                style={{ color: theme.accentHex }}
              >
                {theme.academyDefaultName}
              </div>
              <p className="text-[11px] text-slate-600 leading-snug max-w-md mx-auto">
                {theme.facultyTitle}
              </p>
            </div>

            {/* Right Crest: Specific Academy App Logo */}
            <div className="md:col-span-3 flex justify-center">
              <CertificateCrest
                branding={academyBrand}
                displayLabel={academyDisplayName}
                ringGradientClass="bg-linear-to-tr from-amber-600 via-blue-600 to-sky-400"
                labelColorClass="text-slate-900"
              />
            </div>
          </div>
        </header>

        {/* Official Revocation Notice Banner (if credential is revoked in DB) */}
        {registryStatus === 'revoked' && (
          <div className="relative z-10 mt-4 mx-auto max-w-2xl rounded-lg border-2 border-red-600 bg-red-50 px-4 py-2.5 text-center shadow-xs">
            <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-red-800">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Credential Revoked in Official Sportech Registry</span>
            </div>
            {revokedReason && (
              <p className="text-[11px] text-red-700 mt-0.5 leading-snug">
                Reason: {revokedReason}
              </p>
            )}
          </div>
        )}

        {/* 2. CERTIFICATE HEADING & CONFERRAL BODY */}
        <div className="relative z-10 text-center pt-6 pb-5 sm:pt-7 sm:pb-6 space-y-4">
          <div className="space-y-1.5">
            <div
              className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.24em]"
              style={{ color: theme.accentHex }}
            >
              {theme.credentialClassification}
            </div>
            <h2
              className="text-3xl sm:text-4xl md:text-[42px] font-bold tracking-tight text-slate-950 leading-none"
              style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
            >
              {words.heading}
            </h2>
            <div className="flex items-center justify-center gap-3 pt-1" aria-hidden="true">
              <span className="h-px w-16 sm:w-28" style={{ backgroundColor: theme.goldHex }} />
              <span
                className="w-2 h-2 rotate-45 inline-block"
                style={{ backgroundColor: theme.goldHex }}
              />
              <span className="h-px w-16 sm:w-28" style={{ backgroundColor: theme.goldHex }} />
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <p className="text-xs sm:text-sm text-slate-600 font-medium">
              This is to proudly certify that
            </p>
            <div className="max-w-2xl mx-auto px-2">
              <h3
                className="text-2xl sm:text-4xl font-bold italic text-slate-950 leading-tight wrap-break-word"
                style={{ fontFamily: "'Cormorant Garamond', Georgia, serif" }}
              >
                {recipientName || 'Sportech Scholar'}
              </h3>
              <div
                className="mt-2 mx-auto h-px w-48 sm:w-72"
                style={{ backgroundColor: `${theme.goldHex}99` }}
              />
            </div>
            <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
              {words.statement}
            </p>
          </div>

          {/* Course Title & Matching Academy Metadata */}
          <div className="space-y-2 pt-1 max-w-3xl mx-auto">
            <h4
              className="text-lg sm:text-2xl font-extrabold tracking-tight leading-snug wrap-break-word"
              style={{ color: theme.accentDarkHex }}
            >
              {words.title}
            </h4>
            {words.partOf && <p className="text-[13px] sm:text-sm font-semibold text-slate-700 whitespace-pre-line wrap-break-word">{words.partOf}</p>}

            <div className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs text-slate-600 font-medium">
              {metadataItems.map((item, idx) => (
                <React.Fragment key={`${item}-${idx}`}>
                  {idx > 0 && (
                    <span className="text-stone-400" aria-hidden="true">
                      ·
                    </span>
                  )}
                  <span>{item}</span>
                </React.Fragment>
              ))}
            </div>

            {performanceItems.length > 0 && (
              <div
                className="flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-xs font-bold pt-0.5 tabular-nums"
                style={{ color: theme.accentHex }}
              >
                {performanceItems.map((item, idx) => (
                  <React.Fragment key={`${item}-${idx}`}>
                    {idx > 0 && (
                      <span className="text-stone-400 font-normal" aria-hidden="true">
                        ·
                      </span>
                    )}
                    <span>{item}</span>
                  </React.Fragment>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* 3. SIGNATORIES & EMBOSSED OFFICIAL SEAL */}
        <div className="relative z-10 pt-3 pb-4 grid grid-cols-1 sm:grid-cols-12 items-end gap-6 sm:gap-4 max-w-4xl mx-auto">
          {/* Left Signatory: Course Lead Instructor */}
          <div className="sm:col-span-4 text-center space-y-1">
            <svg
              aria-hidden="true"
              viewBox="0 0 160 36"
              className="w-32 h-8 mx-auto text-slate-800"
            >
              <path
                d="M16 26 C26 8, 34 29, 44 17 C51 9, 57 26, 67 20 C78 13, 89 23, 102 15 C112 9, 122 24, 144 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </svg>
            <div className="mx-auto w-44 border-t border-slate-400 pt-1.5">
              <div className="text-xs font-bold text-slate-900 min-w-0 wrap-break-word">
                {course.instructorName || 'Sportech Academic Faculty'}
              </div>
              <div className="text-[11px] text-slate-500 min-w-0 wrap-break-word">
                {course.instructorRole || `Lead Instructor · ${theme.academyDefaultName}`}
              </div>
            </div>
          </div>

          {/* Center Embossed Gold & Academy Rosette Seal */}
          <div className="sm:col-span-4 flex justify-center">
            <div className="relative flex flex-col items-center">
              <svg
                aria-hidden="true"
                viewBox="0 0 120 132"
                className="w-24 h-26 sm:w-28 sm:h-28 drop-shadow-sm"
              >
                {/* Ribbon Tails */}
                <polygon points="36,84 22,126 42,114 52,126 54,84" fill={theme.accentHex} />
                <polygon points="84,84 98,126 78,114 68,126 66,84" fill={theme.accentDarkHex} />
                {/* Rosette Outer Gold Seal */}
                <circle cx="60" cy="52" r="40" fill={theme.goldHex} />
                <circle
                  cx="60"
                  cy="52"
                  r="35"
                  fill="none"
                  stroke="#FFFFFF"
                  strokeWidth="1.4"
                  strokeDasharray="3 2"
                />
                <circle cx="60" cy="52" r="28" fill="#0F172A" />
                <text
                  x="60"
                  y="40"
                  textAnchor="middle"
                  fill="#FDE68A"
                  fontSize="7"
                  fontWeight="700"
                  letterSpacing="1.6"
                >
                  VERIFIED
                </text>
                <text
                  x="60"
                  y="56"
                  textAnchor="middle"
                  fill="#FFFFFF"
                  fontSize="14"
                  fontWeight="800"
                  letterSpacing="1"
                >
                  {theme.shortCode}
                </text>
                <text
                  x="60"
                  y="68"
                  textAnchor="middle"
                  fill="#CBD5E1"
                  fontSize="6"
                  fontWeight="700"
                  letterSpacing="1.4"
                >
                  SPORTECH
                </text>
              </svg>
            </div>
          </div>

          {/* Right Signatory: Academic Registrar / Sportech Education */}
          <div className="sm:col-span-4 text-center space-y-1">
            <svg
              aria-hidden="true"
              viewBox="0 0 160 36"
              className="w-32 h-8 mx-auto text-slate-800"
            >
              <path
                d="M18 22 C28 31, 39 7, 50 22 C60 33, 73 10, 86 21 C99 30, 110 12, 126 19 C134 22, 140 16, 148 18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinecap="round"
              />
            </svg>
            <div className="mx-auto w-44 border-t border-slate-400 pt-1.5">
              <div className="text-xs font-bold text-slate-900 min-w-0 wrap-break-word">
                Office of the Academic Registrar
              </div>
              <div className="text-[11px] text-slate-500 min-w-0 wrap-break-word">
                {globalDisplayName} · Kampala, Uganda
              </div>
            </div>
          </div>
        </div>

        {/* 4. QUIET ARCHIVAL VERIFICATION LEDGER & SCANNABLE QR */}
        <footer className="relative z-10 mt-2 pt-3 border-t border-stone-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex-1 min-w-0 space-y-1.5 text-center sm:text-left">
            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 text-[11px] text-slate-600">
              <span className="font-mono tabular-nums font-bold text-slate-900">
                Certificate ID: {verificationId}
              </span>
              <span className="text-stone-300 hidden sm:inline" aria-hidden="true">
                ·
              </span>
              <span className="tabular-nums font-medium">
                Conferred on {issuedDate}
              </span>
              {registryStatus === 'active' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[10px] font-bold">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Active in Registry</span>
                </span>
              )}
              {registryStatus === 'revoked' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-800 text-[10px] font-bold">
                  <ShieldAlert className="w-3 h-3" />
                  <span>Revoked</span>
                </span>
              )}
              {registryStatus === 'syncing' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 border border-stone-200 text-slate-600 text-[10px] font-semibold">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>Registering...</span>
                </span>
              )}
              {registryStatus === 'preview' && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800 text-[10px] font-bold">
                  <span>Brand Preview Sample</span>
                </span>
              )}
            </div>

            {securityFingerprint && (
              <div className="text-[10px] font-mono text-slate-500 tabular-nums">
                Security Checksum: {securityFingerprint}
              </div>
            )}

            <p className="text-[10px] text-slate-500 leading-snug">
              {theme.credentialNote}
            </p>

            {onOpenVerifyPortal && registryStatus !== 'preview' && (
              <div className="pt-0.5 print:hidden">
                <button
                  type="button"
                  onClick={() => onOpenVerifyPortal(verificationId)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#245BFF] hover:text-[#1A46D6] hover:underline cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Verify Live Registry Record</span>
                  <ExternalLink className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>

          {/* Framed Scannable QR Verification Card */}
          <div className="shrink-0 flex flex-col items-center">
            <div
              className="w-20 h-20 rounded-lg bg-white p-1.5 border shadow-xs flex items-center justify-center"
              style={{ borderColor: theme.goldHex }}
              title={`QR Verification Code for ${verificationId}`}
            >
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`QR verification code for ${verificationId}`}
                  className="w-full h-full object-contain"
                />
              ) : (
                <QrCode className="w-8 h-8 text-slate-300" />
              )}
            </div>
            <span className="mt-1 text-[9px] font-extrabold uppercase tracking-wider text-slate-700">
              {registryStatus === 'preview' ? 'Preview Sample QR' : 'Scan QR to Verify'}
            </span>
          </div>
        </footer>
      </div>
    </article>
  );
};
