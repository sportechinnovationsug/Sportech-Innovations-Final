import React, { useEffect, useState } from 'react';
import {
  DEFAULT_BRANDING, clampLogoScale, getCustomBranding, resolveEffectiveLogoUrl, subscribeToBrandingChanges,
  type ServiceBranding,
} from '../../utils/branding';
import { SportechCircularEmblemLockup } from '../SportechLogo';

const KEY = 'sportech-fitness';

/** The Fitness logo in the same round frame as the other services. */
export const SportechFitnessLogo: React.FC<{
  variant?: 'light' | 'dark';
  size?: 'xs' | 'nav' | 'sm' | 'md' | 'lg';
  showSlogan?: boolean;
  overrideBranding?: Partial<ServiceBranding>;
  onClick?: () => void;
  className?: string;
}> = ({ variant = 'light', size = 'md', showSlogan = true, overrideBranding, onClick, className = '' }) => {
  const [branding, setBranding] = useState(() => getCustomBranding());
  useEffect(() => subscribeToBrandingChanges(setBranding), []);
  const brand = { ...(branding[KEY] || DEFAULT_BRANDING[KEY]), ...overrideBranding };
  return (
    <SportechCircularEmblemLockup
      logoSrc={resolveEffectiveLogoUrl(KEY, brand.logoUrl)}
      fallbackLogoSrc={DEFAULT_BRANDING[KEY].logoUrl}
      alt={`${brand.mainTitle} ${brand.serviceText}`.trim()}
      slogan={brand.slogan}
      variant={variant}
      size={size}
      format="circular-emblem"
      objectFit={brand.objectFit || 'contain'}
      logoScale={clampLogoScale(brand.logoScale, 1)}
      offsetX={brand.offsetX ?? 0}
      offsetY={brand.offsetY ?? 0}
      showSlogan={showSlogan}
      onClick={onClick}
      className={className}
    />
  );
};
