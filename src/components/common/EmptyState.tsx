import React from 'react';

/**
 * Shared "nothing here yet" message in the approved design (task 3.5e):
 * an icon in a soft circle, one short title, one sentence, and at most one
 * button. `tone="onColor"` is for blue or dark backgrounds.
 */
interface EmptyStateProps {
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
  title: string;
  message?: React.ReactNode;
  /** Optional single action, e.g. "Register interest". */
  actionLabel?: string;
  onAction?: () => void;
  /** Extra content under the message (e.g. several admin-only buttons). */
  children?: React.ReactNode;
  tone?: 'light' | 'onColor';
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon: Icon,
  title,
  message,
  actionLabel,
  onAction,
  children,
  tone = 'light',
  className = '',
}) => {
  const onColor = tone === 'onColor';
  return (
    <div
      className={`rounded-[16px] px-5 py-10 sm:px-8 sm:py-12 text-center flex flex-col items-center gap-3 ${
        onColor ? 'bg-white/10 border border-white/25' : 'bg-white border border-dashed border-[#C9CAC4]'
      } ${className}`}
    >
      <div
        className={`w-12 h-12 rounded-full flex items-center justify-center ${
          onColor ? 'bg-white/15 text-white' : 'bg-[#F7F7F2] text-[#5E6168]'
        }`}
      >
        <Icon className="w-6 h-6" aria-hidden="true" />
      </div>
      <h3 className={`text-[16px] font-bold leading-snug ${onColor ? 'text-white' : 'text-black'}`}>{title}</h3>
      {message && (
        <p className={`text-[14px] leading-relaxed max-w-md ${onColor ? 'text-white/85' : 'text-[#5E6168]'}`}>
          {message}
        </p>
      )}
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className={`mt-1 min-h-[44px] px-5 rounded-full text-[14px] font-semibold transition-colors cursor-pointer focus:outline-none focus-visible:ring-[3px] ${
            onColor
              ? 'bg-white text-[#245BFF] hover:bg-[#F7F7F2] focus-visible:ring-white/60'
              : 'bg-[#245BFF] text-white hover:bg-[#1A46D6] focus-visible:ring-[#245BFF]/40'
          }`}
        >
          {actionLabel}
        </button>
      )}
      {children}
    </div>
  );
};
