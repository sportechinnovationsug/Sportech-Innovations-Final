import React, { useState, useEffect, useRef, useLayoutEffect, useCallback } from 'react';
import { ServiceId } from '../types';
import {
  BrandingConfig,
  getCustomBranding,
  getLogoTransformStyle,
  subscribeToBrandingChanges,
} from '../utils/branding';

interface SingleLineSloganProps {
  text: string;
  align?: 'center' | 'left';
  maxFontSize?: number;
  minFontSize?: number;
  className?: string;
}

export const SingleLineSlogan: React.FC<SingleLineSloganProps> = ({
  text,
  align = 'center',
  maxFontSize = 11,
  minFontSize = 6.5,
  className = '',
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLSpanElement>(null);

  const fitText = useCallback(() => {
    const container = containerRef.current;
    const span = textRef.current;
    if (!container || !span) return;

    const availableWidth = container.clientWidth;
    if (availableWidth <= 0) return;

    // Reset to max size before measuring true single-line width
    span.style.fontSize = `${maxFontSize}px`;
    span.style.transform = '';

    const naturalWidth = span.scrollWidth;
    if (naturalWidth <= availableWidth) {
      return;
    }

    // Shrink font size proportionally first
    const ratio = (availableWidth - 2) / naturalWidth;
    const targetFontSize = Math.max(minFontSize, Math.floor(maxFontSize * ratio * 10) / 10);
    span.style.fontSize = `${targetFontSize}px`;

    // If browser minimum font size or very long slogan still exceeds width, scale smoothly to fit one line
    const afterFontWidth = span.scrollWidth;
    if (afterFontWidth > availableWidth) {
      const scale = Math.max(0.28, (availableWidth - 2) / afterFontWidth);
      span.style.transform = `scale(${scale.toFixed(4)})`;
    }
  }, [text, maxFontSize, minFontSize]);

  useLayoutEffect(() => {
    fitText();
  }, [fitText]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    let rafId = 0;
    const scheduleFit = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        fitText();
      });
    };

    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(scheduleFit) : null;
    if (observer) observer.observe(container);
    window.addEventListener('resize', scheduleFit);
    if (typeof document !== 'undefined' && document.fonts?.ready) {
      document.fonts.ready.then(scheduleFit).catch(() => {});
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      if (observer) observer.disconnect();
      window.removeEventListener('resize', scheduleFit);
    };
  }, [fitText]);

  return (
    <div
      ref={containerRef}
      className={`w-full min-w-0 overflow-hidden flex ${
        align === 'center' ? 'justify-center text-center' : 'justify-start text-left'
      }`}
      title={text}
    >
      <span
        ref={textRef}
        style={{
          fontSize: `${maxFontSize}px`,
          transformOrigin: align === 'center' ? 'center center' : 'left center',
        }}
        className={`inline-block shrink-0 whitespace-nowrap leading-tight ${className}`}
      >
        {text}
      </span>
    </div>
  );
};

interface SportechLogoProps {
  format?: 'circular-emblem' | 'full' | 'icon-only' | 'badge' | 'dashboard-banner';
  size?: 'xs' | 'nav' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';
  activeService?: ServiceId | null;
  className?: string;
  subtitleOverride?: string;
  userName?: string;
  userRole?: string;
  onEditClick?: () => void;
}

export const SportechLogo: React.FC<SportechLogoProps> = ({
  format = 'circular-emblem',
  size = 'md',
  activeService,
  className = '',
  subtitleOverride,
  userName,
  userRole,
}) => {
  const [brandingConfig, setBrandingConfig] = useState<BrandingConfig>(() => getCustomBranding());

  useEffect(() => {
    return subscribeToBrandingChanges((updated) => {
      setBrandingConfig(updated);
    });
  }, []);

  const serviceKey = activeService || 'global';
  const custom = brandingConfig[serviceKey] || brandingConfig.global;

  // Defaults based on active service
  let defaultLogo = '/assets/sportech_coach_logo.svg';
  let defaultTitle = 'SPORTECH';
  let defaultServiceText = 'EDUCATION';
  let defaultSlogan = '“Lets Transform Players Together”';

  if (activeService === 'coach-education') {
    defaultLogo = '/assets/aistudio/Sportech_Coach_Education_No_BG_99fe7aea.png';
    defaultServiceText = 'COACHES ACADEMY';
    defaultSlogan = '“Lets Transform Players Together”';
  } else if (activeService === 'code-academy') {
    defaultLogo = '/assets/aistudio/Code_Academy_No_BG_a3a491cc.png';
    defaultServiceText = 'CODE ACADEMY';
    defaultSlogan = '“We Build Sports Software Engineers”';
  } else if (activeService === 'athlete-education') {
    defaultLogo = '/assets/sportech_athlete_logo.svg';
    defaultServiceText = 'ATHLETE ACADEMY';
    defaultSlogan = '“Dual-Career Readiness & Athlete Excellence”';
  } else if (activeService === 'referees-academy') {
    defaultLogo = '/assets/aistudio/logo_format_faf5db88.png';
    defaultServiceText = 'REFEREES ACADEMY';
    defaultSlogan = '“Integrity, Precision & Fair Play Officiating”';
  }

  const logoImg = custom?.logoUrl || defaultLogo;
  const mainTitle = custom?.mainTitle || defaultTitle;
  const serviceText = subtitleOverride || custom?.serviceText || defaultServiceText;
  const slogan = custom?.slogan || defaultSlogan;
  const fitMode = custom?.objectFit || 'contain';
  const objectFitClass =
    fitMode === 'cover'
      ? 'object-cover object-center'
      : fitMode === 'fill'
      ? 'object-fill object-center'
      : 'object-contain object-center';
  const innerPaddingClass = fitMode === 'contain' ? 'p-[9%]' : 'p-0';
  const logoTransformStyle = getLogoTransformStyle(
    custom?.logoScale,
    custom?.offsetX,
    custom?.offsetY
  );

  const circularHoverScaleBySize: Record<NonNullable<SportechLogoProps['size']>, string> = {
    xs: 'origin-center hover:scale-[1.8]',
    nav: 'origin-top hover:scale-[1.75]',
    sm: 'origin-center hover:scale-[1.65]',
    md: 'origin-center hover:scale-[1.5]',
    lg: 'origin-center hover:scale-[1.4]',
    xl: 'origin-center hover:scale-[1.35]',
    '2xl': 'origin-center hover:scale-[1.3]',
  };
  const circularHoverClass = `z-10 hover:z-50 will-change-transform transition-all duration-300 ease-out ${circularHoverScaleBySize[size]} hover:shadow-[0_20px_44px_-10px_rgba(15,23,42,0.38)] hover:ring-4 hover:ring-white/95`;

  // 1. DASHBOARD BANNER
  if (format === 'dashboard-banner') {
    return (
      <div className={`p-6 sm:p-8 rounded-3xl bg-white border border-stone-200/90 shadow-sm flex flex-col md:flex-row items-start md:items-center justify-between gap-6 ${className}`}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 min-w-0 flex-1 w-full">
          {/* Circular emblem with blue-to-red gradient ring border + slogan below */}
          <div className="flex flex-col items-center text-center w-36 sm:w-40 shrink-0">
            <div className="relative z-10 hover:z-50 origin-center will-change-transform transition-all duration-300 ease-out hover:scale-[1.4] hover:shadow-[0_20px_44px_-10px_rgba(15,23,42,0.38)] hover:ring-4 hover:ring-white/95 rounded-full p-[3px] bg-linear-to-tr from-blue-600 via-sky-400 to-red-500 shadow-md shrink-0 inline-flex items-center justify-center">
              <div className={`w-24 h-24 sm:w-28 sm:h-28 rounded-full bg-white ${innerPaddingClass} flex items-center justify-center overflow-hidden shadow-inner`}>
                <img
                  src={logoImg}
                  alt={`${mainTitle} ${serviceText}`}
                  style={logoTransformStyle}
                  className={`block w-full h-full ${objectFitClass} origin-center select-none transition-transform duration-300`}
                />
              </div>
            </div>
            <div className="mt-2 w-full min-w-0 px-1">
              <SingleLineSlogan
                text={slogan}
                align="center"
                maxFontSize={11}
                minFontSize={6.5}
                className="text-red-600 font-serif font-bold italic tracking-wide"
              />
            </div>
          </div>

          <div className="min-w-0 flex-1">
            {userRole && (
              <div className="flex items-center gap-2 flex-wrap mb-1.5">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                  {userRole}
                </span>
              </div>
            )}

            {userName && (
              <p className="text-xs text-slate-500 mt-1 flex items-center gap-1.5 font-medium">
                <span>Logged in as:</span>
                <strong className="text-slate-800 font-semibold">{userName}</strong>
              </p>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 2. CIRCULAR EMBLEM FORMAT
  if (format === 'circular-emblem') {
    const ringSizes = {
      xs: 'w-12 h-12',
      nav: 'w-6 h-6 min-[400px]:w-6.5 min-[400px]:h-6.5 sm:w-7.5 sm:h-7.5 lg:w-8 lg:h-8 3xl:w-9 3xl:h-9',
      sm: 'w-16 h-16',
      md: 'w-24 h-24',
      lg: 'w-28 h-28',
      xl: 'w-32 h-32',
      '2xl': 'w-36 h-36',
    };

    return (
      <div className={`flex flex-col items-center justify-center text-center min-w-0 py-1 ${className || 'w-full'}`}>
        {/* Circular Emblem with Blue-to-Red ring gradient border */}
        <div className={`relative inline-flex items-center justify-center rounded-full p-[3px] bg-linear-to-tr from-blue-600 via-sky-400 to-red-500 shadow-md shrink-0 ${circularHoverClass}`}>
          <div className={`${ringSizes[size]} ${innerPaddingClass} rounded-full bg-white flex items-center justify-center overflow-hidden shadow-inner`}>
            <img
              src={logoImg}
              alt={`${mainTitle} ${serviceText}`}
              style={logoTransformStyle}
              className={`block w-full h-full ${objectFitClass} origin-center select-none transition-transform duration-300`}
            />
          </div>
        </div>

        {/* Slogan only below the logo, always shrunk to fit one single line */}
        <div className="mt-2 w-full min-w-0 px-1.5">
          <SingleLineSlogan
            text={slogan}
            align="center"
            maxFontSize={11}
            minFontSize={6.5}
            className="text-red-600 italic font-bold font-serif"
          />
        </div>
      </div>
    );
  }

  // 3. ICON ONLY (Circular Emblem with Gradient Blue-Red Ring Border)
  if (format === 'icon-only') {
    const iconSizes = {
      xs: 'w-8 h-8 sm:w-9 sm:h-9',
      nav: 'w-6 h-6 min-[400px]:w-6.5 min-[400px]:h-6.5 sm:w-7.5 sm:h-7.5 lg:w-8 lg:h-8 3xl:w-9 3xl:h-9',
      sm: 'w-14 h-14',
      md: 'w-20 h-20',
      lg: 'w-24 h-24',
      xl: 'w-28 h-28',
      '2xl': 'w-32 h-32',
    };
    return (
      <div
        className={`relative inline-flex items-center justify-center rounded-full p-[2px] bg-linear-to-tr from-blue-600 via-sky-400 to-red-500 shadow-xs shrink-0 ${circularHoverClass} ${className}`}
      >
        <div className={`${iconSizes[size]} ${innerPaddingClass} rounded-full bg-white flex items-center justify-center overflow-hidden shadow-inner`}>
          <img
            src={logoImg}
            alt={`${mainTitle} ${serviceText}`}
            style={logoTransformStyle}
            className={`block w-full h-full ${objectFitClass} origin-center select-none transition-transform duration-300`}
          />
        </div>
      </div>
    );
  }

  // 4. FULL FORMAT (Circular emblem with slogan directly beneath)
  return (
    <div className={`flex flex-col items-center justify-center text-center min-w-0 w-fit max-w-full ${className}`}>
      <div className="relative z-10 hover:z-50 origin-center will-change-transform transition-all duration-300 ease-out hover:scale-[1.5] hover:shadow-[0_20px_44px_-10px_rgba(15,23,42,0.38)] hover:ring-4 hover:ring-white/95 rounded-full p-[3px] bg-linear-to-tr from-blue-600 via-sky-400 to-red-500 shadow-md shrink-0 inline-flex items-center justify-center">
        <div className={`w-20 h-20 rounded-full bg-white ${innerPaddingClass} flex items-center justify-center overflow-hidden shadow-inner`}>
          <img
            src={logoImg}
            alt={`${mainTitle} ${serviceText}`}
            style={logoTransformStyle}
            className={`block w-full h-full ${objectFitClass} origin-center select-none transition-transform duration-300`}
          />
        </div>
      </div>
      <div className="mt-2 w-full min-w-0 px-1">
        <SingleLineSlogan
          text={slogan}
          align="center"
          maxFontSize={11.5}
          minFontSize={6.5}
          className="text-red-600 italic font-bold font-serif"
        />
      </div>
    </div>
  );
};

export type SportechCircularLogoSize = 'xs' | 'nav' | 'sm' | 'md' | 'lg' | 'xl' | '2xl';

export interface SportechCircularEmblemLockupProps {
  logoSrc: string;
  fallbackLogoSrc?: string;
  alt: string;
  slogan: string;
  variant?: 'light' | 'dark';
  size?: SportechCircularLogoSize;
  format?: 'circular-emblem' | 'icon-only';
  objectFit?: 'contain' | 'cover' | 'fill';
  logoScale?: number;
  offsetX?: number;
  offsetY?: number;
  showSlogan?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

const CIRCULAR_ICON_SIZES: Record<SportechCircularLogoSize, string> = {
  xs: 'w-8 h-8 sm:w-9 sm:h-9',
  nav: 'w-6 h-6 min-[400px]:w-6.5 min-[400px]:h-6.5 sm:w-7.5 sm:h-7.5 lg:w-8 lg:h-8 3xl:w-9 3xl:h-9',
  sm: 'w-14 h-14',
  md: 'w-20 h-20',
  lg: 'w-24 h-24',
  xl: 'w-28 h-28',
  '2xl': 'w-32 h-32',
};

const CIRCULAR_EMBLEM_SIZES: Record<SportechCircularLogoSize, string> = {
  xs: 'w-11 h-11 sm:w-12 sm:h-12',
  nav: 'w-6 h-6 min-[400px]:w-6.5 min-[400px]:h-6.5 sm:w-7.5 sm:h-7.5 lg:w-8 lg:h-8 3xl:w-9 3xl:h-9',
  sm: 'w-14 h-14 sm:w-16 sm:h-16',
  md: 'w-20 h-20 sm:w-24 sm:h-24',
  lg: 'w-24 h-24 sm:w-28 sm:h-28',
  xl: 'w-28 h-28 sm:w-32 sm:h-32',
  '2xl': 'w-32 h-32 sm:w-36 sm:h-36',
};

const SLOGAN_BOX_WIDTHS: Record<SportechCircularLogoSize, string> = {
  xs: 'w-28 sm:w-32',
  nav: 'w-[70px] min-[390px]:w-[84px] sm:w-[120px] lg:w-[144px]',
  sm: 'w-32 sm:w-36',
  md: 'w-44 sm:w-52',
  lg: 'w-48 sm:w-56',
  xl: 'w-52 sm:w-60',
  '2xl': 'w-56 sm:w-64',
};

const SLOGAN_FONT_BOUNDS: Record<SportechCircularLogoSize, { max: number; min: number }> = {
  xs: { max: 9.5, min: 6 },
  nav: { max: 9, min: 5.5 },
  sm: { max: 10.5, min: 6.5 },
  md: { max: 11.5, min: 6.5 },
  lg: { max: 12, min: 6.5 },
  xl: { max: 12, min: 6.5 },
  '2xl': { max: 12.5, min: 6.5 },
};

const HOVER_SCALE_BY_SIZE: Record<SportechCircularLogoSize, string> = {
  xs: 'origin-center hover:scale-[1.8]',
  nav: 'origin-top hover:scale-[1.75]',
  sm: 'origin-center hover:scale-[1.65]',
  md: 'origin-center hover:scale-[1.5]',
  lg: 'origin-center hover:scale-[1.4]',
  xl: 'origin-center hover:scale-[1.35]',
  '2xl': 'origin-center hover:scale-[1.3]',
};

export const SportechCircularEmblemLockup: React.FC<SportechCircularEmblemLockupProps> = ({
  logoSrc,
  fallbackLogoSrc,
  alt,
  slogan,
  variant = 'light',
  size = 'md',
  format = 'circular-emblem',
  objectFit = 'contain',
  logoScale = 1,
  offsetX = 0,
  offsetY = 0,
  showSlogan = true,
  onClick,
  ariaLabel,
  className = '',
}) => {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [logoSrc]);

  const resolvedSrc = imgFailed && fallbackLogoSrc ? fallbackLogoSrc : logoSrc;
  const objectFitClass =
    objectFit === 'cover'
      ? 'object-cover object-center'
      : objectFit === 'fill'
      ? 'object-fill object-center'
      : 'object-contain object-center';
  const innerPaddingClass = objectFit === 'contain' ? 'p-[9%]' : 'p-0';
  const logoTransformStyle = getLogoTransformStyle(logoScale, offsetX, offsetY);

  const isCompactRing = format === 'icon-only' || size === 'nav';
  const ringPadding = isCompactRing ? 'p-[2px] shadow-xs' : 'p-[3px] shadow-md';
  const circleDimClass =
    format === 'icon-only' ? CIRCULAR_ICON_SIZES[size] : CIRCULAR_EMBLEM_SIZES[size];
  const hoverClass = `z-10 hover:z-50 will-change-transform transition-all duration-300 ease-out ${HOVER_SCALE_BY_SIZE[size]} hover:shadow-[0_20px_44px_-10px_rgba(15,23,42,0.38)] hover:ring-4 hover:ring-white/95`;

  const badgeNode = (
    <div
      className={`relative inline-flex items-center justify-center rounded-full ${ringPadding} bg-linear-to-tr from-blue-600 via-sky-400 to-red-500 shrink-0 ${hoverClass}`}
    >
      <div
        className={`${circleDimClass} ${innerPaddingClass} rounded-full bg-white flex items-center justify-center overflow-hidden shadow-inner`}
      >
        <img
          src={resolvedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          style={logoTransformStyle}
          className={`block w-full h-full ${objectFitClass} origin-center select-none transition-transform duration-300`}
        />
      </div>
    </div>
  );

  const shouldRenderSlogan = format !== 'icon-only' && showSlogan && Boolean(slogan?.trim());
  const sloganBounds = SLOGAN_FONT_BOUNDS[size];
  const sloganTextColor =
    variant === 'dark'
      ? 'text-white/95 italic font-bold font-serif drop-shadow-[0_2px_8px_rgba(12,20,39,0.9)]'
      : 'text-red-600 italic font-bold font-serif';

  const body = shouldRenderSlogan ? (
    <div
      className={`flex flex-col items-center justify-center text-center min-w-0 shrink-0 ${
        SLOGAN_BOX_WIDTHS[size]
      } ${size === 'nav' ? 'py-0.5' : 'py-1'}`}
    >
      {badgeNode}
      <div className={`${size === 'nav' ? 'mt-[1px] px-0.5' : 'mt-1.5 sm:mt-2 px-1'} w-full min-w-0`}>
        <SingleLineSlogan
          text={slogan}
          align="center"
          maxFontSize={sloganBounds.max}
          minFontSize={sloganBounds.min}
          className={sloganTextColor}
        />
      </div>
    </div>
  ) : (
    badgeNode
  );

  // The spoken name starts with the words shown on screen (WCAG 2.5.3), so a visible
  // slogan is part of it: voice-control users can say what they see.
  const visibleSlogan = shouldRenderSlogan ? (slogan || '').replace(/[“”"]/g, '').trim() : '';
  const label = ariaLabel || (visibleSlogan ? `${alt}, ${visibleSlogan}` : alt);

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={label}
        className={`inline-flex items-center justify-center shrink-0 p-0 m-0 appearance-none bg-transparent border-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#245BFF]/60 rounded-2xl ${className}`}
      >
        {body}
      </button>
    );
  }

  return (
    <div
      aria-label={label}
      className={`inline-flex items-center justify-center shrink-0 ${className}`}
    >
      {body}
    </div>
  );
};

