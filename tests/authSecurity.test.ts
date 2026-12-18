/// <reference types="node" />
import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  PASSWORD_MIN_LENGTH,
  PASSWORD_MAX_LENGTH,
  IDLE_TIMEOUT_PRIVILEGED_MS,
  IDLE_TIMEOUT_LEARNER_MS,
  IDLE_WARNING_LEAD_MS,
  TOKEN_REFRESH_INTERVAL_MS,
  GENERIC_LOGIN_ERROR,
  GENERIC_RESET_MESSAGE,
  validateStrongPassword,
  generateCryptographicPassword,
  validateEmailAddress,
  validateUsername,
  sanitizeDisplayNameInput,
  hashIdentifierForThrottle,
  checkAuthThrottleStatus,
  recordAuthAttemptFailure,
  clearAuthThrottleOnSuccess,
  resetClientAuthThrottleStore,
  validateBotProtection,
  isInvalidCredentialOrNotFoundCode,
  scrubSensitiveAuthStorage,
} from '../src/utils/authSecurity';

import { AuthRateLimitGuard, sanitizeSecurityEventPayload } from '../src/utils/serverAuthGuard';

const ROOT_DIR = process.cwd();

function readWorkspaceFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
}

describe('A. Registration Security, Input Validation & Anti-Bot Protections', () => {
  it('enforces minimum 12-character strong password complexity and rejects weak/common/personal patterns', () => {
    assert.equal(PASSWORD_MIN_LENGTH, 12);
    assert.equal(PASSWORD_MAX_LENGTH, 128);

    const tooShort = validateStrongPassword('Ab1!short');
    assert.equal(tooShort.valid, false);
    assert.equal(tooShort.requirements.minLength, false);

    const noSymbol = validateStrongPassword('StrongPass1234');
    assert.equal(noSymbol.valid, false);
    assert.equal(noSymbol.requirements.hasSpecial, false);

    const common = validateStrongPassword('Password123!');
    assert.equal(common.valid, false);
    assert.equal(common.requirements.notCommonOrPersonal, false);

    const personalHint = validateStrongPassword('Kato2026!#Secure', ['samuel.kato@example.com', 'Samuel Kato']);
    assert.equal(personalHint.valid, false);
    assert.equal(personalHint.requirements.notCommonOrPersonal, false);

    const valid = validateStrongPassword('V9!mK#2pL8$qR4x');
    assert.equal(valid.valid, true);
    assert.ok(valid.score >= 3);
  });

  it('generates cryptographically strong passwords that always pass policy checks', () => {
    for (let i = 0; i < 15; i++) {
      const pw = generateCryptographicPassword(16);
      assert.equal(pw.length, 16);
      const result = validateStrongPassword(pw, ['user@example.com', 'Jane Doe']);
      assert.equal(result.valid, true, `Generated password failed policy: ${result.errors.join(', ')}`);
    }
  });

  it('validates and sanitizes registration emails, usernames, and display names', () => {
    assert.equal(validateEmailAddress('  Coach.Alex@Example.COM ').normalized, 'coach.alex@example.com');
    assert.equal(validateEmailAddress('Coach.Alex@Example.COM').valid, true);
    assert.equal(validateEmailAddress('bad<script>@example.com').valid, false);
    assert.equal(validateEmailAddress('missing-domain@localhost').valid, false);

    assert.equal(validateUsername('Coach_Alex-1').valid, true);
    assert.equal(validateUsername('Coach_Alex-1').normalized, 'coach_alex-1');
    assert.equal(validateUsername('ab').valid, false);
    assert.equal(validateUsername('bad user!').valid, false);

    const cleanName = sanitizeDisplayNameInput('  Alex   <script>  Mugisha ');
    assert.equal(cleanName.valid, true);
    assert.equal(cleanName.cleaned, 'Alex script Mugisha');
    assert.equal(sanitizeDisplayNameInput('A').valid, false);
  });

  it('rejects automated bot submissions via honeypot trap and sub-human submission speed', () => {
    const t0 = 1_700_000_000_000;

    const honeypotTriggered = validateBotProtection({
      honeypotValue: 'http://spam.example',
      formOpenedAtMs: t0,
      nowMs: t0 + 5000,
    });
    assert.equal(honeypotTriggered.allowed, false);

    const tooFast = validateBotProtection({
      honeypotValue: '',
      formOpenedAtMs: t0,
      nowMs: t0 + 400,
      minDwellMs: 1200,
    });
    assert.equal(tooFast.allowed, false);

    const human = validateBotProtection({
      honeypotValue: '',
      formOpenedAtMs: t0,
      nowMs: t0 + 2500,
      minDwellMs: 1200,
    });
    assert.equal(human.allowed, true);
  });
});

describe('B. Brute-Force Protection, Credential Stuffing Detection & Non-Enumerating Errors', () => {
  beforeEach(() => {
    resetClientAuthThrottleStore();
  });

  it('hashes throttle identifiers irreversibly without storing raw email addresses', () => {
    const email = 'member@example.com';
    const hashed = hashIdentifierForThrottle(email);
    assert.ok(hashed.startsWith('id_'));
    assert.equal(hashed.includes('member'), false);
    assert.equal(hashed.includes('example.com'), false);
    assert.equal(hashed, hashIdentifierForThrottle('  MEMBER@EXAMPLE.COM '));
  });

  it('applies progressive temporary client cooldowns without permanent lockout', () => {
    const email = 'learner@example.com';
    const baseTime = 1_700_000_000_000;

    for (let i = 1; i <= 2; i++) {
      const s = recordAuthAttemptFailure('signin', email, baseTime + i * 100);
      assert.equal(s.allowed, true);
    }

    // 3rd failure triggers 15s temporary cooldown
    const third = recordAuthAttemptFailure('signin', email, baseTime + 300);
    assert.equal(third.allowed, false);
    assert.ok(third.retryAfterSeconds > 0 && third.retryAfterSeconds <= 15);

    // After cooldown expires, attempts are allowed again (never permanent lockout)
    const afterCooldown = checkAuthThrottleStatus('signin', email, baseTime + 300 + 16_000);
    assert.equal(afterCooldown.allowed, true);

    // Clear on valid login
    clearAuthThrottleOnSuccess('signin', email, baseTime + 20_000);
    const resetState = checkAuthThrottleStatus('signin', email, baseTime + 20_100);
    assert.equal(resetState.failures, 0);
    assert.equal(resetState.allowed, true);
  });

  it('detects multi-account credential stuffing sweeps and resets on valid sign-in', () => {
    const baseTime = 1_700_000_000_000;
    const accounts = ['a@example.com', 'b@example.com', 'c@example.com', 'd@example.com'];

    let lastStatus = checkAuthThrottleStatus('signin', accounts[0], baseTime);
    accounts.forEach((acc, idx) => {
      lastStatus = recordAuthAttemptFailure('signin', acc, baseTime + idx * 500);
    });

    assert.equal(lastStatus.suspicious, true);
    assert.equal(lastStatus.suspiciousReason, 'credential_stuffing_sweep');
    assert.equal(lastStatus.allowed, false);
    assert.ok(lastStatus.retryAfterSeconds > 0 && lastStatus.retryAfterSeconds <= 120);
  });

  it('enforces server/edge sliding-window brute-force rate limit and IP sweep guard', () => {
    const guard = new AuthRateLimitGuard();
    const base = 1_700_000_000_000;
    const ip = '198.51.100.42';
    const targetHash = hashIdentifierForThrottle('admin@example.com');

    for (let i = 0; i < 7; i++) {
      const res = guard.checkAndRecord({
        ip,
        action: 'signin',
        identifierHash: targetHash,
        outcome: 'failure',
        nowMs: base + i * 1000,
      });
      assert.equal(res.allowed, true);
    }

    // 8th failure hits per-account limit -> temporary 60s block (never permanent)
    const blocked = guard.checkAndRecord({
      ip,
      action: 'signin',
      identifierHash: targetHash,
      outcome: 'failure',
      nowMs: base + 8000,
    });
    assert.equal(blocked.allowed, false);
    assert.ok(blocked.retryAfterSeconds > 0 && blocked.retryAfterSeconds <= 900);

    // Distinct IP sweep across 5 accounts triggers credential_stuffing_rate_limit
    const sweepIp = '203.0.113.77';
    let sweepRes: ReturnType<AuthRateLimitGuard['checkAndRecord']> = {
      allowed: true,
      retryAfterSeconds: 0,
      suspicious: false,
      reason: undefined,
    };
    for (let i = 0; i < 5; i++) {
      sweepRes = guard.checkAndRecord({
        ip: sweepIp,
        action: 'signin',
        identifierHash: hashIdentifierForThrottle(`target${i}@example.com`),
        outcome: 'failure',
        nowMs: base + i * 500,
      });
    }
    assert.equal(sweepRes.allowed, false);
    assert.equal(sweepRes.reason, 'credential_stuffing_rate_limit');

    // Verified successful auth clears bucket for that target
    const cleared = guard.checkAndRecord({
      ip,
      action: 'signin',
      identifierHash: targetHash,
      outcome: 'success',
      verifiedSuccess: true,
      nowMs: base + 100_000,
    });
    assert.equal(cleared.allowed, true);
    assert.equal(cleared.retryAfterSeconds, 0);
  });

  it('uses generic non-enumerating error handling across user-not-found, wrong-password, and invalid-credential', () => {
    assert.equal(isInvalidCredentialOrNotFoundCode('auth/user-not-found'), true);
    assert.equal(isInvalidCredentialOrNotFoundCode('auth/wrong-password'), true);
    assert.equal(isInvalidCredentialOrNotFoundCode('auth/invalid-credential'), true);
    assert.equal(isInvalidCredentialOrNotFoundCode('auth/invalid-login-credentials'), true);
    assert.equal(isInvalidCredentialOrNotFoundCode('auth/network-request-failed'), false);

    assert.ok(GENERIC_LOGIN_ERROR.toLowerCase().includes('invalid sign-in credentials'));
    assert.ok(GENERIC_RESET_MESSAGE.toLowerCase().includes('if an account exists'));

    const errorsTs = readWorkspaceFile('src/firebase/errors.ts');
    assert.ok(errorsTs.includes("combined.includes('auth/user-not-found')"));
    assert.ok(errorsTs.includes("combined.includes('auth/wrong-password')"));
    assert.ok(errorsTs.includes("combined.includes('auth/invalid-credential')"));
  });
});

describe('C. Password Security, Redaction & Zero Plaintext Persistence', () => {
  it('redacts sensitive credential keys recursively from security telemetry logs', () => {
    const sanitized = sanitizeSecurityEventPayload({
      eventType: 'auth_failure',
      password: 'SecretPassword123!',
      authorization: 'Bearer eyJhbGciOi...',
      nested: {
        totpCode: '123456',
        accessToken: 'abc',
        safeReason: 'temporary_cooldown_triggered',
      },
    }) as Record<string, any>;

    assert.equal(sanitized.password, '[redacted]');
    assert.equal(sanitized.authorization, '[redacted]');
    assert.equal(sanitized.nested.totpCode, '[redacted]');
    assert.equal(sanitized.nested.accessToken, '[redacted]');
    assert.equal(sanitized.nested.safeReason, 'temporary_cooldown_triggered');
  });

  it('stores zero plaintext passwords in code, UI credential modals, or Firestore rules', () => {
    const adminTab = readWorkspaceFile('src/components/admin/AdminAccountsTab.tsx');
    const adminModal = readWorkspaceFile('src/components/admin/SendAdminCredentialsModal.tsx');
    const eduModal = readWorkspaceFile('src/components/admin/SendEducatorCredentialsModal.tsx');
    const adminPage = readWorkspaceFile('src/pages/AdminPage.tsx');
    const eduService = readWorkspaceFile('src/services/educationService.ts');

    assert.equal(adminTab.includes('saveAdminCredentialVault'), false);
    assert.equal(adminModal.includes('issuedPassword'), false);
    assert.equal(eduModal.includes('initialPassword'), false);
    assert.equal(adminPage.includes('edu.initialPassword'), false);
    assert.equal(eduService.includes('issuedPassword'), false);

    // educationService strips any accidental initialPassword before saving educator records
    assert.ok(eduService.includes('initialPassword: _stripped'));
  });
});

describe('D. Session Security, Timeouts & Storage Hygiene', () => {
  it('configures stricter inactivity timeouts for privileged accounts and periodic token checks', () => {
    assert.equal(IDLE_TIMEOUT_PRIVILEGED_MS, 30 * 60 * 1000);
    assert.equal(IDLE_TIMEOUT_LEARNER_MS, 60 * 60 * 1000);
    assert.ok(IDLE_TIMEOUT_PRIVILEGED_MS < IDLE_TIMEOUT_LEARNER_MS);
    assert.equal(IDLE_WARNING_LEAD_MS, 2 * 60 * 1000);
    assert.equal(TOKEN_REFRESH_INTERVAL_MS, 15 * 60 * 1000);
  });

  it('scrubs user-scoped auth and profile caches while preserving non-sensitive UI preferences', () => {
    const createMockStorage = (initial: Record<string, string>) => {
      const store = new Map(Object.entries(initial));
      return {
        get length() {
          return store.size;
        },
        key(index: number) {
          return Array.from(store.keys())[index] ?? null;
        },
        getItem(k: string) {
          return store.get(k) ?? null;
        },
        setItem(k: string, v: string) {
          store.set(k, v);
        },
        removeItem(k: string) {
          store.delete(k);
        },
      } as unknown as Storage;
    };

    const localMock = createMockStorage({
      sportech_user_profile_uid123: '{"role":"admin"}',
      sportech_active_service: 'code-academy',
      sportech_educators_cache: '[]',
      sportech_theme_preference: 'dark',
    });
    const sessionMock = createMockStorage({
      sportech_user_profile_uid123: '{"uid":"uid123"}',
    });

    (globalThis as any).window = { localStorage: localMock, sessionStorage: sessionMock };
    try {
      const removed = scrubSensitiveAuthStorage();
      assert.equal(removed, 4);
      assert.equal(localMock.getItem('sportech_user_profile_uid123'), null);
      assert.equal(localMock.getItem('sportech_active_service'), null);
      assert.equal(localMock.getItem('sportech_educators_cache'), null);
      assert.equal(sessionMock.getItem('sportech_user_profile_uid123'), null);
      assert.equal(localMock.getItem('sportech_theme_preference'), 'dark');
    } finally {
      delete (globalThis as any).window;
    }
  });
});

describe('E & F. MFA, Session Controls & Firestore Security Rules Enforcement', () => {
  it('implements TOTP MFA, session invalidation, cross-tab logout, and self-service deletion in AuthContext', () => {
    const authCtx = readWorkspaceFile('src/context/AuthContext.tsx');
    assert.ok(authCtx.includes('TotpMultiFactorGenerator'));
    assert.ok(authCtx.includes('startTotpEnrollment'));
    assert.ok(authCtx.includes('completeTotpEnrollment'));
    assert.ok(authCtx.includes('completeMfaSignIn'));
    assert.ok(authCtx.includes('deleteOwnAccount'));
    assert.ok(authCtx.includes('passwordChangedAt'));
    assert.ok(authCtx.includes('current.getIdTokenResult(true)'));
    assert.ok(authCtx.includes('new BroadcastChannel(AUTH_SYNC_CHANNEL)'));
    assert.ok(authCtx.includes('AUTH_SYNC_KEY'));
  });

  it('enforces suspension, role-escalation blocks, MFA status updates, and locked plaintext vault in firestore.rules', () => {
    const rules = readWorkspaceFile('firestore.rules');
    assert.ok(rules.includes('function isNotSuspendedUser()'));
    assert.ok(rules.includes("data.status != 'suspended'"));
    assert.ok(rules.includes("!('initialPassword' in incoming())"));
    assert.ok(rules.includes("incoming().emailVerified == request.auth.token.email_verified"));
    assert.ok(rules.includes("hasOnly(['mfaEnrolled', 'updatedAt'])"));
    assert.ok(rules.includes('match /admin_credentials/{adminId}'));
    assert.ok(rules.includes('allow read, create, update: if false;'));
  });
});
