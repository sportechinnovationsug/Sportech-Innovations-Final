import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Award,
  Check,
  Copy,
  ExternalLink,
  FileText,
  History,
  Loader2,
  QrCode,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  CertificateVerificationLog,
  Course,
  IssuedCertificate,
  IssuedTranscript,
  ServiceId,
  TranscriptVerificationLog,
} from '../../types';
import { educationService } from '../../services/educationService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { resolveCertificateBranding } from '../../utils/certificateConfig';
import { safeFormatDate } from '../../utils/safeHelpers';
import { CertificateAwardModal } from '../education/CertificateAwardModal';
import { TranscriptModal } from '../education/TranscriptModal';

export interface CertificateRegistryAdminTabProps {
  courses: Course[];
  selectedService: ServiceId | 'all';
  adminInfo: { uid: string; name: string };
  onVerifyCertificate: (certId: string) => void;
}

function normalizeCourseLevel(raw?: string): Course['level'] {
  if (raw === 'Beginner' || raw === 'Intermediate' || raw === 'Advanced' || raw === 'All Levels') {
    return raw;
  }
  return 'All Levels';
}

function resolveCourseForCert(cert: IssuedCertificate, courses: Course[]): Course {
  const matched = courses.find((c) => c.id === cert.courseId);
  if (matched) return matched;
  return {
    id: cert.courseId,
    title: cert.courseTitle,
    slug: cert.courseId,
    serviceId: cert.serviceId,
    sportId: cert.sportId,
    category: cert.category || 'Sports Education',
    subcategory: cert.subcategory,
    description: 'Tracked official certificate record.',
    learningObjectives: [],
    level: normalizeCourseLevel(cert.level),
    duration: cert.duration || 'Certified Track',
    prerequisites: 'Course Completion',
    deliveryMode: 'Online & Practical Assessment',
    thumbnail: '',
    publicationStatus: 'published',
    instructorName: cert.instructorName,
    instructorRole: cert.instructorRole,
  };
}

export const CertificateRegistryAdminTab: React.FC<CertificateRegistryAdminTabProps> = ({
  courses,
  selectedService,
  adminInfo,
  onVerifyCertificate,
}) => {
  const [ledgerMode, setLedgerMode] = useState<'certificates' | 'transcripts'>('certificates');
  const [certificates, setCertificates] = useState<IssuedCertificate[]>([]);
  const [transcripts, setTranscripts] = useState<IssuedTranscript[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'revoked'>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Certificate Modals
  const [previewCert, setPreviewCert] = useState<IssuedCertificate | null>(null);
  const [auditCert, setAuditCert] = useState<IssuedCertificate | null>(null);
  const [auditLogs, setAuditLogs] = useState<CertificateVerificationLog[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [revokeTarget, setRevokeTarget] = useState<IssuedCertificate | null>(null);
  const [revokeReason, setRevokeReason] = useState('');
  const [reinstateTarget, setReinstateTarget] = useState<IssuedCertificate | null>(null);

  // Transcript Modals
  const [previewTranscript, setPreviewTranscript] = useState<IssuedTranscript | null>(null);
  const [auditTranscript, setAuditTranscript] = useState<IssuedTranscript | null>(null);
  const [transcriptAuditLogs, setTranscriptAuditLogs] = useState<TranscriptVerificationLog[]>([]);
  const [revokeTranscriptTarget, setRevokeTranscriptTarget] = useState<IssuedTranscript | null>(null);
  const [reinstateTranscriptTarget, setReinstateTranscriptTarget] =
    useState<IssuedTranscript | null>(null);

  const [mutating, setMutating] = useState(false);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const loadRegistry = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [certList, transcriptList] = await Promise.all([
        educationService.getAllCertificates(),
        educationService.getAllTranscripts().catch(() => [] as IssuedTranscript[]),
      ]);
      setCertificates(certList);
      setTranscripts(transcriptList);
    } catch (err) {
      setErrorMsg(
        getReadableErrorMessage(err, 'Could not load tracked credentials.')
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadRegistry();
  }, [loadRegistry]);

  const serviceFilteredCerts = useMemo(() => {
    if (selectedService === 'all') return certificates;
    return certificates.filter((c) => c.serviceId === selectedService);
  }, [certificates, selectedService]);

  const serviceFilteredTranscripts = useMemo(() => {
    if (selectedService === 'all') return transcripts;
    return transcripts.filter((t) => t.courses.some((c) => c.serviceId === selectedService));
  }, [transcripts, selectedService]);

  const stats = useMemo(() => {
    if (ledgerMode === 'transcripts') {
      const activeCount = serviceFilteredTranscripts.filter((t) => t.status === 'active').length;
      const revokedCount = serviceFilteredTranscripts.filter((t) => t.status === 'revoked').length;
      const fullCount = serviceFilteredTranscripts.filter((t) => t.transcriptType === 'full').length;
      return {
        total: serviceFilteredTranscripts.length,
        activeCount,
        revokedCount,
        fourthCount: fullCount,
        fourthLabel: 'Full Transcripts',
      };
    }

    const activeCount = serviceFilteredCerts.filter((c) => c.status === 'active').length;
    const revokedCount = serviceFilteredCerts.filter((c) => c.status === 'revoked').length;
    const uniquePairs = new Set(
      serviceFilteredCerts.map((c) => `${c.serviceId}::${c.userId}::${c.courseId}::${c.moduleId || ''}`)
    ).size;
    return {
      total: serviceFilteredCerts.length,
      activeCount,
      revokedCount,
      fourthCount: uniquePairs,
      fourthLabel: 'Unique (Scholar, Course)',
    };
  }, [ledgerMode, serviceFilteredCerts, serviceFilteredTranscripts]);

  const filteredCertificates = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return serviceFilteredCerts.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.verificationId.toLowerCase().includes(q) ||
        c.recipientName.toLowerCase().includes(q) ||
        c.courseTitle.toLowerCase().includes(q) ||
        (c.moduleTitle || '').toLowerCase().includes(q) ||
        c.securityFingerprint.toLowerCase().includes(q)
      );
    });
  }, [serviceFilteredCerts, statusFilter, searchTerm]);

  const filteredTranscripts = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return serviceFilteredTranscripts.filter((t) => {
      if (statusFilter !== 'all' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.verificationId.toLowerCase().includes(q) ||
        t.studentName.toLowerCase().includes(q) ||
        t.scopeLabel.toLowerCase().includes(q) ||
        t.securityFingerprint.toLowerCase().includes(q)
      );
    });
  }, [serviceFilteredTranscripts, statusFilter, searchTerm]);

  const handleOpenAudit = async (cert: IssuedCertificate) => {
    setAuditCert(cert);
    setAuditLogs([]);
    setLoadingLogs(true);
    try {
      const logs = await educationService.getCertificateVerificationLogs(cert.id);
      setAuditLogs(logs);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleOpenTranscriptAudit = async (trn: IssuedTranscript) => {
    setAuditTranscript(trn);
    setTranscriptAuditLogs([]);
    setLoadingLogs(true);
    try {
      const logs = await educationService.getTranscriptVerificationLogs(trn.id);
      setTranscriptAuditLogs(logs);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleCopyId = (idText: string) => {
    navigator.clipboard
      ?.writeText(idText)
      .then(() => {
        setCopiedId(idText);
        window.setTimeout(() => setCopiedId(null), 1800);
      })
      .catch(() => {});
  };

  const handleConfirmRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeTarget && !revokeTranscriptTarget) return;
    setMutating(true);
    setErrorMsg(null);
    try {
      const reason =
        revokeReason.trim() ||
        'Revoked by Sportech Education Administration following verification audit.';
      const nowIso = new Date().toISOString();

      if (revokeTarget) {
        await educationService.revokeCertificate(revokeTarget.id, adminInfo, reason);
        setCertificates((prev) =>
          prev.map((c) =>
            c.id === revokeTarget.id
              ? {
                  ...c,
                  status: 'revoked',
                  revokedAt: nowIso,
                  revokedByUid: adminInfo.uid,
                  revokedByName: adminInfo.name,
                  revokedReason: reason,
                  updatedAt: nowIso,
                }
              : c
          )
        );
        setActionNotice(`Certificate ${revokeTarget.verificationId} has been revoked.`);
        setRevokeTarget(null);
      } else if (revokeTranscriptTarget) {
        await educationService.revokeTranscript(revokeTranscriptTarget.id, adminInfo, reason);
        setTranscripts((prev) =>
          prev.map((t) =>
            t.id === revokeTranscriptTarget.id
              ? {
                  ...t,
                  status: 'revoked',
                  revokedAt: nowIso,
                  revokedByUid: adminInfo.uid,
                  revokedByName: adminInfo.name,
                  revokedReason: reason,
                  updatedAt: nowIso,
                }
              : t
          )
        );
        setActionNotice(`Transcript ${revokeTranscriptTarget.verificationId} has been revoked.`);
        setRevokeTranscriptTarget(null);
      }
      setRevokeReason('');
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Failed to revoke record.'));
    } finally {
      setMutating(false);
    }
  };

  const handleConfirmReinstate = async () => {
    if (!reinstateTarget && !reinstateTranscriptTarget) return;
    setMutating(true);
    setErrorMsg(null);
    try {
      const nowIso = new Date().toISOString();
      if (reinstateTarget) {
        await educationService.reinstateCertificate(reinstateTarget.id);
        setCertificates((prev) =>
          prev.map((c) =>
            c.id === reinstateTarget.id
              ? { ...c, status: 'active', reinstatedAt: nowIso, updatedAt: nowIso }
              : c
          )
        );
        setActionNotice(`Certificate ${reinstateTarget.verificationId} has been reinstated.`);
        setReinstateTarget(null);
      } else if (reinstateTranscriptTarget) {
        await educationService.reinstateTranscript(reinstateTranscriptTarget.id);
        setTranscripts((prev) =>
          prev.map((t) =>
            t.id === reinstateTranscriptTarget.id
              ? { ...t, status: 'active', reinstatedAt: nowIso, updatedAt: nowIso }
              : t
          )
        );
        setActionNotice(`Transcript ${reinstateTranscriptTarget.verificationId} has been reinstated.`);
        setReinstateTranscriptTarget(null);
      }
    } catch (err) {
      setErrorMsg(getReadableErrorMessage(err, 'Failed to reinstate record.'));
    } finally {
      setMutating(false);
    }
  };

  const activeRevokeId =
    revokeTarget?.verificationId || revokeTranscriptTarget?.verificationId || '';
  const activeReinstate = reinstateTarget
    ? { id: reinstateTarget.verificationId, name: reinstateTarget.recipientName, label: 'Certificate' }
    : reinstateTranscriptTarget
    ? {
        id: reinstateTranscriptTarget.verificationId,
        name: reinstateTranscriptTarget.studentName,
        label: 'Academic Transcript',
      }
    : null;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="bg-white rounded-2xl border border-stone-200 p-5 sm:p-6 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-[#245BFF]">
            <QrCode className="w-4 h-4" />
            <span>Anti-Fraud &amp; Tamper-Evident Registry Ledger</span>
          </div>
          <h2 className="text-xl font-extrabold text-slate-950">
            Certificates &amp; Academic Transcripts Registry
          </h2>
          <p className="text-xs text-slate-600 max-w-2xl">
            Audit completion certificates and verified Partial / Full Academic Transcripts, monitor
            QR scan logs, or revoke compromised records immediately.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex p-1 rounded-xl bg-slate-100 border border-stone-200">
            <button
              type="button"
              onClick={() => setLedgerMode('certificates')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                ledgerMode === 'certificates'
                  ? 'bg-white text-[#245BFF] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Certificates ({serviceFilteredCerts.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setLedgerMode('transcripts')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition-colors ${
                ledgerMode === 'transcripts'
                  ? 'bg-white text-[#245BFF] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Transcripts ({serviceFilteredTranscripts.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => onVerifyCertificate('')}
            className="px-4 py-2.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Open Public Verifier</span>
          </button>
          <button
            type="button"
            onClick={() => void loadRegistry()}
            disabled={loading}
            className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-stone-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Ledger</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Total Tracked
          </div>
          <div className="mt-1 text-2xl font-extrabold text-slate-950 tabular-nums">
            {stats.total}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-emerald-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
            Active &amp; Authentic
          </div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-700 tabular-nums">
            {stats.activeCount}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-red-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-red-700">
            Revoked Records
          </div>
          <div className="mt-1 text-2xl font-extrabold text-red-700 tabular-nums">
            {stats.revokedCount}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-xs">
          <div className="text-[11px] font-bold uppercase tracking-wider text-[#245BFF]">
            {stats.fourthLabel}
          </div>
          <div className="mt-1 text-2xl font-extrabold text-[#245BFF] tabular-nums">
            {stats.fourthCount}
          </div>
        </div>
      </div>

      {/* Notices */}
      {actionNotice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <span className="font-semibold">{actionNotice}</span>
          <button
            type="button"
            onClick={() => setActionNotice(null)}
            className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-900 flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-xs flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={
              ledgerMode === 'transcripts'
                ? 'ID or student name'
                : 'ID, name or course'
            }
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-stone-200 bg-slate-50 focus:bg-white text-xs sm:text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#245BFF]/20 focus:border-[#245BFF]"
          />
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl border border-stone-200 self-start sm:self-auto">
          {(['all', 'active', 'revoked'] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold capitalize transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-white text-[#245BFF] shadow-xs'
                  : 'text-slate-600 hover:text-slate-950'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {/* Registry List */}
      <div className="bg-white rounded-2xl border border-stone-200 shadow-xs overflow-hidden">
        {loading ? (
          <div className="p-10 text-center space-y-2">
            <Loader2 className="w-7 h-7 animate-spin text-[#245BFF] mx-auto" />
            <p className="text-xs font-semibold text-slate-600">
              Loading tracked {ledgerMode}...
            </p>
          </div>
        ) : ledgerMode === 'certificates' ? (
          filteredCertificates.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Award className="w-8 h-8 text-slate-300 mx-auto" />
              <h3 className="text-sm font-extrabold text-slate-800">
                No Tracked Certificates Match Your Filter
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Certificates are registered automatically without duplicates when a scholar opens their
                completion certificate.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-stone-200">
              {filteredCertificates.map((cert) => {
                const brand = resolveCertificateBranding(cert.serviceId);
                const isRevoked = cert.status === 'revoked';

                return (
                  <div
                    key={cert.id}
                    className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-extrabold text-slate-950 bg-slate-100 px-2.5 py-1 rounded-lg border border-stone-200">
                          {cert.verificationId}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyId(cert.verificationId)}
                          className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                          title="Copy Certificate ID"
                        >
                          {copiedId === cert.verificationId ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>

                        {isRevoked ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-800 text-[11px] font-bold">
                            <ShieldAlert className="w-3 h-3" />
                            <span>Revoked</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                            <ShieldCheck className="w-3 h-3" />
                            <span>Active</span>
                          </span>
                        )}

                        <span
                          className="text-[11px] font-bold px-2 py-0.5 rounded-md border"
                          style={{
                            backgroundColor: brand.theme.tintBgHex,
                            color: brand.theme.accentDarkHex,
                            borderColor: `${brand.theme.accentHex}33`,
                          }}
                        >
                          {brand.theme.academyDefaultName}
                        </span>
                      </div>

                      <div className="text-sm font-extrabold text-slate-950">
                        {cert.recipientName}{' '}
                        <span className="font-normal text-slate-500">· {cert.moduleTitle ? `Module: ${cert.moduleTitle} (${cert.courseTitle})` : cert.courseTitle}</span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                        <span>Issued {safeFormatDate(cert.issuedAt)}</span>
                        <span>· Checksum: {cert.securityFingerprint}</span>
                        {typeof cert.completedUnitsCount === 'number' &&
                          typeof cert.totalUnitsCount === 'number' &&
                          cert.totalUnitsCount > 0 && (
                            <span>
                              · Parts {cert.completedUnitsCount}/{cert.totalUnitsCount}
                            </span>
                          )}
                        {typeof cert.approvedScorePercent === 'number' && (
                          <span>
                            · Score {cert.approvedScorePercent}%
                            {cert.approvedGradeLetter ? ` (${cert.approvedGradeLetter})` : ''}
                          </span>
                        )}
                      </div>

                      {isRevoked && cert.revokedReason && (
                        <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 mt-1">
                          <span className="font-bold">Revocation Reason:</span> {cert.revokedReason}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPreviewCert(cert)}
                        className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-stone-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5 text-[#245BFF]" />
                        <span>Preview / PDF</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void handleOpenAudit(cert)}
                        className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-stone-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <History className="w-3.5 h-3.5 text-slate-600" />
                        <span>Scan Logs</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onVerifyCertificate(cert.verificationId)}
                        className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Verify Page</span>
                      </button>

                      {isRevoked ? (
                        <button
                          type="button"
                          onClick={() => setReinstateTarget(cert)}
                          className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reinstate</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setRevokeTarget(cert);
                            setRevokeTranscriptTarget(null);
                            setRevokeReason('');
                          }}
                          className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Revoke</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : filteredTranscripts.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <FileText className="w-8 h-8 text-slate-300 mx-auto" />
            <h3 className="text-sm font-extrabold text-slate-800">
              No Tracked Academic Transcripts Match Your Filter
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Partial and Full Academic Transcripts are automatically registered in the official records
              whenever a learner generates or downloads a verified transcript.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-stone-200">
            {filteredTranscripts.map((trn) => {
              const isRevoked = trn.status === 'revoked';
              return (
                <div
                  key={trn.id}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-slate-50/70 transition-colors"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-extrabold text-slate-950 bg-slate-100 px-2.5 py-1 rounded-lg border border-stone-200">
                        {trn.verificationId}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleCopyId(trn.verificationId)}
                        className="p-1 rounded-md text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                        title="Copy Transcript ID"
                      >
                        {copiedId === trn.verificationId ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>

                      <span
                        className={`px-2 py-0.5 rounded-md text-[11px] font-bold uppercase border ${
                          trn.transcriptType === 'full'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                            : 'bg-blue-50 text-blue-800 border-blue-200'
                        }`}
                      >
                        {trn.transcriptType === 'full' ? 'Full Transcript' : 'Partial Transcript'}
                      </span>

                      {isRevoked ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-red-800 text-[11px] font-bold">
                          <ShieldAlert className="w-3 h-3" />
                          <span>Revoked</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                          <ShieldCheck className="w-3 h-3" />
                          <span>Active</span>
                        </span>
                      )}
                    </div>

                    <div className="text-sm font-extrabold text-slate-950">
                      {trn.studentName}{' '}
                      <span className="font-normal text-slate-500">· {trn.scopeLabel}</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500 tabular-nums">
                      <span>Issued {safeFormatDate(trn.issuedAt)}</span>
                      <span>
                        · CGPA:{' '}
                        <strong className="text-slate-800">
                          {trn.cgpa !== undefined ? `${trn.cgpa.toFixed(2)} / 4.00` : 'Credit Pass'}
                        </strong>
                      </span>
                      <span>
                        · Modules {trn.completedUnitsTotal}/{trn.totalUnitsAcrossScope}
                      </span>
                      <span>· Checksum: {trn.securityFingerprint}</span>
                    </div>

                    {isRevoked && trn.revokedReason && (
                      <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 mt-1">
                        <span className="font-bold">Revocation Reason:</span> {trn.revokedReason}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewTranscript(trn)}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-stone-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#245BFF]" />
                      <span>Preview / PDF</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void handleOpenTranscriptAudit(trn)}
                      className="px-3 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-stone-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <History className="w-3.5 h-3.5 text-slate-600" />
                      <span>Scan Logs</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onVerifyCertificate(trn.verificationId)}
                      className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Verify Page</span>
                    </button>

                    {isRevoked ? (
                      <button
                        type="button"
                        onClick={() => {
                          setReinstateTranscriptTarget(trn);
                          setReinstateTarget(null);
                        }}
                        className="px-3 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reinstate</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setRevokeTranscriptTarget(trn);
                          setRevokeTarget(null);
                          setRevokeReason('');
                        }}
                        className="px-3 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>Revoke</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Preview Certificate Modal */}
      {previewCert && (
        <CertificateAwardModal
          isOpen={Boolean(previewCert)}
          onClose={() => setPreviewCert(null)}
          course={resolveCourseForCert(previewCert, courses)}
          recipientName={previewCert.recipientName}
          userId={previewCert.userId}
          completedUnitsCount={previewCert.completedUnitsCount}
          totalUnitsCount={previewCert.totalUnitsCount}
          approvedScorePercent={previewCert.approvedScorePercent ?? null}
          approvedGradeLetter={previewCert.approvedGradeLetter ?? null}
          issuedAtIso={previewCert.issuedAt}
          issuedCertificate={previewCert}
          onVerifyCertificate={onVerifyCertificate}
        />
      )}

      {/* Preview Transcript Modal */}
      {previewTranscript && (
        <TranscriptModal
          isOpen={Boolean(previewTranscript)}
          transcript={previewTranscript}
          onClose={() => setPreviewTranscript(null)}
          onVerifyTranscript={onVerifyCertificate}
        />
      )}

      {/* Audit Logs Modal (Certificate or Transcript) */}
      {(auditCert || auditTranscript) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => {
            setAuditCert(null);
            setAuditTranscript(null);
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="w-full max-w-lg bg-white rounded-2xl border border-stone-200 shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-stone-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-950">
                  Verification Scan &amp; Audit Trail
                </h3>
                <p className="text-[11px] font-mono text-slate-500">
                  {auditCert
                    ? `${auditCert.verificationId} · ${auditCert.recipientName}`
                    : `${auditTranscript?.verificationId} · ${auditTranscript?.studentName}`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAuditCert(null);
                  setAuditTranscript(null);
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 max-h-96 overflow-y-auto space-y-2.5">
              {loadingLogs ? (
                <div className="py-8 text-center">
                  <Loader2 className="w-6 h-6 animate-spin text-[#245BFF] mx-auto" />
                </div>
              ) : (auditCert ? auditLogs : transcriptAuditLogs).length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">
                  No external QR scans or manual verification lookups logged yet for this record.
                </div>
              ) : (
                (auditCert ? auditLogs : transcriptAuditLogs).map((log) => (
                  <div
                    key={log.id}
                    className="p-3 rounded-xl border border-stone-200 bg-slate-50 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-bold text-slate-900">
                        {log.verifierType === 'qr_scan'
                          ? 'QR Code Scan'
                          : log.verifierType === 'admin_audit'
                          ? 'Admin Registry Audit'
                          : 'Manual ID Lookup'}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {safeFormatDate(log.verifiedAt)} ·{' '}
                        {new Date(log.verifiedAt).toLocaleTimeString()}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                        log.outcome === 'revoked'
                          ? 'bg-red-100 text-red-800'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {log.outcome}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* Revoke Modal */}
      {(revokeTarget || revokeTranscriptTarget) && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => {
            if (!mutating) {
              setRevokeTarget(null);
              setRevokeTranscriptTarget(null);
            }
          }}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmRevoke}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-stone-200 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-red-100 text-red-700 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-950">
                  Revoke {revokeTranscriptTarget ? 'Academic Transcript' : 'Certificate'}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Anyone scanning the QR code on{' '}
                  <span className="font-mono font-bold">{activeRevokeId}</span> will immediately see
                  a REVOKED alert.
                </p>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="revoke-reason-input"
                className="block text-xs font-bold text-slate-700"
              >
                Official Revocation Reason
              </label>
              <textarea
                id="revoke-reason-input"
                required
                rows={3}
                value={revokeReason}
                onChange={(e) => setRevokeReason(e.target.value)}
                placeholder="Explain why this record is being revoked (visible on verification check)..."
                className="w-full rounded-xl border border-stone-200 p-3 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-red-500/20 focus:border-red-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={mutating}
                onClick={() => {
                  setRevokeTarget(null);
                  setRevokeTranscriptTarget(null);
                }}
                className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={mutating}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {mutating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirm Revocation</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reinstate Modal */}
      {activeReinstate && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs"
          onClick={() => {
            if (!mutating) {
              setReinstateTarget(null);
              setReinstateTranscriptTarget(null);
            }
          }}
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-stone-200 shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <RotateCcw className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-extrabold text-slate-950">
                  Reinstate {activeReinstate.label}
                </h3>
                <p className="text-xs text-slate-600 mt-0.5">
                  Restore active authentic status for{' '}
                  <span className="font-mono font-bold">{activeReinstate.id}</span> (
                  {activeReinstate.name})?
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={mutating}
                onClick={() => {
                  setReinstateTarget(null);
                  setReinstateTranscriptTarget(null);
                }}
                className="px-4 py-2 rounded-xl border border-stone-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={mutating}
                onClick={() => void handleConfirmReinstate()}
                className="px-4 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {mutating && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Reinstate Record</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
