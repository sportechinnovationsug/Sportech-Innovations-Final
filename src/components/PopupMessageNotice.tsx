import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';

export type PopupNoticeVariant = 'error' | 'warning' | 'success' | 'info';

interface PopupMessageNoticeProps {
  variant?: PopupNoticeVariant;
  title?: string;
  locationLabel?: string;
  message: string;
  nextStep?: string;
  onDismiss?: () => void;
  className?: string;
}

const VARIANT_STYLES: Record<
  PopupNoticeVariant,
  {
    container: string;
    iconWell: string;
    title: string;
    text: string;
    nextStep: string;
    dismissBtn: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  error: {
    container: 'bg-red-50/85 border-red-200/90 text-red-950',
    iconWell: 'bg-white text-[#D92D20] border-red-200/90',
    title: 'text-red-950',
    text: 'text-red-900/90',
    nextStep: 'text-red-800 border-red-200/70',
    dismissBtn: 'text-red-600 hover:text-red-900 hover:bg-red-100/80',
    Icon: AlertCircle,
  },
  warning: {
    container: 'bg-amber-50/85 border-amber-200/90 text-amber-950',
    iconWell: 'bg-white text-amber-600 border-amber-200/90',
    title: 'text-amber-950',
    text: 'text-amber-900/90',
    nextStep: 'text-amber-800 border-amber-200/70',
    dismissBtn: 'text-amber-700 hover:text-amber-950 hover:bg-amber-100/80',
    Icon: AlertTriangle,
  },
  success: {
    container: 'bg-emerald-50/90 border-emerald-200/90 text-emerald-950',
    iconWell: 'bg-white text-[#16803C] border-emerald-200/90',
    title: 'text-emerald-950',
    text: 'text-emerald-900/90',
    nextStep: 'text-emerald-800 border-emerald-200/70',
    dismissBtn: 'text-emerald-700 hover:text-emerald-950 hover:bg-emerald-100/80',
    Icon: CheckCircle2,
  },
  info: {
    container: 'bg-blue-50/85 border-blue-200/90 text-slate-900',
    iconWell: 'bg-white text-[#245BFF] border-blue-200/90',
    title: 'text-slate-900',
    text: 'text-slate-700',
    nextStep: 'text-slate-600 border-blue-200/70',
    dismissBtn: 'text-slate-500 hover:text-slate-900 hover:bg-blue-100/70',
    Icon: Info,
  },
};

export const PopupMessageNotice: React.FC<PopupMessageNoticeProps> = ({
  variant = 'error',
  title,
  locationLabel,
  message,
  nextStep,
  onDismiss,
  className = '',
}) => {
  const styles = VARIANT_STYLES[variant];
  const { Icon } = styles;

  return (
    <div
      role={variant === 'error' || variant === 'warning' ? 'alert' : 'status'}
      className={`rounded-xl border p-3.5 flex items-start gap-3 transition-opacity duration-150 ${styles.container} ${className}`}
    >
      <div
        className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 shadow-2xs ${styles.iconWell}`}
      >
        <Icon className="w-4 h-4" />
      </div>

      <div className="flex-1 min-w-0">
        {(title || locationLabel) && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {title && (
              <span className={`text-xs font-bold leading-snug ${styles.title}`}>
                {title}
              </span>
            )}
            {title && locationLabel && (
              <span className="text-[11px] opacity-60" aria-hidden="true">·</span>
            )}
            {locationLabel && (
              <span className="text-[11px] font-semibold opacity-85">
                {locationLabel}
              </span>
            )}
          </div>
        )}
        <p
          className={`text-xs leading-relaxed wrap-break-word ${
            title || locationLabel ? 'mt-0.5' : ''
          } ${styles.text}`}
        >
          {message}
        </p>
        {nextStep && (
          <p
            className={`mt-2 pt-2 border-t text-[11px] font-medium leading-relaxed ${styles.nextStep}`}
          >
            {nextStep}
          </p>
        )}
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className={`p-1 rounded-lg transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${styles.dismissBtn}`}
          aria-label="Dismiss message"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
