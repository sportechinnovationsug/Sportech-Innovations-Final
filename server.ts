import express, { NextFunction, Request, Response } from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  buildServerMonitorUrl,
  probeYouTubeLiveStatus,
  YouTubeLiveProbeResult,
} from './src/utils/youtubeLiveProbe.ts';
import {
  AuthRateLimitGuard,
  EndpointRateLimiter,
  GuardAuthAction,
  sanitizeLogText,
  sanitizeSecurityEventPayload,
} from './src/utils/serverAuthGuard.ts';
import {
  evaluateFileUploadValidationRequest,
  extractBearerToken,
  FirebaseTokenVerifyResult,
  inspectJsonPayloadSafety,
  validateApiOriginAndCsrf,
  verifyAppIdToken,
} from './src/utils/backendSecurity.ts';
import {
  buildContentSecurityPolicy,
  STRICT_PERMISSIONS_POLICY,
} from './src/utils/securityHeaders.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT ? parseInt(process.env.PORT, 10) : 3000;
const SENSITIVE_KEYS = /password|passcode|token|secret|authorization|cookie|credential/i;
const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const IDENTITY_HINT_KEYS = new Set(['uid', 'userId', 'role', 'adminTier', 'isSuperAdmin', 'isAdmin']);

const ALLOWED_GUARD_ACTIONS = new Set<GuardAuthAction>([
  'signin',
  'signup',
  'reset',
  'mfa',
  'password_change',
]);
const ALLOWED_GUARD_OUTCOMES = new Set(['attempt', 'failure', 'success']);

function resolveExpressClientIp(req: Request): string {
  const cfIp = typeof req.headers['cf-connecting-ip'] === 'string' ? req.headers['cf-connecting-ip'] : '';
  return sanitizeLogText(cfIp || req.ip || req.socket?.remoteAddress || 'unknown', 64) || 'unknown';
}

function resolveExpressRequestOrigin(req: Request): string {
  const protoHeader = typeof req.headers['x-forwarded-proto'] === 'string'
    ? req.headers['x-forwarded-proto'].split(',')[0].trim()
    : req.protocol || 'http';
  const hostHeader = typeof req.headers['x-forwarded-host'] === 'string'
    ? req.headers['x-forwarded-host'].split(',')[0].trim()
    : req.get('host') || `localhost:${PORT}`;
  return `${protoHeader}://${hostHeader}`;
}

function sanitizeReportValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[truncated]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return sanitizeLogText(value, 1200);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 15).map((item) => sanitizeReportValue(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.getOwnPropertyNames(value)) {
      if (UNSAFE_OBJECT_KEYS.has(k) || k.startsWith('$')) continue;
      const safeKey = sanitizeLogText(k, 80) || 'field';
      const desc = Object.getOwnPropertyDescriptor(value, k);
      const rawVal = desc ? desc.value : undefined;
      out[safeKey] = SENSITIVE_KEYS.test(safeKey) ? '[redacted]' : sanitizeReportValue(rawVal, depth + 1);
    }
    return out;
  }
  return sanitizeLogText(value, 400);
}

function applyCorsHeaders(res: Response, allowedOrigin: string | null, methods: string): void {
  if (!allowedOrigin) return;
  res.setHeader('Access-Control-Allow-Origin', allowedOrigin);
  res.setHeader('Access-Control-Allow-Methods', methods);
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Sportech-Request');
  res.setHeader('Vary', 'Origin');
}

export interface ExpressAppOptions {
  tokenVerifier?: (
    authHeader: string | Record<string, string | string[] | undefined>
  ) => Promise<FirebaseTokenVerifyResult>;
  probeFn?: (targetUrl: string) => Promise<YouTubeLiveProbeResult>;
}

export function createExpressApp(options: ExpressAppOptions = {}) {
  const app = express();
  const authGuard = new AuthRateLimitGuard();
  const endpointLimiter = new EndpointRateLimiter();
  const verifyToken =
    options.tokenVerifier ||
    ((headers) =>
      verifyAppIdToken(headers, {
        supabaseUrl: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
        supabaseApiKey:
          process.env.SUPABASE_PUBLISHABLE_KEY ||
          process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
          process.env.VITE_SUPABASE_ANON_KEY,
      }));
  const probeLive = options.probeFn || ((url) => probeYouTubeLiveStatus(url));

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use((_req: Request, res: Response, next: NextFunction) => {
    const isDev = process.env.NODE_ENV !== 'production';
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', STRICT_PERMISSIONS_POLICY);
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Content-Security-Policy', buildContentSecurityPolicy({ isDev }));
    if (!isDev) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
    }
    next();
  });

  // Strict JSON parsing on API routes with bounded body size
  app.use('/api', express.json({ limit: '64kb', strict: true }));

  // -------------------------------------------------------------
  // HOST YOUTUBE LIVE PROBE ROUTE (Authenticated + SSRF Guarded)
  // -------------------------------------------------------------
  app.options('/api/youtube-live-status', (req: Request, res: Response) => {
    const originCheck = validateApiOriginAndCsrf({
      method: 'OPTIONS',
      headers: req.headers,
      requestOrigin: resolveExpressRequestOrigin(req),
      requireJsonOnMutation: false,
    });
    if (!originCheck.ok) {
      return res.status(originCheck.status).json({ ok: false, error: originCheck.error });
    }
    applyCorsHeaders(res, originCheck.allowedOrigin, 'GET, OPTIONS');
    return res.status(204).end();
  });

  app.get('/api/youtube-live-status', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    const originCheck = validateApiOriginAndCsrf({
      method: 'GET',
      headers: req.headers,
      requestOrigin: resolveExpressRequestOrigin(req),
      requireJsonOnMutation: false,
    });
    if (!originCheck.ok) {
      return res.status(originCheck.status).json({
        ok: false,
        status: 'error',
        isLiveNow: false,
        isUpcoming: false,
        error: originCheck.error,
      });
    }
    applyCorsHeaders(res, originCheck.allowedOrigin, 'GET, OPTIONS');

    const rate = endpointLimiter.check({
      ip: resolveExpressClientIp(req),
      route: 'youtube-live-status',
      limit: 25,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(Math.max(1, rate.retryAfterSeconds)));
      return res.status(429).json({
        ok: false,
        status: 'error',
        isLiveNow: false,
        isUpcoming: false,
        error: 'Too many live status requests. Please wait briefly.',
      });
    }

    const tokenRes = await verifyToken(req.headers);
    if (!tokenRes.valid) {
      return res.status(401).json({
        ok: false,
        status: 'error',
        isLiveNow: false,
        isUpcoming: false,
        error: tokenRes.error,
      });
    }

    try {
      const targetUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
      if (!targetUrl) {
        return res.status(400).json({
          ok: false,
          status: 'error',
          isLiveNow: false,
          isUpcoming: false,
          error: 'Missing ?url= query parameter.',
        });
      }
      if (targetUrl.length > 512) {
        return res.status(400).json({
          ok: false,
          status: 'error',
          isLiveNow: false,
          isUpcoming: false,
          error: 'URL parameter exceeds maximum allowed length (512 characters).',
        });
      }
      if (!buildServerMonitorUrl(targetUrl)) {
        return res.status(400).json({
          ok: false,
          status: 'error',
          isLiveNow: false,
          isUpcoming: false,
          error: 'Provide a valid HTTPS YouTube Channel URL (@handle, channel/UC...) or YouTube Live URL.',
        });
      }
      const probeResult = await probeLive(targetUrl);
      return res.status(200).json(probeResult);
    } catch (err: unknown) {
      console.error('[Sportech Server] YouTube live probe failed:', sanitizeLogText((err as Error)?.message || err, 200));
      return res.status(500).json({
        ok: false,
        status: 'error',
        isLiveNow: false,
        isUpcoming: false,
        error: 'Unable to probe YouTube live status.',
      });
    }
  });

  app.all('/api/youtube-live-status', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'GET, OPTIONS');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  });

  // -------------------------------------------------------------
  // CLIENT ERROR TELEMETRY ENDPOINT (Redacted, Size- & Schema-Bounded)
  // -------------------------------------------------------------
  app.options('/api/error-report', (req: Request, res: Response) => {
    const originCheck = validateApiOriginAndCsrf({
      method: 'OPTIONS',
      headers: req.headers,
      requestOrigin: resolveExpressRequestOrigin(req),
      requireJsonOnMutation: false,
    });
    if (!originCheck.ok) {
      return res.status(originCheck.status).json({ ok: false, error: originCheck.error });
    }
    applyCorsHeaders(res, originCheck.allowedOrigin, 'POST, OPTIONS');
    return res.status(204).end();
  });

  app.post('/api/error-report', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    const originCheck = validateApiOriginAndCsrf({
      method: 'POST',
      headers: req.headers,
      requestOrigin: resolveExpressRequestOrigin(req),
      requireJsonOnMutation: true,
    });
    if (!originCheck.ok) {
      return res.status(originCheck.status).json({ ok: false, error: originCheck.error });
    }
    applyCorsHeaders(res, originCheck.allowedOrigin, 'POST, OPTIONS');

    const rate = endpointLimiter.check({
      ip: resolveExpressClientIp(req),
      route: 'error-report',
      limit: 30,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(Math.max(1, rate.retryAfterSeconds)));
      return res.status(429).json({ ok: false, error: 'Too many error reports submitted.' });
    }

    let verifiedUid: string | null = null;
    if (req.headers.authorization || extractBearerToken(req.headers)) {
      const tokenRes = await verifyToken(req.headers);
      if (!tokenRes.valid) {
        return res.status(401).json({ ok: false, error: tokenRes.error });
      }
      verifiedUid = tokenRes.uid;
    }

    const safetyCheck = inspectJsonPayloadSafety(req.body, {
      maxDepth: 5,
      maxKeys: 60,
      maxStringLength: 1500,
    });
    if (!safetyCheck.ok) {
      return res.status(safetyCheck.status).json({ ok: false, error: safetyCheck.error });
    }

    const receivedAt = new Date().toISOString();
    const reportId = `err_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const sanitized = sanitizeReportValue(safetyCheck.data) as Record<string, unknown>;
    console.warn(
      JSON.stringify({
        event: 'SPORTECH_CLIENT_ERROR',
        reportId,
        receivedAt,
        verifiedUid,
        severity: sanitized.severity === 'error' ? 'error' : 'warning',
        title: sanitizeLogText(sanitized.title || 'Client Error', 160),
        source: sanitizeLogText(sanitized.source || 'client', 80),
      })
    );
    return res.status(200).json({ ok: true, reportId, receivedAt });
  });

  app.all('/api/error-report', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  });

  // -------------------------------------------------------------
  // AUTH RATE-LIMITING & SUSPICIOUS ACTIVITY GUARD
  // -------------------------------------------------------------
  app.options('/api/auth/security-check', (req: Request, res: Response) => {
    const originCheck = validateApiOriginAndCsrf({
      method: 'OPTIONS',
      headers: req.headers,
      requestOrigin: resolveExpressRequestOrigin(req),
      requireJsonOnMutation: false,
    });
    if (!originCheck.ok) {
      return res.status(originCheck.status).json({ ok: false, error: originCheck.error });
    }
    applyCorsHeaders(res, originCheck.allowedOrigin, 'POST, OPTIONS');
    return res.status(204).end();
  });

  app.post('/api/auth/security-check', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    const originCheck = validateApiOriginAndCsrf({
      method: 'POST',
      headers: req.headers,
      requestOrigin: resolveExpressRequestOrigin(req),
      requireJsonOnMutation: true,
    });
    if (!originCheck.ok) {
      return res.status(originCheck.status).json({ ok: false, error: originCheck.error });
    }
    applyCorsHeaders(res, originCheck.allowedOrigin, 'POST, OPTIONS');

    const safetyCheck = inspectJsonPayloadSafety(req.body, {
      maxDepth: 2,
      maxKeys: 8,
      maxStringLength: 128,
      allowedTopLevelKeys: ['action', 'outcome', 'identifierHash'],
    });
    if (!safetyCheck.ok) {
      return res.status(safetyCheck.status).json({ ok: false, error: safetyCheck.error });
    }

    const body = safetyCheck.data;
    const rawAction = typeof body.action === 'string' ? body.action.trim().toLowerCase() : '';
    const rawOutcome = typeof body.outcome === 'string' ? body.outcome.trim().toLowerCase() : '';
    if (!ALLOWED_GUARD_ACTIONS.has(rawAction as GuardAuthAction) || !ALLOWED_GUARD_OUTCOMES.has(rawOutcome)) {
      return res.status(400).json({ ok: false, error: 'Invalid authentication guard parameters.' });
    }

    const action = rawAction as GuardAuthAction;
    const outcome = rawOutcome as 'attempt' | 'failure' | 'success';
    const identifierHash = sanitizeLogText(body.identifierHash || 'anonymous', 64) || 'anonymous';
    const clientIp = resolveExpressClientIp(req);

    let verifiedUid: string | null = null;
    if (outcome === 'success' || action === 'password_change') {
      const tokenRes = await verifyToken(req.headers);
      if (!tokenRes.valid) {
        return res.status(401).json({ ok: false, error: tokenRes.error });
      }
      verifiedUid = tokenRes.uid;
    }

    const result = authGuard.checkAndRecord({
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
          at: new Date().toISOString(),
        })
      );
    }

    if (!result.allowed) {
      res.setHeader('Retry-After', String(Math.max(1, result.retryAfterSeconds)));
      return res.status(429).json({ ok: false, ...result });
    }
    return res.status(200).json({ ok: true, ...result });
  });

  app.all('/api/auth/security-check', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  });

  app.options('/api/auth/security-event', (req: Request, res: Response) => {
    const originCheck = validateApiOriginAndCsrf({
      method: 'OPTIONS',
      headers: req.headers,
      requestOrigin: resolveExpressRequestOrigin(req),
      requireJsonOnMutation: false,
    });
    if (!originCheck.ok) {
      return res.status(originCheck.status).json({ ok: false, error: originCheck.error });
    }
    applyCorsHeaders(res, originCheck.allowedOrigin, 'POST, OPTIONS');
    return res.status(204).end();
  });

  app.post('/api/auth/security-event', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    const originCheck = validateApiOriginAndCsrf({
      method: 'POST',
      headers: req.headers,
      requestOrigin: resolveExpressRequestOrigin(req),
      requireJsonOnMutation: true,
    });
    if (!originCheck.ok) {
      return res.status(originCheck.status).json({ ok: false, error: originCheck.error });
    }
    applyCorsHeaders(res, originCheck.allowedOrigin, 'POST, OPTIONS');

    const rate = endpointLimiter.check({
      ip: resolveExpressClientIp(req),
      route: 'auth-security-event',
      limit: 30,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(Math.max(1, rate.retryAfterSeconds)));
      return res.status(429).json({ ok: false, error: 'Too many security telemetry events.' });
    }

    let verifiedUid: string | null = null;
    if (req.headers.authorization || extractBearerToken(req.headers)) {
      const tokenRes = await verifyToken(req.headers);
      if (!tokenRes.valid) {
        return res.status(401).json({ ok: false, error: tokenRes.error });
      }
      verifiedUid = tokenRes.uid;
    }

    const safetyCheck = inspectJsonPayloadSafety(req.body, {
      maxDepth: 4,
      maxKeys: 35,
      maxStringLength: 600,
    });
    if (!safetyCheck.ok) {
      return res.status(safetyCheck.status).json({ ok: false, error: safetyCheck.error });
    }

    const eventId = `sec_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
    const sanitized = sanitizeSecurityEventPayload(safetyCheck.data) as Record<string, unknown>;
    const cleanDetails: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(sanitized)) {
      if (!IDENTITY_HINT_KEYS.has(k)) {
        cleanDetails[k] = v;
      }
    }

    console.warn(
      JSON.stringify({
        event: 'SPORTECH_AUTH_SECURITY_EVENT',
        eventId,
        receivedAt: new Date().toISOString(),
        verifiedUid,
        category: sanitizeLogText(cleanDetails.category || 'auth_notice', 64) || 'auth_notice',
        severity: cleanDetails.severity === 'high' ? 'high' : cleanDetails.severity === 'medium' ? 'medium' : 'low',
        details: cleanDetails,
      })
    );
    return res.status(200).json({ ok: true, eventId });
  });

  app.all('/api/auth/security-event', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  });

  // -------------------------------------------------------------
  // FILE UPLOAD BINARY VALIDATION & SECURE DOWNLOAD POLICY ROUTE
  // -------------------------------------------------------------
  app.options('/api/files/validate', (req: Request, res: Response) => {
    const originCheck = validateApiOriginAndCsrf({
      method: 'OPTIONS',
      headers: req.headers,
      requestOrigin: resolveExpressRequestOrigin(req),
      requireJsonOnMutation: false,
    });
    if (!originCheck.ok) {
      return res.status(originCheck.status).json({ ok: false, error: originCheck.error });
    }
    applyCorsHeaders(res, originCheck.allowedOrigin, 'POST, OPTIONS');
    return res.status(204).end();
  });

  app.post('/api/files/validate', async (req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');

    const originCheck = validateApiOriginAndCsrf({
      method: 'POST',
      headers: req.headers,
      requestOrigin: resolveExpressRequestOrigin(req),
      requireJsonOnMutation: true,
    });
    if (!originCheck.ok) {
      return res.status(originCheck.status).json({ ok: false, error: originCheck.error });
    }
    applyCorsHeaders(res, originCheck.allowedOrigin, 'POST, OPTIONS');

    const rate = endpointLimiter.check({
      ip: resolveExpressClientIp(req),
      route: 'file-validate',
      limit: 20,
      windowMs: 60_000,
    });
    if (!rate.allowed) {
      res.setHeader('Retry-After', String(Math.max(1, rate.retryAfterSeconds)));
      return res.status(429).json({ ok: false, error: 'Too many file validation requests. Please wait briefly.' });
    }

    const tokenRes = await verifyToken(req.headers);
    if (!tokenRes.valid) {
      return res.status(401).json({ ok: false, error: tokenRes.error });
    }
    if (!tokenRes.emailVerified) {
      return res.status(403).json({ ok: false, error: 'Email verification is required before uploading files.' });
    }

    const safetyCheck = inspectJsonPayloadSafety(req.body, {
      maxDepth: 2,
      maxKeys: 10,
      maxStringLength: 48_000,
      allowedTopLevelKeys: ['fileName', 'category', 'sizeBytes', 'headerBase64', 'scope'],
    });
    if (!safetyCheck.ok) {
      return res.status(safetyCheck.status).json({ ok: false, error: safetyCheck.error });
    }

    const result = await evaluateFileUploadValidationRequest(safetyCheck.data, tokenRes.uid);
    if (!result.ok) {
      return res.status(result.status).json({ ok: false, error: result.error });
    }
    return res.status(200).json(result.body);
  });

  app.all('/api/files/validate', (_req: Request, res: Response) => {
    res.setHeader('Allow', 'POST, OPTIONS');
    return res.status(405).json({ ok: false, error: 'Method not allowed.' });
  });

  // Online payments (task 8.2): the same code as the Cloudflare Worker.
  app.all(['/api/payments/*', '/api/parent/*', '/api/badges/*', '/api/auth/username-sign-in'], async (req: Request, res: Response) => {
    const origin = `${req.protocol}://${req.get('host')}`;
    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers)) {
      if (typeof value === 'string') headers.set(key, value);
      else if (Array.isArray(value)) headers.set(key, value.join(', '));
    }
    const hasBody = req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS';
    const request = new globalThis.Request(`${origin}${req.originalUrl}`, {
      method: req.method,
      headers,
      body: hasBody ? JSON.stringify(req.body ?? {}) : undefined,
    });
    const { handleWorkerRequest } = await import('./worker');
    const response = await handleWorkerRequest(request as never, {
      SUPABASE_URL: process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL,
      SUPABASE_PUBLISHABLE_KEY: process.env.SUPABASE_PUBLISHABLE_KEY || process.env.VITE_SUPABASE_PUBLISHABLE_KEY,
      SUPABASE_SECRET_KEY: process.env.SUPABASE_SECRET_KEY,
      PESAPAL_CONSUMER_KEY: process.env.PESAPAL_CONSUMER_KEY,
      PESAPAL_CONSUMER_SECRET: process.env.PESAPAL_CONSUMER_SECRET,
      PESAPAL_MODE: process.env.PESAPAL_MODE,
      BADGE_SIGNING_KEY: process.env.BADGE_SIGNING_KEY,
      TRUSTED_API_ORIGINS: process.env.TRUSTED_API_ORIGINS,
    });
    response.headers.forEach((value, key) => res.setHeader(key, value));
    res.status(response.status).send(await response.text());
  });

  // Never fall through unknown /api/* requests to SPA HTML
  app.all('/api/*', (_req: Request, res: Response) => {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).json({ ok: false, error: 'API endpoint not found.' });
  });

  return app;
}

export function attachCentralizedApiErrorHandler(app: express.Express): void {
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    const typedErr = err as { type?: string; status?: number; statusCode?: number; message?: string };
    const status =
      typedErr?.type === 'entity.too.large' || typedErr?.status === 413 || typedErr?.statusCode === 413
        ? 413
        : typedErr?.type === 'entity.parse.failed' ||
            err instanceof SyntaxError ||
            typedErr?.status === 400 ||
            typedErr?.statusCode === 400
          ? 400
          : 500;

    if (status === 500) {
      console.error(
        JSON.stringify({
          event: 'SPORTECH_SERVER_UNHANDLED_ERROR',
          path: sanitizeLogText(req.path, 120),
          method: sanitizeLogText(req.method, 16),
          message: sanitizeLogText(typedErr?.message || 'Unexpected error', 200),
          at: new Date().toISOString(),
        })
      );
    }

    if (res.headersSent) return;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    const safeMessage =
      status === 413
        ? 'Request payload exceeds size limit.'
        : status === 400
          ? 'Invalid JSON request body.'
          : 'Internal server error.';
    res.status(status).json({ ok: false, error: safeMessage });
  });
}

// -------------------------------------------------------------
// VITE DEV SERVER / STATIC ASSETS
// -------------------------------------------------------------
async function startServer() {
  const app = createExpressApp();
  const isDev = process.env.NODE_ENV !== 'production';

  if (isDev) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: false,
        ws: false,
      },
      appType: 'spa',
    });

    app.get('/@vite/client', async (req: Request, res: Response, next: NextFunction) => {
      try {
        const transformed = await vite.transformRequest(req.originalUrl || '/@vite/client');
        if (!transformed?.code) {
          return next();
        }
        const patchedCode = transformed.code.replace(
          'transport.connect(createHMRHandler(handleMessage));',
          '/* HMR WebSocket connection disabled */'
        );
        res
          .status(200)
          .set({
            'Content-Type': 'application/javascript; charset=utf-8',
            'Cache-Control': 'no-cache',
          })
          .end(patchedCode);
      } catch {
        next();
      }
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  attachCentralizedApiErrorHandler(app);

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Sportech Server] Listening on http://0.0.0.0:${PORT} (${isDev ? 'Development + Vite' : 'Production'})`);
  });
}

const isDirectEntry =
  typeof process !== 'undefined' &&
  Array.isArray(process.argv) &&
  process.argv[1] &&
  path.resolve(process.argv[1]) === __filename;

if (isDirectEntry) {
  startServer().catch((err) => {
    console.error('[Sportech Server] Startup error:', sanitizeLogText(err instanceof Error ? err.message : err, 200));
    process.exit(1);
  });
}
