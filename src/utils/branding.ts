/**
 * Authoritative branding cache & Firestore hydration helpers for custom logos,
 * brand names, and slogans across all academies and runtimes.
 *
 * Cloud Firestore (`/site_branding/{brandId}`) is the authoritative source of truth;
 * `localStorage` acts strictly as a fast boot cache and fallback so admin-uploaded
 * logos never revert when switching runtimes, URLs, or devices until explicitly
 * updated or deleted by an Administrator.
 */

import type { CSSProperties } from 'react';

export const INNOVATIONS_WORDMARK_TOKEN = '__SPORTECH_INNOVATIONS_WORDMARK__';
export const PODCAST_WORDMARK_TOKEN = '__SPORTECH_PODCAST_WORDMARK__';
export const SHOP_WORDMARK_TOKEN = '__SPORTECH_SHOP_WORDMARK__';

export const LOGO_SCALE_MIN = 0.5;
export const LOGO_SCALE_MAX = 3;
export const LOGO_OFFSET_MIN = -100;
export const LOGO_OFFSET_MAX = 100;

export function clampLogoScale(value: unknown, fallback = 1): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(LOGO_SCALE_MAX, Math.max(LOGO_SCALE_MIN, Number(value.toFixed(2))));
}

export function clampLogoOffset(value: unknown, fallback = 0): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(LOGO_OFFSET_MAX, Math.max(LOGO_OFFSET_MIN, Number(value.toFixed(2))));
}

export function getLogoTransformStyle(
  scale?: number,
  offsetX?: number,
  offsetY?: number
): CSSProperties {
  const s = clampLogoScale(scale, 1);
  const ox = clampLogoOffset(offsetX, 0);
  const oy = clampLogoOffset(offsetY, 0);
  const parts: string[] = [];
  if (ox !== 0 || oy !== 0) {
    parts.push(`translate3d(${ox}%, ${oy}%, 0)`);
  }
  if (s !== 1) {
    parts.push(`scale(${s})`);
  }
  return {
    transform: parts.length > 0 ? parts.join(' ') : undefined,
    transformOrigin: 'center center',
  };
}

export interface ServiceBranding {
  logoUrl: string;
  mainTitle: string;
  serviceText: string;
  slogan: string;
  objectFit?: 'cover' | 'contain' | 'fill';
  logoScale?: number;
  offsetX?: number;
  offsetY?: number;
  darkInvert?: boolean;
  updatedAt?: string;
  updatedBy?: string;
}

export type BrandingConfig = Record<string, ServiceBranding>;

export const SITE_BRANDING_KEYS = [
  'global',
  'code-academy',
  'coach-education',
  'athlete-education',
  'referees-academy',
  'sportech-innovations',
  'sportech-podcast',
  'sportech-shop',
  // Not public yet: built piece by piece (Sportech Fitness, F1).
  'sportech-fitness',
] as const;

export type SiteBrandingKey = (typeof SITE_BRANDING_KEYS)[number];

export const DEFAULT_BRANDING: BrandingConfig = {
  global: {
    logoUrl: '/assets/sportech_coach_logo.svg',
    mainTitle: 'SPORTECH',
    serviceText: 'EDUCATION',
    slogan: '“Lets Transform Players Together”',
    objectFit: 'contain',
  },
  'coach-education': {
    logoUrl: '/assets/aistudio/Sportech_Coach_Education_No_BG_99fe7aea.png',
    mainTitle: 'SPORTECH',
    serviceText: 'COACHES ACADEMY',
    slogan: '“Lets Transform Players Together”',
    objectFit: 'contain',
  },
  'code-academy': {
    logoUrl: '/assets/aistudio/Code_Academy_No_BG_a3a491cc.png',
    mainTitle: 'SPORTECH',
    serviceText: 'CODE ACADEMY',
    slogan: '“We Build Sports Software Engineers”',
    objectFit: 'contain',
  },
  'athlete-education': {
    logoUrl: '/assets/sportech_athlete_logo.svg',
    mainTitle: 'SPORTECH',
    serviceText: 'ATHLETE ACADEMY',
    slogan: '“Dual-Career Readiness & Athlete Excellence”',
    objectFit: 'contain',
  },
  'referees-academy': {
    logoUrl: '/assets/aistudio/logo_format_faf5db88.png',
    mainTitle: 'SPORTECH',
    serviceText: 'REFEREES ACADEMY',
    slogan: '“Integrity, Precision & Fair Play Officiating”',
    objectFit: 'contain',
  },
  'sportech-innovations': {
    logoUrl: '/assets/sportech_innovations_logo.svg',
    mainTitle: 'SPORTECH',
    serviceText: 'INNOVATIONS',
    slogan: '“Connected Sports Tech & Innovation”',
    objectFit: 'contain',
    logoScale: 1,
    darkInvert: false,
  },
  'sportech-podcast': {
    logoUrl: '/assets/sportech_podcast_logo.svg',
    mainTitle: 'SPORTECH',
    serviceText: 'PODCAST',
    slogan: '“Voices in Sports, Tech & Youth”',
    objectFit: 'contain',
    logoScale: 1,
    darkInvert: false,
  },
  'sportech-shop': {
    logoUrl: '/assets/shop/Sportech_Shop_Logo.png',
    mainTitle: 'SPORTECH',
    serviceText: 'SHOP',
    slogan: '“Your Sports Kit Shop”',
    objectFit: 'contain',
    logoScale: 1,
    darkInvert: false,
  },
  'sportech-fitness': {
    logoUrl: '/assets/sportech_fitness_logo.svg',
    mainTitle: 'SPORTECH',
    serviceText: 'FITNESS',
    slogan: '“Train Smart, Play Strong”',
    objectFit: 'contain',
    logoScale: 1,
    darkInvert: false,
  },
};

const STORAGE_KEY = 'sportech_custom_branding';
const CLOUD_MIGRATED_KEY = 'sportech_branding_cloud_migrated_v1';
const BRANDING_CHANGE_EVENT = 'sportech_branding_changed';

const cloudSyncedKeys = new Set<string>();

export function isValidBrandingKey(key: string): key is SiteBrandingKey {
  return (SITE_BRANDING_KEYS as readonly string[]).includes(key);
}

export function resolveEffectiveLogoUrl(key: string, candidateUrl?: string | null): string {
  const def = DEFAULT_BRANDING[key] || DEFAULT_BRANDING.global;
  const trimmed = (candidateUrl || '').trim();
  if (
    !trimmed ||
    trimmed === INNOVATIONS_WORDMARK_TOKEN ||
    trimmed === PODCAST_WORDMARK_TOKEN ||
    trimmed === SHOP_WORDMARK_TOKEN
  ) {
    return def.logoUrl;
  }
  return trimmed;
}

export function normalizeBrandingEntry(
  key: string,
  raw?: Partial<ServiceBranding> | null
): ServiceBranding {
  const def = DEFAULT_BRANDING[key] || DEFAULT_BRANDING.global;
  const fit =
    raw?.objectFit === 'cover' || raw?.objectFit === 'fill' || raw?.objectFit === 'contain'
      ? raw.objectFit
      : def.objectFit || 'contain';
  const scale = clampLogoScale(raw?.logoScale, def.logoScale ?? 1);
  const offsetX = clampLogoOffset(raw?.offsetX, def.offsetX ?? 0);
  const offsetY = clampLogoOffset(raw?.offsetY, def.offsetY ?? 0);

  return {
    logoUrl: resolveEffectiveLogoUrl(key, raw?.logoUrl),
    mainTitle: (raw?.mainTitle || def.mainTitle).trim().slice(0, 100),
    serviceText: (raw?.serviceText || def.serviceText).trim().slice(0, 120),
    slogan: (raw?.slogan || def.slogan).trim().slice(0, 240),
    objectFit: fit,
    logoScale: scale,
    offsetX,
    offsetY,
    ...(typeof raw?.darkInvert === 'boolean'
      ? { darkInvert: raw.darkInvert }
      : typeof def.darkInvert === 'boolean'
      ? { darkInvert: def.darkInvert }
      : {}),
    ...(raw?.updatedAt ? { updatedAt: raw.updatedAt } : {}),
    ...(raw?.updatedBy ? { updatedBy: raw.updatedBy } : {}),
  };
}

export function isCustomBrandingDifferentFromDefault(
  key: string,
  candidate?: Partial<ServiceBranding> | null
): boolean {
  if (!candidate || typeof candidate !== 'object') return false;
  const def = normalizeBrandingEntry(key, DEFAULT_BRANDING[key] || DEFAULT_BRANDING.global);
  const norm = normalizeBrandingEntry(key, candidate);
  return (
    norm.logoUrl !== def.logoUrl ||
    norm.mainTitle !== def.mainTitle ||
    norm.serviceText !== def.serviceText ||
    norm.slogan !== def.slogan ||
    norm.objectFit !== def.objectFit ||
    (norm.logoScale ?? 1) !== (def.logoScale ?? 1) ||
    (norm.offsetX ?? 0) !== (def.offsetX ?? 0) ||
    (norm.offsetY ?? 0) !== (def.offsetY ?? 0) ||
    Boolean(norm.darkInvert) !== Boolean(def.darkInvert)
  );
}

function readRawStoredMap(): BrandingConfig {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    return parsed as BrandingConfig;
  } catch {
    return {};
  }
}

function writeRawStoredOverrides(overrides: BrandingConfig): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (Object.keys(overrides).length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(overrides));
    }
  } catch (err) {
    console.warn('Failed to persist branding cache locally:', err);
  }
}

export function hasCompletedCloudBrandingMigration(): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    return window.localStorage.getItem(CLOUD_MIGRATED_KEY) === '1';
  } catch {
    return false;
  }
}

export function markCloudBrandingMigrated(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(CLOUD_MIGRATED_KEY, '1');
  } catch {
    // Ignore storage error
  }
}

export function isCloudSyncedBrandKey(key: string): boolean {
  return cloudSyncedKeys.has(key);
}

export function getCustomBranding(): BrandingConfig {
  try {
    const parsed = readRawStoredMap();
    const merged: BrandingConfig = { ...DEFAULT_BRANDING };
    for (const key of SITE_BRANDING_KEYS) {
      if (parsed[key]) {
        merged[key] = normalizeBrandingEntry(key, parsed[key]);
      }
    }
    return merged;
  } catch (err) {
    console.warn('Failed to load branding from storage:', err);
    return DEFAULT_BRANDING;
  }
}

/**
 * Returns any pre-cloud localStorage branding customizations that have not yet been
 * saved to Firestore `/site_branding` on the current browser.
 */
export function getPendingLocalMigrationEntries(
  remoteDocs: Partial<BrandingConfig>
): Array<{ key: SiteBrandingKey; entry: ServiceBranding }> {
  if (hasCompletedCloudBrandingMigration()) return [];
  const stored = readRawStoredMap();
  const pending: Array<{ key: SiteBrandingKey; entry: ServiceBranding }> = [];

  for (const key of SITE_BRANDING_KEYS) {
    if (remoteDocs[key]) continue;
    const localCandidate = stored[key];
    if (localCandidate && isCustomBrandingDifferentFromDefault(key, localCandidate)) {
      pending.push({
        key,
        entry: normalizeBrandingEntry(key, localCandidate),
      });
    }
  }
  return pending;
}

/**
 * Reconciles the local cache with the authoritative `/site_branding` collection from Firestore
 * and notifies all mounted subscribers.
 */
export function applyRemoteBrandingSnapshot(
  remoteDocs: Partial<BrandingConfig>
): BrandingConfig {
  const existingLocal = readRawStoredMap();
  const migrated = hasCompletedCloudBrandingMigration();
  const nextOverrides: BrandingConfig = {};

  cloudSyncedKeys.clear();

  for (const key of SITE_BRANDING_KEYS) {
    const remoteEntry = remoteDocs[key];
    if (remoteEntry) {
      cloudSyncedKeys.add(key);
      nextOverrides[key] = normalizeBrandingEntry(key, remoteEntry);
    } else if (!migrated && existingLocal[key] && isCustomBrandingDifferentFromDefault(key, existingLocal[key])) {
      // Preserve pre-cloud customization temporarily until Admin migration uploads it
      nextOverrides[key] = normalizeBrandingEntry(key, existingLocal[key]);
    }
  }

  writeRawStoredOverrides(nextOverrides);
  const fullConfig: BrandingConfig = { ...DEFAULT_BRANDING, ...nextOverrides };
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(BRANDING_CHANGE_EVENT, { detail: fullConfig }));
  }
  return fullConfig;
}

export function saveCustomBranding(config: Partial<BrandingConfig>): void {
  try {
    const currentOverrides = readRawStoredMap();
    const nextOverrides: BrandingConfig = {};

    for (const key of SITE_BRANDING_KEYS) {
      const incoming = config[key];
      if (incoming) {
        const normalized = normalizeBrandingEntry(key, incoming);
        nextOverrides[key] = normalized;
        cloudSyncedKeys.add(key);
      } else if (currentOverrides[key] && isCustomBrandingDifferentFromDefault(key, currentOverrides[key])) {
        nextOverrides[key] = normalizeBrandingEntry(key, currentOverrides[key]);
      }
    }

    writeRawStoredOverrides(nextOverrides);
    const merged: BrandingConfig = { ...DEFAULT_BRANDING, ...nextOverrides };
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(BRANDING_CHANGE_EVENT, { detail: merged }));
    }
  } catch (err) {
    console.info('Failed to save branding:', err);
  }
}

export function resetCustomBranding(key?: string): void {
  try {
    if (key) {
      const currentOverrides = readRawStoredMap();
      delete currentOverrides[key];
      cloudSyncedKeys.delete(key);

      const cleaned: BrandingConfig = {};
      for (const k of SITE_BRANDING_KEYS) {
        if (k !== key && currentOverrides[k] && isCustomBrandingDifferentFromDefault(k, currentOverrides[k])) {
          cleaned[k] = normalizeBrandingEntry(k, currentOverrides[k]);
        }
      }

      writeRawStoredOverrides(cleaned);
      const merged: BrandingConfig = { ...DEFAULT_BRANDING, ...cleaned };
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(BRANDING_CHANGE_EVENT, { detail: merged }));
      }
    } else {
      cloudSyncedKeys.clear();
      writeRawStoredOverrides({});
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent(BRANDING_CHANGE_EVENT, { detail: DEFAULT_BRANDING }));
      }
    }
  } catch (err) {
    console.info('Failed to reset branding:', err);
  }
}

export function subscribeToBrandingChanges(callback: (config: BrandingConfig) => void): () => void {
  const handler = (e: Event) => {
    const customEvent = e as CustomEvent<BrandingConfig>;
    callback(customEvent.detail || getCustomBranding());
  };
  window.addEventListener(BRANDING_CHANGE_EVENT, handler);
  return () => window.removeEventListener(BRANDING_CHANGE_EVENT, handler);
}
