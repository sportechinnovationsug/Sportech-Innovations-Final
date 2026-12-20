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

// Approved palette (task 3.5e): white notice with a coloured left edge.
// Signal Red for errors, black for warnings, Pitch Green for success,
// Sportech Blue for information.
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
    container: 'border-l-[#D21F2B]',
    iconWell: 'bg-[#D21F2B]/10 text-[#D21F2B]',
    title: 'text-black',
    text: 'text-[#3A3B40]',
    nextStep: 'text-black border-[#EDEDE7]',
    dismissBtn: 'text-[#5E6168] hover:text-black hover:bg-[#F7F7F2]',
    Icon: AlertCircle,
  },
  warning: {
    container: 'border-l-black',
    iconWell: 'bg-black/[0.06] text-black',
    title: 'text-black',
    text: 'text-[#3A3B40]',
    nextStep: 'text-black border-[#EDEDE7]',
    dismissBtn: 'text-[#5E6168] hover:text-black hover:bg-[#F7F7F2]',
    Icon: AlertTriangle,
  },
  success: {
    container: 'border-l-[#10803F]',
    iconWell: 'bg-[#10803F]/10 text-[#0D7036]',
    title: 'text-black',
    text: 'text-[#3A3B40]',
    nextStep: 'text-black border-[#EDEDE7]',
    dismissBtn: 'text-[#5E6168] hover:text-black hover:bg-[#F7F7F2]',
    Icon: CheckCircle2,
  },
  info: {
    container: 'border-l-[#245BFF]',
    iconWell: 'bg-[#245BFF]/10 text-[#245BFF]',
    title: 'text-black',
    text: 'text-[#3A3B40]',
    nextStep: 'text-black border-[#EDEDE7]',
    dismissBtn: 'text-[#5E6168] hover:text-black hover:bg-[#F7F7F2]',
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
      className={`rounded-[12px] bg-white border border-[#E6E6E0] border-l-4 p-3.5 flex items-start gap-3 shadow-[0_1px_2px_rgba(0,0,0,0.05)] transition-opacity duration-150 ${styles.container} ${className}`}
    >
      <div
        className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${styles.iconWell}`}
      >
        <Icon className="w-4 h-4" />
      </div>

      <div className="flex-1 min-w-0">
        {(title || locationLabel) && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {title && (
              <span className={`text-[14px] font-bold leading-snug ${styles.title}`}>
                {title}
              </span>
            )}
            {title && locationLabel && (
              <span className="text-[12px] text-[#5E6168]" aria-hidden="true">·</span>
            )}
            {locationLabel && (
              <span className="text-[12px] font-semibold text-[#5E6168]">
                {locationLabel}
              </span>
            )}
          </div>
        )}
        <p
          className={`text-[13px] leading-relaxed wrap-break-word ${
            title || locationLabel ? 'mt-0.5' : ''
          } ${styles.text}`}
        >
          {message}
        </p>
        {nextStep && (
          <p
            className={`mt-2 pt-2 border-t text-[12px] font-semibold leading-relaxed ${styles.nextStep}`}
          >
            {nextStep}
          </p>
        )}
      </div>

      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className={`-m-1 w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40 ${styles.dismissBtn}`}
          aria-label="Dismiss message"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
};
