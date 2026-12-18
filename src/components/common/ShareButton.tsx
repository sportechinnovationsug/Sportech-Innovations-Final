import React, { useState } from 'react';
import { Share2 } from 'lucide-react';
import { SharePayload } from '../../utils/shareHelpers';
import { ShareContentModal } from './ShareContentModal';
import { topBarIconButton } from './topBarStyles';

interface ShareButtonProps {
  payload: SharePayload;
  label?: string;
  variant?: 'icon' | 'light' | 'dark' | 'outline' | 'glass' | 'topbar';
  size?: 'xs' | 'sm' | 'md';
  pillOnMobile?: boolean;
  className?: string;
  title?: string;
}

export const ShareButton: React.FC<ShareButtonProps> = ({
  payload,
  label,
  variant = 'outline',
  size = 'sm',
  pillOnMobile = false,
  className = '',
  title = 'Share content',
}) => {
  const [open, setOpen] = useState(false);

  const variantClasses: Record<NonNullable<ShareButtonProps['variant']>, string> = {
    icon: 'bg-white/95 hover:bg-blue-600 text-slate-800 hover:text-white border border-slate-200/90 shadow-xs backdrop-blur-xs',
    light: 'bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 shadow-xs',
    dark: 'bg-slate-900 hover:bg-blue-600 text-white border border-slate-800 shadow-xs',
    outline:
      'bg-slate-50 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300',
    glass:
      'bg-white/15 hover:bg-white/25 text-white border border-white/25 backdrop-blur-xs',
    // Inside the black top bar: same size and look as the bar's other icon buttons.
    topbar: '',
  };

  const sizeClasses: Record<NonNullable<ShareButtonProps['size']>, string> = {
    xs: label ? 'px-2.5 py-1 rounded-lg text-[11px] gap-1' : 'w-7 h-7 rounded-lg',
    sm: label
      ? 'px-3 py-1.5 rounded-xl text-xs gap-1.5'
      : pillOnMobile
      ? 'w-7 h-7 min-[390px]:w-8 min-[390px]:h-8 rounded-full sm:rounded-xl'
      : 'w-8 h-8 rounded-xl',
    md: label ? 'px-4 py-2 rounded-xl text-xs gap-1.5' : 'w-9 h-9 rounded-xl',
  };

  return (
    <>
      <button
        type="button"
        title={title}
        aria-label={title}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className={
          variant === 'topbar'
            ? `${topBarIconButton} ${className}`
            : `inline-flex items-center justify-center font-semibold transition-all cursor-pointer shrink-0 ${variantClasses[variant]} ${sizeClasses[size]} ${className}`
        }
      >
        <Share2
          className={
            variant === 'topbar'
              ? 'w-[18px] h-[18px]'
              : size === 'xs' || pillOnMobile
              ? 'w-3 h-3 min-[390px]:w-3.5 min-[390px]:h-3.5'
              : 'w-3.5 h-3.5'
          }
        />
        {label && <span>{label}</span>}
      </button>

      <ShareContentModal
        isOpen={open}
        payload={payload}
        onClose={() => setOpen(false)}
      />
    </>
  );
};
