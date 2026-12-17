import React, { useEffect, useState } from 'react';
import {
  BrandingConfig,
  DEFAULT_BRANDING,
  ServiceBranding,
  clampLogoScale,
  getCustomBranding,
  resolveEffectiveLogoUrl,
  subscribeToBrandingChanges,
} from '../utils/branding';
import { getCachedSiteContent, subscribeToSiteContentChanges } from '../utils/siteContent';
import { SportechCircularEmblemLockup } from './SportechLogo';

export type SportechPodcastLogoSize = 'xs' | 'nav' | 'sm' | 'md' | 'lg';

interface SportechPodcastLogoProps {
  variant?: 'light' | 'dark';
  size?: SportechPodcastLogoSize;
  format?: 'circular-emblem' | 'icon-only';
  /** Kept for caller compatibility; circular Sportech Education medallion format is always applied. */
  showBorder?: boolean;
  showSlogan?: boolean;
  overrideBranding?: Partial<ServiceBranding>;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
}

export const SportechPodcastLogo: React.FC<SportechPodcastLogoProps> = ({
  variant = 'light',
  size = 'md',
  format = 'circular-emblem',
  showSlogan = true,
  overrideBranding,
  onClick,
  className = '',
  ariaLabel,
}) => {
  const [brandingConfig, setBrandingConfig] = useState<BrandingConfig>(() => getCustomBranding());
  const [copyLogoWords, setCopyLogoWords] = useState<{ title?: string; subtitle?: string }>(() => {
    const cached = getCachedSiteContent().podcast;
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
      if (updated.podcast) {
        setCopyLogoWords({
          title: updated.podcast.logoTitle,
          subtitle: updated.podcast.logoSubtitle,
        });
      }
    });
  }, []);

  const defaultDef = DEFAULT_BRANDING['sportech-podcast'];
  const baseEntry = brandingConfig['sportech-podcast'] || defaultDef;
  const effective: ServiceBranding = {
    ...baseEntry,
    ...overrideBranding,
  };

  const resolvedUrl = resolveEffectiveLogoUrl('sportech-podcast', effective.logoUrl);
  const fallbackMain =
    effective.mainTitle && effective.mainTitle !== defaultDef.mainTitle
      ? effective.mainTitle
      : copyLogoWords.title || effective.mainTitle || 'SPORTECH';
  const fallbackSub =
    effective.serviceText && effective.serviceText !== defaultDef.serviceText
      ? effective.serviceText
      : copyLogoWords.subtitle !== undefined
      ? copyLogoWords.subtitle
      : effective.serviceText || 'PODCAST';
  const slogan = effective.slogan || defaultDef.slogan;

  return (
    <SportechCircularEmblemLockup
      logoSrc={resolvedUrl}
      fallbackLogoSrc={defaultDef.logoUrl}
      alt={`${fallbackMain} ${fallbackSub}`.trim()}
      slogan={slogan}
      variant={variant}
      size={size}
      format={format}
      objectFit={effective.objectFit || 'contain'}
      logoScale={clampLogoScale(effective.logoScale, 1)}
      offsetX={effective.offsetX ?? 0}
      offsetY={effective.offsetY ?? 0}
      showSlogan={showSlogan}
      onClick={onClick}
      ariaLabel={ariaLabel}
      className={className}
    />
  );
};
