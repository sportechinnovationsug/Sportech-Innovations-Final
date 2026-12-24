/**
 * Defensive utilities for safe browser storage, date formatting, and numeric math
 * to prevent uncaught runtime exceptions and non-exception bugs (NaN, Invalid Date, Storage Quota).
 */

export const RUNTIME_ALERT_EVENT = 'sportech:runtime-alert';
export const SIGNED_OUT_EVENT = 'sportech:signed-out';

export function inferErrorLocationAndFix(
  message: string,
  fallbackLocation = 'Application Form / Action',
  fallbackFix = 'Review the highlighted details and try your action again.'
): { locationLabel: string; userTaskPrompt: string } {
  const lower = String(message || '').toLowerCase();

  if (lower.includes('do not match') && lower.includes('password')) {
    return {
      locationLabel: 'Confirm Password Field',
      userTaskPrompt: 'Re-type the same password in both Password and Confirm Password boxes.',
    };
  }
  if (lower.includes('password') && (lower.includes('6 character') || lower.includes('weak'))) {
    return {
      locationLabel: 'Password Field',
      userTaskPrompt: 'Enter a password with at least 6 characters (combine letters and numbers).',
    };
  }
  if (lower.includes('password')) {
    return {
      locationLabel: 'Password Field',
      userTaskPrompt: 'Double-check your password (watch Caps Lock) or click "Forgot password?" to reset it.',
    };
  }
  if (lower.includes('verified') || lower.includes('verification')) {
    return {
      locationLabel: 'Email Verification',
      userTaskPrompt: 'Open your email inbox, click the Sportech verification link, then click "I\'ve Verified My Email".',
    };
  }
  if (lower.includes('username')) {
    return {
      locationLabel: 'Username / Email Field',
      userTaskPrompt: 'Check the spelling of your educator username or email address and try again.',
    };
  }
  if (lower.includes('email')) {
    return {
      locationLabel: 'Email Address Field',
      userTaskPrompt: 'Enter a valid email address (for example: name@example.com) and try again.',
    };
  }
  if (lower.includes('full name') || lower.includes('display name')) {
    return {
      locationLabel: 'Full Name Field',
      userTaskPrompt: 'Enter your full name in the Name field before continuing.',
    };
  }
  if (lower.includes('youtube') || lower.includes('replay url') || lower.includes('stream')) {
    return {
      locationLabel: 'YouTube Live / Video URL Field',
      userTaskPrompt: 'Paste a shareable YouTube link (youtube.com/live/ID or youtu.be/ID) and ensure "Allow embedding" is enabled.',
    };
  }
  if (lower.includes('quiz') || lower.includes('question')) {
    return {
      locationLabel: 'Quiz / Question Section',
      userTaskPrompt: 'Check every required question and enter or select an answer before submitting.',
    };
  }
  if (lower.includes('8mb') || lower.includes('exceeds') || lower.includes('file') || lower.includes('image') || lower.includes('logo')) {
    return {
      locationLabel: 'File / Image Upload Field',
      userTaskPrompt: 'Choose a valid file/image within the size limit (or paste a shareable web link instead).',
    };
  }
  if (lower.includes('http') || lower.includes('url') || lower.includes('link')) {
    return {
      locationLabel: 'Link / URL Input Field',
      userTaskPrompt: 'Provide a full web link starting with https:// or http:// with no spaces.',
    };
  }
  if (lower.includes('title')) {
    return {
      locationLabel: 'Title Input Field',
      userTaskPrompt: 'Enter a clear title in the Title field before clicking Save.',
    };
  }
  if (lower.includes('instructor')) {
    return {
      locationLabel: 'Instructor Assignment Field',
      userTaskPrompt: 'Choose an instructor from the dropdown directory before saving.',
    };
  }
  if (lower.includes('enrolled') || lower.includes('unit')) {
    return {
      locationLabel: 'Course / Unit Selection',
      userTaskPrompt: 'Verify your course enrolment or select at least one unit before continuing.',
    };
  }
  if (lower.includes('score')) {
    return {
      locationLabel: 'Score Input Field',
      userTaskPrompt: 'Enter a valid number between 0 and the maximum score shown.',
    };
  }
  if (lower.includes('feedback') || lower.includes('comment') || lower.includes('subject') || lower.includes('message') || lower.includes('required fields')) {
    return {
      locationLabel: 'Required Form Fields',
      userTaskPrompt: 'Complete all required text fields before submitting the form.',
    };
  }

  return {
    locationLabel: fallbackLocation,
    userTaskPrompt: fallbackFix,
  };
}

export function dispatchRuntimeNotice(detail: {
  severity: 'error' | 'warning' | 'info';
  title: string;
  locationLabel?: string;
  message: string;
  technicalDetails?: string;
  userTaskPrompt: string;
  actionType?: 'retry' | 'signin' | 'verify_email' | 'reload' | 'clear_cache' | 'external_link';
  actionLabel?: string;
  actionUrl?: string;
  source?: string;
  errorCode?: string;
  rawError?: string;
  dedupeKey?: string;
}): void {
  if (typeof window === 'undefined') return;
  try {
    const inferred = !detail.locationLabel
      ? inferErrorLocationAndFix(detail.message, detail.source || 'Sportech Workspace', detail.userTaskPrompt)
      : null;
    window.dispatchEvent(
      new CustomEvent(RUNTIME_ALERT_EVENT, {
        detail: {
          ...detail,
          locationLabel: detail.locationLabel || inferred?.locationLabel,
          technicalDetails: detail.technicalDetails || detail.rawError || detail.message,
        },
      })
    );
  } catch {
    // Ignore CustomEvent failure in non-DOM test environments
  }
}

export function notifyPopupError(params: {
  title: string;
  where: string;
  message: string;
  howToFix?: string;
  technicalDetails?: string;
  severity?: 'error' | 'warning';
  source?: string;
  dedupeKey?: string;
}): void {
  const inferred = inferErrorLocationAndFix(params.message, params.where, params.howToFix);
  const specificWhere =
    inferred.locationLabel !== params.where && !params.where.includes(inferred.locationLabel)
      ? `${params.where} · ${inferred.locationLabel}`
      : params.where;

  dispatchRuntimeNotice({
    severity: params.severity || 'error',
    title: params.title,
    locationLabel: specificWhere,
    message: params.message,
    technicalDetails: params.technicalDetails || `${params.title} at ${specificWhere}: ${params.message}`,
    userTaskPrompt: params.howToFix || inferred.userTaskPrompt,
    source: params.source || params.where,
    dedupeKey: params.dedupeKey || `${params.where}:${params.message.slice(0, 60).toLowerCase()}`,
  });
}

export function isStorageQuotaError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const anyErr = err as { name?: string; code?: number; message?: string };
  const msg = String(anyErr.message || '').toLowerCase();
  return (
    anyErr.name === 'QuotaExceededError' ||
    anyErr.name === 'NS_ERROR_DOM_QUOTA_REACHED' ||
    anyErr.code === 22 ||
    anyErr.code === 1014 ||
    msg.includes('quotaexceedederror') ||
    msg.includes('exceeded the quota') ||
    msg.includes('storage quota')
  );
}

export function safeStorageGet(key: string): string | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeStorageSet(key: string, value: string): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(key, value);
    return true;
  } catch (err) {
    if (isStorageQuotaError(err)) {
      dispatchRuntimeNotice({
        severity: 'warning',
        title: 'Browser Offline Storage Full',
        message: 'Your browser local storage cache has reached capacity.',
        userTaskPrompt:
          'Click "Clear Offline Cache" to free temporary space. Your cloud records in the database remain safe.',
        actionType: 'clear_cache',
        actionLabel: 'Clear Offline Cache',
        source: 'localStorage',
        dedupeKey: 'storage-quota-exceeded',
      });
    }
    return false;
  }
}

export function safeStorageRemove(key: string): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(key);
  } catch {
    // Ignore restricted storage errors
  }
}

export function clearSportechOfflineCaches(): number {
  let cleared = 0;
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 0;
    const keysToRemove: string[] = [];
    for (let i = 0; i < window.localStorage.length; i++) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith('sportech_') && (k.endsWith('_cache') || k.includes('_cache_'))) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => {
      window.localStorage.removeItem(k);
      cleared++;
    });
  } catch {
    // Ignore restricted storage errors
  }
  return cleared;
}

const CONTENT_CACHE_KEYS_TO_PURGE = [
  'sportech_site_content_v1',
  'sportech_shop_site_content_v2',
  'sportech_innovations_nav_v1',
  'sportech_innovations_services_v1',
  'sportech_news_categories_v1',
  'sportech_news_articles_v1',
  'sportech_company_categories_v1',
  'sportech_company_entries_v1',
  'sportech_educators_cache',
  'sportech_materials_cache',
  'sportech_submissions_cache',
  'sportech_shop_custom_products_v1',
  'sportech_shop_deleted_product_ids_v1',
  'sportech_shop_pickup_locations_v1',
];

export function clearAllSportechContentCaches(): number {
  let cleared = clearSportechOfflineCaches();
  try {
    if (typeof window === 'undefined' || !window.localStorage) return cleared;
    CONTENT_CACHE_KEYS_TO_PURGE.forEach((k) => {
      if (window.localStorage.getItem(k) !== null) {
        window.localStorage.removeItem(k);
        cleared++;
      }
    });
  } catch {
    // Ignore restricted storage errors
  }
  return cleared;
}

const CLEAN_SLATE_MIGRATION_KEY = 'sportech_clean_slate_migration_v1';

export function ensureCleanSlateCacheMigration(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (window.localStorage.getItem(CLEAN_SLATE_MIGRATION_KEY) === '1') return;
    clearAllSportechContentCaches();
    window.localStorage.setItem(CLEAN_SLATE_MIGRATION_KEY, '1');
  } catch {
    // Ignore storage access errors
  }
}

export function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw || typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function safeFormatDate(
  value: string | number | Date | null | undefined,
  locale: string = 'en-GB',
  fallback: string = '—'
): string {
  if (value === null || value === undefined || value === '') return fallback;
  try {
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return fallback;
    return d.toLocaleDateString(locale);
  } catch {
    return fallback;
  }
}

export function safeFormatDateTime(
  value: string | number | Date | null | undefined,
  locale: string = 'en-GB',
  fallback: string = '—'
): string {
  if (value === null || value === undefined || value === '') return fallback;
  try {
    const d = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(d.getTime())) return fallback;
    return d.toLocaleString(locale);
  } catch {
    return fallback;
  }
}

export function safeFiniteNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export function safePercentage(numerator: number, denominator: number, clamp: boolean = true): number {
  const num = safeFiniteNumber(numerator, 0);
  const den = safeFiniteNumber(denominator, 0);
  if (den <= 0) return 0;
  const pct = Math.round((num / den) * 100);
  if (!Number.isFinite(pct)) return 0;
  return clamp ? Math.max(0, Math.min(100, pct)) : Math.max(0, pct);
}

export function isSafeHttpUrl(rawUrl?: string | null): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    if (parsed.username || parsed.password) return false;
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function sanitizeSafeHref(
  rawUrl?: string | null,
  options: { allowSafeAttachmentDataUri?: boolean; allowRelative?: boolean } = {}
): string | undefined {
  const trimmed = String(rawUrl || '').trim();
  if (!trimmed || trimmed.length > 2_000_000) return undefined;
  if (/[\u0000-\u001f\u007f]/.test(trimmed)) return undefined;

  if (options.allowRelative && trimmed.startsWith('/') && !trimmed.startsWith('//')) {
    return trimmed;
  }
  if (/^blob:/i.test(trimmed)) {
    return trimmed;
  }
  if (
    options.allowSafeAttachmentDataUri &&
    /^data:(?:application\/pdf|image\/(?:png|jpe?g|webp|gif)|audio\/(?:mpeg|mp3|wav|ogg|webm|mp4)|video\/(?:mp4|webm|ogg));base64,[a-zA-Z0-9+/=]+$/i.test(
      trimmed
    )
  ) {
    return trimmed;
  }
  return isSafeHttpUrl(trimmed) ? trimmed : undefined;
}

export function sanitizeTelHref(rawPhone?: string | null): string | undefined {
  const cleaned = String(rawPhone || '').replace(/[^0-9+()\-.\s]/g, '').trim();
  if (!cleaned || cleaned.replace(/[^0-9]/g, '').length < 3) return undefined;
  return `tel:${cleaned}`;
}

export function sanitizeMailtoHref(rawEmail?: string | null): string | undefined {
  const cleaned = String(rawEmail || '').trim().toLowerCase();
  if (!cleaned || cleaned.length > 120) return undefined;
  if (/[\u0000-\u001f\s<>"'?&#]/.test(cleaned)) return undefined;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleaned)) return undefined;
  return `mailto:${cleaned}`;
}

export function isTrustedYouTubeOrigin(origin: string): boolean {
  const clean = String(origin || '').trim().toLowerCase();
  return (
    clean === 'https://www.youtube.com' ||
    clean === 'https://www.youtube-nocookie.com' ||
    clean === 'https://youtube.com' ||
    clean === 'https://m.youtube.com'
  );
}

export function isTrustedVimeoOrigin(origin: string): boolean {
  const clean = String(origin || '').trim().toLowerCase();
  return clean === 'https://player.vimeo.com';
}

export function resolveTrustedEmbedTargetOrigin(srcUrl?: string | null): string | null {
  const trimmed = String(srcUrl || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    const origin = parsed.origin.toLowerCase();
    if (isTrustedYouTubeOrigin(origin) || isTrustedVimeoOrigin(origin)) {
      return origin;
    }
    return null;
  } catch {
    return null;
  }
}

export function openSafeExternalUrl(rawUrl?: string | null): boolean {
  const trimmed = String(rawUrl || '').trim();
  if (!isSafeHttpUrl(trimmed) || typeof window === 'undefined') {
    return false;
  }
  const newWin = window.open(trimmed, '_blank', 'noopener,noreferrer');
  if (newWin) {
    newWin.opener = null;
  }
  return true;
}

const UNSAFE_DOWNLOAD_EXTENSIONS = new Set([
  'exe', 'bat', 'cmd', 'com', 'scr', 'msi', 'msp', 'pif', 'reg', 'inf',
  'sh', 'bash', 'zsh', 'ps1', 'psm1', 'psd1', 'vbs', 'vbe', 'wsf', 'wsh',
  'js', 'mjs', 'cjs', 'jse', 'hta', 'chm',
  'html', 'htm', 'xhtml', 'shtml', 'mht', 'mhtml', 'svg', 'svgz', 'xml', 'xsl', 'xslt',
  'php', 'phtml', 'phar', 'jsp', 'asp', 'aspx', 'dll', 'so', 'dylib', 'cpl',
  'jar', 'apk', 'dmg', 'iso', 'lnk', 'scf',
]);

export function sanitizeDownloadFilename(
  rawName?: string | null,
  fallback = 'sportech_download'
): string {
  const baseOnly = String(rawName || '')
    .split(/[\\/]/)
    .pop()
    ?.replace(/[\u0000-\u001f\u007f<>:"|?*]/g, '_')
    .replace(/\s+/g, '_')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+/, '')
    .trim();

  if (!baseOnly) return fallback;
  const parts = baseOnly.split('.').filter(Boolean);
  if (parts.length <= 1) {
    const clean = (parts[0] || fallback).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 100);
    return clean || fallback;
  }

  const ext = parts.pop()!.toLowerCase().replace(/[^a-z0-9]/g, '');
  const stem =
    parts
      .filter((p) => !UNSAFE_DOWNLOAD_EXTENSIONS.has(p.toLowerCase()))
      .join('_')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 90) || fallback;

  if (!ext || UNSAFE_DOWNLOAD_EXTENSIONS.has(ext)) {
    return `${stem}_safe.txt`;
  }
  return `${stem}.${ext}`;
}

export function triggerSafeFileDownload(params: {
  url?: string | null;
  fileName?: string | null;
  authorized?: boolean;
}): { ok: boolean; error?: string } {
  if (params.authorized === false) {
    return { ok: false, error: 'You are not authorized to download this file.' };
  }
  const safeHref = sanitizeSafeHref(params.url, { allowSafeAttachmentDataUri: true });
  if (!safeHref) {
    return { ok: false, error: 'File link is invalid or blocked for security reasons.' };
  }
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return { ok: false, error: 'Browser download is unavailable in this environment.' };
  }

  const safeName = sanitizeDownloadFilename(params.fileName, 'sportech_file');

  try {
    let downloadUrl = safeHref;
    let shouldRevoke = false;

    if (safeHref.startsWith('data:')) {
      const commaIdx = safeHref.indexOf(',');
      const meta = commaIdx > 0 ? safeHref.slice(5, commaIdx) : '';
      const mimeType = meta.split(';')[0] || 'application/octet-stream';
      const b64 = commaIdx > 0 ? safeHref.slice(commaIdx + 1) : '';
      const binary = window.atob(b64);
      const bytes = new Uint8Array(binary.length);
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
      }
      const blob = new Blob([bytes], { type: mimeType });
      downloadUrl = URL.createObjectURL(blob);
      shouldRevoke = true;
    }

    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = safeName;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    if (shouldRevoke) {
      window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1500);
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Unable to trigger secure file download.' };
  }
}
