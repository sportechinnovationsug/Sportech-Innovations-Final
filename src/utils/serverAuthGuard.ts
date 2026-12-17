/**
 * Runtime-neutral server & edge authentication guard:
 * - Sliding-window IP + identifier rate limiting (temporary cooldowns only; no permanent lockout)
 * - Credential-stuffing sweep detection per IP across distinct identifiers
 * - Strict recursive sensitive-key redaction for security telemetry events
 * Compatible with Express (server.ts) and Cloudflare Workers (worker.ts).
 */

export type GuardAuthAction = 'signin' | 'signup' | 'reset' | 'mfa' | 'password_change';

interface CounterEntry {
  count: number;
  windowStart: number;
  blockedUntil: number;
}

interface IpSweepEntry {
  distinctIds: { hash: string; at: number }[];
  blockedUntil: number;
}

const SENSITIVE_FIELD_REGEX = /password|passcode|token|secret|authorization|cookie|credential|totp|otp/i;
const MAX_SERVER_COOLDOWN_MS = 15 * 60 * 1000;

export class AuthRateLimitGuard {
  private buckets = new Map<string, CounterEntry>();
  private ipSweeps = new Map<string, IpSweepEntry>();

  public checkAndRecord(params: {
    ip: string;
    action: GuardAuthAction;
    identifierHash: string;
    outcome: 'attempt' | 'failure' | 'success';
    verifiedSuccess?: boolean;
    nowMs?: number;
  }): {
    allowed: boolean;
    retryAfterSeconds: number;
    suspicious: boolean;
    reason?: string;
    remainingAttempts?: number;
  } {
    const nowMs = params.nowMs ?? Date.now();
    const ip = sanitizeLogText(params.ip || 'unknown', 64) || 'unknown';
    const idHash = sanitizeLogText(params.identifierHash || 'anonymous', 64) || 'anonymous';
    const key = `${params.action}:${ip}:${idHash}`;

    this.pruneStale(nowMs);

    const existing = this.buckets.get(key);
    const sweep = this.ipSweeps.get(ip);

    const existingBlocked = existing && existing.blockedUntil > nowMs ? existing.blockedUntil - nowMs : 0;
    const sweepBlocked = sweep && sweep.blockedUntil > nowMs ? sweep.blockedUntil - nowMs : 0;
    const blockedMs = Math.max(existingBlocked, sweepBlocked);

    if (params.outcome === 'success') {
      if (params.verifiedSuccess !== true) {
        return {
          allowed: false,
          retryAfterSeconds: blockedMs > 0 ? Math.ceil(blockedMs / 1000) : 60,
          suspicious: true,
          reason: 'unverified_success_reset_denied',
          remainingAttempts: 0,
        };
      }
      this.buckets.delete(key);
      if (sweep) {
        sweep.distinctIds = sweep.distinctIds.filter((x) => x.hash !== idHash);
      }
      return { allowed: true, retryAfterSeconds: 0, suspicious: false };
    }

    if (blockedMs > 0) {
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(blockedMs / 1000),
        suspicious: true,
        reason: sweepBlocked > 0 ? 'credential_stuffing_rate_limit' : 'temporary_cooldown_active',
        remainingAttempts: 0,
      };
    }

    const windowMs = params.action === 'signin' || params.action === 'mfa' ? 15 * 60 * 1000 : 10 * 60 * 1000;
    const maxAllowed =
      params.action === 'signin'
        ? 8
        : params.action === 'mfa'
        ? 6
        : params.action === 'signup'
        ? 6
        : params.action === 'reset'
        ? 5
        : 6;

    const bucket: CounterEntry =
      existing && nowMs - existing.windowStart < windowMs
        ? { ...existing }
        : { count: 0, windowStart: nowMs, blockedUntil: 0 };

    if (params.outcome === 'failure') {
      bucket.count += 1;
    } else if (params.outcome === 'attempt' && (params.action === 'signup' || params.action === 'reset')) {
      bucket.count += 1;
    }

    let suspicious = false;
    let reason: string | undefined;

    if (bucket.count >= maxAllowed) {
      const escalation = Math.min(MAX_SERVER_COOLDOWN_MS, (bucket.count - maxAllowed + 1) * 60 * 1000);
      bucket.blockedUntil = nowMs + escalation;
      suspicious = true;
      reason = 'temporary_cooldown_triggered';
    }

    this.buckets.set(key, bucket);

    if (params.outcome === 'failure' && params.action === 'signin') {
      const currentSweep: IpSweepEntry = sweep || { distinctIds: [], blockedUntil: 0 };
      currentSweep.distinctIds = currentSweep.distinctIds.filter((x) => nowMs - x.at < 10 * 60 * 1000);
      currentSweep.distinctIds.push({ hash: idHash, at: nowMs });
      const distinctCount = new Set(currentSweep.distinctIds.map((x) => x.hash)).size;
      if (distinctCount >= 5) {
        currentSweep.blockedUntil = nowMs + 3 * 60 * 1000;
        suspicious = true;
        reason = 'credential_stuffing_rate_limit';
      }
      this.ipSweeps.set(ip, currentSweep);
    }

    const postBlockedMs = Math.max(
      bucket.blockedUntil > nowMs ? bucket.blockedUntil - nowMs : 0,
      (this.ipSweeps.get(ip)?.blockedUntil || 0) > nowMs
        ? (this.ipSweeps.get(ip)?.blockedUntil || 0) - nowMs
        : 0
    );

    return {
      allowed: postBlockedMs <= 0,
      retryAfterSeconds: postBlockedMs > 0 ? Math.ceil(postBlockedMs / 1000) : 0,
      suspicious,
      reason,
      remainingAttempts: Math.max(0, maxAllowed - bucket.count),
    };
  }

  private pruneStale(nowMs: number) {
    if (this.buckets.size > 2000) {
      for (const [k, v] of this.buckets.entries()) {
        if (v.blockedUntil <= nowMs && nowMs - v.windowStart > 20 * 60 * 1000) {
          this.buckets.delete(k);
        }
      }
      while (this.buckets.size > 5000) {
        const oldestKey = this.buckets.keys().next().value;
        if (!oldestKey) break;
        this.buckets.delete(oldestKey);
      }
    }
    if (this.ipSweeps.size > 1000) {
      for (const [k, v] of this.ipSweeps.entries()) {
        if (v.blockedUntil <= nowMs && v.distinctIds.length === 0) {
          this.ipSweeps.delete(k);
        }
      }
      while (this.ipSweeps.size > 2500) {
        const oldestKey = this.ipSweeps.keys().next().value;
        if (!oldestKey) break;
        this.ipSweeps.delete(oldestKey);
      }
    }
  }
}

const CONTROL_CHARS_REGEX = /[\u0000-\u001f\u007f]+/g;

export function redactSecretsInText(input: unknown): string {
  if (input === null || input === undefined) return '';
  let text = String(input);
  text = text.replace(/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY-----|$)/gi, '[redacted-private-key]');
  text = text.replace(/Bearer\s+[A-Za-z0-9._~+/=-]{8,}/gi, 'Bearer [redacted]');
  text = text.replace(/\bAIza[0-9A-Za-z_-]{20,}\b/g, '[redacted-api-key]');
  text = text.replace(/\bsk-(?:proj-|live-|test-)?[A-Za-z0-9_-]{20,}\b/g, '[redacted-secret-key]');
  text = text.replace(/\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/g, '[redacted-token]');
  text = text.replace(/\bAKIA[0-9A-Z]{16}\b/g, '[redacted-access-key]');
  text = text.replace(/\bwhsec_[A-Za-z0-9]{16,}\b/g, '[redacted-webhook-secret]');
  text = text.replace(/\bSG\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[redacted-api-key]');
  text = text.replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, '[redacted-jwt]');
  text = text.replace(
    /\b(password|passcode|token|secret|authorization|cookie|credential|apiKey|api_key|privateKey|private_key)\s*([:=])\s*("[^"]*"|'[^']*'|[^\s,;}"']+)/gi,
    '$1$2[redacted]'
  );
  return text;
}

export function sanitizeLogText(input: unknown, maxLen = 500): string {
  if (input === null || input === undefined) return '';
  return redactSecretsInText(input)
    .replace(CONTROL_CHARS_REGEX, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export class EndpointRateLimiter {
  private hits = new Map<string, { count: number; windowStart: number }>();

  public check(params: {
    ip: string;
    route: string;
    limit: number;
    windowMs: number;
    nowMs?: number;
  }): { allowed: boolean; retryAfterSeconds: number; remaining: number } {
    const nowMs = params.nowMs ?? Date.now();
    const ip = sanitizeLogText(params.ip || 'unknown', 64) || 'unknown';
    const route = sanitizeLogText(params.route, 64) || 'default';
    const key = `${route}:${ip}`;

    if (this.hits.size > 3000) {
      for (const [k, entry] of this.hits.entries()) {
        if (nowMs - entry.windowStart >= params.windowMs) {
          this.hits.delete(k);
        }
      }
      while (this.hits.size > 5000) {
        const oldestKey = this.hits.keys().next().value;
        if (!oldestKey) break;
        this.hits.delete(oldestKey);
      }
    }

    const existing = this.hits.get(key);
    const bucket =
      existing && nowMs - existing.windowStart < params.windowMs
        ? { ...existing }
        : { count: 0, windowStart: nowMs };

    bucket.count += 1;
    this.hits.set(key, bucket);

    if (bucket.count > params.limit) {
      const retryMs = Math.max(1000, params.windowMs - (nowMs - bucket.windowStart));
      return {
        allowed: false,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
        remaining: 0,
      };
    }

    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, params.limit - bucket.count),
    };
  }
}

const UNSAFE_OBJECT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizeSecurityEventPayload(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[truncated]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return sanitizeLogText(value, 500);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (Array.isArray(value)) {
    return value.slice(0, 12).map((item) => sanitizeSecurityEventPayload(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.getOwnPropertyNames(value)) {
      if (UNSAFE_OBJECT_KEYS.has(k) || k.startsWith('$')) continue;
      const safeKey = sanitizeLogText(k, 80) || 'field';
      const desc = Object.getOwnPropertyDescriptor(value, k);
      const rawVal = desc ? desc.value : undefined;
      out[safeKey] = SENSITIVE_FIELD_REGEX.test(safeKey)
        ? '[redacted]'
        : sanitizeSecurityEventPayload(rawVal, depth + 1);
    }
    return out;
  }
  return sanitizeLogText(value, 200);
}
