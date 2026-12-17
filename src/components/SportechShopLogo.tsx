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
import { SportechCircularEmblemLockup } from './SportechLogo';

export type SportechShopLogoSize = 'xs' | 'nav' | 'sm' | 'md' | 'lg';

interface SportechShopLogoProps {
  variant?: 'light' | 'dark';
  size?: SportechShopLogoSize;
  format?: 'circular-emblem' | 'icon-only';
  /** Kept for caller compatibility; circular Sportech Education medallion format is always applied. */
  showBorder?: boolean;
  showSlogan?: boolean;
  overrideBranding?: Partial<ServiceBranding>;
  onClick?: () => void;
  className?: string;
  ariaLabel?: string;
}

export const SportechShopLogo: React.FC<SportechShopLogoProps> = ({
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

  useEffect(() => {
    return subscribeToBrandingChanges((updated) => {
      setBrandingConfig(updated);
    });
  }, []);

  const defaultDef = DEFAULT_BRANDING['sportech-shop'];
  const baseEntry = brandingConfig['sportech-shop'] || defaultDef;
  const effective: ServiceBranding = {
    ...baseEntry,
    ...overrideBranding,
  };

  const resolvedUrl = resolveEffectiveLogoUrl('sportech-shop', effective.logoUrl);
  const fallbackMain = effective.mainTitle || 'SPORTECH';
  const fallbackSub = effective.serviceText || 'SHOP';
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
