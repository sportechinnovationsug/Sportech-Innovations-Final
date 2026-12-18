import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
  writeBatch,
} from '../backend/compat/firestore';
import { auth, db } from '../backend/compat/instances';
import {
  ErrorReportSeverity,
  ErrorReportStatus,
  SystemErrorReport,
} from '../types';
import { safeParseJson, safeStorageGet, safeStorageSet } from '../utils/safeHelpers';
import { redactSecretsInText } from '../utils/serverAuthGuard';

const ERROR_REPORTS_COLLECTION = 'error_reports';
const PENDING_QUEUE_KEY = 'sportech_pending_error_reports_queue';
const CACHE_KEY = 'sportech_error_reports_cache';
const MAX_LOCAL_ITEMS = 120;

function truncateStr(val: unknown, max: number): string {
  if (val === null || val === undefined) return '';
  return String(val).slice(0, max);
}

function sanitizeRawText(raw?: string): string | undefined {
  if (!raw) return undefined;
  const cleaned = String(raw).replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]');
  return redactSecretsInText(cleaned).slice(0, 2000);
}

function readLocalArray(key: string): SystemErrorReport[] {
  const raw = safeStorageGet(key);
  if (!raw) return [];
  const parsed = safeParseJson<SystemErrorReport[]>(raw, []);
  return Array.isArray(parsed) ? parsed : [];
}

function writeLocalArray(key: string, items: SystemErrorReport[]): void {
  const safeItems = items.slice(0, MAX_LOCAL_ITEMS).map((item) => {
    const { userEmail: _omittedEmail, ...rest } = item;
    return {
      ...rest,
      rawError: sanitizeRawText(rest.rawError),
    };
  });
  safeStorageSet(key, JSON.stringify(safeItems));
}

function sortReportsNewestFirst(list: SystemErrorReport[]): SystemErrorReport[] {
  return [...list].sort((a, b) => {
    const tA = b.updatedAt || b.createdAt || '';
    const tB = a.updatedAt || a.createdAt || '';
    return tA.localeCompare(tB);
  });
}

function buildValidCreateDoc(report: SystemErrorReport): Record<string, unknown> {
  const out: Record<string, unknown> = {
    id: report.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128),
    title: truncateStr(report.title || 'Application Notice', 200),
    severity: report.severity === 'error' || report.severity === 'info' ? report.severity : 'warning',
    status: report.status === 'in_progress' || report.status === 'done' ? report.status : 'open',
    userMessage: truncateStr(report.userMessage || '', 1000),
    technicalDetails: truncateStr(report.technicalDetails || report.userMessage || 'No details provided', 3000),
    howToFix: truncateStr(report.howToFix || 'Inspect source and reproduce in development.', 2000),
    occurrenceCount: Math.max(1, Math.min(100000, Math.round(report.occurrenceCount || 1))),
    createdAt: truncateStr(report.createdAt || new Date().toISOString(), 64),
    updatedAt: truncateStr(report.updatedAt || new Date().toISOString(), 64),
  };

  if (report.locationLabel) out.locationLabel = truncateStr(report.locationLabel, 200);
  if (report.source) out.source = truncateStr(report.source, 120);
  if (report.errorCode) out.errorCode = truncateStr(report.errorCode, 120);
  if (report.rawError) out.rawError = truncateStr(report.rawError, 2000);
  if (report.actionUrl) out.actionUrl = truncateStr(report.actionUrl, 500);
  if (report.pageUrl) out.pageUrl = truncateStr(report.pageUrl, 500);
  if (report.userRole) out.userRole = truncateStr(report.userRole, 40);
  if (report.userEmail) out.userEmail = truncateStr(report.userEmail, 150);
  if (report.userId) out.userId = truncateStr(report.userId, 128);
  if (report.viewport) out.viewport = truncateStr(report.viewport, 40);
  if (report.dedupeKey) out.dedupeKey = truncateStr(report.dedupeKey, 200);

  return out;
}

type ErrorReportListener = () => void;
const reportListeners = new Set<ErrorReportListener>();

export function subscribeErrorReportChanges(cb: ErrorReportListener): () => void {
  reportListeners.add(cb);
  return () => {
    reportListeners.delete(cb);
  };
}

function notifyReportListeners(): void {
  reportListeners.forEach((cb) => {
    try {
      cb();
    } catch {
      // Never allow listener errors to propagate
    }
  });
}

export interface RegisterRuntimeErrorInput {
  severity: ErrorReportSeverity;
  title: string;
  userMessage: string;
  technicalDetails: string;
  howToFix: string;
  locationLabel?: string;
  source?: string;
  errorCode?: string;
  rawError?: string;
  actionUrl?: string;
  dedupeKey?: string;
}

const recentReportIds = new Map<string, { id: string; count: number; timestamp: number }>();
const REPORT_AGGREGATION_WINDOW_MS = 120_000;

/**
 * Automatically registers a caught runtime error, warning, or exception into Firestore
 * (and local queue fallback if offline/blocked) without ever throwing or looping.
 */
export async function registerRuntimeErrorReport(
  input: RegisterRuntimeErrorInput
): Promise<void> {
  if (typeof window === 'undefined') return;
  if (input.severity === 'info') return;

  const nowIso = new Date().toISOString();
  const nowMs = Date.now();
  const dedupeKey = truncateStr(
    input.dedupeKey || `${input.severity}:${input.title}:${input.locationLabel || input.source || 'app'}`,
    200
  );

  const recent = recentReportIds.get(dedupeKey);
  if (recent && nowMs - recent.timestamp < REPORT_AGGREGATION_WINDOW_MS) {
    recent.count += 1;
    recent.timestamp = nowMs;

    // Update local queue/cache count quietly
    const queue = readLocalArray(PENDING_QUEUE_KEY);
    const qIdx = queue.findIndex((item) => item.id === recent.id);
    if (qIdx >= 0) {
      queue[qIdx] = {
        ...queue[qIdx],
        occurrenceCount: recent.count,
        updatedAt: nowIso,
      };
      writeLocalArray(PENDING_QUEUE_KEY, queue);
    }
    const cacheList = readLocalArray(CACHE_KEY);
    const cIdx = cacheList.findIndex((item) => item.id === recent.id);
    if (cIdx >= 0) {
      cacheList[cIdx] = {
        ...cacheList[cIdx],
        occurrenceCount: recent.count,
        updatedAt: nowIso,
      };
      writeLocalArray(CACHE_KEY, cacheList);
    }
    notifyReportListeners();
    return;
  }

  const reportId = `err_${nowMs.toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  recentReportIds.set(dedupeKey, { id: reportId, count: 1, timestamp: nowMs });

  const currentUser = auth.currentUser;
  const report: SystemErrorReport = {
    id: reportId,
    title: truncateStr(input.title || 'Application Notice', 200),
    severity: input.severity,
    status: 'open',
    userMessage: truncateStr(input.userMessage || '', 1000),
    technicalDetails: truncateStr(
      input.technicalDetails || input.rawError || input.userMessage || 'Runtime issue captured.',
      3000
    ),
    howToFix: truncateStr(
      input.howToFix || 'Review location, raw error, and steps in the Admin Panel.',
      2000
    ),
    locationLabel: input.locationLabel ? truncateStr(input.locationLabel, 200) : undefined,
    source: input.source ? truncateStr(input.source, 120) : undefined,
    errorCode: input.errorCode ? truncateStr(input.errorCode, 120) : undefined,
    rawError: sanitizeRawText(input.rawError),
    actionUrl: input.actionUrl ? truncateStr(input.actionUrl, 500) : undefined,
    pageUrl: truncateStr(`${window.location.origin}${window.location.pathname}`, 500),
    userRole: currentUser ? 'authenticated' : 'guest',
    userId: currentUser?.uid ? truncateStr(currentUser.uid, 128) : undefined,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    occurrenceCount: 1,
    dedupeKey,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  // Strip userEmail before caching in browser localStorage; include email only on remote admin write
  const localSafeReport: SystemErrorReport = { ...report };
  delete (localSafeReport as { userEmail?: string }).userEmail;
  if (currentUser?.email) {
    report.userEmail = truncateStr(currentUser.email, 150);
  }

  // Always enqueue locally first so nothing is lost if offline or during page transition
  const pendingQueue = readLocalArray(PENDING_QUEUE_KEY);
  writeLocalArray(PENDING_QUEUE_KEY, [localSafeReport, ...pendingQueue]);

  const cacheList = readLocalArray(CACHE_KEY);
  writeLocalArray(CACHE_KEY, [localSafeReport, ...cacheList]);
  notifyReportListeners();

  try {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      return;
    }
    const payload = buildValidCreateDoc(report);
    await setDoc(doc(db, ERROR_REPORTS_COLLECTION, report.id), payload);

    // Synced successfully -> remove from pending queue
    const remainingQueue = readLocalArray(PENDING_QUEUE_KEY).filter((item) => item.id !== report.id);
    writeLocalArray(PENDING_QUEUE_KEY, remainingQueue);
  } catch {
    // Keep safely in PENDING_QUEUE_KEY for flushQueuedErrorReports(); NEVER throw or console.error
  }
}

export const errorReportService = {
  getQueuedCount(): number {
    return readLocalArray(PENDING_QUEUE_KEY).length;
  },

  getCachedAndQueuedReports(): SystemErrorReport[] {
    const pending = readLocalArray(PENDING_QUEUE_KEY);
    const cached = readLocalArray(CACHE_KEY);
    const mergedMap = new Map<string, SystemErrorReport>();
    cached.forEach((c) => mergedMap.set(c.id, c));
    pending.forEach((p) => {
      if (!mergedMap.has(p.id)) mergedMap.set(p.id, p);
    });
    return sortReportsNewestFirst(Array.from(mergedMap.values()));
  },

  async flushQueuedReports(): Promise<number> {
    const queue = readLocalArray(PENDING_QUEUE_KEY);
    if (queue.length === 0) return 0;

    const remaining: SystemErrorReport[] = [];
    let synced = 0;

    for (const item of queue) {
      try {
        const payload = buildValidCreateDoc({ ...item, status: 'open' });
        await setDoc(doc(db, ERROR_REPORTS_COLLECTION, String(payload.id)), payload);
        synced += 1;
      } catch {
        remaining.push(item);
      }
    }

    writeLocalArray(PENDING_QUEUE_KEY, remaining);
    return synced;
  },

  async getAllReports(): Promise<SystemErrorReport[]> {
    await this.flushQueuedReports();
    const pending = readLocalArray(PENDING_QUEUE_KEY);

    try {
      const snap = await getDocs(collection(db, ERROR_REPORTS_COLLECTION));
      const remote = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as SystemErrorReport);

      const mergedMap = new Map<string, SystemErrorReport>();
      remote.forEach((r) => mergedMap.set(r.id, r));
      pending.forEach((p) => {
        if (!mergedMap.has(p.id)) mergedMap.set(p.id, p);
      });

      const sorted = sortReportsNewestFirst(Array.from(mergedMap.values()));
      writeLocalArray(CACHE_KEY, sorted);
      return sorted;
    } catch {
      return this.getCachedAndQueuedReports();
    }
  },

  async createReport(input: {
    title: string;
    severity: ErrorReportSeverity;
    status?: ErrorReportStatus;
    userMessage: string;
    technicalDetails: string;
    howToFix: string;
    locationLabel?: string;
    errorCode?: string;
    adminNotes?: string;
    reportedToDeveloper?: boolean;
  }): Promise<SystemErrorReport> {
    const nowIso = new Date().toISOString();
    const id = `err_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const currentUser = auth.currentUser;

    const report: SystemErrorReport = {
      id,
      title: truncateStr(input.title.trim(), 200),
      severity: input.severity,
      status: input.status || 'open',
      userMessage: truncateStr(input.userMessage.trim(), 1000),
      technicalDetails: truncateStr(input.technicalDetails.trim(), 3000),
      howToFix: truncateStr(input.howToFix.trim(), 2000),
      locationLabel: input.locationLabel?.trim() ? truncateStr(input.locationLabel.trim(), 200) : undefined,
      source: 'Admin Manual Entry',
      errorCode: input.errorCode?.trim() ? truncateStr(input.errorCode.trim(), 120) : undefined,
      userRole: 'admin',
      userEmail: currentUser?.email ? truncateStr(currentUser.email, 150) : undefined,
      userId: currentUser?.uid ? truncateStr(currentUser.uid, 128) : undefined,
      occurrenceCount: 1,
      adminNotes: input.adminNotes?.trim() ? truncateStr(input.adminNotes.trim(), 3000) : undefined,
      reportedToDeveloper: Boolean(input.reportedToDeveloper),
      reportedToDeveloperAt: input.reportedToDeveloper ? nowIso : undefined,
      resolvedAt: input.status === 'done' ? nowIso : undefined,
      resolvedBy: input.status === 'done' ? currentUser?.email || 'Admin' : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const payload: Record<string, unknown> = {
      ...buildValidCreateDoc(report),
    };
    if (report.adminNotes) payload.adminNotes = report.adminNotes;
    if (report.reportedToDeveloper !== undefined) payload.reportedToDeveloper = report.reportedToDeveloper;
    if (report.reportedToDeveloperAt) payload.reportedToDeveloperAt = report.reportedToDeveloperAt;
    if (report.resolvedAt) payload.resolvedAt = report.resolvedAt;
    if (report.resolvedBy) payload.resolvedBy = report.resolvedBy;

    await setDoc(doc(db, ERROR_REPORTS_COLLECTION, id), payload);

    const cached = readLocalArray(CACHE_KEY);
    writeLocalArray(CACHE_KEY, sortReportsNewestFirst([report, ...cached]));
    notifyReportListeners();
    return report;
  },

  async updateReport(
    id: string,
    existingReport: SystemErrorReport,
    updates: Partial<SystemErrorReport>
  ): Promise<SystemErrorReport> {
    const nowIso = new Date().toISOString();
    const currentUser = auth.currentUser;
    const nextStatus = updates.status ?? existingReport.status;

    const merged: SystemErrorReport = {
      ...existingReport,
      ...updates,
      id: existingReport.id,
      createdAt: existingReport.createdAt,
      updatedAt: nowIso,
      title: truncateStr((updates.title ?? existingReport.title).trim(), 200),
      userMessage: truncateStr((updates.userMessage ?? existingReport.userMessage).trim(), 1000),
      technicalDetails: truncateStr(
        (updates.technicalDetails ?? existingReport.technicalDetails).trim(),
        3000
      ),
      howToFix: truncateStr((updates.howToFix ?? existingReport.howToFix).trim(), 2000),
      status: nextStatus,
      resolvedAt:
        nextStatus === 'done'
          ? updates.resolvedAt || existingReport.resolvedAt || nowIso
          : undefined,
      resolvedBy:
        nextStatus === 'done'
          ? updates.resolvedBy || existingReport.resolvedBy || currentUser?.email || 'Admin'
          : undefined,
      reportedToDeveloperAt: updates.reportedToDeveloper
        ? updates.reportedToDeveloperAt || existingReport.reportedToDeveloperAt || nowIso
        : existingReport.reportedToDeveloperAt,
    };

    const firestorePayload: Record<string, unknown> = {
      ...buildValidCreateDoc(merged),
    };
    if (merged.adminNotes) firestorePayload.adminNotes = truncateStr(merged.adminNotes, 3000);
    if (merged.reportedToDeveloper !== undefined) {
      firestorePayload.reportedToDeveloper = Boolean(merged.reportedToDeveloper);
    }
    if (merged.reportedToDeveloperAt) {
      firestorePayload.reportedToDeveloperAt = truncateStr(merged.reportedToDeveloperAt, 64);
    }
    if (merged.resolvedAt) firestorePayload.resolvedAt = truncateStr(merged.resolvedAt, 64);
    if (merged.resolvedBy) firestorePayload.resolvedBy = truncateStr(merged.resolvedBy, 150);

    await setDoc(doc(db, ERROR_REPORTS_COLLECTION, id), firestorePayload);

    const cached = readLocalArray(CACHE_KEY).map((item) => (item.id === id ? merged : item));
    writeLocalArray(CACHE_KEY, sortReportsNewestFirst(cached));
    notifyReportListeners();
    return merged;
  },

  async markStatus(
    report: SystemErrorReport,
    status: ErrorReportStatus
  ): Promise<SystemErrorReport> {
    const nowIso = new Date().toISOString();
    const resolvedBy = auth.currentUser?.email || 'Admin';
    return this.updateReport(report.id, report, {
      status,
      resolvedAt: status === 'done' ? nowIso : undefined,
      resolvedBy: status === 'done' ? resolvedBy : undefined,
    });
  },

  async markReportedToDeveloper(report: SystemErrorReport): Promise<SystemErrorReport> {
    const nowIso = new Date().toISOString();
    return this.updateReport(report.id, report, {
      reportedToDeveloper: true,
      reportedToDeveloperAt: nowIso,
      status: report.status === 'open' ? 'in_progress' : report.status,
    });
  },

  async deleteReport(id: string): Promise<void> {
    await deleteDoc(doc(db, ERROR_REPORTS_COLLECTION, id)).catch((err) => {
      const code = String((err as { code?: string })?.code || '');
      if (!code.includes('not-found')) throw err;
    });
    writeLocalArray(
      PENDING_QUEUE_KEY,
      readLocalArray(PENDING_QUEUE_KEY).filter((item) => item.id !== id)
    );
    writeLocalArray(
      CACHE_KEY,
      readLocalArray(CACHE_KEY).filter((item) => item.id !== id)
    );
    notifyReportListeners();
  },

  async deleteMultipleReports(ids: string[]): Promise<void> {
    if (ids.length === 0) return;
    const idSet = new Set(ids);

    // Batch delete up to 400 at a time
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 400) {
      chunks.push(ids.slice(i, i + 400));
    }
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      chunk.forEach((rid) => batch.delete(doc(db, ERROR_REPORTS_COLLECTION, rid)));
      await batch.commit();
    }

    writeLocalArray(
      PENDING_QUEUE_KEY,
      readLocalArray(PENDING_QUEUE_KEY).filter((item) => !idSet.has(item.id))
    );
    writeLocalArray(
      CACHE_KEY,
      readLocalArray(CACHE_KEY).filter((item) => !idSet.has(item.id))
    );
    notifyReportListeners();
  },
};
