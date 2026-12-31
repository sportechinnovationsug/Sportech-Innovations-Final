import React, { useMemo, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Edit3,
  ExternalLink,
  Info,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  ErrorReportSeverity,
  ErrorReportStatus,
  SystemErrorReport,
} from '../../types';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { safeFormatDateTime, sanitizeSafeHref } from '../../utils/safeHelpers';

interface ErrorReportsTabProps {
  reports: SystemErrorReport[];
  queuedCount: number;
  loading?: boolean;
  onRefresh: () => Promise<void> | void;
  onSyncQueued: () => Promise<void> | void;
  onCreateReport: (input: {
    title: string;
    severity: ErrorReportSeverity;
    status: ErrorReportStatus;
    userMessage: string;
    technicalDetails: string;
    howToFix: string;
    locationLabel?: string;
    errorCode?: string;
    adminNotes?: string;
    reportedToDeveloper?: boolean;
  }) => Promise<void>;
  onUpdateReport: (
    id: string,
    existing: SystemErrorReport,
    updates: Partial<SystemErrorReport>
  ) => Promise<void>;
  onMarkStatus: (report: SystemErrorReport, status: ErrorReportStatus) => Promise<void>;
  onMarkReported: (report: SystemErrorReport) => Promise<void>;
  onDeleteReport: (id: string) => Promise<void>;
  onClearDone: (ids: string[]) => Promise<void>;
}

const EMPTY_FORM = {
  title: '',
  severity: 'error' as ErrorReportSeverity,
  status: 'open' as ErrorReportStatus,
  locationLabel: '',
  errorCode: '',
  userMessage: '',
  technicalDetails: '',
  howToFix: '',
  actionUrl: '',
  adminNotes: '',
  reportedToDeveloper: false,
};

function formatReportForDeveloper(report: SystemErrorReport): string {
  const lines = [
    `[Sportech Error Report] ${report.title}`,
    `Severity: ${report.severity.toUpperCase()} | Status: ${report.status.toUpperCase()} | Occurrences: ${report.occurrenceCount || 1}`,
    `Location: ${report.locationLabel || report.source || 'Unspecified'}`,
    report.errorCode ? `Error Code: ${report.errorCode}` : null,
    report.pageUrl ? `Page URL: ${report.pageUrl}` : null,
    report.userEmail ? `Affected User: ${report.userEmail} (${report.userRole || 'user'})` : null,
    report.viewport ? `Viewport: ${report.viewport}` : null,
    `Updated: ${report.updatedAt || report.createdAt}`,
    '',
    `What Happened (Technical Details):`,
    report.technicalDetails,
    '',
    `How to Fix It:`,
    report.howToFix,
    '',
    `Message Shown to User:`,
    report.userMessage,
    report.rawError ? `\nRaw Error / Stack:\n${report.rawError}` : null,
    report.adminNotes ? `\nAdmin Notes:\n${report.adminNotes}` : null,
  ].filter((x): x is string => x !== null);

  return lines.join('\n');
}

export const ErrorReportsTab: React.FC<ErrorReportsTabProps> = ({
  reports,
  queuedCount,
  loading = false,
  onRefresh,
  onSyncQueued,
  onCreateReport,
  onUpdateReport,
  onMarkStatus,
  onMarkReported,
  onDeleteReport,
  onClearDone,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ErrorReportStatus>('all');
  const [severityFilter, setSeverityFilter] = useState<'all' | ErrorReportSeverity>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [copiedAllOpen, setCopiedAllOpen] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [syncingQueue, setSyncingQueue] = useState(false);

  // Create / Edit modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingReport, setEditingReport] = useState<SystemErrorReport | null>(null);
  const [formState, setFormState] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [savingForm, setSavingForm] = useState(false);

  // Delete / Clear confirmations
  const [deleteTarget, setDeleteTarget] = useState<SystemErrorReport | null>(null);
  const [confirmClearDone, setConfirmClearDone] = useState(false);
  const [processingDelete, setProcessingDelete] = useState(false);

  const counts = useMemo(() => {
    let open = 0;
    let inProgress = 0;
    let done = 0;
    reports.forEach((r) => {
      if (r.status === 'done') done += 1;
      else if (r.status === 'in_progress') inProgress += 1;
      else open += 1;
    });
    return { total: reports.length, open, inProgress, done };
  }, [reports]);

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (severityFilter !== 'all' && r.severity !== severityFilter) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.technicalDetails.toLowerCase().includes(q) ||
        r.howToFix.toLowerCase().includes(q) ||
        r.userMessage.toLowerCase().includes(q) ||
        (r.locationLabel || '').toLowerCase().includes(q) ||
        (r.errorCode || '').toLowerCase().includes(q) ||
        (r.userEmail || '').toLowerCase().includes(q) ||
        (r.adminNotes || '').toLowerCase().includes(q)
      );
    });
  }, [reports, searchQuery, statusFilter, severityFilter]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const openCreateModal = () => {
    setEditingReport(null);
    setFormState(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (report: SystemErrorReport) => {
    setEditingReport(report);
    setFormState({
      title: report.title,
      severity: report.severity,
      status: report.status,
      locationLabel: report.locationLabel || '',
      errorCode: report.errorCode || '',
      userMessage: report.userMessage,
      technicalDetails: report.technicalDetails,
      howToFix: report.howToFix,
      actionUrl: report.actionUrl || '',
      adminNotes: report.adminNotes || '',
      reportedToDeveloper: Boolean(report.reportedToDeveloper),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!formState.title.trim()) {
      setFormError('Please enter a short error title.');
      return;
    }
    if (!formState.technicalDetails.trim()) {
      setFormError('Please describe what happened technically so the developer can diagnose it.');
      return;
    }
    if (!formState.howToFix.trim()) {
      setFormError('Please provide fix guidance or resolution steps.');
      return;
    }

    setSavingForm(true);
    try {
      if (editingReport) {
        await onUpdateReport(editingReport.id, editingReport, {
          title: formState.title.trim(),
          severity: formState.severity,
          status: formState.status,
          locationLabel: formState.locationLabel.trim() || undefined,
          errorCode: formState.errorCode.trim() || undefined,
          userMessage:
            formState.userMessage.trim() ||
            'Something went wrong. Please check your details and try again.',
          technicalDetails: formState.technicalDetails.trim(),
          howToFix: formState.howToFix.trim(),
          actionUrl: formState.actionUrl.trim() || undefined,
          adminNotes: formState.adminNotes.trim() || undefined,
          reportedToDeveloper: formState.reportedToDeveloper,
        });
      } else {
        await onCreateReport({
          title: formState.title.trim(),
          severity: formState.severity,
          status: formState.status,
          locationLabel: formState.locationLabel.trim() || undefined,
          errorCode: formState.errorCode.trim() || undefined,
          userMessage:
            formState.userMessage.trim() ||
            'Something went wrong. Please check your details and try again.',
          technicalDetails: formState.technicalDetails.trim(),
          howToFix: formState.howToFix.trim(),
          adminNotes: formState.adminNotes.trim() || undefined,
          reportedToDeveloper: formState.reportedToDeveloper,
        });
      }
      setModalOpen(false);
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Unable to save error report right now.'
      );
    } finally {
      setSavingForm(false);
    }
  };

  const handleCopyForDeveloper = async (report: SystemErrorReport) => {
    const formatted = formatReportForDeveloper(report);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(formatted);
      }
    } catch {
      // Clipboard fallback ignored if blocked
    }
    setCopiedId(report.id);
    setTimeout(() => setCopiedId((prev) => (prev === report.id ? null : prev)), 2500);
    if (!report.reportedToDeveloper) {
      setBusyId(report.id);
      try {
        await onMarkReported(report);
      } finally {
        setBusyId(null);
      }
    }
  };

  const handleCopyAllOpenForDeveloper = async () => {
    const pendingList = reports.filter((r) => r.status !== 'done');
    if (pendingList.length === 0) return;
    const text = pendingList.map(formatReportForDeveloper).join('\n\n====================\n\n');
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      }
      setCopiedAllOpen(true);
      setTimeout(() => setCopiedAllOpen(false), 3000);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleToggleDone = async (report: SystemErrorReport) => {
    setBusyId(report.id);
    try {
      const nextStatus: ErrorReportStatus = report.status === 'done' ? 'open' : 'done';
      await onMarkStatus(report, nextStatus);
    } finally {
      setBusyId(null);
    }
  };

  const handleSetInProgress = async (report: SystemErrorReport) => {
    setBusyId(report.id);
    try {
      const nextStatus: ErrorReportStatus =
        report.status === 'in_progress' ? 'open' : 'in_progress';
      await onMarkStatus(report, nextStatus);
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setProcessingDelete(true);
    try {
      await onDeleteReport(deleteTarget.id);
      setDeleteTarget(null);
    } finally {
      setProcessingDelete(false);
    }
  };

  const handleConfirmClearDone = async () => {
    const doneIds = reports.filter((r) => r.status === 'done').map((r) => r.id);
    if (doneIds.length === 0) {
      setConfirmClearDone(false);
      return;
    }
    setProcessingDelete(true);
    try {
      await onClearDone(doneIds);
      setConfirmClearDone(false);
    } finally {
      setProcessingDelete(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* 1. Flat 4-Metric Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white border border-slate-200">
          <div className="text-[11px] font-semibold text-slate-500">Total Logged</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {counts.total}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">
            Runtime &amp; manual reports
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200">
          <div className="text-[11px] font-semibold text-red-700">Open Issues</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {counts.open}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Needs attention</div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200">
          <div className="text-[11px] font-semibold text-amber-700">In Progress</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {counts.inProgress}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Reported / diagnosing</div>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-slate-200">
          <div className="text-[11px] font-semibold text-emerald-700">Done</div>
          <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
            {counts.done}
          </div>
          <div className="text-[11px] text-slate-500 mt-0.5">Verified &amp; resolved</div>
        </div>
      </div>

      {/* 2. Search, Filter & Action Toolbar */}
      <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, technical cause, fix steps, error code, user email..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {queuedCount > 0 && (
              <button
                type="button"
                disabled={syncingQueue}
                onClick={async () => {
                  setSyncingQueue(true);
                  try {
                    await onSyncQueued();
                  } finally {
                    setSyncingQueue(false);
                  }
                }}
                className="px-3 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${syncingQueue ? 'animate-spin' : ''}`} />
                <span className="tabular-nums">Sync Offline Queue ({queuedCount})</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyAllOpenForDeveloper}
              disabled={counts.open + counts.inProgress === 0}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 whitespace-nowrap shrink-0"
            >
              {copiedAllOpen ? (
                <Check className="w-3.5 h-3.5 text-emerald-600" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedAllOpen ? 'Copied Open Reports' : 'Copy Open for Dev'}</span>
            </button>

            {counts.done > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearDone(true)}
                className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-700 hover:text-red-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span className="tabular-nums">Clear Done ({counts.done})</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={loading}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>

            <button
              type="button"
              onClick={openCreateModal}
              className="px-3.5 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shadow-xs whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log Error Report</span>
            </button>
          </div>
        </div>

        {/* Status & Severity Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
            {(
              [
                { id: 'all', label: `All (${counts.total})` },
                { id: 'open', label: `Open (${counts.open})` },
                { id: 'in_progress', label: `In Progress (${counts.inProgress})` },
                { id: 'done', label: `Done (${counts.done})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 tabular-nums ${
                  statusFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200 text-xs">
            {(
              [
                { id: 'all', label: 'All Severities' },
                { id: 'error', label: 'Errors' },
                { id: 'warning', label: 'Warnings' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setSeverityFilter(opt.id)}
                className={`px-2.5 py-1 rounded-lg font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  severityFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-2xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* 3. Reports List */}
      {filteredReports.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900">
            {reports.length === 0
              ? 'No runtime errors logged yet'
              : 'No error reports match your current filters'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {reports.length === 0
              ? 'Any system warnings, runtime errors, or exceptions encountered across the app will be registered here automatically with diagnostic details and fix instructions.'
              : 'Clear your search or switch the status/severity filter to inspect other reports.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredReports.map((report) => {
            const isExpanded = Boolean(expandedIds[report.id]);
            const isDone = report.status === 'done';
            const isBusy = busyId === report.id;

            const severityConfig =
              report.severity === 'error'
                ? {
                    icon: AlertCircle,
                    label: 'Error',
                    badgeClass: 'bg-red-50 text-red-800 border-red-200',
                  }
                : report.severity === 'info'
                ? {
                    icon: Info,
                    label: 'Info',
                    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
                  }
                : {
                    icon: AlertTriangle,
                    label: 'Warning',
                    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
                  };
            const SevIcon = severityConfig.icon;

            const statusConfig =
              report.status === 'done'
                ? {
                    icon: CheckCircle2,
                    label: 'Done',
                    badgeClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                  }
                : report.status === 'in_progress'
                ? {
                    icon: Clock,
                    label: 'In Progress',
                    badgeClass: 'bg-blue-50 text-blue-800 border-blue-200',
                  }
                : {
                    icon: AlertCircle,
                    label: 'Open',
                    badgeClass: 'bg-slate-100 text-slate-800 border-slate-300',
                  };
            const StatusIcon = statusConfig.icon;

            return (
              <div
                key={report.id}
                className={`rounded-2xl border bg-white transition-colors ${
                  isDone ? 'border-slate-200/80 bg-slate-50/40' : 'border-slate-200'
                }`}
              >
                {/* Row Header */}
                <div className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${severityConfig.badgeClass}`}
                      >
                        <SevIcon className="w-3 h-3 shrink-0" />
                        <span>{severityConfig.label}</span>
                      </span>

                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border ${statusConfig.badgeClass}`}
                      >
                        <StatusIcon className="w-3 h-3 shrink-0" />
                        <span>{statusConfig.label}</span>
                      </span>

                      {report.reportedToDeveloper && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border bg-indigo-50 text-indigo-800 border-indigo-200">
                          <Send className="w-3 h-3 shrink-0" />
                          <span>Reported to Dev</span>
                        </span>
                      )}

                      {report.errorCode && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 font-mono text-slate-700">
                          {report.errorCode}
                        </span>
                      )}

                      {(report.occurrenceCount || 1) > 1 && (
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 border border-slate-200 text-slate-700 tabular-nums">
                          ×{report.occurrenceCount}
                        </span>
                      )}

                      <span className="text-slate-500 tabular-nums">
                        {safeFormatDateTime(report.updatedAt || report.createdAt)}
                      </span>
                    </div>

                    <div className="flex items-start gap-2 min-w-0">
                      <button
                        type="button"
                        onClick={() => toggleExpand(report.id)}
                        className="text-left group cursor-pointer min-w-0"
                      >
                        <h4
                          className={`text-sm font-bold leading-snug group-hover:text-[#245BFF] transition-colors ${
                            isDone ? 'text-slate-500 line-through' : 'text-slate-900'
                          }`}
                        >
                          {report.title}
                        </h4>
                        <ReadMore lines={2} insideButton className="text-xs text-slate-600 mt-0.5 wrap-break-word">
                          <span className="font-semibold text-slate-700">
                            {report.locationLabel || report.source || 'Runtime'}:
                          </span>{' '}
                          {report.technicalDetails}
                        </ReadMore>
                      </button>
                    </div>
                  </div>

                  {/* Action Controls */}
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleToggleDone(report)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                        isDone
                          ? 'border border-slate-300 bg-white hover:bg-slate-100 text-slate-700'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                      }`}
                    >
                      {isDone ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Reopen</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Mark as Done</span>
                        </>
                      )}
                    </button>

                    {!isDone && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSetInProgress(report)}
                        className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 ${
                          report.status === 'in_progress'
                            ? 'border-blue-300 bg-blue-50 text-blue-800 hover:bg-blue-100'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        <span>
                          {report.status === 'in_progress' ? 'In Progress' : 'Working'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleCopyForDeveloper(report)}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
                      title="Copy structured developer bug report & mark as reported"
                    >
                      {copiedId === report.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedId === report.id ? 'Copied' : 'Copy for Dev'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => openEditModal(report)}
                      className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 hover:text-slate-900 cursor-pointer shrink-0"
                      title="Edit error report"
                      aria-label={`Edit ${report.title}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setDeleteTarget(report)}
                      className="p-2 rounded-xl border border-slate-200 bg-white hover:bg-red-50 hover:border-red-200 text-slate-600 hover:text-red-700 cursor-pointer shrink-0"
                      title="Delete error report"
                      aria-label={`Delete ${report.title}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => toggleExpand(report.id)}
                      className="px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>{isExpanded ? 'Hide' : 'Details'}</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {/* Expanded Diagnostic Details */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-3 border-t border-slate-100 space-y-3 bg-slate-50/60 rounded-b-2xl">
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      {/* What Happened */}
                      <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1.5">
                        <div className="text-[11px] font-bold text-slate-500">
                          What Happened (Technical Diagnosis)
                        </div>
                        <p className="text-xs text-slate-800 leading-relaxed wrap-break-word">
                          {report.technicalDetails}
                        </p>
                      </div>

                      {/* How to Fix It */}
                      <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-2">
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500">
                          <Wrench className="w-3.5 h-3.5 text-[#245BFF]" />
                          <span>How to Fix It (Developer / Admin Action)</span>
                        </div>
                        <p className="text-xs text-slate-800 leading-relaxed wrap-break-word">
                          {report.howToFix}
                        </p>
                        {sanitizeSafeHref(report.actionUrl) && (
                          <a
                            href={sanitizeSafeHref(report.actionUrl)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#245BFF] hover:underline pt-0.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>Open Console / Documentation Link</span>
                          </a>
                        )}
                      </div>
                    </div>

                    {/* User Feedback Shown + Admin Notes */}
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
                        <div className="text-[11px] font-bold text-slate-500">
                          Message Shown to User (Popup)
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed wrap-break-word">
                          {report.userMessage}
                        </p>
                      </div>

                      <div className="p-3.5 rounded-xl bg-white border border-slate-200 space-y-1">
                        <div className="text-[11px] font-bold text-slate-500">
                          Admin / Developer Notes
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed wrap-break-word">
                          {report.adminNotes ||
                            'No notes added yet. Click Edit to add developer handoff or resolution notes.'}
                        </p>
                        {report.status === 'done' && report.resolvedAt && (
                          <div className="text-[11px] text-emerald-700 font-semibold pt-1 tabular-nums">
                            Marked Done on {safeFormatDateTime(report.resolvedAt)}
                            {report.resolvedBy ? ` by ${report.resolvedBy}` : ''}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Metadata Grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-[11px] bg-white border border-slate-200 rounded-xl p-3">
                      <div>
                        <div className="text-slate-400 font-medium">Where</div>
                        <div className="font-semibold text-slate-800 wrap-break-word">
                          {report.locationLabel || report.source || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-medium">Source</div>
                        <div className="font-mono text-slate-800 wrap-break-word">
                          {report.source || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-medium">User</div>
                        <div className="font-semibold text-slate-800 break-all">
                          {report.userEmail || report.userRole || 'Guest'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-medium">Viewport</div>
                        <div className="font-mono text-slate-800 tabular-nums">
                          {report.viewport || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-medium">First Logged</div>
                        <div className="text-slate-800 tabular-nums">
                          {safeFormatDateTime(report.createdAt)}
                        </div>
                      </div>
                      <div>
                        <div className="text-slate-400 font-medium">Page URL</div>
                        <div className="font-mono text-slate-800 min-w-0 wrap-anywhere" title={report.pageUrl}>
                          {report.pageUrl || '—'}
                        </div>
                      </div>
                    </div>

                    {/* Raw Exception Block */}
                    {report.rawError && (
                      <div className="rounded-xl border border-slate-200 bg-slate-900 text-slate-100 p-3">
                        <div className="text-[10px] font-semibold text-slate-400 mb-1">
                          Raw Error / Stack Trace
                        </div>
                        <pre className="text-[11px] font-mono whitespace-pre-wrap wrap-break-word leading-relaxed max-h-44 overflow-y-auto">
                          {report.rawError}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-[105] flex items-center justify-center p-3 sm:p-4 bg-slate-950/60 backdrop-blur-sm"
          onClick={() => !savingForm && setModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="error-report-modal-title"
            className="w-full max-w-2xl max-h-[calc(100dvh-1.5rem)] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl text-slate-900"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <div>
                <div className="text-[11px] font-semibold text-[#245BFF]">
                  Developer Issue Tracking
                </div>
                <h3 id="error-report-modal-title" className="text-base font-bold text-slate-900">
                  {editingReport ? 'Edit Error Report' : 'Log New Error Report'}
                </h3>
              </div>
              <button
                type="button"
                disabled={savingForm}
                onClick={() => setModalOpen(false)}
                className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
                aria-label="Close error report modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveForm} className="p-6 space-y-4 text-xs">
              {formError && (
                <PopupMessageNotice
                  variant="error"
                  title="Check Required Fields"
                  message={formError}
                  onDismiss={() => setFormError(null)}
                />
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">
                    Issue Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={formState.title}
                    onChange={(e) => setFormState((p) => ({ ...p, title: e.target.value }))}
                    placeholder="e.g., Auth privilege mismatch on Admin login"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Severity</label>
                  <select
                    value={formState.severity}
                    onChange={(e) =>
                      setFormState((p) => ({
                        ...p,
                        severity: e.target.value as ErrorReportSeverity,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF]"
                  >
                    <option value="error">Error</option>
                    <option value="warning">Warning</option>
                    <option value="info">Info</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState((p) => ({
                        ...p,
                        status: e.target.value as ErrorReportStatus,
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF]"
                  >
                    <option value="open">Open</option>
                    <option value="in_progress">In Progress</option>
                    <option value="done">Done</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Where It Occurred
                  </label>
                  <input
                    type="text"
                    value={formState.locationLabel}
                    onChange={(e) =>
                      setFormState((p) => ({ ...p, locationLabel: e.target.value }))
                    }
                    placeholder="e.g., Sign In · Role Selection"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF]"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Error Code
                  </label>
                  <input
                    type="text"
                    value={formState.errorCode}
                    onChange={(e) => setFormState((p) => ({ ...p, errorCode: e.target.value }))}
                    placeholder="e.g., auth/privilege-conflict"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  What Happened (Technical Details for Developer) *
                </label>
                <textarea
                  rows={3}
                  required
                  value={formState.technicalDetails}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, technicalDetails: e.target.value }))
                  }
                  placeholder="Describe the exact technical behavior, failed endpoint/rule, or user scenario..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  How to Fix It *
                </label>
                <textarea
                  rows={3}
                  required
                  value={formState.howToFix}
                  onChange={(e) => setFormState((p) => ({ ...p, howToFix: e.target.value }))}
                  placeholder="Steps required by the developer or administrator to resolve this issue..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Plain-Language Message Shown to User
                </label>
                <input
                  type="text"
                  value={formState.userMessage}
                  onChange={(e) => setFormState((p) => ({ ...p, userMessage: e.target.value }))}
                  placeholder="Concise message shown in the user popup window..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF]"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Admin / Developer Notes
                </label>
                <textarea
                  rows={2}
                  value={formState.adminNotes}
                  onChange={(e) => setFormState((p) => ({ ...p, adminNotes: e.target.value }))}
                  placeholder="Tracking notes, commit hash, or developer response..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-[#245BFF]"
                />
              </div>

              <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={formState.reportedToDeveloper}
                  onChange={(e) =>
                    setFormState((p) => ({ ...p, reportedToDeveloper: e.target.checked }))
                  }
                  className="w-4 h-4 rounded border-slate-300 text-[#245BFF] focus:ring-[#245BFF]"
                />
                <span className="font-semibold text-slate-700">
                  Mark as reported to developer
                </span>
              </label>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  disabled={savingForm}
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingForm}
                  className="px-4 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingForm
                    ? 'Saving...'
                    : editingReport
                    ? 'Save Changes'
                    : 'Create Error Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Single Confirmation */}
      <ConfirmDialogModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Error Report"
        message={
          deleteTarget
            ? `Remove "${deleteTarget.title}" from the Admin Error Reports log? This cannot be undone.`
            : ''
        }
        confirmLabel="Delete Report"
        variant="danger"
        isProcessing={processingDelete}
        onConfirm={() => void handleConfirmDelete()}
        onClose={() => !processingDelete && setDeleteTarget(null)}
      />

      {/* Clear Done Confirmation */}
      <ConfirmDialogModal
        isOpen={confirmClearDone}
        title="Clear Completed Reports"
        message={`Delete all ${counts.done} error report(s) marked as Done from the log? Open and In Progress items will stay intact.`}
        confirmLabel="Clear Done"
        variant="warning"
        isProcessing={processingDelete}
        onConfirm={() => void handleConfirmClearDone()}
        onClose={() => !processingDelete && setConfirmClearDone(false)}
      />
    </div>
  );
};
