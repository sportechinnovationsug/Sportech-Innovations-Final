import { certificateSubcategory } from '../../utils/educationLevels';
import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Calendar,
  Check,
  CheckCircle2,
  Copy,
  FileSearch,
  FileText,
  GraduationCap,
  Loader2,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  UserCheck,
} from 'lucide-react';
import {
  CertificateVerificationResult,
  Course,
  IssuedCertificate,
  TranscriptVerificationResult,
} from '../../types';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import {
  ACADEMY_CERTIFICATE_THEMES,
  formatSportDisciplineLabel,
  normalizeCertificateId,
  resolveCertificateBranding,
} from '../../utils/certificateConfig';
import {
  isTranscriptCredentialId,
  normalizeTranscriptId,
} from '../../utils/transcriptConfig';
import { getLogoTransformStyle } from '../../utils/branding';
import { safeFormatDate } from '../../utils/safeHelpers';
import { CertificateAwardModal } from './CertificateAwardModal';
import { TranscriptModal } from './TranscriptModal';

export interface CertificateVerificationPageProps {
  initialCertificateId?: string;
  onBackHome?: () => void;
}

function normalizeCourseLevel(raw?: string): Course['level'] {
  if (raw === 'Beginner' || raw === 'Intermediate' || raw === 'Advanced' || raw === 'All Levels') {
    return raw;
  }
  return 'All Levels';
}

function buildSyntheticCourseFromCertificate(cert: IssuedCertificate): Course {
  return {
    id: cert.courseId,
    title: cert.courseTitle,
    slug: cert.courseId,
    serviceId: cert.serviceId,
    sportId: cert.sportId,
    category: cert.category || 'Sports Education',
    subcategory: cert.subcategory,
    description: 'Verified credential record retrieved from the official Sportech Education registry.',
    learningObjectives: [],
    level: normalizeCourseLevel(cert.level),
    duration: cert.duration || 'Sportech course',
    prerequisites: 'Completed Course Pathway',
    deliveryMode: 'Online & Practical Assessment',
    thumbnail: '',
    publicationStatus: 'published',
    instructorName: cert.instructorName,
    instructorRole: cert.instructorRole,
  };
}

export const CertificateVerificationPage: React.FC<CertificateVerificationPageProps> = ({
  initialCertificateId = '',
}) => {
  const [inputValue, setInputValue] = useState<string>(initialCertificateId);
  const [loading, setLoading] = useState<boolean>(Boolean(initialCertificateId.trim()));
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [certResult, setCertResult] = useState<CertificateVerificationResult | null>(null);
  const [transcriptResult, setTranscriptResult] = useState<TranscriptVerificationResult | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [showCertificateModal, setShowCertificateModal] = useState(false);
  const [showTranscriptModal, setShowTranscriptModal] = useState(false);

  const runVerification = useCallback(
    async (rawQuery: string, verifierType: 'qr_scan' | 'manual_id') => {
      const normalizedTranscript = normalizeTranscriptId(rawQuery);
      const normalizedCert = normalizeCertificateId(rawQuery);
      const isTranscriptQuery =
        rawQuery.includes('verifyTranscript=') || isTranscriptCredentialId(normalizedTranscript);
      const cleaned = isTranscriptQuery ? normalizedTranscript : normalizedCert;

      if (!cleaned) {
        setCertResult(null);
        setTranscriptResult(null);
        setErrorMsg(
          'Please enter a Sportech Certificate ID or Academic Transcript ID, or paste a scanned QR verification link.'
        );
        return;
      }

      setLoading(true);
      setErrorMsg(null);
      try {
        if (isTranscriptQuery) {
          const res = await educationService.verifyTranscriptById(rawQuery, verifierType);
          setTranscriptResult(res);
          setCertResult(null);
          setInputValue(res.checkedId || cleaned);
          if (typeof window !== 'undefined' && res.checkedId) {
            const url = new URL(window.location.href);
            url.searchParams.delete('verify');
            url.searchParams.set('verifyTranscript', res.checkedId);
            window.history.replaceState({}, '', url.toString());
          }
        } else {
          const res = await educationService.verifyCertificateById(rawQuery, verifierType);
          setCertResult(res);
          setTranscriptResult(null);
          setInputValue(res.checkedId || cleaned);
          if (typeof window !== 'undefined' && res.checkedId) {
            const url = new URL(window.location.href);
            url.searchParams.delete('verifyTranscript');
            url.searchParams.set('verify', res.checkedId);
            window.history.replaceState({}, '', url.toString());
          }
        }
      } catch (err) {
        setCertResult(null);
        setTranscriptResult(null);
        setErrorMsg(
          getReadableErrorMessage(
            err,
            'Unable to reach the Sportech verification registry right now. Please try again.'
          )
        );
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    const trimmed = (initialCertificateId || '').trim();
    if (trimmed) {
      const cleaned = isTranscriptCredentialId(trimmed)
        ? normalizeTranscriptId(trimmed)
        : normalizeCertificateId(trimmed);
      setInputValue(cleaned);
      void runVerification(trimmed, 'qr_scan');
    } else {
      setLoading(false);
    }
  }, [initialCertificateId, runVerification]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runVerification(inputValue, 'manual_id');
  };

  const handleCopyId = (idText: string) => {
    navigator.clipboard
      ?.writeText(idText)
      .then(() => {
        setCopiedId(true);
        window.setTimeout(() => setCopiedId(false), 2000);
      })
      .catch(() => {});
  };

  const cert = certResult?.certificate || null;
  const resolvedBrand = cert ? resolveCertificateBranding(cert.serviceId) : null;
  const sportLabel = cert?.sportId ? formatSportDisciplineLabel(cert.sportId) : null;
  const transcript = transcriptResult?.transcript || null;

  return (
    <div className="min-h-[82vh] bg-[#faf8f5] py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Portal Header */}
        <section className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
          <div className="bg-linear-to-r from-[#0F172A] via-[#1E3A8A] to-[#245BFF] px-6 py-6 sm:px-8 text-white">
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-[11px] font-bold uppercase tracking-wider mb-3">
              <QrCode className="w-3.5 h-3.5 text-amber-300" />
              <span>Official Credential &amp; Transcript Registry</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">
              Certificate &amp; Academic Transcript Verification
            </h1>
            <p className="text-xs sm:text-sm text-blue-100 mt-1.5 max-w-2xl leading-relaxed">
              Check a course certificate, a module certificate or a transcript of Sportech Education
              against our own register. Only this page shows whether a document is genuine and still valid.
            </p>
          </div>

          {/* Search / Paste QR Link Bar */}
          <form onSubmit={handleSubmit} className="p-5 sm:p-6 bg-white space-y-3">
            <label
              htmlFor="certificate-verify-input"
              className="block text-xs font-bold uppercase tracking-wider text-slate-600"
            >
              Enter Certificate or Transcript ID, or Paste Scanned QR Verification URL
            </label>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="certificate-verify-input"
                  type="text"
                  value={inputValue}
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder="e.g. SPT-CCH-AB12CD34-9F8E7D6C or SPT-TRN-FUL-..."
                  className="w-full pl-10 pr-4 py-3 rounded-xl border border-stone-200 bg-slate-50 focus:bg-white text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF] transition-all"
                />
              </div>
              <button
                type="submit"
                disabled={loading}
                className="px-6 py-3 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-sm font-bold flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer disabled:opacity-60 shrink-0"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Verifying...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-4 h-4" />
                    <span>Verify Record</span>
                  </>
                )}
              </button>
            </div>
            <p className="text-[11px] text-slate-500">
              The number stands at the bottom of the document. A certificate starts with{' '}
              <span className="font-mono text-slate-700">SPT-</span> and a transcript with{' '}
              <span className="font-mono text-slate-700">SPT-TRN-</span>.
            </p>
          </form>
        </section>

        {/* Loading State */}
        {loading && (
          <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center space-y-3 shadow-xs">
            <Loader2 className="w-8 h-8 text-[#245BFF] animate-spin mx-auto" />
            <p className="text-sm font-bold text-slate-800">
              Checking official Sportech Education registry...
            </p>
            <p className="text-xs text-slate-500">
              Looking up the record and whether it is still valid
            </p>
          </div>
        )}

        {/* Network / Unexpected Error */}
        {!loading && errorMsg && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <h2 className="text-sm font-extrabold text-amber-950">Verification Lookup Notice</h2>
              <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">{errorMsg}</p>
            </div>
          </div>
        )}

        {/* CERTIFICATE VERIFICATION RESULTS */}
        {!loading && certResult && (
          <section className="space-y-5">
            {certResult.status === 'valid' && cert && (
              <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                      Authentic &amp; Active Credential
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-emerald-950">
                      Verified in Sportech Education Registry
                    </h2>
                    <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">
                      {certResult.message}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowCertificateModal(true)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0"
                >
                  <Award className="w-4 h-4" />
                  <span>View &amp; Download Certificate</span>
                </button>
              </div>
            )}

            {certResult.status === 'revoked' && cert && (
              <div className="rounded-2xl border-2 border-red-500 bg-red-50 p-5 sm:p-6 shadow-xs space-y-3">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-red-700">
                      Revoked Credential — Do Not Accept
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-red-950">
                      This Certificate Has Been Revoked
                    </h2>
                    <p className="text-xs text-red-800 mt-1 leading-relaxed">
                      {certResult.message}
                    </p>
                  </div>
                </div>
                <div className="bg-white/80 rounded-xl border border-red-200 px-4 py-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-red-900">
                  <div>
                    <span className="font-bold">Revoked On:</span>{' '}
                    {cert.revokedAt ? safeFormatDate(cert.revokedAt) : 'Recorded by Admin'}
                  </div>
                  {cert.revokedByName && (
                    <div>
                      <span className="font-bold">Action By:</span> {cert.revokedByName}
                    </div>
                  )}
                </div>
              </div>
            )}

            {(certResult.status === 'not_found' ||
              certResult.status === 'invalid_format' ||
              certResult.status === 'tampered') && (
              <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-5 sm:p-6 shadow-xs flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <ShieldX className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700">
                    {certResult.status === 'tampered'
                      ? 'Anti-Tamper Integrity Failure'
                      : certResult.status === 'invalid_format'
                      ? 'Unrecognized Credential Format'
                      : 'No Registry Match Found'}
                  </div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-rose-950">
                    {certResult.status === 'tampered'
                      ? 'Credential Checksum Mismatch'
                      : 'Certificate Could Not Be Verified'}
                  </h2>
                  <p className="text-xs text-rose-800 mt-1 leading-relaxed">{certResult.message}</p>
                  {certResult.checkedId && (
                    <div className="mt-2 text-[11px] font-mono text-rose-900 bg-white/80 inline-block px-2.5 py-1 rounded-md border border-rose-200">
                      Checked ID: {certResult.checkedId}
                    </div>
                  )}
                </div>
              </div>
            )}

            {cert && resolvedBrand && certResult.status !== 'tampered' && (
              <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
                <div
                  className="px-6 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-4"
                  style={{ backgroundColor: resolvedBrand.theme.tintBgHex }}
                >
                  <div className="flex items-center gap-3">
                    {[
                      { brand: resolvedBrand.global, label: resolvedBrand.globalDisplayName },
                      { brand: resolvedBrand.academy, label: resolvedBrand.academyDisplayName },
                    ].map((crest, idx) => {
                      const fit = crest.brand.objectFit || 'contain';
                      const fitCls =
                        fit === 'cover'
                          ? 'object-cover object-center'
                          : fit === 'fill'
                          ? 'object-fill object-center'
                          : 'object-contain object-center';
                      const padCls = fit === 'contain' ? 'p-[9%]' : 'p-0';
                      const transformStyle = getLogoTransformStyle(
                        crest.brand.logoScale,
                        crest.brand.offsetX,
                        crest.brand.offsetY
                      );
                      return (
                        <div
                          key={idx}
                          className={`w-10 h-10 rounded-full bg-white ${padCls} border border-stone-200 shadow-xs inline-flex items-center justify-center overflow-hidden shrink-0`}
                        >
                          <img
                            src={crest.brand.logoUrl}
                            alt={crest.label}
                            style={transformStyle}
                            className={`block w-full h-full ${fitCls} origin-center select-none`}
                          />
                        </div>
                      );
                    })}
                    <div>
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600">
                        {resolvedBrand.globalDisplayName}
                      </div>
                      <div
                        className="text-sm font-extrabold"
                        style={{ color: resolvedBrand.theme.accentDarkHex }}
                      >
                        {resolvedBrand.academyDisplayName}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold bg-white px-3 py-1.5 rounded-lg border border-stone-200 text-slate-900">
                      {cert.verificationId}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyId(cert.verificationId)}
                      className="p-2 rounded-lg bg-white hover:bg-slate-50 border border-stone-200 text-slate-600 cursor-pointer"
                      title="Copy Verification ID"
                    >
                      {copiedId ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <UserCheck className="w-3.5 h-3.5 text-[#245BFF]" />
                      <span>Awarded To Scholar</span>
                    </div>
                    <div className="text-base font-extrabold text-slate-950">
                      {cert.recipientName}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <GraduationCap className="w-3.5 h-3.5 text-[#245BFF]" />
                      <span>{cert.moduleTitle ? 'Completed module' : 'Completed Course'}</span>
                    </div>
                    <div className="text-base font-extrabold text-slate-950">
                      {cert.moduleTitle || cert.courseTitle}
                    </div>
                    {cert.moduleTitle && (
                      <p className="text-[13px] text-slate-700">
                        {[cert.moduleCode, cert.moduleTerm].filter(Boolean).join(', ')}
                        {cert.moduleCode || cert.moduleTerm ? '. ' : ''}
                        One module of the course <strong>{cert.courseTitle}</strong>, not the whole course.
                      </p>
                    )}
                    <div className="text-xs text-slate-600">
                      {[
                        cert.category,
                        certificateSubcategory(cert),
                        sportLabel ? `Sport: ${sportLabel}` : '',
                        cert.level ? `Level: ${cert.level}` : '',
                        cert.duration,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <Calendar className="w-3.5 h-3.5 text-[#245BFF]" />
                      <span>Conferral Date</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {safeFormatDate(cert.issuedAt)}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <FileSearch className="w-3.5 h-3.5 text-[#245BFF]" />
                      <span>Academic Standing &amp; Modules</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {typeof cert.completedUnitsCount === 'number' &&
                      typeof cert.totalUnitsCount === 'number' &&
                      cert.totalUnitsCount > 0
                        ? `${cert.completedUnitsCount} of ${cert.totalUnitsCount} parts completed`
                        : 'All Curriculum Modules Completed'}
                      {typeof cert.approvedScorePercent === 'number'
                        ? ` · ${cert.approvedScorePercent}%${
                            cert.approvedGradeLetter ? ` (Grade ${cert.approvedGradeLetter})` : ''
                          }`
                        : ''}
                    </div>
                  </div>
                </div>

                <div className="px-6 py-3.5 bg-slate-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      Checksum Verified:{' '}
                      <span className="font-mono font-bold text-slate-900">
                        {cert.securityFingerprint}
                      </span>
                    </span>
                  </div>
                  <span>Lead Instructor: {cert.instructorName || 'Sportech Academic Faculty'}</span>
                </div>
              </div>
            )}
          </section>
        )}

        {/* TRANSCRIPT VERIFICATION RESULTS */}
        {!loading && transcriptResult && (
          <section className="space-y-5">
            {transcriptResult.status === 'valid' && transcript && (
              <div className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                    <CheckCircle2 className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-700">
                      Verified{' '}
                      {transcript.transcriptType === 'full'
                        ? 'Full Academic Transcript'
                        : 'Partial Academic Transcript'}
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-emerald-950">
                      Authentic Registrar Record Confirmed
                    </h2>
                    <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">
                      {transcriptResult.message}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTranscriptModal(true)}
                  className="px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer shrink-0"
                >
                  <FileText className="w-4 h-4" />
                  <span>View &amp; Download Transcript</span>
                </button>
              </div>
            )}

            {transcriptResult.status === 'revoked' && transcript && (
              <div className="rounded-2xl border-2 border-red-500 bg-red-50 p-5 sm:p-6 shadow-xs space-y-3">
                <div className="flex items-start gap-3.5">
                  <div className="w-11 h-11 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                    <ShieldAlert className="w-6 h-6" />
                  </div>
                  <div className="flex-1">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-red-700">
                      Revoked Academic Transcript — Do Not Accept
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-red-950">
                      This Transcript Has Been Revoked
                    </h2>
                    <p className="text-xs text-red-800 mt-1 leading-relaxed">
                      {transcriptResult.message}
                    </p>
                  </div>
                </div>
              </div>
            )}

            {(transcriptResult.status === 'not_found' ||
              transcriptResult.status === 'invalid_format' ||
              transcriptResult.status === 'tampered') && (
              <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-5 sm:p-6 shadow-xs flex items-start gap-3.5">
                <div className="w-11 h-11 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                  <ShieldX className="w-6 h-6" />
                </div>
                <div>
                  <div className="text-[11px] font-extrabold uppercase tracking-wider text-rose-700">
                    {transcriptResult.status === 'tampered'
                      ? 'Anti-Tamper Integrity Failure'
                      : transcriptResult.status === 'invalid_format'
                      ? 'Unrecognized Transcript Format'
                      : 'No Registry Match Found'}
                  </div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-rose-950">
                    Transcript Could Not Be Verified
                  </h2>
                  <p className="text-xs text-rose-800 mt-1 leading-relaxed">
                    {transcriptResult.message}
                  </p>
                  {transcriptResult.checkedId && (
                    <div className="mt-2 text-[11px] font-mono text-rose-900 bg-white/80 inline-block px-2.5 py-1 rounded-md border border-rose-200">
                      Checked ID: {transcriptResult.checkedId}
                    </div>
                  )}
                </div>
              </div>
            )}

            {transcript && transcriptResult.status !== 'tampered' && (
              <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
                <div className="px-6 py-4 bg-slate-950 text-white flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-blue-300">
                      {transcript.transcriptType === 'full'
                        ? 'Full Official Transcript'
                        : 'Partial Official Transcript'}
                    </div>
                    <h3 className="text-base sm:text-lg font-bold text-white">
                      {transcript.studentName}
                    </h3>
                    <p className="text-xs text-slate-300">{transcript.scopeLabel}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold bg-white/10 px-3 py-1.5 rounded-lg border border-white/20 text-white">
                      {transcript.verificationId}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopyId(transcript.verificationId)}
                      className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white cursor-pointer"
                      title="Copy Transcript ID"
                    >
                      {copiedId ? (
                        <Check className="w-3.5 h-3.5 text-emerald-300" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="p-6 grid grid-cols-2 sm:grid-cols-4 gap-4 border-b border-stone-100 tabular-nums">
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Cumulative CGPA
                    </div>
                    <div className="text-xl font-extrabold text-blue-700">
                      {transcript.cgpa !== undefined
                        ? `${transcript.cgpa.toFixed(2)} / 4.00`
                        : 'Credit Pass'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Modules Completed
                    </div>
                    <div className="text-xl font-extrabold text-slate-900">
                      {transcript.completedUnitsTotal} / {transcript.totalUnitsAcrossScope}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Standing
                    </div>
                    <div className="text-sm font-bold text-emerald-700 mt-1">
                      {transcript.academicStanding}
                    </div>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase text-slate-500">
                      Issued On
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-1">
                      {safeFormatDate(transcript.issuedAt)}
                    </div>
                  </div>
                </div>

                <div className="p-6 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Courses &amp; GPA Summary
                  </div>
                  <div className="space-y-2.5">
                    {transcript.courses.map((course) => {
                      const acadName =
                        ACADEMY_CERTIFICATE_THEMES[course.serviceId]?.academyDefaultName ||
                        'Sportech Academy';
                      return (
                        <div
                          key={course.courseId}
                          className="p-3.5 rounded-xl border border-stone-200 bg-slate-50 flex flex-col sm:flex-row sm:items-center justify-between gap-2 tabular-nums"
                        >
                          <div>
                            <div className="text-[11px] font-semibold text-blue-700">{acadName}</div>
                            <div className="text-sm font-bold text-slate-950">
                              {course.courseTitle}
                            </div>
                            <div className="text-[11px] text-slate-600">
                              {course.completedUnits}/{course.totalUnits} modules ({course.completionPercent}%) &bull;{' '}
                              {course.gradedUnitsCount} graded modules
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-2.5 py-1 rounded-lg bg-white border border-stone-200 text-xs font-bold text-slate-900">
                              Grade {course.courseGradeLetter}
                            </span>
                            <span className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-xs font-extrabold text-blue-800">
                              {course.courseGpa !== undefined
                                ? `GPA ${course.courseGpa.toFixed(2)}`
                                : 'Credit Pass'}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="px-6 py-3.5 bg-slate-50 border-t border-stone-200 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      Checksum Verified:{' '}
                      <span className="font-mono font-bold text-slate-900">
                        {transcript.securityFingerprint}
                      </span>
                    </span>
                  </div>
                  <span>Office of the Academic Registrar · Sportech Education</span>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Modal to inspect/download full verified certificate */}
        {cert && (
          <CertificateAwardModal
            isOpen={showCertificateModal}
            onClose={() => setShowCertificateModal(false)}
            course={buildSyntheticCourseFromCertificate(cert)}
            recipientName={cert.recipientName}
            userId={cert.userId}
            completedUnitsCount={cert.completedUnitsCount}
            totalUnitsCount={cert.totalUnitsCount}
            approvedScorePercent={cert.approvedScorePercent ?? null}
            approvedGradeLetter={cert.approvedGradeLetter ?? null}
            issuedAtIso={cert.issuedAt}
            issuedCertificate={cert}
          />
        )}

        {/* Modal to inspect/download full verified academic transcript */}
        {transcript && (
          <TranscriptModal
            isOpen={showTranscriptModal}
            transcript={transcript}
            onClose={() => setShowTranscriptModal(false)}
          />
        )}
      </div>
    </div>
  );
};
