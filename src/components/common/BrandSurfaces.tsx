import React, { useEffect, useState } from 'react';
import { getCustomBranding, resolveEffectiveLogoUrl, subscribeToBrandingChanges } from '../../utils/branding';

/**
 * Milky, silky background used by the sign-in brand panel and the Education home "start learning" panel: soft waves and clear water droplets,
 * drawn in SVG (no image file). Decorative only.
 */
export const MILK_DROPLETS: Array<[number, number, number]> = [
  [228, 92, 5], [262, 150, 3], [52, 236, 4], [118, 468, 9], [196, 452, 4.5], [246, 492, 11],
  [62, 540, 6], [152, 560, 4], [214, 588, 7.5], [30, 606, 3.5], [278, 560, 3], [96, 618, 5],
];
export const MilkTexture: React.FC<{ idPrefix?: string }> = ({ idPrefix = 'st-auth' }) => (
  <svg
    aria-hidden="true"
    focusable="false"
    className="pointer-events-none absolute inset-0 w-full h-full"
    viewBox="0 0 300 640"
    preserveAspectRatio="xMidYMax slice"
  >
    <defs>
      <linearGradient id={`${idPrefix}-milk`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FCFCFA" />
        <stop offset="0.55" stopColor="#F3F3EF" />
        <stop offset="1" stopColor="#E9E9E4" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-wave-a`} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#FFFFFF" />
        <stop offset="1" stopColor="#E7E7E1" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-wave-b`} x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#F9F9F6" />
        <stop offset="0.6" stopColor="#E4E4DE" />
        <stop offset="1" stopColor="#F4F4F0" />
      </linearGradient>
      <radialGradient id={`${idPrefix}-drop`} cx="0.36" cy="0.32" r="0.72">
        <stop offset="0" stopColor="#FFFFFF" stopOpacity="0.95" />
        <stop offset="0.3" stopColor="#FFFFFF" stopOpacity="0.35" />
        <stop offset="0.72" stopColor="#FFFFFF" stopOpacity="0.08" />
        <stop offset="0.92" stopColor="#BDBDB6" stopOpacity="0.55" />
        <stop offset="1" stopColor="#A9A9A2" stopOpacity="0.7" />
      </radialGradient>
      <filter id={`${idPrefix}-soft`} x="-10%" y="-10%" width="120%" height="120%">
        <feGaussianBlur stdDeviation="1.4" />
      </filter>
      <filter id={`${idPrefix}-shadow`} x="-50%" y="-50%" width="200%" height="200%">
        <feGaussianBlur stdDeviation="1.6" />
      </filter>
      <filter id={`${idPrefix}-grain`}>
        <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="2" stitchTiles="stitch" />
        <feColorMatrix type="saturate" values="0" />
        <feComponentTransfer>
          <feFuncA type="linear" slope="0.05" />
        </feComponentTransfer>
      </filter>
    </defs>

    <rect width="300" height="640" fill={`url(#${idPrefix}-milk)`} />

    {/* Silky folds, back to front */}
    <path d="M0 372 C 52 330, 104 392, 160 356 S 262 318, 300 340 L300 640 L0 640Z" fill={`url(#${idPrefix}-wave-b)`} />
    <path d="M0 372 C 52 330, 104 392, 160 356 S 262 318, 300 340" fill="none" stroke="#FFFFFF" strokeWidth="3" filter={`url(#${idPrefix}-soft)`} />
    <path d="M0 430 C 70 396, 136 462, 206 420 S 290 392, 300 402 L300 640 L0 640Z" fill={`url(#${idPrefix}-wave-a)`} />
    <path d="M0 436 C 70 402, 136 468, 206 426 S 290 398, 300 408" fill="none" stroke="#D6D6CF" strokeWidth="2" opacity="0.7" filter={`url(#${idPrefix}-soft)`} />
    <path d="M0 430 C 70 396, 136 462, 206 420 S 290 392, 300 402" fill="none" stroke="#FFFFFF" strokeWidth="2.5" filter={`url(#${idPrefix}-soft)`} />
    <path d="M0 512 C 84 482, 160 538, 236 500 S 296 484, 300 488 L300 640 L0 640Z" fill={`url(#${idPrefix}-wave-b)`} opacity="0.92" />
    <path d="M0 512 C 84 482, 160 538, 236 500 S 296 484, 300 488" fill="none" stroke="#FFFFFF" strokeWidth="2" filter={`url(#${idPrefix}-soft)`} />

    {/* Water droplets */}
    {MILK_DROPLETS.map(([cx, cy, r]) => (
      <g key={`${cx}-${cy}`}>
        <ellipse cx={cx + r * 0.25} cy={cy + r * 0.9} rx={r * 0.9} ry={r * 0.35} fill="#000000" opacity="0.06" filter={`url(#${idPrefix}-shadow)`} />
        <circle cx={cx} cy={cy} r={r} fill={`url(#${idPrefix}-drop)`} />
        <ellipse cx={cx - r * 0.35} cy={cy - r * 0.38} rx={r * 0.28} ry={r * 0.18} fill="#FFFFFF" opacity="0.95" />
      </g>
    ))}

    <rect width="300" height="640" filter={`url(#${idPrefix}-grain)`} />
  </svg>
);

/** A service logo in the site's white circular medallion (the logos carry dark lettering). */
export const BrandMedallion: React.FC<{ src: string; alt?: string; className?: string; zoom?: number }> = ({ src, alt = '', className = '', zoom = 1 }) => (
  <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-white overflow-hidden border border-[#E2E2DC] ${className}`}>
    <img
      src={src}
      alt={alt}
      draggable={false}
      className="w-full h-full object-contain p-[6%]"
      style={zoom !== 1 ? { transform: `scale(${zoom})` } : undefined}
      onError={(e) => {
        e.currentTarget.style.visibility = 'hidden';
      }}
    />
  </span>
);

/**
 * How much to enlarge a service logo inside a round medallion. Follows the "Logos & Slogans"
 * zoom (which makes up for blank space around an uploaded picture), capped so a wide logo is
 * not cut off by the circle.
 */
export function medallionZoom(logoScale: unknown): number {
  const n = Number(logoScale);
  if (!Number.isFinite(n) || n <= 1) return 1;
  return Math.min(n, 2);
}

/** The current logo and its medallion zoom for a service (follows "Logos & Slogans" changes). */
export function useServiceBrand(serviceId: string): { logo: string; zoom: number } {
  const [config, setConfig] = useState(() => getCustomBranding());
  useEffect(() => subscribeToBrandingChanges((updated) => setConfig(updated)), []);
  // Sportech Education's own logo is stored as the "global" brand.
  const key = serviceId === 'sportech-education' ? 'global' : serviceId;
  const entry = (config as Record<string, { logoUrl?: string; logoScale?: number } | undefined>)[key];
  const logo = resolveEffectiveLogoUrl(key, entry?.logoUrl);
  // A zoom only applies to the uploaded picture it was set for, not to a default logo.
  const zoom = entry?.logoUrl && logo === entry.logoUrl.trim() ? medallionZoom(entry.logoScale) : 1;
  return { logo, zoom };
}

/** The current logo for a service (follows "Logos & Slogans" changes). */
export function useServiceLogo(serviceId: string): string {
  return useServiceBrand(serviceId).logo;
}
