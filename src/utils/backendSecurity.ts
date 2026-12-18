/**
 * Runtime-neutral Backend & Edge API Security Utilities
 * Compatible with Express (Node.js 22+), Cloudflare Workers, and Vite middleware.
 *
 * Provides:
 * - WebCrypto Firebase ID token (RS256) verification against Google JWKs
 * - Origin & CSRF protection for browser state-changing endpoints
 * - SSRF private/reserved IP & hostname blocking
 * - Prototype-pollution, NoSQL operator ($...), and schema/depth validation
 * - Server-side binary file upload validation & secure download response headers
 */

import {
  computeBufferSha256Hex,
  generateRandomizedStorageKey,
  sanitizeUploadFilename,
  UPLOAD_MAX_BYTES,
  UploadExpectedCategory,
  validateBinaryUploadBytes,
} from './fileSecurity.ts';

export const DEFAULT_FIREBASE_PROJECT_ID = 'ai-studio-applet-webapp-540b4';
export const FIREBASE_PROJECT_ID = DEFAULT_FIREBASE_PROJECT_ID;
export const FIREBASE_JWK_URL =
  'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com';

export function resolveFirebaseProjectId(overrideProjectId?: string | null): string {
  const fromArg = typeof overrideProjectId === 'string' ? overrideProjectId.trim() : '';
  if (fromArg) return fromArg;
  if (typeof process !== 'undefined' && process.env) {
    const fromEnv = (process.env.FIREBASE_PROJECT_ID || '').trim();
    if (fromEnv) return fromEnv;
  }
  return DEFAULT_FIREBASE_PROJECT_ID;
}

const MAX_JWT_LENGTH = 4096;
const DEFAULT_JWK_TTL_MS = 5 * 60 * 1000;

interface CachedJwks {
  keysByKid: Map<string, JsonWebKey>;
  expiresAtMs: number;
}

let cachedJwks: CachedJwks | null = null;
let inflightJwkFetch: Promise<Map<string, JsonWebKey>> | null = null;

export function clearFirebaseJwkCache(): void {
  cachedJwks = null;
  inflightJwkFetch = null;
}

function getHeaderCaseInsensitive(
  headers: Headers | Record<string, string | string[] | undefined>,
  name: string
): string {
  if (typeof Headers !== 'undefined' && headers instanceof Headers) {
    return (headers.get(name) || '').trim();
  }
  const target = name.toLowerCase();
  const record = headers as Record<string, string | string[] | undefined>;
  for (const [k, v] of Object.entries(record)) {
    if (k.toLowerCase() === target) {
      if (Array.isArray(v)) return String(v[0] || '').trim();
      return String(v || '').trim();
    }
  }
  return '';
}

// ---------------------------------------------------------------------------
// 1. SSRF: Private, Loopback, Metadata & Internal Hostname Blocking
// ---------------------------------------------------------------------------

function parseSingleIPv4Segment(seg: string): number | null {
  if (!seg) return null;
  if (/^0x[0-9a-f]+$/i.test(seg)) {
    const val = Number.parseInt(seg, 16);
    return Number.isFinite(val) ? val : null;
  }
  if (/^0[0-7]+$/.test(seg) && seg.length > 1) {
    const val = Number.parseInt(seg, 8);
    return Number.isFinite(val) ? val : null;
  }
  if (/^\d+$/.test(seg)) {
    const val = Number.parseInt(seg, 10);
    return Number.isFinite(val) ? val : null;
  }
  return null;
}

function isRestrictedIPv4Tuple(a: number, b: number, c: number, d: number): boolean {
  if (a < 0 || a > 255 || b < 0 || b > 255 || c < 0 || c > 255 || d < 0 || d > 255) {
    return true;
  }
  if (a === 0) return true; // 0.0.0.0/8 "this network"
  if (a === 10) return true; // 10.0.0.0/8 RFC1918
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 RFC1918
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return true; // IETF / TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 RFC1918
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function tryParseIPv4Host(host: string): [number, number, number, number] | null {
  const parts = host.split('.');
  if (parts.length === 1) {
    const num = parseSingleIPv4Segment(parts[0]);
    if (num !== null && num >= 0 && num <= 0xffffffff) {
      return [(num >>> 24) & 0xff, (num >>> 16) & 0xff, (num >>> 8) & 0xff, num & 0xff];
    }
    return null;
  }
  if (parts.length === 4) {
    const nums = parts.map(parseSingleIPv4Segment);
    if (nums.every((n) => n !== null && n >= 0 && n <= 255)) {
      return nums as [number, number, number, number];
    }
  }
  return null;
}

export function isPrivateOrReservedHostname(rawHostname: string): boolean {
  const clean = (rawHostname || '').trim().toLowerCase().replace(/\.+$/, '');
  if (!clean) return true;

  // Strip IPv6 brackets if present
  const host = clean.startsWith('[') && clean.endsWith(']') ? clean.slice(1, -1) : clean;

  if (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host.endsWith('.local') ||
    host.endsWith('.internal') ||
    host.endsWith('.localdomain') ||
    host.endsWith('.arpa') ||
    host === 'metadata.google.internal' ||
    host === 'metadata'
  ) {
    return true;
  }

  // IPv4 (including decimal/hex/octal obfuscations)
  const ipv4 = tryParseIPv4Host(host);
  if (ipv4) {
    return isRestrictedIPv4Tuple(ipv4[0], ipv4[1], ipv4[2], ipv4[3]);
  }

  // IPv6 literals
  if (host.includes(':')) {
    const normalizedV6 = host.split('%')[0];
    if (
      normalizedV6 === '::' ||
      normalizedV6 === '::1' ||
      normalizedV6 === '0:0:0:0:0:0:0:0' ||
      normalizedV6 === '0:0:0:0:0:0:0:1'
    ) {
      return true;
    }
    if (/^(fc|fd)[0-9a-f]{2}:/i.test(normalizedV6)) return true; // ULA fc00::/7
    if (/^fe[89ab][0-9a-f]:/i.test(normalizedV6)) return true; // Link-local fe80::/10
    if (/^ff[0-9a-f]{2}:/i.test(normalizedV6)) return true; // Multicast

    // IPv4-mapped IPv6 e.g. ::ffff:127.0.0.1 or ::ffff:7f00:0001
    const v4MappedDotted = normalizedV6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
    if (v4MappedDotted) {
      const mapped = tryParseIPv4Host(v4MappedDotted[1]);
      if (!mapped || isRestrictedIPv4Tuple(mapped[0], mapped[1], mapped[2], mapped[3])) return true;
    }
    const v4MappedHex = normalizedV6.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/i);
    if (v4MappedHex) {
      const hi = Number.parseInt(v4MappedHex[1], 16);
      const lo = Number.parseInt(v4MappedHex[2], 16);
      if (isRestrictedIPv4Tuple((hi >> 8) & 0xff, hi & 0xff, (lo >> 8) & 0xff, lo & 0xff)) {
        return true;
      }
    }
    // Conservative: public YouTube probes never use raw IPv6 literals
    return true;
  }

  // Single-label internal hostnames (e.g. http://redis or http://metadata)
  if (!host.includes('.')) return true;

  return false;
}

export function validateSafeOutboundHttpsUrl(
  rawUrl: string,
  isAllowedHost: (hostname: string) => boolean
): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.port !== '') {
      return null;
    }
    if (isPrivateOrReservedHostname(parsed.hostname)) {
      return null;
    }
    if (!isAllowedHost(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// 2. Origin & CSRF Validation
// ---------------------------------------------------------------------------

const TRUSTED_ORIGIN_PATTERNS: RegExp[] = [
  /^https:\/\/(?:[a-z0-9-]+\.)*sportech(?:innovations|education)\.(?:com|ug|org)$/i,
  /^https:\/\/sportech-(?:education|innovations-final)\.sportechinnovationsug\.workers\.dev$/i,
  /^https:\/\/ais-(?:dev|pre)-[a-z0-9-]+(?:\.[a-z0-9-]+)?\.run\.app$/i,
  /^http:\/\/(?:localhost|127\.0\.0\.1):3000$/i,
];

function parseConfiguredOrigins(extraOrigins?: string | readonly string[] | null): Set<string> {
  const out = new Set<string>();
  const addCsv = (raw: string | undefined) => {
    if (!raw) return;
    for (const part of raw.split(',')) {
      const trimmed = part.trim();
      if (!trimmed) continue;
      try {
        const parsed = new URL(trimmed);
        if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
          out.add(parsed.origin);
        }
      } catch {
        // Ignore malformed configured origin entries
      }
    }
  };

  if (typeof process !== 'undefined' && process.env) {
    addCsv(process.env.TRUSTED_API_ORIGINS);
    addCsv(process.env.APP_URL);
  }
  if (typeof extraOrigins === 'string') {
    addCsv(extraOrigins);
  } else if (Array.isArray(extraOrigins)) {
    for (const item of extraOrigins) addCsv(item);
  }
  return out;
}

export function isTrustedApiOrigin(
  originHeader: string | null | undefined,
  requestOrigin?: string | null,
  extraTrustedOrigins?: string | readonly string[] | null
): boolean {
  const clean = (originHeader || '').trim();
  if (!clean || clean === 'null') return false;

  let parsed: URL;
  try {
    parsed = new URL(clean);
  } catch {
    return false;
  }
  const normalizedOrigin = parsed.origin;
  if (requestOrigin && normalizedOrigin === requestOrigin) {
    return true;
  }
  const configured = parseConfiguredOrigins(extraTrustedOrigins);
  if (configured.has(normalizedOrigin)) {
    return true;
  }
  return TRUSTED_ORIGIN_PATTERNS.some((pattern) => pattern.test(normalizedOrigin));
}

export function validateApiOriginAndCsrf(params: {
  method: string;
  headers: Headers | Record<string, string | string[] | undefined>;
  requestOrigin: string;
  requireJsonOnMutation?: boolean;
  extraTrustedOrigins?: string | readonly string[] | null;
}): { ok: true; allowedOrigin: string | null } | { ok: false; status: number; error: string } {
  const method = (params.method || 'GET').toUpperCase();
  const originHeader = getHeaderCaseInsensitive(params.headers, 'origin');
  const refererHeader = getHeaderCaseInsensitive(params.headers, 'referer');
  const secFetchSite = getHeaderCaseInsensitive(params.headers, 'sec-fetch-site').toLowerCase();

  let allowedOrigin: string | null = null;

  if (originHeader) {
    if (!isTrustedApiOrigin(originHeader, params.requestOrigin, params.extraTrustedOrigins)) {
      return { ok: false, status: 403, error: 'Untrusted request origin.' };
    }
    allowedOrigin = new URL(originHeader).origin;
  } else if (refererHeader && (method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE')) {
    try {
      const refOrigin = new URL(refererHeader).origin;
      if (!isTrustedApiOrigin(refOrigin, params.requestOrigin, params.extraTrustedOrigins)) {
        return { ok: false, status: 403, error: 'Untrusted request referer.' };
      }
    } catch {
      return { ok: false, status: 403, error: 'Invalid request referer.' };
    }
  } else if (secFetchSite === 'cross-site') {
    return { ok: false, status: 403, error: 'Cross-site request blocked.' };
  }

  if (
    params.requireJsonOnMutation !== false &&
    (method === 'POST' || method === 'PUT' || method === 'PATCH')
  ) {
    const contentType = getHeaderCaseInsensitive(params.headers, 'content-type').toLowerCase();
    if (!contentType.includes('application/json')) {
      return {
        ok: false,
        status: 415,
        error: 'Content-Type must be application/json.',
      };
    }
  }

  return { ok: true, allowedOrigin };
}

// ---------------------------------------------------------------------------
// 3. Injection, Prototype Pollution & Structured JSON Validation
// ---------------------------------------------------------------------------

const FORBIDDEN_POLLUTION_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export interface JsonValidationOptions {
  maxBytes?: number;
  maxDepth?: number;
  maxKeys?: number;
  maxStringLength?: number;
  allowedTopLevelKeys?: readonly string[];
}

export function inspectJsonPayloadSafety(
  root: unknown,
  options: JsonValidationOptions = {}
): { ok: true; data: Record<string, unknown> } | { ok: false; status: 400; error: string } {
  const maxDepth = options.maxDepth ?? 5;
  const maxKeys = options.maxKeys ?? 80;
  const maxStringLength = options.maxStringLength ?? 4096;

  if (!root || typeof root !== 'object' || Array.isArray(root)) {
    return { ok: false, status: 400, error: 'Request body must be a JSON object.' };
  }

  let totalKeys = 0;

  const inspectNode = (node: unknown, depth: number): unknown => {
    if (depth > maxDepth) {
      throw new Error('Request JSON exceeds maximum nesting depth.');
    }
    if (node === null || node === undefined) return node;
    if (typeof node === 'string') {
      if (node.includes('\u0000')) {
        throw new Error('Request payload contains illegal null byte.');
      }
      return node.length > maxStringLength ? node.slice(0, maxStringLength) : node;
    }
    if (typeof node === 'number') {
      if (!Number.isFinite(node)) {
        throw new Error('Request payload contains non-finite number.');
      }
      return node;
    }
    if (typeof node === 'boolean') return node;

    if (Array.isArray(node)) {
      if (node.length > 50) {
        throw new Error('Request array exceeds maximum allowed length.');
      }
      return node.map((item) => inspectNode(item, depth + 1));
    }

    if (typeof node === 'object') {
      const ownNames = Object.getOwnPropertyNames(node);
      const cleanObj: Record<string, unknown> = {};
      for (const key of ownNames) {
        totalKeys += 1;
        if (totalKeys > maxKeys) {
          throw new Error('Request payload exceeds maximum allowed fields.');
        }
        if (FORBIDDEN_POLLUTION_KEYS.has(key)) {
          throw new Error('Forbidden prototype property detected.');
        }
        if (key.startsWith('$') || key.includes('\u0000')) {
          throw new Error('Disallowed operator or null-byte key detected.');
        }
        if (depth === 0 && options.allowedTopLevelKeys && !options.allowedTopLevelKeys.includes(key)) {
          throw new Error(`Unexpected parameter: ${key.slice(0, 40)}`);
        }
        const desc = Object.getOwnPropertyDescriptor(node, key);
        cleanObj[key] = inspectNode(desc ? desc.value : undefined, depth + 1);
      }
      return cleanObj;
    }

    throw new Error('Unsupported value type in JSON payload.');
  };

  try {
    const clean = inspectNode(root, 0) as Record<string, unknown>;
    return { ok: true, data: clean };
  } catch (err) {
    return {
      ok: false,
      status: 400,
      error: err instanceof Error ? err.message : 'Invalid request payload.',
    };
  }
}

export function parseAndValidateJsonText(
  rawText: string,
  options: JsonValidationOptions = {}
): { ok: true; data: Record<string, unknown> } | { ok: false; status: 400 | 413; error: string } {
  const maxBytes = options.maxBytes ?? 32_768;
  const byteLength = new TextEncoder().encode(rawText || '').byteLength;
  if (byteLength > maxBytes) {
    return { ok: false, status: 413, error: 'Payload exceeds maximum allowed size.' };
  }
  const trimmed = (rawText || '').trim();
  if (!trimmed) {
    return { ok: false, status: 400, error: 'Request body cannot be empty.' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, status: 400, error: 'Invalid JSON request body.' };
  }
  return inspectJsonPayloadSafety(parsed, options);
}

// ---------------------------------------------------------------------------
// 4. WebCrypto Firebase ID Token Verification (RS256)
// ---------------------------------------------------------------------------

function decodeBase64UrlToBytes(segment: string): Uint8Array<ArrayBuffer> {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (base64.length % 4)) % 4;
  const padded = base64 + '='.repeat(padLen);
  const binary = atob(padded);
  const buffer = new ArrayBuffer(binary.length);
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function decodeBase64UrlJson<T = Record<string, unknown>>(segment: string): T | null {
  try {
    const bytes = decodeBase64UrlToBytes(segment);
    const jsonStr = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed as T;
  } catch {
    return null;
  }
}

function parseMaxAgeMs(cacheControlHeader: string | null): number {
  if (!cacheControlHeader) return DEFAULT_JWK_TTL_MS;
  const match = cacheControlHeader.match(/max-age=(\d+)/i);
  if (!match) return DEFAULT_JWK_TTL_MS;
  const seconds = Number.parseInt(match[1], 10);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_JWK_TTL_MS;
  return Math.min(Math.max(seconds * 1000, 30_000), 60 * 60 * 1000);
}

async function fetchGoogleFirebaseJwks(
  fetcher: typeof fetch = fetch,
  forceRefresh = false
): Promise<Map<string, JsonWebKey>> {
  const now = Date.now();
  if (!forceRefresh && cachedJwks && cachedJwks.expiresAtMs > now) {
    return cachedJwks.keysByKid;
  }
  if (inflightJwkFetch) {
    return inflightJwkFetch;
  }

  inflightJwkFetch = (async () => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetcher(FIREBASE_JWK_URL, {
        method: 'GET',
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        signal: controller.signal,
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        throw new Error(`JWK fetch returned HTTP ${res.status}`);
      }
      const data = (await res.json()) as { keys?: JsonWebKey[] };
      const keysByKid = new Map<string, JsonWebKey>();
      if (Array.isArray(data?.keys)) {
        for (const k of data.keys) {
          const kid = (k as JsonWebKey & { kid?: string }).kid;
          if (typeof kid === 'string' && kid && k.kty === 'RSA') {
            keysByKid.set(kid, k);
          }
        }
      }
      if (keysByKid.size === 0) {
        throw new Error('No RSA public keys returned by Firebase JWK endpoint');
      }
      const ttlMs = parseMaxAgeMs(res.headers.get('cache-control'));
      cachedJwks = { keysByKid, expiresAtMs: Date.now() + ttlMs };
      return keysByKid;
    } finally {
      clearTimeout(timer);
      inflightJwkFetch = null;
    }
  })();

  return inflightJwkFetch;
}

export type FirebaseTokenVerifyResult =
  | {
      valid: true;
      uid: string;
      email?: string;
      emailVerified: boolean;
      signInProvider?: string;
      claims: Record<string, unknown>;
    }
  | {
      valid: false;
      status: 401;
      code: string;
      error: string;
    };

export function extractBearerToken(
  headersOrValue: Headers | Record<string, string | string[] | undefined> | string | null | undefined
): string | null {
  let raw = '';
  if (typeof headersOrValue === 'string') {
    raw = headersOrValue.trim();
  } else if (headersOrValue) {
    raw = getHeaderCaseInsensitive(headersOrValue, 'authorization');
  }
  if (!raw) return null;
  const match = raw.match(/^Bearer\s+([A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+\.[A-Za-z0-9\-_]+)$/i);
  return match ? match[1] : null;
}

export async function verifyFirebaseIdToken(
  tokenOrHeaders:
    | string
    | Headers
    | Record<string, string | string[] | undefined>
    | null
    | undefined,
  options: {
    projectId?: string;
    nowSeconds?: number;
    jwkOverride?: Record<string, JsonWebKey>;
    fetcher?: typeof fetch;
  } = {}
): Promise<FirebaseTokenVerifyResult> {
  const token =
    typeof tokenOrHeaders === 'string' && tokenOrHeaders.includes('.') && !tokenOrHeaders.includes(' ')
      ? tokenOrHeaders.trim()
      : extractBearerToken(tokenOrHeaders);

  if (!token || token.length > MAX_JWT_LENGTH) {
    return {
      valid: false,
      status: 401,
      code: 'missing_or_malformed_token',
      error: 'Authentication required.',
    };
  }

  const parts = token.split('.');
  if (parts.length !== 3 || parts.some((p) => !p)) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_token_structure',
      error: 'Authentication required.',
    };
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  const header = decodeBase64UrlJson<{ alg?: unknown; kid?: unknown; typ?: unknown }>(headerB64);
  const payload = decodeBase64UrlJson<Record<string, unknown>>(payloadB64);

  if (!header || !payload) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_token_encoding',
      error: 'Authentication required.',
    };
  }

  if (header.alg !== 'RS256' || typeof header.kid !== 'string' || !header.kid.trim()) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_token_header',
      error: 'Authentication required.',
    };
  }

  const projectId = resolveFirebaseProjectId(options.projectId);
  const expectedIss = `https://securetoken.google.com/${projectId}`;
  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);

  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : '';
  const aud = payload.aud;
  const iss = payload.iss;
  const exp = typeof payload.exp === 'number' ? payload.exp : Number.NaN;
  const iat = typeof payload.iat === 'number' ? payload.iat : Number.NaN;
  const authTime = typeof payload.auth_time === 'number' ? payload.auth_time : 0;

  if (aud !== projectId || iss !== expectedIss) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_token_audience_or_issuer',
      error: 'Authentication required.',
    };
  }

  if (!sub || sub.length > 128) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_token_subject',
      error: 'Authentication required.',
    };
  }

  if (!Number.isFinite(exp) || exp <= nowSec - 30) {
    return {
      valid: false,
      status: 401,
      code: 'token_expired',
      error: 'Session expired. Please sign in again.',
    };
  }

  if (!Number.isFinite(iat) || iat > nowSec + 60 || authTime > nowSec + 60) {
    return {
      valid: false,
      status: 401,
      code: 'invalid_token_timestamps',
      error: 'Authentication required.',
    };
  }

  let jwk: JsonWebKey | undefined;
  try {
    if (options.jwkOverride) {
      jwk = options.jwkOverride[header.kid];
    } else {
      let keys = await fetchGoogleFirebaseJwks(options.fetcher || fetch, false);
      jwk = keys.get(header.kid);
      if (!jwk) {
        keys = await fetchGoogleFirebaseJwks(options.fetcher || fetch, true);
        jwk = keys.get(header.kid);
      }
    }
  } catch {
    return {
      valid: false,
      status: 401,
      code: 'key_lookup_failed',
      error: 'Unable to verify authentication token.',
    };
  }

  if (!jwk) {
    return {
      valid: false,
      status: 401,
      code: 'unknown_signing_key',
      error: 'Authentication required.',
    };
  }

  try {
    const cryptoKey = await crypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
      false,
      ['verify']
    );
    const encodedInput = new TextEncoder().encode(`${headerB64}.${payloadB64}`);
    const signingInput = new Uint8Array(new ArrayBuffer(encodedInput.byteLength));
    signingInput.set(encodedInput);
    const signatureBytes = decodeBase64UrlToBytes(signatureB64);
    const verified = await crypto.subtle.verify(
      { name: 'RSASSA-PKCS1-v1_5' },
      cryptoKey,
      signatureBytes,
      signingInput
    );

    if (!verified) {
      return {
        valid: false,
        status: 401,
        code: 'invalid_signature',
        error: 'Authentication required.',
      };
    }
  } catch {
    return {
      valid: false,
      status: 401,
      code: 'signature_verification_error',
      error: 'Authentication required.',
    };
  }

  const firebaseClaim =
    payload.firebase && typeof payload.firebase === 'object'
      ? (payload.firebase as Record<string, unknown>)
      : undefined;

  return {
    valid: true,
    uid: sub,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    emailVerified: payload.email_verified === true,
    signInProvider:
      firebaseClaim && typeof firebaseClaim.sign_in_provider === 'string'
        ? firebaseClaim.sign_in_provider
        : undefined,
    claims: payload,
  };
}

// ---------------------------------------------------------------------------
// 5. Server-Side File Upload Validation & Download Protection Headers
// ---------------------------------------------------------------------------

const SAFE_DOWNLOAD_INLINE_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
]);

const ALLOWED_DOWNLOAD_MIMES = new Set([
  ...SAFE_DOWNLOAD_INLINE_MIMES,
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/zip',
  'application/rtf',
  'text/plain',
  'text/csv',
  'application/json',
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'audio/mpeg',
  'audio/wav',
  'audio/ogg',
  'audio/mp4',
]);

export function buildSecureDownloadHeaders(params: {
  fileName: string;
  mimeType: string;
  inline?: boolean;
  maxAgeSeconds?: number;
}): Record<string, string> {
  const lowerMime = (params.mimeType || '').split(';')[0].trim().toLowerCase();
  const safeContentType = ALLOWED_DOWNLOAD_MIMES.has(lowerMime)
    ? lowerMime
    : 'application/octet-stream';
  const fallbackExt = safeContentType === 'application/octet-stream' ? 'bin' : undefined;
  const safeName = sanitizeUploadFilename(params.fileName, fallbackExt);

  const useInline = Boolean(params.inline) && SAFE_DOWNLOAD_INLINE_MIMES.has(safeContentType);
  const disposition = useInline
    ? `inline; filename="${safeName}"`
    : `attachment; filename="${safeName}"`;

  const cacheControl =
    typeof params.maxAgeSeconds === 'number' && params.maxAgeSeconds > 0
      ? `private, max-age=${Math.min(3600, Math.floor(params.maxAgeSeconds))}, no-transform`
      : 'private, no-store, no-cache, must-revalidate';

  return {
    'Content-Type': safeContentType,
    'Content-Disposition': disposition,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': cacheControl,
    Pragma: 'no-cache',
    Expires: '0',
    'Content-Security-Policy': "default-src 'none'; sandbox",
  };
}

const ALLOWED_UPLOAD_CATEGORIES = new Set<UploadExpectedCategory>([
  'image',
  'logo',
  'document',
  'video',
  'audio',
]);

const ALLOWED_UPLOAD_SCOPES = new Set([
  'submission',
  'material',
  'avatar',
  'logo',
  'talk',
  'private',
]);

function decodeBase64Prefix(rawB64: string, maxDecodedBytes = 32 * 1024): Uint8Array | null {
  const cleaned = (rawB64 || '').replace(/\s+/g, '');
  if (!cleaned || cleaned.length > 48_000 || !/^[A-Za-z0-9+/=]+$/.test(cleaned)) {
    return null;
  }
  try {
    const binary = atob(cleaned);
    if (binary.length === 0 || binary.length > maxDecodedBytes) {
      return null;
    }
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export async function evaluateFileUploadValidationRequest(
  data: Record<string, unknown>,
  verifiedUid: string
): Promise<
  | {
      ok: true;
      status: 200;
      body: {
        ok: true;
        verifiedMime: string;
        sanitizedFileName: string;
        storageObjectKey: string;
        sha256Prefix?: string;
        scanStatus: 'verified_clean';
        downloadPolicy: {
          headers: Record<string, string>;
          signedUrlMaxTtlSeconds: number;
        };
      };
    }
  | {
      ok: false;
      status: 400 | 413 | 415;
      error: string;
    }
> {
  const fileName = typeof data.fileName === 'string' ? data.fileName.trim() : '';
  const rawCategory = typeof data.category === 'string' ? data.category.trim().toLowerCase() : '';
  const sizeBytes = typeof data.sizeBytes === 'number' ? data.sizeBytes : Number.NaN;
  const headerBase64 = typeof data.headerBase64 === 'string' ? data.headerBase64 : '';
  const rawScope = typeof data.scope === 'string' ? data.scope.trim().toLowerCase() : 'private';

  if (!fileName || fileName.length > 180) {
    return { ok: false, status: 400, error: 'Valid fileName is required.' };
  }
  if (!ALLOWED_UPLOAD_CATEGORIES.has(rawCategory as UploadExpectedCategory)) {
    return { ok: false, status: 400, error: 'Unsupported upload category.' };
  }
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) {
    return { ok: false, status: 400, error: 'Valid positive sizeBytes is required.' };
  }

  const bytes = decodeBase64Prefix(headerBase64);
  if (!bytes) {
    return { ok: false, status: 400, error: 'Valid base64 headerBase64 binary prefix is required.' };
  }

  const category = rawCategory as UploadExpectedCategory;
  const validation = validateBinaryUploadBytes(
    bytes,
    fileName,
    category,
    UPLOAD_MAX_BYTES[category],
    sizeBytes
  );

  if (!validation.valid || !validation.detectedMime || !validation.sanitizedFileName) {
    const errMsg = validation.error || 'Uploaded file failed binary security verification.';
    const status = errMsg.includes('maximum permitted upload size')
      ? 413
      : validation.magicCategory === 'dangerous' || errMsg.includes('Security check rejected')
        ? 415
        : 400;
    return { ok: false, status, error: errMsg };
  }

  const safeScope = ALLOWED_UPLOAD_SCOPES.has(rawScope) ? rawScope : 'private';
  const safeUid = verifiedUid.replace(/[^a-zA-Z0-9_-]/g, '') || 'user';
  const storageObjectKey = generateRandomizedStorageKey(`${safeScope}/${safeUid}`, validation.detectedMime);
  const sha256Prefix = await computeBufferSha256Hex(bytes);
  const headers = buildSecureDownloadHeaders({
    fileName: validation.sanitizedFileName,
    mimeType: validation.detectedMime,
    inline: false,
  });

  return {
    ok: true,
    status: 200,
    body: {
      ok: true,
      verifiedMime: validation.detectedMime,
      sanitizedFileName: validation.sanitizedFileName,
      storageObjectKey,
      sha256Prefix,
      scanStatus: 'verified_clean',
      downloadPolicy: {
        headers,
        signedUrlMaxTtlSeconds: 300,
      },
    },
  };
}

// ---------------------------------------------------------------------------
// 6. Inbound Webhook Signature, Timestamp Replay & Duplicate Event Guard
// ---------------------------------------------------------------------------

export class WebhookReplayGuard {
  private seenEvents = new Map<string, number>();

  public markIfFresh(eventId: string, nowMs = Date.now(), ttlMs = 24 * 60 * 60 * 1000): boolean {
    const cleanId = (eventId || '').trim();
    if (!cleanId) return false;

    if (this.seenEvents.size > 2000) {
      for (const [k, expiresAt] of this.seenEvents.entries()) {
        if (expiresAt <= nowMs) this.seenEvents.delete(k);
      }
      while (this.seenEvents.size > 5000) {
        const oldest = this.seenEvents.keys().next().value;
        if (!oldest) break;
        this.seenEvents.delete(oldest);
      }
    }

    const existingExpiry = this.seenEvents.get(cleanId);
    if (existingExpiry && existingExpiry > nowMs) {
      return false;
    }

    this.seenEvents.set(cleanId, nowMs + Math.max(60_000, ttlMs));
    return true;
  }
}

function timingSafeHexEqual(expectedHex: string, actualHex: string): boolean {
  const a = expectedHex.trim().toLowerCase();
  const b = actualHex.trim().toLowerCase();
  if (!a || a.length !== b.length || !/^[0-9a-f]+$/.test(a) || !/^[0-9a-f]+$/.test(b)) {
    return false;
  }
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function parseWebhookSignatureHeader(
  signatureHeader: string,
  timestampHeader?: string
): { timestampSec: number; signatures: string[] } | null {
  const cleanSig = (signatureHeader || '').trim();
  if (!cleanSig) return null;

  // Format 1: Stripe-style "t=1700000000,v1=hex..."
  if (cleanSig.includes('v1=') && cleanSig.includes('t=')) {
    let ts = Number.NaN;
    const sigs: string[] = [];
    for (const part of cleanSig.split(',')) {
      const [k, v] = part.split('=').map((s) => s.trim());
      if (k === 't' && /^\d+$/.test(v || '')) ts = Number.parseInt(v, 10);
      if (k === 'v1' && v) sigs.push(v);
    }
    return Number.isFinite(ts) && sigs.length > 0 ? { timestampSec: ts, signatures: sigs } : null;
  }

  // Format 2: Separate timestamp header + "sha256=hex" or raw "hex"
  const cleanTs = (timestampHeader || '').trim();
  if (!/^\d+$/.test(cleanTs)) return null;
  const normalizedHex = cleanSig.replace(/^sha256=/i, '').trim();
  if (!normalizedHex) return null;
  return {
    timestampSec: Number.parseInt(cleanTs, 10),
    signatures: [normalizedHex],
  };
}

export async function signWebhookPayloadHmacSha256(
  rawBody: string,
  timestampSec: number,
  secret: string
): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const signedBytes = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${timestampSec}.${rawBody}`)
  );
  const arr = new Uint8Array(signedBytes);
  let hex = '';
  for (let i = 0; i < arr.length; i++) {
    hex += arr[i].toString(16).padStart(2, '0');
  }
  return hex;
}

export async function verifySignedWebhookRequest(params: {
  rawBody: string;
  signatureHeader: string;
  timestampHeader?: string;
  secret: string | null | undefined;
  replayGuard?: WebhookReplayGuard;
  nowSeconds?: number;
  maxSkewSeconds?: number;
  maxBytes?: number;
  allowedTopLevelKeys?: readonly string[];
}): Promise<
  | { ok: true; status: 200; eventId: string; data: Record<string, unknown> }
  | { ok: false; status: 400 | 401 | 409 | 413 | 503; error: string }
> {
  const secret = (params.secret || '').trim();
  if (!secret) {
    return { ok: false, status: 503, error: 'Webhook verification secret is not configured.' };
  }

  const parsedHeader = parseWebhookSignatureHeader(params.signatureHeader, params.timestampHeader);
  if (!parsedHeader) {
    return { ok: false, status: 401, error: 'Missing or invalid webhook signature header.' };
  }

  const nowSec = params.nowSeconds ?? Math.floor(Date.now() / 1000);
  const maxSkew = params.maxSkewSeconds ?? 300;
  if (Math.abs(nowSec - parsedHeader.timestampSec) > maxSkew) {
    return { ok: false, status: 401, error: 'Webhook timestamp outside allowed replay window.' };
  }

  const expectedSig = await signWebhookPayloadHmacSha256(
    params.rawBody,
    parsedHeader.timestampSec,
    secret
  );
  const sigMatched = parsedHeader.signatures.some((candidate) =>
    timingSafeHexEqual(expectedSig, candidate)
  );
  if (!sigMatched) {
    return { ok: false, status: 401, error: 'Webhook signature verification failed.' };
  }

  const jsonRes = parseAndValidateJsonText(params.rawBody, {
    maxBytes: params.maxBytes ?? 64 * 1024,
    maxDepth: 5,
    maxKeys: 60,
    allowedTopLevelKeys: params.allowedTopLevelKeys,
  });
  if (!jsonRes.ok) {
    return { ok: false, status: jsonRes.status, error: jsonRes.error };
  }

  const eventId =
    typeof jsonRes.data.id === 'string' && jsonRes.data.id.trim()
      ? jsonRes.data.id.trim().slice(0, 128)
      : typeof jsonRes.data.eventId === 'string' && jsonRes.data.eventId.trim()
        ? jsonRes.data.eventId.trim().slice(0, 128)
        : '';

  if (!eventId) {
    return { ok: false, status: 400, error: 'Webhook payload missing unique event id.' };
  }

  if (params.replayGuard && !params.replayGuard.markIfFresh(eventId, nowSec * 1000)) {
    return { ok: false, status: 409, error: 'Duplicate webhook event ignored.' };
  }

  return { ok: true, status: 200, eventId, data: jsonRes.data };
}


// ---------------------------------------------------------------------------
// Supabase access tokens (Supabase backend). The token is checked by asking
// Supabase Auth itself (/auth/v1/user), which validates the signature with
// whatever signing keys the project uses, then the result is cached briefly.
// ---------------------------------------------------------------------------
const SUPABASE_TOKEN_CACHE_MS = 60_000;
const SUPABASE_TOKEN_CACHE_MAX = 500;
const supabaseTokenCache = new Map<string, { expiresAt: number; result: FirebaseTokenVerifyResult }>();

function normaliseSupabaseUrl(raw?: string | null): string {
  return String(raw || '').trim().replace(/\/+$/, '');
}

/** True when the bearer token was issued by the given Supabase project. */
export function isSupabaseIssuedToken(token: string, supabaseUrl?: string | null): boolean {
  const base = normaliseSupabaseUrl(supabaseUrl);
  if (!base) return false;
  const payload = decodeBase64UrlJson<Record<string, unknown>>(token.split('.')[1] || '');
  return Boolean(payload && payload.iss === `${base}/auth/v1`);
}

export async function verifySupabaseAccessToken(
  tokenOrHeaders: string | Headers | Record<string, string | string[] | undefined> | null | undefined,
  options: { supabaseUrl?: string | null; apiKey?: string | null; fetcher?: typeof fetch; nowSeconds?: number }
): Promise<FirebaseTokenVerifyResult> {
  const deny = (code: string): FirebaseTokenVerifyResult => ({
    valid: false,
    status: 401,
    code,
    error: 'Authentication required.',
  });
  const base = normaliseSupabaseUrl(options.supabaseUrl);
  const apiKey = String(options.apiKey || '').trim();
  if (!base || !apiKey) return deny('supabase_not_configured');

  const token =
    typeof tokenOrHeaders === 'string' && tokenOrHeaders.includes('.') && !tokenOrHeaders.includes(' ')
      ? tokenOrHeaders.trim()
      : extractBearerToken(tokenOrHeaders);
  if (!token || token.length > MAX_JWT_LENGTH) return deny('missing_or_malformed_token');

  const payload = decodeBase64UrlJson<Record<string, unknown>>(token.split('.')[1] || '');
  const nowSec = options.nowSeconds ?? Math.floor(Date.now() / 1000);
  if (!payload) return deny('invalid_token_encoding');
  if (payload.iss !== `${base}/auth/v1`) return deny('invalid_token_audience_or_issuer');
  if (payload.role !== 'authenticated' || payload.aud !== 'authenticated') return deny('invalid_token_audience_or_issuer');
  if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return deny('token_expired');

  const cached = supabaseTokenCache.get(token);
  if (cached && cached.expiresAt > Date.now()) return cached.result;

  let user: Record<string, unknown> | null = null;
  try {
    const res = await (options.fetcher || fetch)(`${base}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: apiKey },
    });
    if (!res.ok) return deny('token_rejected');
    user = (await res.json()) as Record<string, unknown>;
  } catch {
    return deny('token_verification_unavailable');
  }
  const id = typeof user?.id === 'string' ? user.id : '';
  if (!id || id !== payload.sub) return deny('token_rejected');
  const appMeta = (user?.app_metadata || {}) as Record<string, unknown>;
  const legacyUid = typeof appMeta.legacy_firebase_uid === 'string' ? appMeta.legacy_firebase_uid.trim() : '';
  const result: FirebaseTokenVerifyResult = {
    valid: true,
    uid: legacyUid || id,
    email: typeof user?.email === 'string' ? user.email : undefined,
    emailVerified: Boolean(user?.email_confirmed_at),
    signInProvider: typeof appMeta.provider === 'string' ? appMeta.provider : undefined,
    claims: payload,
  };
  if (supabaseTokenCache.size >= SUPABASE_TOKEN_CACHE_MAX) {
    const oldest = supabaseTokenCache.keys().next().value;
    if (oldest) supabaseTokenCache.delete(oldest);
  }
  supabaseTokenCache.set(token, {
    expiresAt: Date.now() + Math.min(SUPABASE_TOKEN_CACHE_MS, Math.max(0, (payload.exp as number) * 1000 - Date.now())),
    result,
  });
  return result;
}

/**
 * Verifies the signed-in user's token from either backend: Supabase tokens
 * when a Supabase project is configured and issued the token, otherwise the
 * existing Firebase verification (unchanged).
 */
export async function verifyAppIdToken(
  headers: string | Headers | Record<string, string | string[] | undefined> | null | undefined,
  options: { projectId?: string; supabaseUrl?: string | null; supabaseApiKey?: string | null; fetcher?: typeof fetch } = {}
): Promise<FirebaseTokenVerifyResult> {
  const token =
    typeof headers === 'string' && headers.includes('.') && !headers.includes(' ')
      ? headers.trim()
      : extractBearerToken(headers);
  if (token && isSupabaseIssuedToken(token, options.supabaseUrl)) {
    return verifySupabaseAccessToken(token, {
      supabaseUrl: options.supabaseUrl,
      apiKey: options.supabaseApiKey,
      fetcher: options.fetcher,
    });
  }
  return verifyFirebaseIdToken(headers, { projectId: options.projectId });
}
