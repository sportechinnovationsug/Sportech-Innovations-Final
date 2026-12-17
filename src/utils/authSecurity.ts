/**
 * Shared client & cross-runtime authentication security utilities:
 * - Strong password policy & CSPRNG password generator
 * - Input validation & sanitization (email, username, display name)
 * - Progressive brute-force throttling & credential-stuffing detection (temporary cooldowns only)
 * - Automated registration bot guard (honeypot + dwell time)
 * - Generic non-enumerating auth error helpers & storage hygiene
 */

export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export const IDLE_TIMEOUT_PRIVILEGED_MS = 30 * 60 * 1000; // 30 minutes for Admins & Educators
export const IDLE_TIMEOUT_LEARNER_MS = 60 * 60 * 1000; // 60 minutes for Learners
export const IDLE_WARNING_LEAD_MS = 2 * 60 * 1000; // 2-minute countdown before auto-logout
export const TOKEN_REFRESH_INTERVAL_MS = 15 * 60 * 1000; // 15-minute token freshness check

export const GENERIC_LOGIN_ERROR =
  'Invalid sign-in credentials. Please verify your email/username and password, or reset your password.';
export const GENERIC_RESET_MESSAGE =
  'If an account exists for that email address, password reset instructions have been sent. Check your inbox and spam folder.';

const COMMON_WEAK_PASSWORDS = new Set([
  'password',
  'password123',
  'password1234',
  'password123!',
  'passw0rd1234',
  '123456789012',
  'qwertyuiop12',
  'qwerty123456',
  'admin1234567',
  'administrator',
  'sportech1234',
  'sportech2025',
  'sportech2026',
  'welcome12345',
  'letmein12345',
  'football1234',
  'changeme1234',
  'iloveyou1234',
  'p@ssw0rd1234',
]);

export interface PasswordValidationResult {
  valid: boolean;
  score: 0 | 1 | 2 | 3 | 4;
  strength: 'weak' | 'fair' | 'good' | 'strong';
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Strong' | 'Very Strong';
  requirements: {
    minLength: boolean;
    maxLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasNumber: boolean;
    hasSpecial: boolean;
    noControlOrBoundarySpaces: boolean;
    notCommonOrPersonal: boolean;
  };
  errors: string[];
}

export function validateStrongPassword(
  password: string,
  contextHints: string[] = []
): PasswordValidationResult {
  const raw = typeof password === 'string' ? password : '';
  const trimmedMatch = raw.trim() === raw;
  const noControl = !/[\u0000-\u001F\u007F]/.test(raw);
  const noControlOrBoundarySpaces = raw.length > 0 && trimmedMatch && noControl;

  const minLength = raw.length >= PASSWORD_MIN_LENGTH;
  const maxLength = raw.length <= PASSWORD_MAX_LENGTH;
  const hasUpper = /[A-Z]/.test(raw);
  const hasLower = /[a-z]/.test(raw);
  const hasNumber = /[0-9]/.test(raw);
  const hasSpecial = /[^A-Za-z0-9\s]/.test(raw);

  const lower = raw.toLowerCase();
  const normalizedAlphaNum = lower.replace(/[^a-z0-9]/g, '');
  let containsPersonalOrCommon = COMMON_WEAK_PASSWORDS.has(lower);

  if (!containsPersonalOrCommon && normalizedAlphaNum.length >= 6) {
    for (const weak of COMMON_WEAK_PASSWORDS) {
      if (lower.includes(weak.replace(/[^a-z0-9]/g, '')) && lower.length <= 16) {
        containsPersonalOrCommon = true;
        break;
      }
    }
  }

  if (!containsPersonalOrCommon) {
    for (const hint of contextHints) {
      const cleaned = String(hint || '').toLowerCase().trim();
      if (!cleaned) continue;
      const parts = cleaned
        .split(/[\s@._\-+]+/)
        .map((p) => p.trim())
        .filter((p) => p.length >= 4);
      for (const token of parts) {
        if (token !== 'sportech' && token !== 'gmail' && token !== 'com' && lower.includes(token)) {
          containsPersonalOrCommon = true;
          break;
        }
      }
      if (containsPersonalOrCommon) break;
    }
  }

  const notCommonOrPersonal = !containsPersonalOrCommon;

  const errors: string[] = [];
  if (!minLength) {
    errors.push(`Password must be at least ${PASSWORD_MIN_LENGTH} characters long.`);
  }
  if (!maxLength) {
    errors.push(`Password must not exceed ${PASSWORD_MAX_LENGTH} characters.`);
  }
  if (!noControlOrBoundarySpaces) {
    errors.push('Password cannot start or end with spaces or contain control characters.');
  }
  if (!hasUpper) errors.push('Include at least one uppercase letter (A-Z).');
  if (!hasLower) errors.push('Include at least one lowercase letter (a-z).');
  if (!hasNumber) errors.push('Include at least one number (0-9).');
  if (!hasSpecial) errors.push('Include at least one special symbol (e.g. ! @ # $ % & *).');
  if (!notCommonOrPersonal) {
    errors.push('Avoid common passwords or parts of your name, username, or email address.');
  }

  const classesMet = [hasUpper, hasLower, hasNumber, hasSpecial].filter(Boolean).length;
  let score: 0 | 1 | 2 | 3 | 4 = 0;
  if (raw.length >= 6) score = 1;
  if (raw.length >= 10 && classesMet >= 3) score = 2;
  if (minLength && classesMet === 4 && notCommonOrPersonal && noControlOrBoundarySpaces) {
    score = raw.length >= 16 ? 4 : 3;
  }

  const labelMap: Record<0 | 1 | 2 | 3 | 4, PasswordValidationResult['label']> = {
    0: 'Very Weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Strong',
    4: 'Very Strong',
  };

  const strengthMap: Record<0 | 1 | 2 | 3 | 4, PasswordValidationResult['strength']> = {
    0: 'weak',
    1: 'weak',
    2: 'fair',
    3: 'good',
    4: 'strong',
  };

  return {
    valid: errors.length === 0,
    score,
    strength: strengthMap[score],
    label: labelMap[score],
    requirements: {
      minLength,
      maxLength,
      hasUpper,
      hasLower,
      hasNumber,
      hasSpecial,
      noControlOrBoundarySpaces,
      notCommonOrPersonal,
    },
    errors,
  };
}

/**
 * Cryptographically random strong password generator for ephemeral account bootstrap.
 */
export function generateCryptographicPassword(length = 16): string {
  const safeLength = Math.max(PASSWORD_MIN_LENGTH, Math.min(32, length));
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const special = '!@#$%^&*()-_=+';
  const all = upper + lower + digits + special;

  const getRandInt = (max: number): number => {
    if (typeof globalThis.crypto?.getRandomValues === 'function') {
      const arr = new Uint32Array(1);
      const limit = Math.floor(0xffffffff / max) * max;
      let val = 0;
      do {
        globalThis.crypto.getRandomValues(arr);
        val = arr[0];
      } while (val >= limit);
      return val % max;
    }
    throw new Error('Cryptographic RNG unavailable');
  };

  const chars: string[] = [
    upper[getRandInt(upper.length)],
    lower[getRandInt(lower.length)],
    digits[getRandInt(digits.length)],
    special[getRandInt(special.length)],
  ];

  while (chars.length < safeLength) {
    chars.push(all[getRandInt(all.length)]);
  }

  for (let i = chars.length - 1; i > 0; i--) {
    const j = getRandInt(i + 1);
    const tmp = chars[i];
    chars[i] = chars[j];
    chars[j] = tmp;
  }

  return chars.join('');
}

export function validateEmailAddress(
  email: string,
  options?: { allowInternal?: boolean }
): { valid: boolean; normalized: string; error?: string } {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized, error: 'Email address is required.' };
  }
  if (normalized.length > 120) {
    return { valid: false, normalized, error: 'Email address is too long.' };
  }
  if (/[<>\u0000-\u001F\s]/.test(normalized) || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
    return { valid: false, normalized, error: 'Please enter a valid email address.' };
  }
  if (!options?.allowInternal && normalized.endsWith('@sportech.internal')) {
    return { valid: false, normalized, error: 'Please enter a real external email address.' };
  }
  return { valid: true, normalized };
}

export function validateUsername(username: string): { valid: boolean; normalized: string; error?: string } {
  const normalized = String(username || '').trim().toLowerCase();
  if (!normalized) {
    return { valid: false, normalized, error: 'Username is required.' };
  }
  if (!/^[a-z0-9_.-]{3,40}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'Username must be 3-40 characters using lowercase letters, numbers, underscores, dots, or hyphens.',
    };
  }
  return { valid: true, normalized };
}

export function sanitizeDisplayNameInput(name: string): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = String(name || '')
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2) {
    return { valid: false, cleaned, error: 'Full name must be at least 2 characters.' };
  }
  if (cleaned.length > 100) {
    return { valid: false, cleaned: cleaned.slice(0, 100), error: 'Full name must be 100 characters or fewer.' };
  }
  return { valid: true, cleaned };
}

/**
 * Deterministic non-reversible identifier hash so failed-attempt throttling keys
 * never store raw user emails in browser storage.
 */
export function hashIdentifierForThrottle(identifier: string): string {
  const normalized = String(identifier || '').trim().toLowerCase();
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < normalized.length; i++) {
    const code = normalized.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `id_${(h1 >>> 0).toString(36)}_${(h2 >>> 0).toString(36)}`;
}

// =========================================================================
// CLIENT-SIDE BRUTE-FORCE & CREDENTIAL-STUFFING THROTTLE (NON-PERMANENT)
// =========================================================================
export type AuthThrottleAction = 'signin' | 'signup' | 'reset' | 'mfa';

interface ThrottleBucket {
  failures: number;
  blockedUntil: number;
  lastAttemptAt: number;
}

interface ThrottleStoreState {
  buckets: Record<string, ThrottleBucket>;
  distinctFailedIdentifiers: { hash: string; at: number }[];
  sweepBlockedUntil: number;
}

const THROTTLE_STORAGE_KEY = 'sportech_auth_throttle_v1';
const MAX_COOLDOWN_MS = 15 * 60 * 1000; // Hard cap: 15 minutes (never permanent lockout)
const FAILURE_WINDOW_MS = 20 * 60 * 1000;
const STUFFING_WINDOW_MS = 10 * 60 * 1000;

let memoryThrottleState: ThrottleStoreState = {
  buckets: {},
  distinctFailedIdentifiers: [],
  sweepBlockedUntil: 0,
};

function readThrottleState(nowMs: number): ThrottleStoreState {
  let state: ThrottleStoreState | null = null;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      const raw = window.sessionStorage.getItem(THROTTLE_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as ThrottleStoreState;
        if (parsed && typeof parsed === 'object' && parsed.buckets) {
          state = parsed;
        }
      }
    }
  } catch {
    // Fallback to in-memory state
  }
  const active = state || memoryThrottleState;
  // Prune expired buckets and sweep entries
  const prunedBuckets: Record<string, ThrottleBucket> = {};
  for (const [k, b] of Object.entries(active.buckets || {})) {
    if (b && (b.blockedUntil > nowMs || nowMs - b.lastAttemptAt < FAILURE_WINDOW_MS)) {
      prunedBuckets[k] = b;
    }
  }
  const prunedDistinct = (active.distinctFailedIdentifiers || []).filter(
    (entry) => nowMs - entry.at < STUFFING_WINDOW_MS
  );
  return {
    buckets: prunedBuckets,
    distinctFailedIdentifiers: prunedDistinct,
    sweepBlockedUntil: active.sweepBlockedUntil > nowMs ? active.sweepBlockedUntil : 0,
  };
}

function writeThrottleState(state: ThrottleStoreState): void {
  memoryThrottleState = state;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(THROTTLE_STORAGE_KEY, JSON.stringify(state));
    }
  } catch {
    // Ignore storage unavailability
  }
}

export function resetClientAuthThrottleStore(): void {
  memoryThrottleState = { buckets: {}, distinctFailedIdentifiers: [], sweepBlockedUntil: 0 };
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.removeItem(THROTTLE_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
}

export interface ClientThrottleStatus {
  allowed: boolean;
  retryAfterSeconds: number;
  failures: number;
  attemptsInWindow: number;
  suspicious: boolean;
  suspiciousReason?: 'rapid_brute_force' | 'credential_stuffing_sweep';
}

export function checkAuthThrottleStatus(
  action: AuthThrottleAction,
  identifier: string,
  nowMs = Date.now()
): ClientThrottleStatus {
  const state = readThrottleState(nowMs);
  const idHash = hashIdentifierForThrottle(identifier || 'anonymous');
  const key = `${action}:${idHash}`;
  const bucket = state.buckets[key];

  const bucketBlockedMs = bucket && bucket.blockedUntil > nowMs ? bucket.blockedUntil - nowMs : 0;
  const sweepBlockedMs = state.sweepBlockedUntil > nowMs ? state.sweepBlockedUntil - nowMs : 0;
  const maxBlockedMs = Math.max(bucketBlockedMs, sweepBlockedMs);

  const distinctCount = new Set(state.distinctFailedIdentifiers.map((x) => x.hash)).size;
  const suspiciousReason =
    sweepBlockedMs > 0 || distinctCount >= 4
      ? 'credential_stuffing_sweep'
      : (bucket?.failures || 0) >= 5
      ? 'rapid_brute_force'
      : undefined;

  return {
    allowed: maxBlockedMs <= 0,
    retryAfterSeconds: maxBlockedMs > 0 ? Math.ceil(maxBlockedMs / 1000) : 0,
    failures: bucket?.failures || 0,
    attemptsInWindow: bucket?.failures || 0,
    suspicious: Boolean(suspiciousReason),
    suspiciousReason,
  };
}

export function recordAuthAttemptFailure(
  action: AuthThrottleAction,
  identifier: string,
  nowMs = Date.now()
): ClientThrottleStatus {
  const state = readThrottleState(nowMs);
  const idHash = hashIdentifierForThrottle(identifier || 'anonymous');
  const key = `${action}:${idHash}`;
  const prev = state.buckets[key];

  const failures = (prev ? prev.failures : 0) + 1;

  // Progressive temporary backoff (capped at 15 min, NEVER permanent lockout)
  let cooldownMs = 0;
  if (action === 'signin') {
    if (failures >= 10) cooldownMs = MAX_COOLDOWN_MS;
    else if (failures >= 7) cooldownMs = 3 * 60 * 1000;
    else if (failures >= 5) cooldownMs = 60 * 1000;
    else if (failures >= 3) cooldownMs = 15 * 1000;
  } else if (action === 'mfa') {
    if (failures >= 6) cooldownMs = 5 * 60 * 1000;
    else if (failures >= 3) cooldownMs = 45 * 1000;
  } else if (action === 'signup') {
    if (failures >= 6) cooldownMs = 5 * 60 * 1000;
    else if (failures >= 4) cooldownMs = 45 * 1000;
  } else if (action === 'reset') {
    if (failures >= 5) cooldownMs = 5 * 60 * 1000;
    else if (failures >= 3) cooldownMs = 30 * 1000;
  }

  state.buckets[key] = {
    failures,
    blockedUntil: cooldownMs > 0 ? nowMs + cooldownMs : 0,
    lastAttemptAt: nowMs,
  };

  let suspiciousReason: ClientThrottleStatus['suspiciousReason'];
  if (action === 'signin') {
    state.distinctFailedIdentifiers.push({ hash: idHash, at: nowMs });
    const distinctHashes = new Set(state.distinctFailedIdentifiers.map((x) => x.hash));
    if (distinctHashes.size >= 4) {
      // Multi-account credential stuffing sweep detected in one session -> temporary 2m pause
      state.sweepBlockedUntil = Math.max(state.sweepBlockedUntil, nowMs + 2 * 60 * 1000);
      suspiciousReason = 'credential_stuffing_sweep';
    } else if (failures >= 5) {
      suspiciousReason = 'rapid_brute_force';
    }
  }

  writeThrottleState(state);

  const nextStatus = checkAuthThrottleStatus(action, identifier, nowMs);
  return {
    ...nextStatus,
    suspicious: nextStatus.suspicious || Boolean(suspiciousReason),
    suspiciousReason: nextStatus.suspiciousReason || suspiciousReason,
  };
}

export function clearAuthThrottleOnSuccess(action: AuthThrottleAction, identifier: string, nowMs = Date.now()): void {
  const state = readThrottleState(nowMs);
  const idHash = hashIdentifierForThrottle(identifier || 'anonymous');
  const key = `${action}:${idHash}`;
  delete state.buckets[key];
  if (action === 'signin') {
    state.distinctFailedIdentifiers = state.distinctFailedIdentifiers.filter((x) => x.hash !== idHash);
  }
  writeThrottleState(state);
}

// =========================================================================
// AUTOMATED REGISTRATION BOT GUARD
// =========================================================================
export function validateBotProtection(params: {
  honeypotValue?: string;
  formOpenedAtMs?: number;
  nowMs?: number;
  minDwellMs?: number;
}): { allowed: boolean; reason?: string } {
  const nowMs = params.nowMs ?? Date.now();
  const minDwell = params.minDwellMs ?? 1200;

  if (params.honeypotValue && params.honeypotValue.trim().length > 0) {
    return {
      allowed: false,
      reason: 'Automated submission detected. Please refresh and try again manually.',
    };
  }
  if (typeof params.formOpenedAtMs === 'number' && params.formOpenedAtMs > 0 && nowMs - params.formOpenedAtMs < minDwell) {
    return {
      allowed: false,
      reason: 'Please review your registration details carefully before submitting.',
    };
  }
  return { allowed: true };
}

// =========================================================================
// AUTH ERROR NORMALIZATION & STORAGE HYGIENE
// =========================================================================
export function isInvalidCredentialOrNotFoundCode(code?: string): boolean {
  const normalized = String(code || '').toLowerCase();
  return (
    normalized.includes('auth/user-not-found') ||
    normalized.includes('auth/wrong-password') ||
    normalized.includes('auth/invalid-credential') ||
    normalized.includes('auth/invalid-login-credentials')
  );
}

/**
 * Scrub all user-scoped & potentially sensitive browser storage keys on logout
 * or account deletion without destroying non-user UI preferences.
 */
export function scrubSensitiveAuthStorage(targetUid?: string): number {
  let removed = 0;
  const scrubStore = (store: Storage | undefined | null) => {
    if (!store) return;
    const toRemove: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const key = store.key(i);
      if (!key) continue;
      if (
        key.startsWith('sportech_user_profile_') ||
        (targetUid && key === `sportech_user_profile_${targetUid}`) ||
        key === 'sportech_active_service' ||
        key === 'sportech_educators_cache' ||
        key === 'sportech_error_reports_cache' ||
        key === 'sportech_pending_error_reports_queue' ||
        key === 'sportech_enrolments_cache' ||
        key === 'sportech_progress_cache' ||
        key === 'sportech_submissions_cache' ||
        key === 'sportech_shop_local_orders_v1' ||
        key === 'sportech_materials_cache' ||
        key === 'sportech_admin_platform' ||
        key === 'sportech_yt_studio_channel_url'
      ) {
        toRemove.push(key);
      }
    }
    toRemove.forEach((k) => {
      try {
        store.removeItem(k);
        removed++;
      } catch {
        // Ignore
      }
    });
  };

  try {
    if (typeof window !== 'undefined') {
      scrubStore(window.localStorage);
      scrubStore(window.sessionStorage);
    }
  } catch {
    // Ignore storage denial
  }
  return removed;
}
