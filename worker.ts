import { badgeIssuer, makeBadge, publicBadgeKey, readBadgeCertificate } from './src/utils/openBadge';
import { readSiteStatus } from './src/utils/siteStatus';
import { sendQueuedEmails } from './src/utils/emailQueue';
import { PUBLIC_SITE_ORIGIN } from './src/utils/siteOrigin';
import { saveCounters } from './src/utils/appUseServer';
import { noteSecurity } from './src/utils/securityEvents';
import { answerParentRequest, runParentRules } from './src/utils/parentRequests';
import { watchSite } from './src/utils/siteAlerts';
import type { AlertMemory } from './src/utils/siteAlerts';
import type { SmtpConnect } from './src/utils/smtpClient';
import {
  buildServerMonitorUrl,
  probeYouTubeLiveStatus,
  YouTubeLiveProbeResult,
} from './src/utils/youtubeLiveProbe';
import {
  resolveUsernameSignInConfig,
  signInWithUsername,
  type UsernameSignInConfig,
} from './src/utils/usernameSignIn';
import {
  AuthRateLimitGuard,
  EndpointRateLimiter,
  GuardAuthAction,
  sanitizeLogText,
  sanitizeSecurityEventPayload,
} from './src/utils/serverAuthGuard';
import {
  evaluateFileUploadValidationRequest,
  extractBearerToken,
  FirebaseTokenVerifyResult,
  isTrustedApiOrigin,
  parseAndValidateJsonText,
  resolveFirebaseProjectId,
  validateApiOriginAndCsrf,
  verifyAppIdToken,
} from './src/utils/backendSecurity';
import {
  confirmPayment,
  sendRefund,
  checkRefund,
  isSafePaymentId,
  PaymentError,
  resolvePaymentsConfig,
  startPayment,
  type PaymentsConfig,
} from './src/utils/pesapalPayments';
import {
  buildContentSecurityPolicy,
  STRICT_PERMISSIONS_POLICY,
} from './src/utils/securityHeaders';

const ALLOWED_WORKER_GUARD_ACTIONS = new Set<GuardAuthAction>([
  'signin',
  'signup',
  'reset',
  'mfa',
  'password_change',
]);
const ALLOWED_WORKER_GUARD_OUTCOMES = new Set(['attempt', 'failure', 'success']);
const SENSITIVE_KEYS = /password|passcode|token|secret|authorization|cookie|credential/i;
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const IDENTITY_HINT_KEYS = new Set(['uid', 'userId', 'role', 'adminTier', 'isSuperAdmin', 'isAdmin']);

function resolveWorkerClientIp(request: Request): string {
  return (
    sanitizeLogText(
      request.headers.get('cf-connecting-ip') ||
        request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
        'edge-client',
      64
    ) || 'edge-client'
  );
}

export interface AssetsBinding {
  fetch: (request: Request) => Promise<Response>;
}

export interface WorkerEnv {
  ASSETS?: AssetsBinding;
  FIREBASE_PROJECT_ID?: string;
  TRUSTED_API_ORIGINS?: string;
  /** Supabase project URL and publishable key (to verify Supabase sign-in tokens). */
  SUPABASE_URL?: string;
  SUPABASE_PUBLISHABLE_KEY?: string;
  WEBHOOK_SIGNING_SECRET?: string;
  /** Online payments (task 8.2). Secrets: entered by the owner in the Cloudflare dashboard. */
  PESAPAL_CONSUMER_KEY?: string;
  PESAPAL_CONSUMER_SECRET?: string;
  /** 'live' only when the owner approves going live; anything else means the Pesapal sandbox. */
  PESAPAL_MODE?: string;
  SUPABASE_SECRET_KEY?: string;
  /** Google app password for the order and course emails (task 10.6b). A Worker secret. */
  GMAIL_APP_PASSWORD?: string;
  /** The private key of the digital badges (a JWK). A Worker secret. */
  BADGE_SIGNING_KEY?: string;
  /** Remembers which site problem the owner was told about (KV, task 10.6c). */
  SITE_MEMORY?: AlertMemory;
  /**
   * Cloudflare rate limiters (task 9.4), set in wrangler.jsonc. Cloudflare keeps
   * the count for every copy of the Worker together; the in-memory limiter
   * below stays as a backup (local development, or if Cloudflare's is down).
   */
  RL_SIGNIN?: SharedRateLimiter;
  RL_PAYMENTS?: SharedRateLimiter;
  RL_GENERAL?: SharedRateLimiter;
  RL_IPN?: SharedRateLimiter;
}

export interface SharedRateLimiter {
  limit: (options: { key: string }) => Promise<{ success: boolean }>;
}

export interface CloudflareRequest extends Request {
  cf?: {
    colo?: string;
    country?: string;
    city?: string;
    region?: string;
  };
}

export interface WorkerRuntimeDeps {
  authGuard?: AuthRateLimitGuard;
  endpointLimiter?: EndpointRateLimiter;
  tokenVerifier?: (
    headers: Headers | Record<string, string | string[] | undefined>
  ) => Promise<FirebaseTokenVerifyResult>;
  probeFn?: (targetUrl: string) => Promise<YouTubeLiveProbeResult>;
  /** Payment settings for tests; null means "not set up". */
  paymentsConfig?: PaymentsConfig | null;
  /** Username sign-in settings and network for tests; null means "not set up". */
  usernameSignInConfig?: UsernameSignInConfig | null;
  usernameSignInFetch?: typeof fetch;
  /** Network for /api/status and /api/parent in tests. */
  statusFetch?: typeof fetch;
}

const defaultWorkerAuthGuard = new AuthRateLimitGuard();
const defaultWorkerEndpointLimiter = new EndpointRateLimiter();

function sanitizeValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[truncated]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    return sanitizeLogText(value, 1200);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 15).map((item) => sanitizeValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.getOwnPropertyNames(value)) {
      if (UNSAFE_OBJECT_KEYS.has(k) || k.startsWith('$')) continue;
      const safeKey = sanitizeLogText(k, 80) || 'field';
      const desc = Object.getOwnPropertyDescriptor(value, k);
      const rawVal = desc ? desc.value : undefined;
      out[safeKey] = SENSITIVE_KEYS.test(safeKey) ? '[redacted]' : sanitizeValue(rawVal, depth + 1);
    }
    return out;
  }
  return sanitizeLogText(value, 400);
}

function resolveAllowedCorsOrigin(
  request: Request,
  url: URL,
  extraTrustedOrigins?: string
): string | null {
  const origin = (request.headers.get('Origin') || '').trim();
  if (!origin) return null;
  return isTrustedApiOrigin(origin, url.origin, extraTrustedOrigins) ? new URL(origin).origin : null;
}

function applySecurityHeaders(headers: Record<string, string>) {
  headers['X-Content-Type-Options'] = 'nosniff';
  headers['Referrer-Policy'] = 'strict-origin-when-cross-origin';
  headers['Permissions-Policy'] = STRICT_PERMISSIONS_POLICY;
  headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains; preload';
}

function jsonResponse(
  payload: unknown,
  status = 200,
  allowedOrigin: string | null = null,
  extraHeaders: Record<string, string> = {}
): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders,
  };
  applySecurityHeaders(headers);
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Methods'] = 'GET, POST, OPTIONS';
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Sportech-Request';
    headers['Vary'] = 'Origin';
  }
  return new Response(JSON.stringify(payload), {
    status,
    headers,
  });
}

function corsPreflightResponse(allowedOrigin: string | null, methods: string): Response {
  const headers: Record<string, string> = {};
  applySecurityHeaders(headers);
  if (allowedOrigin) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
    headers['Access-Control-Allow-Methods'] = methods;
    headers['Access-Control-Allow-Headers'] = 'Content-Type, Authorization, X-Sportech-Request';
    headers['Vary'] = 'Origin';
  }
  return new Response(null, { status: 204, headers });
}

export async function handleWorkerRequest(
  request: CloudflareRequest,
  env: WorkerEnv,
  deps: WorkerRuntimeDeps = {}
): Promise<Response> {
  const url = new URL(request.url);
  const projectId = resolveFirebaseProjectId(env.FIREBASE_PROJECT_ID);
  const extraOrigins = env.TRUSTED_API_ORIGINS;
  const allowedOrigin = resolveAllowedCorsOrigin(request, url, extraOrigins);
  const workerAuthGuard = deps.authGuard || defaultWorkerAuthGuard;
  const workerEndpointLimiter = deps.endpointLimiter || defaultWorkerEndpointLimiter;
  /** Both limits must allow the request: this copy's memory, then Cloudflare's shared count. */
  const checkRate = async (
    shared: SharedRateLimiter | undefined,
    params: { ip: string; route: string; limit: number; windowMs: number }
  ): Promise<{ allowed: boolean; retryAfterSeconds: number; remaining: number }> => {
    const local = workerEndpointLimiter.check(params);
    if (!local.allowed || !shared || typeof shared.limit !== 'function') return local;
    try {
      const { success } = await shared.limit({ key: `${params.route}:${params.ip}` });
      return success ? local : { allowed: false, retryAfterSeconds: 60, remaining: 0 };
    } catch {
      return local;
    }
  };
  const verifyToken =
    deps.tokenVerifier ||
    ((headers) =>
      verifyAppIdToken(headers, {
        projectId,
        supabaseUrl: env.SUPABASE_URL,
        supabaseApiKey: env.SUPABASE_PUBLISHABLE_KEY,
      }));
  const probeLive = deps.probeFn || ((targetUrl) => probeYouTubeLiveStatus(targetUrl));

  try {
    // Server-side YouTube Live status probe (Authenticated + SSRF Guarded)
    if (url.pathname === '/api/youtube-live-status') {
      if (request.method === 'OPTIONS') {
        const originCheck = validateApiOriginAndCsrf({
          method: 'OPTIONS',
          headers: request.headers,
          requestOrigin: url.origin,
          extraTrustedOrigins: extraOrigins,
          requireJsonOnMutation: false,
        });
        if (!originCheck.ok) {
          return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
        }
        return corsPreflightResponse(allowedOrigin, 'GET, OPTIONS');
      }

      if (request.method === 'GET') {
        const originCheck = validateApiOriginAndCsrf({
          method: 'GET',
          headers: request.headers,
          requestOrigin: url.origin,
          extraTrustedOrigins: extraOrigins,
          requireJsonOnMutation: false,
        });
        if (!originCheck.ok) {
          return jsonResponse(
            {
              ok: false,
              status: 'error',
              isLiveNow: false,
              isUpcoming: false,
              error: originCheck.error,
            },
            originCheck.status,
            null
          );
        }

        const rate = await checkRate(env.RL_GENERAL, {
          ip: resolveWorkerClientIp(request),
          route: 'youtube-live-status',
          limit: 25,
          windowMs: 60_000,
        });
        if (!rate.allowed) {
          return jsonResponse(
            {
              ok: false,
              status: 'error',
              isLiveNow: false,
              isUpcoming: false,
              error: 'Too many live status requests. Please wait briefly.',
            },
            429,
            allowedOrigin,
            { 'Retry-After': String(Math.max(1, rate.retryAfterSeconds)) }
          );
        }

        const tokenRes = await verifyToken(request.headers);
        if (!tokenRes.valid) {
          return jsonResponse(
            {
              ok: false,
              status: 'error',
              isLiveNow: false,
              isUpcoming: false,
              error: tokenRes.error,
            },
            401,
            allowedOrigin
          );
        }

        const targetUrl = (url.searchParams.get('url') || '').trim();
        if (!targetUrl) {
          return jsonResponse(
            {
              ok: false,
              status: 'error',
              isLiveNow: false,
              isUpcoming: false,
              error: 'Missing ?url= query parameter.',
            },
            400,
            allowedOrigin
          );
        }
        if (targetUrl.length > 512) {
          return jsonResponse(
            {
              ok: false,
              status: 'error',
              isLiveNow: false,
              isUpcoming: false,
              error: 'URL parameter exceeds maximum allowed length (512 characters).',
            },
            400,
            allowedOrigin
          );
        }
        if (!buildServerMonitorUrl(targetUrl)) {
          return jsonResponse(
            {
              ok: false,
              status: 'error',
              isLiveNow: false,
              isUpcoming: false,
              error: 'Provide a valid HTTPS YouTube Channel URL (@handle, channel/UC...) or YouTube Live URL.',
            },
            400,
            allowedOrigin
          );
        }
        const result = await probeLive(targetUrl);
        return jsonResponse(result, 200, allowedOrigin);
      }

      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, {
        Allow: 'GET, OPTIONS',
      });
    }

    // Health of the site for the alerts in .github/workflows/site-watch.yml (task 10.6a)
    if (url.pathname === '/api/status') {
      if (request.method !== 'GET') {
        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, { Allow: 'GET' });
      }
      const rate = await checkRate(env.RL_GENERAL, {
        ip: resolveWorkerClientIp(request),
        route: 'status',
        limit: 10,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: 'Too many requests.' }, 429, allowedOrigin, {
          'Retry-After': String(Math.max(1, rate.retryAfterSeconds)),
        });
      }
      return jsonResponse({ ...(await readSiteStatus(env, deps.statusFetch || fetch)) }, 200, allowedOrigin);
    }

    // Client error & problem telemetry endpoint -> captured in Cloudflare Workers Observability Logs
    // Counters of how the application is used (Monitoring Centre). Nothing about the visitor is passed on.
    if (url.pathname === '/api/use') {
      if (request.method !== 'POST') return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, { Allow: 'POST' });
      const originCheck = validateApiOriginAndCsrf({ method: 'POST', headers: request.headers, requestOrigin: url.origin, extraTrustedOrigins: extraOrigins, requireJsonOnMutation: true });
      if (!originCheck.ok) return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
      // Many phones in Uganda share one address, so the limit is generous.
      const rate = await checkRate(env.RL_GENERAL, { ip: resolveWorkerClientIp(request), route: 'use', limit: 120, windowMs: 60_000 });
      if (!rate.allowed) return jsonResponse({ ok: false, error: 'Too many requests.' }, 429, allowedOrigin, { 'Retry-After': String(Math.max(1, rate.retryAfterSeconds)) });
      const parsed = parseAndValidateJsonText(await request.text(), { maxBytes: 8192, maxDepth: 4, maxKeys: 130, maxStringLength: 120 });
      if (!parsed.ok) return jsonResponse({ ok: false, error: parsed.error }, parsed.status, allowedOrigin);
      await saveCounters(env, parsed.data);
      return jsonResponse({ ok: true }, 200, allowedOrigin);
    }

    if (url.pathname === '/api/error-report') {
      if (request.method === 'OPTIONS') {
        const originCheck = validateApiOriginAndCsrf({
          method: 'OPTIONS',
          headers: request.headers,
          requestOrigin: url.origin,
          extraTrustedOrigins: extraOrigins,
          requireJsonOnMutation: false,
        });
        if (!originCheck.ok) {
          return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
        }
        return corsPreflightResponse(allowedOrigin, 'GET, POST, OPTIONS');
      }

      if (request.method === 'GET') {
        return jsonResponse({ ok: true, status: 'ready' }, 200, allowedOrigin);
      }

      if (request.method === 'POST') {
        const originCheck = validateApiOriginAndCsrf({
          method: 'POST',
          headers: request.headers,
          requestOrigin: url.origin,
          extraTrustedOrigins: extraOrigins,
          requireJsonOnMutation: true,
        });
        if (!originCheck.ok) {
          return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
        }

        const rate = await checkRate(env.RL_GENERAL, {
          ip: resolveWorkerClientIp(request),
          route: 'error-report',
          limit: 30,
          windowMs: 60_000,
        });
        if (!rate.allowed) {
          return jsonResponse({ ok: false, error: 'Too many error reports submitted.' }, 429, allowedOrigin, {
            'Retry-After': String(Math.max(1, rate.retryAfterSeconds)),
          });
        }

        let verifiedUid: string | null = null;
        if (request.headers.get('authorization') || extractBearerToken(request.headers)) {
          const tokenRes = await verifyToken(request.headers);
          if (!tokenRes.valid) {
            return jsonResponse({ ok: false, error: tokenRes.error }, 401, allowedOrigin);
          }
          verifiedUid = tokenRes.uid;
        }

        const receivedAt = new Date().toISOString();
        const reportId = `err_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

        const rawText = await request.text();
        const parsedResult = parseAndValidateJsonText(rawText, {
          maxBytes: 32_768,
          maxDepth: 5,
          maxKeys: 60,
          maxStringLength: 1500,
        });
        if (!parsedResult.ok) {
          return jsonResponse({ ok: false, error: parsedResult.error }, parsedResult.status, allowedOrigin);
        }

        const sanitized = sanitizeValue(parsedResult.data) as Record<string, unknown>;
        const severity = sanitized.severity === 'error' ? 'error' : 'warning';

        const rawPageUrl = typeof sanitized.pageUrl === 'string' ? sanitized.pageUrl : url.origin;
        const safeLoggedPageUrl = sanitizeLogText(rawPageUrl.split(/[?#]/)[0], 250) || url.origin;
        const sanitizedClientDetails = { ...sanitized, pageUrl: safeLoggedPageUrl };

        const logRecord = {
          event: 'SPORTECH_CLIENT_ERROR',
          reportId,
          receivedAt,
          verifiedUid,
          severity,
          title: sanitizeLogText(sanitized.title || 'Client Error', 160),
          locationLabel: sanitizeLogText(sanitized.locationLabel || 'Unknown Location', 160),
          message: sanitizeLogText(sanitized.message || 'No error message provided', 500),
          userTaskPrompt: sanitizeLogText(sanitized.userTaskPrompt || '', 300),
          source: sanitizeLogText(sanitized.source || 'client', 80),
          errorCode: sanitized.errorCode ? sanitizeLogText(sanitized.errorCode, 80) : null,
          rawError: sanitized.rawError || null,
          pageUrl: safeLoggedPageUrl,
          reportedRoleHint: sanitizeLogText(sanitized.userRole || 'unknown', 40),
          viewport: sanitized.viewport || null,
          userAgent: sanitizeLogText(request.headers.get('user-agent') || '', 300),
          cf: {
            ray: request.headers.get('cf-ray') || null,
            colo: request.cf?.colo || null,
            country: request.cf?.country || null,
            city: request.cf?.city || null,
          },
          clientDetails: sanitizedClientDetails,
        };

        if (severity === 'error') {
          console.error(JSON.stringify(logRecord));
        } else {
          console.warn(JSON.stringify(logRecord));
        }

        return jsonResponse({ ok: true, reportId, receivedAt }, 200, allowedOrigin);
      }

      return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, {
        Allow: 'GET, POST, OPTIONS',
      });
    }

    // Auth rate-limiting & suspicious activity guard
    if (url.pathname === '/api/auth/security-check') {
      if (request.method === 'OPTIONS') {
        const originCheck = validateApiOriginAndCsrf({
          method: 'OPTIONS',
          headers: request.headers,
          requestOrigin: url.origin,
          extraTrustedOrigins: extraOrigins,
          requireJsonOnMutation: false,
        });
        if (!originCheck.ok) {
          return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
        }
        return corsPreflightResponse(allowedOrigin, 'POST, OPTIONS');
      }
      if (request.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, {
          Allow: 'POST, OPTIONS',
        });
      }

      const originCheck = validateApiOriginAndCsrf({
        method: 'POST',
        headers: request.headers,
        requestOrigin: url.origin,
        extraTrustedOrigins: extraOrigins,
        requireJsonOnMutation: true,
      });
      if (!originCheck.ok) {
        return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
      }

      const sharedRate = await checkRate(env.RL_GENERAL, {
        ip: resolveWorkerClientIp(request),
        route: 'auth-security-check',
        limit: 60,
        windowMs: 60_000,
      });
      if (!sharedRate.allowed) {
        return jsonResponse({ ok: false, error: 'Too many sign-in checks. Please wait briefly.' }, 429, allowedOrigin, {
          'Retry-After': String(Math.max(1, sharedRate.retryAfterSeconds)),
        });
      }

      const rawText = await request.text();
      const parsedResult = parseAndValidateJsonText(rawText, {
        maxBytes: 8192,
        maxDepth: 2,
        maxKeys: 8,
        maxStringLength: 128,
        allowedTopLevelKeys: ['action', 'outcome', 'identifierHash'],
      });
      if (!parsedResult.ok) {
        return jsonResponse({ ok: false, error: parsedResult.error }, parsedResult.status, allowedOrigin);
      }

      const parsed = parsedResult.data;
      const rawAction = typeof parsed.action === 'string' ? parsed.action.trim().toLowerCase() : '';
      const rawOutcome = typeof parsed.outcome === 'string' ? parsed.outcome.trim().toLowerCase() : '';
      if (
        !ALLOWED_WORKER_GUARD_ACTIONS.has(rawAction as GuardAuthAction) ||
        !ALLOWED_WORKER_GUARD_OUTCOMES.has(rawOutcome)
      ) {
        return jsonResponse({ ok: false, error: 'Invalid authentication guard parameters.' }, 400, allowedOrigin);
      }

      const action = rawAction as GuardAuthAction;
      const outcome = rawOutcome as 'attempt' | 'failure' | 'success';
      const identifierHash = sanitizeLogText(parsed.identifierHash || 'anonymous', 64) || 'anonymous';
      const clientIp = resolveWorkerClientIp(request);

      let verifiedUid: string | null = null;
      if (outcome === 'success' || action === 'password_change') {
        const tokenRes = await verifyToken(request.headers);
        if (!tokenRes.valid) {
          return jsonResponse({ ok: false, error: tokenRes.error }, 401, allowedOrigin);
        }
        verifiedUid = tokenRes.uid;
      }

      const result = workerAuthGuard.checkAndRecord({
        ip: clientIp,
        action,
        identifierHash,
        outcome,
        verifiedSuccess: outcome === 'success' && Boolean(verifiedUid),
      });

      if (result.suspicious) {
        console.warn(
          JSON.stringify({
            event: 'SPORTECH_AUTH_THROTTLE_ALERT',
            action,
            outcome,
            verifiedUid,
            reason: result.reason,
            retryAfterSeconds: result.retryAfterSeconds,
            identifierHash,
            colo: request.cf?.colo || null,
            country: request.cf?.country || null,
            at: new Date().toISOString(),
          })
        );
      }

      // For the Monitoring Centre. The sign-in never waits long for it and never fails because of it.
      await noteSecurity(env, { action, outcome, identifierHash, reason: result.reason, verifiedUid, country: request.cf?.country });

      return jsonResponse(
        { ok: result.allowed, ...result },
        result.allowed ? 200 : 429,
        allowedOrigin,
        !result.allowed ? { 'Retry-After': String(Math.max(1, result.retryAfterSeconds)) } : {}
      );
    }

    if (url.pathname === '/api/auth/security-event') {
      if (request.method === 'OPTIONS') {
        const originCheck = validateApiOriginAndCsrf({
          method: 'OPTIONS',
          headers: request.headers,
          requestOrigin: url.origin,
          extraTrustedOrigins: extraOrigins,
          requireJsonOnMutation: false,
        });
        if (!originCheck.ok) {
          return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
        }
        return corsPreflightResponse(allowedOrigin, 'POST, OPTIONS');
      }
      if (request.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, {
          Allow: 'POST, OPTIONS',
        });
      }

      const originCheck = validateApiOriginAndCsrf({
        method: 'POST',
        headers: request.headers,
        requestOrigin: url.origin,
        extraTrustedOrigins: extraOrigins,
        requireJsonOnMutation: true,
      });
      if (!originCheck.ok) {
        return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
      }

      const rate = await checkRate(env.RL_GENERAL, {
        ip: resolveWorkerClientIp(request),
        route: 'auth-security-event',
        limit: 30,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: 'Too many security telemetry events.' }, 429, allowedOrigin, {
          'Retry-After': String(Math.max(1, rate.retryAfterSeconds)),
        });
      }

      let verifiedUid: string | null = null;
      if (request.headers.get('authorization') || extractBearerToken(request.headers)) {
        const tokenRes = await verifyToken(request.headers);
        if (!tokenRes.valid) {
          return jsonResponse({ ok: false, error: tokenRes.error }, 401, allowedOrigin);
        }
        verifiedUid = tokenRes.uid;
      }

      const rawText = await request.text();
      const parsedResult = parseAndValidateJsonText(rawText, {
        maxBytes: 16_384,
        maxDepth: 4,
        maxKeys: 35,
        maxStringLength: 600,
      });
      if (!parsedResult.ok) {
        return jsonResponse({ ok: false, error: parsedResult.error }, parsedResult.status, allowedOrigin);
      }

      const sanitized = sanitizeSecurityEventPayload(parsedResult.data) as Record<string, unknown>;
      const cleanDetails: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(sanitized)) {
        if (!IDENTITY_HINT_KEYS.has(k)) {
          cleanDetails[k] = v;
        }
      }
      const eventId = `sec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
      console.warn(
        JSON.stringify({
          event: 'SPORTECH_AUTH_SECURITY_EVENT',
          eventId,
          receivedAt: new Date().toISOString(),
          verifiedUid,
          category: sanitizeLogText(cleanDetails.category || 'auth_notice', 64) || 'auth_notice',
          severity: cleanDetails.severity === 'high' ? 'high' : cleanDetails.severity === 'medium' ? 'medium' : 'low',
          country: request.cf?.country || null,
          details: cleanDetails,
        })
      );
      return jsonResponse({ ok: true, eventId }, 200, allowedOrigin);
    }

    // Authenticated file upload binary validation & secure download policy endpoint
    if (url.pathname === '/api/files/validate') {
      if (request.method === 'OPTIONS') {
        const originCheck = validateApiOriginAndCsrf({
          method: 'OPTIONS',
          headers: request.headers,
          requestOrigin: url.origin,
          extraTrustedOrigins: extraOrigins,
          requireJsonOnMutation: false,
        });
        if (!originCheck.ok) {
          return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
        }
        return corsPreflightResponse(allowedOrigin, 'POST, OPTIONS');
      }
      if (request.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, {
          Allow: 'POST, OPTIONS',
        });
      }

      const originCheck = validateApiOriginAndCsrf({
        method: 'POST',
        headers: request.headers,
        requestOrigin: url.origin,
        extraTrustedOrigins: extraOrigins,
        requireJsonOnMutation: true,
      });
      if (!originCheck.ok) {
        return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
      }

      const rate = await checkRate(env.RL_GENERAL, {
        ip: resolveWorkerClientIp(request),
        route: 'file-validate',
        limit: 20,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        return jsonResponse(
          { ok: false, error: 'Too many file validation requests. Please wait briefly.' },
          429,
          allowedOrigin,
          { 'Retry-After': String(Math.max(1, rate.retryAfterSeconds)) }
        );
      }

      const tokenRes = await verifyToken(request.headers);
      if (!tokenRes.valid) {
        return jsonResponse({ ok: false, error: tokenRes.error }, 401, allowedOrigin);
      }
      if (!tokenRes.emailVerified) {
        return jsonResponse(
          { ok: false, error: 'Email verification is required before uploading files.' },
          403,
          allowedOrigin
        );
      }

      const rawText = await request.text();
      const parsedResult = parseAndValidateJsonText(rawText, {
        maxBytes: 64 * 1024,
        maxDepth: 2,
        maxKeys: 10,
        maxStringLength: 48_000,
        allowedTopLevelKeys: ['fileName', 'category', 'sizeBytes', 'headerBase64', 'scope'],
      });
      if (!parsedResult.ok) {
        return jsonResponse({ ok: false, error: parsedResult.error }, parsedResult.status, allowedOrigin);
      }

      const result = await evaluateFileUploadValidationRequest(parsedResult.data, tokenRes.uid);
      if (!result.ok) {
        return jsonResponse({ ok: false, error: result.error }, result.status, allowedOrigin);
      }
      return jsonResponse(result.body, 200, allowedOrigin);
    }

    // Parent consent (task 10.5b): a child asks a parent, or continues after the approval.
    // Nothing that is sent here is written to the logs.
    if (url.pathname === '/api/parent/ask' || url.pathname === '/api/parent/child-check') {
      if (request.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, { Allow: 'POST' });
      }
      const originCheck = validateApiOriginAndCsrf({
        method: 'POST',
        headers: request.headers,
        requestOrigin: url.origin,
        extraTrustedOrigins: extraOrigins,
        requireJsonOnMutation: true,
      });
      if (!originCheck.ok) {
        return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
      }
      const rate = await checkRate(env.RL_SIGNIN, {
        ip: resolveWorkerClientIp(request),
        route: 'parent',
        limit: 5,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: 'Too many tries. Please wait a minute.' }, 429, allowedOrigin, {
          'Retry-After': String(Math.max(1, rate.retryAfterSeconds)),
        });
      }
      const parsed = parseAndValidateJsonText(await request.text(), {
        maxBytes: 1024,
        maxDepth: 1,
        maxKeys: 3,
        maxStringLength: 200,
        allowedTopLevelKeys: ['email', 'birthDate', 'website'],
      });
      if (!parsed.ok) {
        return jsonResponse({ ok: false, error: parsed.error }, parsed.status, allowedOrigin);
      }
      const answer = await answerParentRequest(url.pathname, parsed.data as Record<string, unknown>, env, deps.statusFetch || fetch);
      return jsonResponse(answer.body, answer.status, allowedOrigin);
    }

    // Educator username sign-in (task 9.3): the email stays on the server.
    if (url.pathname === '/api/auth/username-sign-in') {
      if (request.method === 'OPTIONS') {
        const originCheck = validateApiOriginAndCsrf({
          method: 'OPTIONS',
          headers: request.headers,
          requestOrigin: url.origin,
          extraTrustedOrigins: extraOrigins,
          requireJsonOnMutation: false,
        });
        if (!originCheck.ok) {
          return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
        }
        return corsPreflightResponse(allowedOrigin, 'POST, OPTIONS');
      }
      if (request.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, { Allow: 'POST, OPTIONS' });
      }
      const originCheck = validateApiOriginAndCsrf({
        method: 'POST',
        headers: request.headers,
        requestOrigin: url.origin,
        extraTrustedOrigins: extraOrigins,
        requireJsonOnMutation: true,
      });
      if (!originCheck.ok) {
        return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
      }
      const rate = await checkRate(env.RL_SIGNIN, {
        ip: resolveWorkerClientIp(request),
        route: 'username-sign-in',
        limit: 10,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: 'Too many sign-in attempts. Please wait briefly.' }, 429, allowedOrigin, {
          'Retry-After': String(Math.max(1, rate.retryAfterSeconds)),
        });
      }
      const signInCfg = deps.usernameSignInConfig !== undefined
        ? deps.usernameSignInConfig
        : resolveUsernameSignInConfig(env as unknown as Record<string, string | undefined>);
      if (!signInCfg) {
        return jsonResponse({ ok: false, error: 'Username sign-in is not set up. Please sign in with your email.' }, 503, allowedOrigin);
      }
      const parsed = parseAndValidateJsonText(await request.text(), {
        maxBytes: 1024,
        maxDepth: 1,
        maxKeys: 2,
        maxStringLength: 200,
        allowedTopLevelKeys: ['username', 'password'],
      });
      if (!parsed.ok) {
        return jsonResponse({ ok: false, error: parsed.error }, parsed.status, allowedOrigin);
      }
      const body = parsed.data as Record<string, unknown>;
      try {
        const result = await signInWithUsername(
          signInCfg,
          { username: body.username, password: body.password },
          deps.usernameSignInFetch || fetch
        );
        if (!result.ok) return jsonResponse({ ok: false, error: result.error }, result.status, allowedOrigin);
        return jsonResponse({ ok: true, session: result.session, displayName: result.displayName }, 200, allowedOrigin);
      } catch {
        return jsonResponse({ ok: false, error: 'Sign-in is not available right now.' }, 502, allowedOrigin);
      }
    }

    // Online payments through Pesapal (task 8.2)
    if (url.pathname.startsWith('/api/payments/')) {
      const payCfg: PaymentsConfig | null = deps.paymentsConfig !== undefined
        ? deps.paymentsConfig
        : resolvePaymentsConfig(env as unknown as Record<string, string | undefined>, url.origin);
      const payError = (err: unknown) => {
        if (err instanceof PaymentError) {
          return jsonResponse({ ok: false, error: err.message }, err.status, allowedOrigin);
        }
        console.error(
          JSON.stringify({
            event: 'SPORTECH_PAYMENT_ERROR',
            path: sanitizeLogText(url.pathname, 120),
            message: sanitizeLogText(err instanceof Error ? err.message : String(err), 200),
          })
        );
        return jsonResponse({ ok: false, error: 'The payment service is not available right now.' }, 502, allowedOrigin);
      };

      // Pesapal's payment notice. Not signed, so it only triggers a status check with Pesapal.
      if (url.pathname === '/api/payments/pesapal-ipn') {
        const rate = await checkRate(env.RL_IPN, {
          ip: resolveWorkerClientIp(request),
          route: 'payments-ipn',
          limit: 60,
          windowMs: 60_000,
        });
        if (!rate.allowed) {
          return jsonResponse({ status: 500 }, 429, null, { 'Retry-After': String(Math.max(1, rate.retryAfterSeconds)) });
        }
        let params: URLSearchParams = url.searchParams;
        if (request.method === 'POST') {
          const text = (await request.text()).slice(0, 4096);
          try {
            const body = JSON.parse(text) as Record<string, unknown>;
            params = new URLSearchParams(
              Object.entries(body).map(([k, v]) => [k, String(v ?? '')] as [string, string])
            );
          } catch {
            params = new URLSearchParams(text);
          }
        } else if (request.method !== 'GET') {
          return jsonResponse({ status: 500 }, 405, null, { Allow: 'GET, POST' });
        }
        const trackingId = params.get('OrderTrackingId') || '';
        const reference = params.get('OrderMerchantReference') || '';
        const notificationType = params.get('OrderNotificationType') || '';
        const reply = (status: number) =>
          jsonResponse(
            {
              orderNotificationType: notificationType,
              orderTrackingId: trackingId,
              orderMerchantReference: reference,
              status,
            },
            200,
            null
          );
        if (!payCfg || !isSafePaymentId(trackingId) || !isSafePaymentId(reference)) return reply(500);
        try {
          await confirmPayment(payCfg, { paymentId: reference, trackingId });
          return reply(200);
        } catch (err) {
          payError(err);
          return reply(500);
        }
      }

      // Which Pesapal mode the server uses (task 8.8). No keys or other settings are revealed.
      if (url.pathname === '/api/payments/mode') {
        if (request.method !== 'GET') {
          return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, { Allow: 'GET' });
        }
        return jsonResponse({ ok: true, configured: Boolean(payCfg), mode: payCfg ? payCfg.mode : null }, 200, allowedOrigin);
      }

      if (!['/api/payments/start', '/api/payments/check', '/api/payments/refund', '/api/payments/refund-check'].includes(url.pathname)) {
        return jsonResponse({ ok: false, error: 'API endpoint not found.' }, 404, allowedOrigin);
      }
      if (request.method === 'OPTIONS') {
        const originCheck = validateApiOriginAndCsrf({
          method: 'OPTIONS',
          headers: request.headers,
          requestOrigin: url.origin,
          extraTrustedOrigins: extraOrigins,
          requireJsonOnMutation: false,
        });
        if (!originCheck.ok) {
          return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
        }
        return corsPreflightResponse(allowedOrigin, 'POST, OPTIONS');
      }
      if (request.method !== 'POST') {
        return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, { Allow: 'POST, OPTIONS' });
      }
      const originCheck = validateApiOriginAndCsrf({
        method: 'POST',
        headers: request.headers,
        requestOrigin: url.origin,
        extraTrustedOrigins: extraOrigins,
        requireJsonOnMutation: true,
      });
      if (!originCheck.ok) {
        return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
      }
      const rate = await checkRate(env.RL_PAYMENTS, {
        ip: resolveWorkerClientIp(request),
        route: 'payments',
        limit: 20,
        windowMs: 60_000,
      });
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: 'Too many payment requests. Please wait briefly.' }, 429, allowedOrigin, {
          'Retry-After': String(Math.max(1, rate.retryAfterSeconds)),
        });
      }
      const tokenRes = await verifyToken(request.headers);
      if (!tokenRes.valid) {
        return jsonResponse({ ok: false, error: tokenRes.error }, 401, allowedOrigin);
      }
      if (!payCfg) {
        return jsonResponse({ ok: false, error: 'Online payments are not set up yet.' }, 503, allowedOrigin);
      }
      const parsed = parseAndValidateJsonText(await request.text(), {
        maxBytes: 2048,
        maxDepth: 1,
        maxKeys: 4,
        maxStringLength: 128,
        allowedTopLevelKeys: ['purpose', 'targetId', 'paymentId'],
      });
      if (!parsed.ok) {
        return jsonResponse({ ok: false, error: parsed.error }, parsed.status, allowedOrigin);
      }
      const body = parsed.data as Record<string, unknown>;
      try {
        if (url.pathname === '/api/payments/start') {
          const result = await startPayment(payCfg, {
            uid: tokenRes.uid,
            verifiedEmail: tokenRes.emailVerified ? tokenRes.email : null,
            purpose: body.purpose as 'shop_order' | 'course_enrolment',
            targetId: String(body.targetId || ''),
          });
          return jsonResponse({ ok: true, ...result }, 200, allowedOrigin);
        }
        if (url.pathname === '/api/payments/refund') {
          const result = await sendRefund(payCfg, { paymentId: String(body.paymentId || ''), uid: tokenRes.uid });
          return jsonResponse({ ok: true, ...result }, 200, allowedOrigin);
        }
        if (url.pathname === '/api/payments/refund-check') {
          const result = await checkRefund(payCfg, { paymentId: String(body.paymentId || '') });
          return jsonResponse({ ok: true, ...result }, 200, allowedOrigin);
        }
        const result = await confirmPayment(payCfg, { paymentId: String(body.paymentId || ''), uid: tokenRes.uid });
        return jsonResponse({ ok: true, ...result }, 200, allowedOrigin);
      } catch (err) {
        return payError(err);
      }
    }

    // Digital badges for certificates (Open Badges 3.0)
    if (url.pathname === '/api/badges/key' || url.pathname === '/api/badges/issuer') {
      if (request.method !== 'GET') return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, { Allow: 'GET' });
      const key = publicBadgeKey(env.BADGE_SIGNING_KEY);
      if (!key) return jsonResponse({ ok: false, error: 'Digital badges are not set up yet.' }, 503, allowedOrigin);
      return jsonResponse(url.pathname.endsWith('/key') ? { ...key, kid: `${url.origin}/api/badges/key` } : badgeIssuer(url.origin), 200, '*');
    }
    if (url.pathname === '/api/badges/make') {
      if (request.method !== 'POST') return jsonResponse({ ok: false, error: 'Method not allowed' }, 405, allowedOrigin, { Allow: 'POST' });
      const originCheck = validateApiOriginAndCsrf({ method: 'POST', headers: request.headers, requestOrigin: url.origin, extraTrustedOrigins: extraOrigins, requireJsonOnMutation: true });
      if (!originCheck.ok) return jsonResponse({ ok: false, error: originCheck.error }, originCheck.status, null);
      const rate = await checkRate(env.RL_GENERAL, { ip: resolveWorkerClientIp(request), route: 'badges', limit: 10, windowMs: 60_000 });
      if (!rate.allowed) {
        return jsonResponse({ ok: false, error: 'Too many requests. Please wait a minute.' }, 429, allowedOrigin, { 'Retry-After': String(Math.max(1, rate.retryAfterSeconds)) });
      }
      const who = await verifyToken(request.headers);
      if (!who.valid) return jsonResponse({ ok: false, error: 'Please sign in first.' }, 401, allowedOrigin);
      const parsed = parseAndValidateJsonText(await request.text(), { maxBytes: 256, maxDepth: 1, maxKeys: 1, maxStringLength: 80, allowedTopLevelKeys: ['number'] });
      if (!parsed.ok) return jsonResponse({ ok: false, error: parsed.error }, parsed.status, allowedOrigin);
      const number = String((parsed.data as Record<string, unknown>).number || '');
      if (!/^SPT-[A-Z0-9-]{8,60}$/.test(number)) return jsonResponse({ ok: false, error: 'This number is not right.' }, 400, allowedOrigin);
      if (!env.SUPABASE_URL || !env.SUPABASE_PUBLISHABLE_KEY || !publicBadgeKey(env.BADGE_SIGNING_KEY)) {
        return jsonResponse({ ok: false, error: 'Digital badges are not set up yet.' }, 503, allowedOrigin);
      }
      try {
        const cert = await readBadgeCertificate({ number, uid: who.uid, authorization: request.headers.get('Authorization') || '', supabaseUrl: env.SUPABASE_URL, apiKey: env.SUPABASE_PUBLISHABLE_KEY, fetcher: deps.statusFetch || fetch });
        if (!cert) return jsonResponse({ ok: false, error: 'This certificate was not found.' }, 404, allowedOrigin);
        if (cert.status !== 'active') return jsonResponse({ ok: false, error: 'This certificate was cancelled.' }, 409, allowedOrigin);
        return jsonResponse({ ok: true, badge: await makeBadge(cert, who.emailVerified ? who.email : undefined, url.origin, env.BADGE_SIGNING_KEY) }, 200, allowedOrigin);
      } catch {
        return jsonResponse({ ok: false, error: 'The badge could not be made. Please try again.' }, 502, allowedOrigin);
      }
    }

    // Isolate unknown /api/* paths so they never fall through to SPA HTML
    if (url.pathname.startsWith('/api/')) {
      return jsonResponse({ ok: false, error: 'API endpoint not found.' }, 404, allowedOrigin);
    }

    // Serve static SPA assets & enforce COOP + security headers on HTML documents
    if (env?.ASSETS) {
      const assetResponse = await env.ASSETS.fetch(request);
      const contentType = assetResponse.headers.get('content-type') || '';
      // A code file that is not there (for example during a release) must be a clear "not found",
      // never the home page sent under the file's name.
      if (url.pathname.startsWith('/assets/') && contentType.includes('text/html')) {
        return new Response('Not found', {
          status: 404,
          headers: {
            'Content-Type': 'text/plain; charset=utf-8',
            'Cache-Control': 'no-store',
            'X-Content-Type-Options': 'nosniff',
          },
        });
      }
      if (contentType.includes('text/html')) {
        const headers = new Headers(assetResponse.headers);
        headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
        headers.set('Cache-Control', 'no-cache, no-store, must-revalidate');
        headers.set('X-Content-Type-Options', 'nosniff');
        headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
        headers.set('Permissions-Policy', STRICT_PERMISSIONS_POLICY);
        headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
        headers.set('Content-Security-Policy', buildContentSecurityPolicy({ isDev: false }));
        return new Response(assetResponse.body, {
          status: assetResponse.status,
          statusText: assetResponse.statusText,
          headers,
        });
      }
      return assetResponse;
    }

    return new Response('Not found', { status: 404 });
  } catch (err) {
    console.error(
      JSON.stringify({
        event: 'SPORTECH_WORKER_UNHANDLED_ERROR',
        path: sanitizeLogText(url.pathname, 120),
        method: sanitizeLogText(request.method, 16),
        message: sanitizeLogText(err instanceof Error ? err.message : String(err), 200),
        at: new Date().toISOString(),
      })
    );
    if (url.pathname.startsWith('/api/')) {
      return jsonResponse({ ok: false, error: 'Internal server error.' }, 500, allowedOrigin);
    }
    return new Response('Internal server error', { status: 500 });
  }
}

/** Encrypted connection to Gmail; the module exists only on Cloudflare. */
const connectToGmail: SmtpConnect = async () => {
  const { connect } = await import('cloudflare:sockets');
  const socket = connect({ hostname: 'smtp.gmail.com', port: 465 }, { secureTransport: 'on', allowHalfOpen: false });
  await socket.opened;
  return socket;
};

export default {
  async fetch(request: CloudflareRequest, env: WorkerEnv): Promise<Response> {
    return handleWorkerRequest(request, env);
  },

  // Timer (wrangler.jsonc "triggers"), every 2 minutes. The jobs never stop each other.
  async scheduled(event: { scheduledTime: number }, env: WorkerEnv): Promise<void> {
    const problem = (name: string, err: unknown) =>
      console.error(JSON.stringify({ event: name, message: sanitizeLogText(err instanceof Error ? err.message : String(err), 200) }));
    // 1. Children's accounts: reminders, closing and deleting (task 10.5c).
    try {
      await runParentRules(env);
    } catch (err) {
      problem('SPORTECH_PARENT_RULES_PROBLEM', err);
    }
    // 2. Send the waiting emails.
    try {
      const count = await sendQueuedEmails(env, { connect: connectToGmail });
      if (count.retry || count.refused) console.error(JSON.stringify({ event: 'SPORTECH_EMAIL_PROBLEM', ...count }));
    } catch (err) {
      problem('SPORTECH_EMAIL_PROBLEM', err);
    }
    // 3. Every 10 minutes: look at the site and tell the owner about a problem.
    if (new Date(event.scheduledTime).getUTCMinutes() % 10 !== 0) return;
    try {
      const outcome = await watchSite(env, {
        connect: connectToGmail,
        page: (path) => handleWorkerRequest(new Request(new URL(path, PUBLIC_SITE_ORIGIN)) as CloudflareRequest, env),
      });
      if (outcome !== 'all well') console.warn(JSON.stringify({ event: 'SPORTECH_SITE_WATCH', outcome }));
    } catch (err) {
      problem('SPORTECH_SITE_WATCH', err);
    }
  },
};
