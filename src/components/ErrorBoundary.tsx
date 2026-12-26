import { Component, ErrorInfo, ReactNode } from 'react';
import {
  AlertTriangle,
  Home,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { getActionableErrorDetails } from '../firebase/errors';
import { sendErrorReportToCloudflare } from '../utils/runtimeMonitor';
import { registerRuntimeErrorReport } from '../services/errorReportService';
import { clearSportechOfflineCaches, safeStorageRemove } from '../utils/safeHelpers';
import { isStaleDeployError, reloadOnceForNewVersion } from '../utils/staleDeployReload';

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
  resetKey?: string;
}

interface State {
  hasError: boolean;
  error: Error | null;
  cacheClearedCount: number | null;
  /** A new site version went live; the page is reloading to fetch it (task 9.10). */
  updating?: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    cacheClearedCount: null,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public componentDidUpdate(prevProps: Props) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false, error: null, cacheClearedCount: null });
    }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // A new version went live while this tab was open: reload once instead of showing an error.
    if (isStaleDeployError(error) && reloadOnceForNewVersion()) {
      this.setState({ updating: true });
      return;
    }
    console.info('View exception safely contained:', error?.message || 'render exception');
    const details = getActionableErrorDetails(
      error,
      'This section could not be displayed right now. Please refresh or return to Home.'
    );
    const rawStack = `${error?.name || 'Error'}: ${error?.message || ''}\n${errorInfo?.componentStack || ''}`.slice(0, 1600);
    const dedupeKey = `render:${error?.message?.slice(0, 50) || 'crash'}`;

    sendErrorReportToCloudflare({
      severity: 'error',
      title: details.title,
      locationLabel: details.locationLabel || 'React View Render',
      message: details.message,
      userTaskPrompt: details.userTaskPrompt,
      source: 'ErrorBoundary',
      rawError: rawStack.slice(0, 800),
      dedupeKey,
    });

    void registerRuntimeErrorReport({
      severity: 'error',
      title: details.title || 'Page Display Interruption',
      userMessage: details.message,
      technicalDetails:
        details.technicalDetails ||
        `React ErrorBoundary caught render crash: ${error?.name || 'Error'}: ${error?.message || ''}`,
      howToFix:
        details.userTaskPrompt ||
        'Inspect component stack in Raw Error, check null/undefined props, and fix the crashing component.',
      locationLabel: details.locationLabel || 'React View Render',
      source: 'ErrorBoundary',
      rawError: rawStack,
      actionUrl: details.actionUrl,
      dedupeKey,
    });
  }

  private handleRetryView = () => {
    // A missing code file stays missing until the page itself is loaded again.
    if (isStaleDeployError(this.state.error)) {
      this.handleReload();
      return;
    }
    this.setState({ hasError: false, error: null, cacheClearedCount: null });
  };

  private handleReload = () => {
    this.setState({ hasError: false, error: null, cacheClearedCount: null });
    window.location.reload();
  };

  private handleGoHome = () => {
    safeStorageRemove('sportech_active_service');
    this.setState({ hasError: false, error: null, cacheClearedCount: null });
    window.location.href = '/';
  };

  private handleClearCache = () => {
    const count = clearSportechOfflineCaches();
    this.setState({ cacheClearedCount: count });
  };

  public render() {
    if (this.state.hasError) {
      if (this.state.updating) {
        return (
          <div role="status" className="min-h-[55vh] flex items-center justify-center p-6 text-slate-700 text-sm font-medium">
            Loading the latest version of Sportech…
          </div>
        );
      }
      if (this.props.fallback) {
        return this.props.fallback;
      }

      const details = getActionableErrorDetails(
        this.state.error,
        'This section could not be displayed right now. Please refresh the page or return to Home.'
      );

      return (
        <div className="min-h-[55vh] flex items-center justify-center p-4 sm:p-8 text-slate-900">
          <div className="w-full max-w-md bg-white rounded-2xl shadow-[0_24px_64px_-12px_rgba(15,23,42,0.18)] ring-1 ring-slate-900/10 overflow-hidden">
            {/* Header */}
            <div className="px-6 pt-6 pb-4 border-b border-slate-100 flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 ring-1 ring-amber-200/80 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div className="min-w-0 pt-0.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                  <span>Sportech Education</span>
                  <span aria-hidden="true">·</span>
                  <span className="text-amber-700">View Recovery</span>
                </div>
                <h2 className="text-base font-bold text-slate-900 tracking-tight leading-snug mt-1">
                  {details.title || 'Page Refresh Needed'}
                </h2>
              </div>
            </div>

            {/* Body */}
            <div className="px-6 py-5 space-y-3">
              <p className="text-sm text-slate-700 leading-relaxed">
                {details.message}
              </p>

              {this.state.cacheClearedCount !== null && (
                <p className="text-xs text-[#16803C] font-semibold">
                  Cleared {this.state.cacheClearedCount} offline cache item(s). Click Retry View or Reload to continue.
                </p>
              )}
            </div>

            {/* Footer */}
            <div className="px-6 py-4 bg-slate-50/75 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={this.handleClearCache}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear Cache</span>
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 font-semibold text-xs inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Home className="w-3.5 h-3.5" />
                <span>Home</span>
              </button>
              <button
                type="button"
                onClick={this.props.resetKey ? this.handleRetryView : this.handleReload}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold text-xs inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>{this.props.resetKey ? 'Retry View' : 'Reload App'}</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
