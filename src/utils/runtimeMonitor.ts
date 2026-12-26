import { isReloadUnderWay, isStaleDeployError, reloadOnceForNewVersion } from './staleDeployReload';
import {
  ActionableErrorDetails,
  RuntimeActionType,
  getActionableErrorDetails,
} from '../firebase/errors';
import { auth } from '../backend/compat/instances';
import { RUNTIME_ALERT_EVENT } from './safeHelpers';
import { redactSecretsInText } from './serverAuthGuard';
import { registerRuntimeErrorReport } from '../services/errorReportService';

export interface RuntimeAlert {
  id: string;
  severity: 'error' | 'warning' | 'info';
  title: string;
  locationLabel?: string;
  message: string;
  technicalDetails?: string;
  userTaskPrompt: string;
  actionType?: RuntimeActionType;
  actionLabel?: string;
  actionUrl?: string;
  source?: string;
  dedupeKey: string;
  timestamp: number;
  count: number;
}

type AlertListener = (alerts: RuntimeAlert[]) => void;

const MAX_ACTIVE_ALERTS = 3;
const DEDUPE_COOLDOWN_MS = 10_000;

let activeAlerts: RuntimeAlert[] = [];
const listeners = new Set<AlertListener>();
const recentAlertTimestamps = new Map<string, number>();

let isInitialized = false;
let isEmitting = false;
let cleanupFn: (() => void) | null = null;

function notifyListeners(): void {
  const snapshot = [...activeAlerts];
  listeners.forEach((cb) => {
    try {
      cb(snapshot);
    } catch {
      // Never let a subscriber crash the runtime monitor
    }
  });
}

export function getRuntimeAlerts(): RuntimeAlert[] {
  return [...activeAlerts];
}

export function subscribeRuntimeAlerts(cb: AlertListener): () => void {
  listeners.add(cb);
  try {
    cb([...activeAlerts]);
  } catch {
    // ignore initial notify errors
  }
  return () => {
    listeners.delete(cb);
  };
}

export function dismissRuntimeAlert(id: string): void {
  const before = activeAlerts.length;
  activeAlerts = activeAlerts.filter((a) => a.id !== id);
  if (activeAlerts.length !== before) {
    notifyListeners();
  }
}

export function dismissRuntimeAlertsByKey(dedupeKey: string): void {
  const before = activeAlerts.length;
  activeAlerts = activeAlerts.filter((a) => a.dedupeKey !== dedupeKey);
  if (activeAlerts.length !== before) {
    notifyListeners();
  }
}

export function clearRuntimeAlerts(): void {
  if (activeAlerts.length === 0) return;
  activeAlerts = [];
  notifyListeners();
}

export function isGenuineBrowserNoise(rawText: string): boolean {
  const text = String(rawText || '').trim().toLowerCase();
  if (!text) return true;

  // Bare cross-origin anonymous script error with zero actionable detail
  if (text === 'script error.' || text === 'script error') return true;

  return (
    text.includes('resizeobserver loop') ||
    text.includes('chrome-extension://') ||
    text.includes('moz-extension://') ||
    text.includes('safari-extension://') ||
    text.includes('ns_binding_aborted') ||
    text.includes('download the react devtools') ||
    text.includes('[vite]') ||
    text.includes('[hmr]') ||
    text.includes('cross-origin-opener-policy') ||
    text.includes('window.closed') ||
    (text.includes('webchannelconnection rpc') && !text.includes('quota') && !text.includes('permission'))
  );
}

function safeFormatConsoleArg(arg: unknown): string {
  if (arg instanceof Error) {
    return `${arg.name}: ${arg.message}`;
  }
  if (typeof arg === 'string') return arg;
  if (typeof arg === 'number' || typeof arg === 'boolean') return String(arg);
  if (arg === null || arg === undefined) return '';
  try {
    return JSON.stringify(arg);
  } catch {
    return String(arg);
  }
}

/**
 * Classifies runtime console warnings / errors into clear, actionable user instructions.
 */
export function classifyConsoleWarning(
  rawText: string,
  options?: { fromHandledLog?: boolean }
): ActionableErrorDetails | null {
  if (!rawText || isGenuineBrowserNoise(rawText)) return null;
  const lower = rawText.toLowerCase();
  const fromHandledLog = Boolean(options?.fromHandledLog);

  // React value/state warnings (e.g. NaN input, maximum update depth, duplicate keys)
  if (
    lower.includes('received `nan`') ||
    lower.includes('received nan') ||
    lower.includes('nan for the') ||
    lower.includes('maximum update depth') ||
    lower.includes('cannot update a component')
  ) {
    return {
      title: 'Please Check Your Inputs',
      locationLabel: 'React Component State / Form Field',
      message: 'One of the values on this page could not be updated. Please check your entries or refresh the page.',
      technicalDetails: `React runtime warning triggered: ${rawText.slice(0, 600)}`,
      userTaskPrompt: 'Inspect numeric inputs for NaN / empty coercion or setState loops during render.',
      severity: 'warning',
      actionType: 'reload',
      actionLabel: 'Refresh Page',
      dedupeKey: 'react-state-warning',
    };
  }

  // Quota exhaustion must always surface immediately even if logged via console.warn/error
  if (lower.includes('quota') || lower.includes('resource-exhausted')) {
    return getActionableErrorDetails(rawText);
  }

  // When triggered from a handled console.warn/error call, avoid escalating recoverable
  // auth/network/permission fallback logs into blocking full-screen modals.
  if (fromHandledLog) {
    return null;
  }

  // Browser Offline / Cloud Firestore reachability warnings
  if (
    lower.includes('could not reach cloud firestore backend') ||
    lower.includes('backend didn\'t respond') ||
    lower.includes('the client is offline') ||
    lower.includes('firestore connection')
  ) {
    return {
      title: 'Connection Slow or Offline',
      locationLabel: 'Network · Cloud Sync',
      message: 'Your internet connection is slow or offline right now. Please check your connection and try again.',
      technicalDetails: `Server reachability warning: ${rawText.slice(0, 600)}`,
      userTaskPrompt: 'Verify client internet connectivity and server reachability.',
      severity: 'warning',
      actionType: 'retry',
      actionLabel: 'Try Again',
      dedupeKey: 'network-offline',
    };
  }

  // YouTube IFrame / PostMessage / Playback Warnings
  if (
    lower.includes('youtube') ||
    (lower.includes('postmessage') && (lower.includes('yt') || lower.includes('player') || lower.includes('target origin')))
  ) {
    return {
      title: 'Video Playback Issue',
      locationLabel: 'Video / Live Stream Player · YouTube Embed',
      message: 'This video encountered a playback issue. Please try refreshing the page or opening it directly.',
      technicalDetails: `YouTube iframe / postMessage warning: ${rawText.slice(0, 600)}`,
      userTaskPrompt:
        'Use a valid YouTube Live share URL (youtube.com/live/ID or youtu.be/ID) and verify "Allow embedding" is enabled in YouTube Studio.',
      severity: 'warning',
      dedupeKey: 'youtube-embed-warning',
    };
  }

  // WebRTC / Camera / Mic warnings
  if (
    lower.includes('webrtc') ||
    lower.includes('rtcpeerconnection') ||
    lower.includes('getusermedia') ||
    lower.includes('getdisplaymedia') ||
    lower.includes('ice candidate')
  ) {
    return {
      title: 'Camera or Microphone Issue',
      locationLabel: 'Live Classroom · WebRTC Media',
      message: 'Your camera, microphone, or live stream connection needs permission or a quick retry.',
      technicalDetails: `WebRTC / media capture warning: ${rawText.slice(0, 600)}`,
      userTaskPrompt:
        'Verify browser camera/microphone permissions and HTTPS origin, or switch the session mode to YouTube Live.',
      severity: 'warning',
      dedupeKey: 'webrtc-media-warning',
    };
  }

  // Let getActionableErrorDetails recognize Firestore, Auth, Quota, Storage, Network codes
  if (
    lower.includes('permission-denied') ||
    lower.includes('insufficient permissions') ||
    lower.includes('unauthenticated') ||
    lower.includes('auth/') ||
    lower.includes('failed-precondition') ||
    lower.includes('invalid-argument') ||
    lower.includes('exceeds the maximum') ||
    lower.includes('failed to fetch') ||
    lower.includes('networkerror') ||
    lower.includes('firestore error') ||
    lower.includes('notallowederror')
  ) {
    return getActionableErrorDetails(rawText);
  }

  return null;
}

const CLOUDFLARE_REPORT_COOLDOWN_MS = 30_000;
const CLOUDFLARE_WORKER_ENDPOINT =
  'https://sportech-innovations-final.sportechinnovationsug.workers.dev/api/error-report';
const lastCloudflareReports = new Map<string, number>();

export function sendErrorReportToCloudflare(payload: {
  severity: 'error' | 'warning' | 'info';
  title: string;
  locationLabel?: string;
  message: string;
  userTaskPrompt?: string;
  source?: string;
  errorCode?: string;
  rawError?: string;
  dedupeKey?: string;
}): void {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
  if (payload.severity === 'info') return;

  const dedupeKey =
    payload.dedupeKey || `${payload.severity}:${payload.title}:${payload.message.slice(0, 60)}`;
  const now = Date.now();
  const prev = lastCloudflareReports.get(dedupeKey);
  if (prev && now - prev < CLOUDFLARE_REPORT_COOLDOWN_MS) return;
  lastCloudflareReports.set(dedupeKey, now);

  try {
    const safePageUrl = `${window.location.origin}${window.location.pathname}`;
    const body = JSON.stringify({
      timestamp: new Date(now).toISOString(),
      severity: payload.severity,
      title: redactSecretsInText(payload.title).slice(0, 200),
      locationLabel: redactSecretsInText(payload.locationLabel || payload.source || 'Sportech Workspace').slice(0, 160),
      message: redactSecretsInText(payload.message).slice(0, 500),
      userTaskPrompt: redactSecretsInText(payload.userTaskPrompt || '').slice(0, 300),
      source: payload.source || 'runtime',
      errorCode: payload.errorCode || undefined,
      rawError: payload.rawError ? redactSecretsInText(payload.rawError).slice(0, 800) : undefined,
      pageUrl: safePageUrl,
      viewport: `${window.innerWidth}x${window.innerHeight}`,
    });

    const host = window.location.hostname.toLowerCase();
    const endpoint =
      host.endsWith('.workers.dev') || host === 'sportech-innovations-final.sportechinnovationsug.workers.dev'
        ? '/api/error-report'
        : CLOUDFLARE_WORKER_ENDPOINT;

    const tokenPromise = auth?.currentUser
      ? auth.currentUser.getIdToken().catch(() => null)
      : Promise.resolve(null);

    void tokenPromise
      .then((idToken) => {
        const headers: Record<string, string> = {
          'Content-Type': 'application/json',
          'X-Sportech-Request': '1',
        };
        if (idToken) {
          headers.Authorization = `Bearer ${idToken}`;
        }
        return fetch(endpoint, {
          method: 'POST',
          headers,
          body,
          mode: endpoint.startsWith('http') ? 'cors' : 'same-origin',
          keepalive: true,
        });
      })
      .catch(() => {
        // Silently ignore telemetry transport errors so diagnostics never loop
      });
  } catch {
    // Never let diagnostic reporting throw
  }
}

export function reportRuntimeAlert(
  input: Omit<RuntimeAlert, 'id' | 'timestamp' | 'count' | 'dedupeKey'> & { dedupeKey?: string },
  rawDetails?: { errorCode?: string; rawError?: string }
): void {
  if (isEmitting) return;
  isEmitting = true;

  try {
    const now = Date.now();
    const dedupeKey =
      input.dedupeKey ||
      `${input.severity}:${input.title.toLowerCase()}:${input.message.slice(0, 80).toLowerCase()}`;

    const lastSeen = recentAlertTimestamps.get(dedupeKey);
    const existingIndex = activeAlerts.findIndex((a) => a.dedupeKey === dedupeKey);

    if (lastSeen && now - lastSeen < DEDUPE_COOLDOWN_MS && existingIndex >= 0) {
      activeAlerts[existingIndex] = {
        ...activeAlerts[existingIndex],
        timestamp: now,
        count: activeAlerts[existingIndex].count + 1,
      };
      notifyListeners();
      return;
    }

    recentAlertTimestamps.set(dedupeKey, now);

    const newAlert: RuntimeAlert = {
      id: existingIndex >= 0 ? activeAlerts[existingIndex].id : `alert_${now}_${Math.random().toString(36).slice(2, 7)}`,
      severity: input.severity,
      title: input.title,
      locationLabel: input.locationLabel,
      message: input.message,
      technicalDetails: input.technicalDetails,
      userTaskPrompt: input.userTaskPrompt,
      actionType: input.actionType,
      actionLabel: input.actionLabel,
      actionUrl: input.actionUrl,
      source: input.source,
      dedupeKey,
      timestamp: now,
      count: existingIndex >= 0 ? activeAlerts[existingIndex].count + 1 : 1,
    };

    if (existingIndex >= 0) {
      activeAlerts[existingIndex] = newAlert;
    } else {
      activeAlerts = [newAlert, ...activeAlerts].slice(0, MAX_ACTIVE_ALERTS);
    }

    sendErrorReportToCloudflare({
      severity: newAlert.severity,
      title: newAlert.title,
      locationLabel: newAlert.locationLabel,
      message: newAlert.message,
      userTaskPrompt: newAlert.userTaskPrompt,
      source: newAlert.source,
      errorCode: rawDetails?.errorCode,
      rawError: rawDetails?.rawError,
      dedupeKey,
    });

    if (newAlert.severity === 'error' || newAlert.severity === 'warning') {
      void registerRuntimeErrorReport({
        severity: newAlert.severity,
        title: newAlert.title,
        userMessage: newAlert.message,
        technicalDetails:
          input.technicalDetails ||
          rawDetails?.rawError ||
          newAlert.message,
        howToFix: newAlert.userTaskPrompt,
        locationLabel: newAlert.locationLabel,
        source: newAlert.source,
        errorCode: rawDetails?.errorCode,
        rawError: rawDetails?.rawError,
        actionUrl: newAlert.actionUrl,
        dedupeKey,
      });
    }

    notifyListeners();
  } finally {
    isEmitting = false;
  }
}

export function reportRuntimeError(
  error: unknown,
  fallback = 'A runtime issue was detected. Please check your input or connection and retry.',
  source = 'runtime'
): void {
  const details = getActionableErrorDetails(error, fallback);
  const errorCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : undefined;
  const rawError =
    error instanceof Error ? `${error.name}: ${error.message}` : typeof error === 'string' ? error : undefined;
  reportRuntimeAlert(
    {
      ...details,
      source,
    },
    { errorCode, rawError }
  );
}

export function initRuntimeMonitoring(): () => void {
  if (typeof window === 'undefined') {
    return () => {};
  }
  if (isInitialized && cleanupFn) {
    return cleanupFn;
  }
  isInitialized = true;

  const origConsoleError = console.error.bind(console);
  const origConsoleWarn = console.warn.bind(console);
  const origConsoleInfo = console.info.bind(console);

  const handleWindowError = (event: ErrorEvent) => {
    const candidate = event.error || event.message;
    const rawStr = safeFormatConsoleArg(candidate);
    if (!rawStr || isGenuineBrowserNoise(rawStr)) {
      event.preventDefault();
      return;
    }
    event.preventDefault();
    reportRuntimeError(
      candidate,
      'An unexpected runtime issue was safely caught. Your workspace remains active.',
      'window.error'
    );
  };

  const handleUnhandledRejection = (event: PromiseRejectionEvent) => {
    event.preventDefault();
    // A new version went live while this tab was open (e.g. a PDF button loading its code):
    // reload once to fetch it instead of reporting an error (task 9.10).
    if (isStaleDeployError(event.reason) && reloadOnceForNewVersion()) return;
    const rawStr = safeFormatConsoleArg(event.reason);
    if (!rawStr || isGenuineBrowserNoise(rawStr)) return;
    reportRuntimeError(
      event.reason,
      'A background task did not complete. Please verify your connection and retry.',
      'unhandledrejection'
    );
  };

  const handleOffline = () => {
    reportRuntimeAlert({
      severity: 'warning',
      title: 'You Are Currently Offline',
      locationLabel: 'Browser Network Status',
      message: 'No internet connection detected. Please reconnect before saving changes.',
      technicalDetails: 'Navigator reported offline status (window offline event).',
      userTaskPrompt: 'Verify user Wi-Fi or mobile data connectivity; queued error reports will flush when back online.',
      actionType: 'retry',
      actionLabel: 'Try Again',
      source: 'network',
      dedupeKey: 'network-offline',
    });
  };

  const handleOnline = () => {
    dismissRuntimeAlertsByKey('network-offline');
    reportRuntimeAlert({
      severity: 'info',
      title: 'Back Online',
      message: 'Your internet connection is restored.',
      userTaskPrompt: 'Connection restored.',
      actionType: 'retry',
      actionLabel: 'Refresh',
      source: 'network',
      dedupeKey: 'network-online-restored',
    });
  };

  const handleCspViolation = (event: SecurityPolicyViolationEvent) => {
    const blocked = String(event.blockedURI || '').trim();
    if (
      !blocked ||
      isGenuineBrowserNoise(blocked) ||
      blocked === 'inline' ||
      blocked === 'eval' ||
      blocked === 'about'
    ) {
      return;
    }
    // Log neutrally without interrupting user clicks with a global blocking popup;
    // embedded media players handle load/playback fallbacks directly inside their UI.
    origConsoleInfo('[Sportech Notice] Security policy blocked external subresource.', event.violatedDirective);
  };

  const handleCustomRuntimeAlert = (event: Event) => {
    const customEvent = event as CustomEvent<
      Partial<RuntimeAlert> & { errorCode?: string; rawError?: string }
    >;
    if (!customEvent?.detail?.message) return;
    reportRuntimeAlert(
      {
        severity: customEvent.detail.severity || 'warning',
        title: customEvent.detail.title || 'Notice',
        locationLabel: customEvent.detail.locationLabel,
        message: customEvent.detail.message,
        technicalDetails: customEvent.detail.technicalDetails,
        userTaskPrompt:
          customEvent.detail.userTaskPrompt || 'Inspect the error context and source module in Admin Panel.',
        actionType: customEvent.detail.actionType,
        actionLabel: customEvent.detail.actionLabel,
        actionUrl: customEvent.detail.actionUrl,
        source: customEvent.detail.source || 'app',
        dedupeKey: customEvent.detail.dedupeKey,
      },
      {
        errorCode: customEvent.detail.errorCode,
        rawError: customEvent.detail.rawError,
      }
    );
  };

  console.warn = (...args: unknown[]) => {
    origConsoleWarn(...args);
    if (isEmitting) return;
    const joined = args.map(safeFormatConsoleArg).filter(Boolean).join(' ');
    const classified = classifyConsoleWarning(joined, { fromHandledLog: true });
    if (classified) {
      reportRuntimeAlert(
        {
          ...classified,
          source: 'console.warn',
        },
        { rawError: joined.slice(0, 800) }
      );
    }
  };

  console.error = (...args: unknown[]) => {
    if (isEmitting) return;
    const firstErr = args.find((a) => a instanceof Error);
    const joined = args.map(safeFormatConsoleArg).filter(Boolean).join(' ');
    if (!joined || isGenuineBrowserNoise(joined)) return;
    // The page is already reloading to fetch the new version: not an error worth reporting.
    if (isReloadUnderWay() && isStaleDeployError(joined)) return;

    // Log neutrally via console.info so caught/handled exceptions do not pop up in the Error Log
    origConsoleInfo('[Sportech Notice]', joined.slice(0, 220));

    const classified = classifyConsoleWarning(joined, { fromHandledLog: true });
    if (classified) {
      reportRuntimeAlert(
        {
          ...classified,
          source: 'console.error',
        },
        { rawError: joined.slice(0, 800) }
      );
      return;
    }

    // Only surface un-caught React/fatal errors passed directly as Error instances that aren't already handled auth/firestore codes
    if (firstErr && !String((firstErr as { code?: unknown }).code || '').trim()) {
      reportRuntimeError(
        firstErr,
        'Something went wrong while updating the page. Please try again.',
        'console.error'
      );
    }
  };

  window.addEventListener('error', handleWindowError);
  window.addEventListener('unhandledrejection', handleUnhandledRejection);
  window.addEventListener('offline', handleOffline);
  window.addEventListener('online', handleOnline);
  window.addEventListener('securitypolicyviolation', handleCspViolation as EventListener);
  window.addEventListener(RUNTIME_ALERT_EVENT, handleCustomRuntimeAlert);

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    handleOffline();
  }

  cleanupFn = () => {
    console.warn = origConsoleWarn;
    console.error = origConsoleError;
    window.removeEventListener('error', handleWindowError);
    window.removeEventListener('unhandledrejection', handleUnhandledRejection);
    window.removeEventListener('offline', handleOffline);
    window.removeEventListener('online', handleOnline);
    window.removeEventListener('securitypolicyviolation', handleCspViolation as EventListener);
    window.removeEventListener(RUNTIME_ALERT_EVENT, handleCustomRuntimeAlert);
    isInitialized = false;
    cleanupFn = null;
  };

  return cleanupFn;
}
