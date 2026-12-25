import React, { useEffect, useRef, useState } from 'react';
import {
  BrandingConfig,
  DEFAULT_BRANDING,
  INNOVATIONS_WORDMARK_TOKEN,
  ServiceBranding,
  clampLogoOffset,
  clampLogoScale,
  getCustomBranding,
  getLogoTransformStyle,
  resolveEffectiveLogoUrl,
  subscribeToBrandingChanges,
} from '../utils/branding';
import { stripLogoBackgroundFromSource } from '../utils/fileUpload';
import { getCachedSiteContent, subscribeToSiteContentChanges } from '../utils/siteContent';
import { SingleLineSlogan } from './SportechLogo';

export type SportechInnovationsLogoSize = 'xs' | 'nav' | 'sm' | 'md' | 'lg';

// Memoized per-session transparent background cache for custom raster logos
const transparentLogoCache = new Map<string, string>();

interface SportechInnovationsLogoProps {
  variant?: 'light' | 'dark';
  size?: SportechInnovationsLogoSize;
  format?: 'circular-emblem' | 'icon-only' | 'rectangular';
  /** Kept for prop compatibility; Sportech Innovations always renders unbordered with no background. */
  showBorder?: boolean;
  showSlogan?: boolean;
  overrideBranding?: Partial<ServiceBranding>;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
}

export const SportechInnovationsLogo: React.FC<SportechInnovationsLogoProps> = ({
  variant = 'light',
  size = 'md',
  format,
  showSlogan = true,
  overrideBranding,
  onClick,
  className = '',
  ariaLabel,
}) => {
  const [brandingConfig, setBrandingConfig] = useState<BrandingConfig>(() => getCustomBranding());
  const [imgFailed, setImgFailed] = useState(false);
  const [cleanRasterUrl, setCleanRasterUrl] = useState<string | null>(null);
  const [copyLogoWords, setCopyLogoWords] = useState<{ title?: string; subtitle?: string }>(() => {
    const cached = getCachedSiteContent().innovations;
    return {
      title: cached?.logoTitle,
      subtitle: cached?.logoSubtitle,
    };
  });

  useEffect(() => {
    return subscribeToBrandingChanges((updated) => {
      setBrandingConfig(updated);
    });
  }, []);

  useEffect(() => {
    return subscribeToSiteContentChanges((updated) => {
      if (updated.innovations) {
        setCopyLogoWords({
          title: updated.innovations.logoTitle,
          subtitle: updated.innovations.logoSubtitle,
        });
      }
    });
  }, []);

  const defaultDef = DEFAULT_BRANDING['sportech-innovations'];
  const baseEntry = brandingConfig['sportech-innovations'] || defaultDef;
  const effective: ServiceBranding = {
    ...baseEntry,
    ...overrideBranding,
  };

  const rawCandidate = (effective.logoUrl || '').trim();
  const isWordmarkToken = rawCandidate === INNOVATIONS_WORDMARK_TOKEN;
  const resolvedUrl = resolveEffectiveLogoUrl('sportech-innovations', effective.logoUrl);

  useEffect(() => {
    setImgFailed(false);
    if (
      !resolvedUrl ||
      isWordmarkToken ||
      resolvedUrl === defaultDef.logoUrl ||
      resolvedUrl.startsWith('data:image/svg+xml') ||
      resolvedUrl.endsWith('.svg')
    ) {
      setCleanRasterUrl(null);
      return;
    }

    const cached = transparentLogoCache.get(resolvedUrl);
    if (cached) {
      setCleanRasterUrl(cached);
      return;
    }

    let cancelled = false;
    setCleanRasterUrl(null);
    stripLogoBackgroundFromSource(resolvedUrl, { clearEnclosedWhite: true, maxDimension: 512 })
      .then((res) => {
        if (cancelled) return;
        const output = res.changed && res.dataUrl ? res.dataUrl : resolvedUrl;
        transparentLogoCache.set(resolvedUrl, output);
        setCleanRasterUrl(output);
      })
      .catch(() => {
        if (!cancelled) setCleanRasterUrl(resolvedUrl);
      });

    return () => {
      cancelled = true;
    };
  }, [resolvedUrl, isWordmarkToken, defaultDef.logoUrl]);

  const displayImgUrl = cleanRasterUrl || resolvedUrl;

  const fallbackMain =
    effective.mainTitle && effective.mainTitle !== defaultDef.mainTitle
      ? effective.mainTitle
      : copyLogoWords.title || effective.mainTitle || 'SPORTECH';
  const fallbackSub =
    effective.serviceText && effective.serviceText !== defaultDef.serviceText
      ? effective.serviceText
      : copyLogoWords.subtitle !== undefined
      ? copyLogoWords.subtitle
      : effective.serviceText || 'INNOVATIONS';
  const slogan = effective.slogan || defaultDef.slogan;

  const isDark = variant === 'dark';
  const fitMode = effective.objectFit || 'contain';
  const objectFitClass =
    fitMode === 'cover'
      ? 'object-cover object-center'
      : fitMode === 'fill'
      ? 'object-fill object-center'
      : 'object-contain object-center';
  const logoTransformStyle = getLogoTransformStyle(
    effective.logoScale,
    effective.offsetX,
    effective.offsetY
  );

  const upperMain = (fallbackMain.trim() || 'SPORTECH').toUpperCase();
  const upperSub = (fallbackSub.trim() || '').toUpperCase();
  const label = ariaLabel || `${upperMain} ${upperSub}`.trim();
  const isCustomUploadedLogo =
    !isWordmarkToken && resolvedUrl !== defaultDef.logoUrl && !imgFailed;

  const isNavPlacement = size === 'nav' || format === 'rectangular';

  // The logo zoom setting enlarges the uploaded image around its centre, which does not
  // take up room in the layout. In the top bar, measure the image and keep that extra room
  // free on each side, so a zoomed logo never covers the Explore button or the bar's edge.
  const navImgRef = useRef<HTMLImageElement | null>(null);
  const [navImgWidth, setNavImgWidth] = useState(0);
  const navNeedsRoom = isNavPlacement && isCustomUploadedLogo;
  useEffect(() => {
    const el = navImgRef.current;
    if (!navNeedsRoom || !el) return;
    const update = () => setNavImgWidth(el.offsetWidth);
    update();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(update);
    observer.observe(el);
    return () => observer.disconnect();
  }, [navNeedsRoom, displayImgUrl]);
  const zoom = clampLogoScale(effective.logoScale, 1);
  const shiftX = (clampLogoOffset(effective.offsetX, 0) / 100) * navImgWidth;
  const spill = ((zoom - 1) / 2) * navImgWidth;
  const navRoomStyle: React.CSSProperties = navNeedsRoom
    ? { marginLeft: Math.max(0, Math.round(spill - shiftX)), marginRight: Math.max(0, Math.round(spill + shiftX)) }
    : {};

  // Pure unbordered, transparent hover scale (zero background fill, zero border ring)
  const navHoverClasses = isDark
    ? 'relative z-10 hover:z-50 will-change-transform transition-transform duration-300 ease-out origin-top-left hover:scale-[1.42] sm:hover:scale-[1.58] bg-transparent border-0 ring-0 shadow-none hover:drop-shadow-[0_10px_24px_rgba(0,0,0,0.48)]'
    : 'relative z-10 hover:z-50 will-change-transform transition-transform duration-300 ease-out origin-top-left hover:scale-[1.42] sm:hover:scale-[1.58] bg-transparent border-0 ring-0 shadow-none hover:drop-shadow-[0_10px_24px_rgba(15,23,42,0.28)]';

  const emblemHoverBySize: Record<Exclude<SportechInnovationsLogoSize, 'nav'>, string> = {
    xs: 'origin-center hover:scale-[1.6]',
    sm: 'origin-center hover:scale-[1.5]',
    md: 'origin-center hover:scale-[1.4]',
    lg: 'origin-center hover:scale-[1.35]',
  };
  const nonNavSizeKey: Exclude<SportechInnovationsLogoSize, 'nav'> =
    size === 'nav' ? 'sm' : size;
  const nonNavHoverClasses = `relative z-10 hover:z-50 will-change-transform transition-transform duration-300 ease-out ${emblemHoverBySize[nonNavSizeKey]} bg-transparent border-0 ring-0 shadow-none hover:drop-shadow-[0_12px_28px_rgba(15,23,42,0.34)]`;

  if (isNavPlacement) {
    const borderlessNavBox = 'border-0 bg-transparent px-1 sm:px-1.5 py-0.5';

    const navBody = isCustomUploadedLogo ? (
      <div
        className={`h-9 min-[390px]:h-10 sm:h-11 lg:h-[50px] 3xl:h-[54px] max-w-[148px] min-[390px]:max-w-[172px] sm:max-w-[218px] lg:max-w-[250px] flex items-center justify-center overflow-visible ${borderlessNavBox} ${navHoverClasses}`}
        style={navRoomStyle}
      >
        <img
          ref={navImgRef}
          src={displayImgUrl}
          alt={label}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          style={logoTransformStyle}
          className={`block h-full w-auto max-w-full ${objectFitClass} ${
            isDark && effective.darkInvert ? 'brightness-0 invert' : ''
          } select-none`}
        />
      </div>
    ) : (
      <div
        className={`flex flex-col items-start justify-center leading-none select-none ${borderlessNavBox} ${navHoverClasses}`}
      >
        <span
          className={`font-scoreboard text-[12px] min-[360px]:text-[13.5px] min-[390px]:text-[15px] sm:text-[17px] lg:text-[19px] font-black tracking-[0.12em] whitespace-nowrap leading-none ${
            isDark ? 'text-white' : 'text-slate-950'
          }`}
        >
          {upperMain}
        </span>
        {/* A space so the two words are read as "SPORTECH INNOVATIONS", not one word. */}
        {' '}
        {upperSub ? (
          <span
            className={`text-[7px] min-[360px]:text-[7.5px] min-[390px]:text-[8px] sm:text-[9px] lg:text-[9.5px] font-extrabold tracking-[0.32em] whitespace-nowrap leading-none mt-[3px] ${
              isDark ? 'text-sky-300' : 'text-[#245BFF]'
            }`}
          >
            {upperSub}
          </span>
        ) : null}
      </div>
    );

    if (onClick) {
      return (
        <button
          type="button"
          onClick={onClick}
          aria-label={label}
          className={`inline-flex items-center justify-center shrink-0 p-0 m-0 appearance-none bg-transparent border-0 cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]/50 ${className}`}
        >
          {navBody}
        </button>
      );
    }

    return (
      <div
        aria-label={label}
        className={`inline-flex items-center justify-center shrink-0 bg-transparent border-0 ${className}`}
      >
        {navBody}
      </div>
    );
  }

  // NON-NAV PLACEMENTS (Hero banners, Footers, Admin Header, Share Modal):
  // Completely unbordered and transparent background everywhere.
  const imgHeightBySize: Record<Exclude<SportechInnovationsLogoSize, 'nav'>, string> = {
    xs: format === 'icon-only' ? 'h-8 sm:h-9' : 'h-10 sm:h-12',
    sm: format === 'icon-only' ? 'h-10 sm:h-12' : 'h-14 sm:h-16',
    md: 'h-20 sm:h-24',
    lg: 'h-24 sm:h-28',
  };

  const wordmarkTitleBySize: Record<Exclude<SportechInnovationsLogoSize, 'nav'>, string> = {
    xs: 'text-sm sm:text-base',
    sm: 'text-base sm:text-lg',
    md: 'text-xl sm:text-2xl',
    lg: 'text-2xl sm:text-3xl',
  };

  const unborderedBody =
    isWordmarkToken || imgFailed ? (
      <div
        className={`inline-flex flex-col items-center justify-center text-center px-2 py-1 select-none ${nonNavHoverClasses}`}
      >
        <span
          className={`font-scoreboard ${wordmarkTitleBySize[nonNavSizeKey]} font-black tracking-[0.12em] whitespace-nowrap leading-none ${
            isDark ? 'text-white' : 'text-slate-950'
          }`}
        >
          {upperMain}
        </span>
        {/* A space so the two words are read as "SPORTECH INNOVATIONS", not one word. */}
        {' '}
        {upperSub ? (
          <span
            className={`text-[9px] sm:text-[10px] font-extrabold tracking-[0.32em] whitespace-nowrap leading-none mt-1 ${
              isDark ? 'text-sky-300' : 'text-[#245BFF]'
            }`}
          >
            {upperSub}
          </span>
        ) : null}
      </div>
    ) : (
      <div
        className={`inline-flex items-center justify-center overflow-visible bg-transparent border-0 ${imgHeightBySize[nonNavSizeKey]} max-w-[220px] sm:max-w-[260px] ${nonNavHoverClasses}`}
      >
        <img
          src={displayImgUrl}
          alt={label}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          style={logoTransformStyle}
          className={`block h-full w-auto max-w-full ${objectFitClass} ${
            isDark && effective.darkInvert ? 'brightness-0 invert' : ''
          } select-none transition-transform duration-300`}
        />
      </div>
    );

  const shouldRenderSlogan =
    format !== 'icon-only' &&
    showSlogan &&
    Boolean(slogan?.trim()) &&
    (isCustomUploadedLogo || isWordmarkToken);

  // The spoken name must contain the words people can see (WCAG 2.5.3): when the slogan
  // shows under an uploaded logo, it is visible text, so it is added to the name.
  const spokenLabel = shouldRenderSlogan && slogan?.trim() ? `${label}. ${slogan.trim()}` : label;

  const lockedContent = shouldRenderSlogan ? (
    <div className="flex flex-col items-center justify-center text-center min-w-0 shrink-0 w-44 sm:w-52 py-1">
      {unborderedBody}
      <div className="mt-1.5 w-full min-w-0 px-1">
        <SingleLineSlogan
          text={slogan}
          align="center"
          maxFontSize={11}
          minFontSize={6.5}
          className={
            isDark
              ? 'text-white/95 italic font-bold font-serif drop-shadow-[0_2px_8px_rgba(12,20,39,0.9)]'
              : 'text-red-600 italic font-bold font-serif'
          }
        />
      </div>
    </div>
  ) : (
    unborderedBody
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={spokenLabel}
        className={`inline-flex items-center justify-center shrink-0 p-0 m-0 appearance-none bg-transparent border-0 cursor-pointer focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]/50 ${className}`}
      >
        {lockedContent}
      </button>
    );
  }

  return (
    <div
      aria-label={spokenLabel}
      className={`inline-flex items-center justify-center shrink-0 bg-transparent border-0 ${className}`}
    >
      {lockedContent}
    </div>
  );
};
