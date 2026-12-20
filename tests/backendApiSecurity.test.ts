import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  FIREBASE_PROJECT_ID,
  clearFirebaseJwkCache,
  inspectJsonPayloadSafety,
  isPrivateOrReservedHostname,
  isTrustedApiOrigin,
  verifyFirebaseIdToken,
} from '../src/utils/backendSecurity';
import { AuthRateLimitGuard, EndpointRateLimiter } from '../src/utils/serverAuthGuard';
import { buildServerMonitorUrl, probeYouTubeLiveStatus } from '../src/utils/youtubeLiveProbe';
import { attachCentralizedApiErrorHandler, createExpressApp } from '../server';
import { handleWorkerRequest } from '../worker';

function toBase64Url(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

async function createTestRsaSigner() {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify']
  );
  const publicJwk = await crypto.subtle.exportKey('jwk', keyPair.publicKey);
  const kid = 'test-key-1';
  const jwkMap: Record<string, JsonWebKey> = {
    [kid]: { ...publicJwk, kid, alg: 'RS256', use: 'sig' } as JsonWebKey,
  };

  async function signJwt(
    overrides: Record<string, unknown> = {},
    headerOverrides: Record<string, unknown> = {}
  ): Promise<string> {
    const nowSec = Math.floor(Date.now() / 1000);
    const header = { alg: 'RS256', typ: 'JWT', kid, ...headerOverrides };
    const payload = {
      iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      aud: FIREBASE_PROJECT_ID,
      sub: 'user-verified-123',
      auth_time: nowSec - 60,
      iat: nowSec - 10,
      exp: nowSec + 3600,
      email: 'educator@sportech.ug',
      email_verified: true,
      firebase: { sign_in_provider: 'password' },
      ...overrides,
    };
    const signingInput = `${toBase64Url(JSON.stringify(header))}.${toBase64Url(JSON.stringify(payload))}`;
    const sigBuffer = await crypto.subtle.sign(
      { name: 'RSASSA-PKCS1-v1_5' },
      keyPair.privateKey,
      new TextEncoder().encode(signingInput)
    );
    return `${signingInput}.${toBase64Url(new Uint8Array(sigBuffer))}`;
  }

  return { jwkMap, signJwt };
}

test('A. WebCrypto Firebase ID token verifier validates real RS256 JWTs and blocks forgery', async () => {
  clearFirebaseJwkCache();
  const { jwkMap, signJwt } = await createTestRsaSigner();

  const validJwt = await signJwt();
  const ok = await verifyFirebaseIdToken(`Bearer ${validJwt}`, { jwkOverride: jwkMap });
  assert.equal(ok.valid, true);
  if (ok.valid) {
    assert.equal(ok.uid, 'user-verified-123');
    assert.equal(ok.emailVerified, true);
  }

  // Expired token
  const expiredJwt = await signJwt({ exp: Math.floor(Date.now() / 1000) - 120 });
  const expiredRes = await verifyFirebaseIdToken(`Bearer ${expiredJwt}`, { jwkOverride: jwkMap });
  assert.equal(expiredRes.valid, false);
  if (!expiredRes.valid) assert.equal(expiredRes.code, 'token_expired');

  // Wrong audience / cross-project replay
  const wrongAudJwt = await signJwt({ aud: 'other-firebase-project' });
  const wrongAudRes = await verifyFirebaseIdToken(`Bearer ${wrongAudJwt}`, { jwkOverride: jwkMap });
  assert.equal(wrongAudRes.valid, false);

  // Tampered payload with original signature
  const [h, , s] = validJwt.split('.');
  const tamperedPayload = toBase64Url(
    JSON.stringify({
      iss: `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`,
      aud: FIREBASE_PROJECT_ID,
      sub: 'admin-impersonated',
      iat: Math.floor(Date.now() / 1000),
      exp: Math.floor(Date.now() / 1000) + 3600,
    })
  );
  const tamperedRes = await verifyFirebaseIdToken(`Bearer ${h}.${tamperedPayload}.${s}`, {
    jwkOverride: jwkMap,
  });
  assert.equal(tamperedRes.valid, false);

  // alg=none downgrade attack
  const algNoneJwt = await signJwt({}, { alg: 'none' });
  const algNoneRes = await verifyFirebaseIdToken(`Bearer ${algNoneJwt}`, { jwkOverride: jwkMap });
  assert.equal(algNoneRes.valid, false);

  // Missing header
  const missingRes = await verifyFirebaseIdToken({});
  assert.equal(missingRes.valid, false);
});

test('B. SSRF guards block private IPs, metadata endpoints, and malicious HTTP redirects', async () => {
  const blockedHosts = [
    'localhost',
    '127.0.0.1',
    '10.0.0.1',
    '172.16.0.5',
    '192.168.1.10',
    '169.254.169.254',
    '0.0.0.0',
    '2130706433',
    '0x7f000001',
    '[::1]',
    '[fe80::1]',
    '[fc00::1]',
    '[::ffff:127.0.0.1]',
    'metadata.google.internal',
    'internal.local',
    'redis',
  ];
  for (const h of blockedHosts) {
    assert.equal(isPrivateOrReservedHostname(h), true, `Expected ${h} to be blocked`);
  }
  assert.equal(isPrivateOrReservedHostname('www.youtube.com'), false);

  assert.equal(buildServerMonitorUrl('https://169.254.169.254/latest/meta-data'), null);
  assert.equal(buildServerMonitorUrl('http://www.youtube.com/watch?v=dQw4w9WgXcQ'), null);
  assert.equal(buildServerMonitorUrl('https://user:pass@www.youtube.com/watch?v=dQw4w9WgXcQ'), null);

  // Simulate upstream returning 302 to AWS/GCP cloud metadata IP — probe must block BEFORE second fetch
  const fetchedUrls: string[] = [];
  const ssrfRes = await probeYouTubeLiveStatus('https://www.youtube.com/watch?v=dQw4w9WgXcQ', {
    fetcher: async (input) => {
      fetchedUrls.push(String(input));
      return new Response(null, {
        status: 302,
        headers: { Location: 'http://169.254.169.254/latest/meta-data/iam/security-credentials/' },
      });
    },
  });
  assert.equal(ssrfRes.ok, false);
  assert.equal(ssrfRes.status, 'error');
  assert.equal(fetchedUrls.length, 1);
  assert.match(ssrfRes.error || '', /Blocked unexpected redirect/i);

  // Simulate upstream returning 302 to external non-YouTube domain
  const extUrls: string[] = [];
  const extRes = await probeYouTubeLiveStatus('https://www.youtube.com/watch?v=dQw4w9WgXcQ', {
    fetcher: async (input) => {
      extUrls.push(String(input));
      return new Response(null, {
        status: 302,
        headers: { Location: 'https://evil.example/steal' },
      });
    },
  });
  assert.equal(extRes.ok, false);
  assert.equal(extUrls.length, 1);
});

test('C. Input validation blocks NoSQL $ operators and prototype-pollution keys', () => {
  const nosql = inspectJsonPayloadSafety({ title: 'err', $gt: '' });
  assert.equal(nosql.ok, false);

  const protoParsed = JSON.parse('{"__proto__":{"isAdmin":true},"title":"ok"}');
  const protoRes = inspectJsonPayloadSafety(protoParsed);
  assert.equal(protoRes.ok, false);

  const constructorRes = inspectJsonPayloadSafety({ nested: { constructor: { prototype: {} } } });
  assert.equal(constructorRes.ok, false);

  const arrayRoot = inspectJsonPayloadSafety(['not', 'an', 'object']);
  assert.equal(arrayRoot.ok, false);

  const clean = inspectJsonPayloadSafety({ action: 'signin', outcome: 'attempt', identifierHash: 'abc123' }, {
    allowedTopLevelKeys: ['action', 'outcome', 'identifierHash'],
  });
  assert.equal(clean.ok, true);

  const massAssign = inspectJsonPayloadSafety(
    { action: 'signin', outcome: 'attempt', role: 'admin' },
    { allowedTopLevelKeys: ['action', 'outcome', 'identifierHash'] }
  );
  assert.equal(massAssign.ok, false);
});

test('D. Origin validation blocks untrusted CSRF sites and allows trusted app/preview origins', () => {
  assert.equal(isTrustedApiOrigin('https://evil.com', 'https://sportech.ug'), false);
  assert.equal(isTrustedApiOrigin('https://sportechinnovations.com.evil.org', 'https://sportech.ug'), false);
  assert.equal(isTrustedApiOrigin('null', 'https://sportech.ug'), false);
  assert.equal(
    isTrustedApiOrigin('https://ais-pre-zbiqtb6qhjeno7kze5jnbf-628757819945.europe-west2.run.app'),
    true
  );
  assert.equal(isTrustedApiOrigin('https://sportech-education.sportechinnovationsug.workers.dev'), true);
  assert.equal(isTrustedApiOrigin('https://sportech-innovations-final.sportechinnovationsug.workers.dev'), true);
  assert.equal(isTrustedApiOrigin('http://localhost:3000'), true);
});

test('E. AuthRateLimitGuard prevents unverified outcome=success bucket wipes', () => {
  const guard = new AuthRateLimitGuard();
  const now = 1_700_000_000_000;
  for (let i = 0; i < 8; i++) {
    guard.checkAndRecord({
      ip: '203.0.113.50',
      action: 'signin',
      identifierHash: 'targethash',
      outcome: 'failure',
      nowMs: now + i * 100,
    });
  }
  const blocked = guard.checkAndRecord({
    ip: '203.0.113.50',
    action: 'signin',
    identifierHash: 'targethash',
    outcome: 'attempt',
    nowMs: now + 1000,
  });
  assert.equal(blocked.allowed, false);

  // Unverified success reset must be rejected and MUST NOT clear cooldown
  const spoofedReset = guard.checkAndRecord({
    ip: '203.0.113.50',
    action: 'signin',
    identifierHash: 'targethash',
    outcome: 'success',
    verifiedSuccess: false,
    nowMs: now + 1100,
  });
  assert.equal(spoofedReset.allowed, false);
  assert.equal(spoofedReset.reason, 'unverified_success_reset_denied');

  const stillBlocked = guard.checkAndRecord({
    ip: '203.0.113.50',
    action: 'signin',
    identifierHash: 'targethash',
    outcome: 'attempt',
    nowMs: now + 1200,
  });
  assert.equal(stillBlocked.allowed, false);
});

test('F. Express server endpoints enforce auth, CSRF, schema checks, method guards & sanitized errors', async () => {
  const { jwkMap, signJwt } = await createTestRsaSigner();
  const validToken = await signJwt();

  const app = createExpressApp({
    tokenVerifier: (headers) => verifyFirebaseIdToken(headers, { jwkOverride: jwkMap }),
    probeFn: async (targetUrl) => ({
      ok: true,
      checkedAt: new Date().toISOString(),
      inputUrl: targetUrl,
      status: 'offline',
      isLiveNow: false,
      isUpcoming: false,
    }),
  });
  attachCentralizedApiErrorHandler(app);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    // 1. Unauthenticated YouTube probe blocked (401)
    const unauthProbe = await fetch(`${baseUrl}/api/youtube-live-status?url=https://youtube.com/watch?v=dQw4w9WgXcQ`);
    assert.equal(unauthProbe.status, 401);

    // 2. Authenticated YouTube probe allowed (200)
    const authProbe = await fetch(`${baseUrl}/api/youtube-live-status?url=https://youtube.com/watch?v=dQw4w9WgXcQ`, {
      headers: { Authorization: `Bearer ${validToken}` },
    });
    assert.equal(authProbe.status, 200);
    const probeJson = (await authProbe.json()) as { ok: boolean };
    assert.equal(probeJson.ok, true);

    // 3. Unauthenticated success rate-limit reset rejected (401)
    const spoofedReset = await fetch(`${baseUrl}/api/auth/security-check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'signin', outcome: 'success', identifierHash: 'abc' }),
    });
    assert.equal(spoofedReset.status, 401);

    // 4. Authenticated success rate-limit reset accepted (200)
    const authedReset = await fetch(`${baseUrl}/api/auth/security-check`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${validToken}`,
      },
      body: JSON.stringify({ action: 'signin', outcome: 'success', identifierHash: 'abc' }),
    });
    assert.equal(authedReset.status, 200);

    // 5. Wrong Content-Type -> 415
    const badMedia = await fetch(`${baseUrl}/api/error-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain' },
      body: '{"title":"hello"}',
    });
    assert.equal(badMedia.status, 415);

    // 6. Malformed JSON -> sanitized 400 with no stack trace
    const malformed = await fetch(`${baseUrl}/api/error-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{invalid-json',
    });
    assert.equal(malformed.status, 400);
    const malformedText = await malformed.text();
    assert.equal(malformedText.includes('SyntaxError'), false);
    assert.equal(malformedText.includes('node_modules'), false);

    // 7. NoSQL $ operator injection -> 400
    const nosqlReq = await fetch(`${baseUrl}/api/error-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: 'err', $ne: 1 }),
    });
    assert.equal(nosqlReq.status, 400);

    // 8. Disallowed HTTP method -> 405
    const badMethod = await fetch(`${baseUrl}/api/error-report`, { method: 'DELETE' });
    assert.equal(badMethod.status, 405);

    // 9. CSRF / untrusted Origin -> 403
    const evilOrigin = await fetch(`${baseUrl}/api/auth/security-event`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Origin: 'https://evil-attacker.example',
      },
      body: JSON.stringify({ category: 'test', severity: 'low' }),
    });
    assert.equal(evilOrigin.status, 403);

    // 10. Oversized payload (>64kb) -> 413
    const hugeBody = JSON.stringify({ title: 'x', message: 'A'.repeat(70_000) });
    const tooLarge = await fetch(`${baseUrl}/api/error-report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: hugeBody,
    });
    assert.equal(tooLarge.status, 413);

    // 11. Unknown /api/* returns JSON 404 (not SPA HTML)
    const unknownApi = await fetch(`${baseUrl}/api/nonexistent-endpoint`);
    assert.equal(unknownApi.status, 404);
    assert.match(unknownApi.headers.get('content-type') || '', /application\/json/);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('G. Cloudflare Worker enforces auth, strict telemetry parsing, CORS allowlist & 404 API isolation', async () => {
  const { jwkMap, signJwt } = await createTestRsaSigner();
  const validToken = await signJwt();
  const deps = {
    tokenVerifier: (headers: Headers | Record<string, string | string[] | undefined>) =>
      verifyFirebaseIdToken(headers, { jwkOverride: jwkMap }),
    probeFn: async (targetUrl: string) => ({
      ok: true,
      checkedAt: new Date().toISOString(),
      inputUrl: targetUrl,
      status: 'offline' as const,
      isLiveNow: false,
      isUpcoming: false,
    }),
  };

  // Unauthenticated live probe blocked (401)
  const unauthRes = await handleWorkerRequest(
    new Request('https://sportech-education.sportechinnovationsug.workers.dev/api/youtube-live-status?url=https://youtube.com/watch?v=dQw4w9WgXcQ'),
    {},
    deps
  );
  assert.equal(unauthRes.status, 401);

  // Authenticated live probe allowed (200)
  const authedRes = await handleWorkerRequest(
    new Request('https://sportech-education.sportechinnovationsug.workers.dev/api/youtube-live-status?url=https://youtube.com/watch?v=dQw4w9WgXcQ', {
      headers: { Authorization: `Bearer ${validToken}` },
    }),
    {},
    deps
  );
  assert.equal(authedRes.status, 200);

  // Trusted preview CORS preflight allows Authorization & X-Sportech-Request
  const previewOrigin = 'https://ais-pre-zbiqtb6qhjeno7kze5jnbf-628757819945.europe-west2.run.app';
  const preflight = await handleWorkerRequest(
    new Request('https://sportech-education.sportechinnovationsug.workers.dev/api/error-report', {
      method: 'OPTIONS',
      headers: { Origin: previewOrigin },
    }),
    {},
    deps
  );
  assert.equal(preflight.status, 204);
  assert.equal(preflight.headers.get('access-control-allow-origin'), previewOrigin);
  assert.match(preflight.headers.get('access-control-allow-headers') || '', /Authorization/);

  // Untrusted origin denied (403)
  const evilPreflight = await handleWorkerRequest(
    new Request('https://sportech-education.sportechinnovationsug.workers.dev/api/error-report', {
      method: 'OPTIONS',
      headers: { Origin: 'https://phish.example' },
    }),
    {},
    deps
  );
  assert.equal(evilPreflight.status, 403);
  assert.equal(evilPreflight.headers.get('access-control-allow-origin'), null);

  // Malformed JSON rejected (400)
  const badJson = await handleWorkerRequest(
    new Request('https://sportech-education.sportechinnovationsug.workers.dev/api/error-report', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: 'not-valid-json',
    }),
    {},
    deps
  );
  assert.equal(badJson.status, 400);

  // Health GET /api/error-report reveals minimal status without internal service identifiers
  const healthGet = await handleWorkerRequest(
    new Request('https://sportech-education.sportechinnovationsug.workers.dev/api/error-report'),
    {},
    deps
  );
  assert.equal(healthGet.status, 200);
  const healthBody = (await healthGet.json()) as Record<string, unknown>;
  assert.equal(healthBody.ok, true);
  assert.equal(healthBody.service, undefined);

  // Unknown /api/* returns JSON 404
  const unknown = await handleWorkerRequest(
    new Request('https://sportech-education.sportechinnovationsug.workers.dev/api/does-not-exist'),
    {},
    deps
  );
  assert.equal(unknown.status, 404);
});

test('task 8.8: /api/payments/mode reports the Pesapal mode without revealing settings', async () => {
  const url = 'https://sportech-innovations-final.sportechinnovationsug.workers.dev/api/payments/mode';
  const read = async (env: Record<string, string>) => {
    const res = await handleWorkerRequest(new Request(url), env as never, {} as never);
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  const keys = { PESAPAL_CONSUMER_KEY: 'k-test', PESAPAL_CONSUMER_SECRET: 's-test', SUPABASE_SECRET_KEY: 'sb-test', SUPABASE_URL: 'https://x.supabase.co' };

  const none = await read({});
  assert.equal(none.status, 200);
  assert.deepEqual(none.body, { ok: true, configured: false, mode: null });

  const sandbox = await read(keys);
  assert.deepEqual(sandbox.body, { ok: true, configured: true, mode: 'sandbox' });

  const live = await read({ ...keys, PESAPAL_MODE: 'live' });
  assert.deepEqual(live.body, { ok: true, configured: true, mode: 'live' });
  assert.ok(!JSON.stringify(live.body).includes('k-test') && !JSON.stringify(live.body).includes('sb-test'));

  const post = await handleWorkerRequest(new Request(url, { method: 'POST' }), keys as never, {} as never);
  assert.equal(post.status, 405);
});

test('task 9.3: /api/auth/username-sign-in returns only a session, never the email', async () => {
  const origin = 'https://sportech-innovations-final.sportechinnovationsug.workers.dev';
  const url = `${origin}/api/auth/username-sign-in`;
  const cfg = { supabaseUrl: 'https://x.supabase.co', publishableKey: 'pub-test', secretKey: 'secret-test' };
  const calls: string[] = [];
  const fakeFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const target = String(input);
    calls.push(target);
    if (target.includes('/rest/v1/educator_usernames')) {
      assert.ok(String((init?.headers as Record<string, string>).apikey) === 'secret-test');
      const found = target.includes('username=eq.coach.amy');
      return new Response(JSON.stringify(found ? [{ email: 'amy@example.test', display_name: 'Coach Amy', status: 'active' }] : []), { status: 200 });
    }
    const body = JSON.parse(String(init?.body || '{}')) as { password?: string };
    if (body.password === 'right-pass') {
      return new Response(JSON.stringify({ access_token: 'at', refresh_token: 'rt', expires_in: 3600, token_type: 'bearer', user: { email: 'amy@example.test' } }), { status: 200 });
    }
    return new Response(JSON.stringify({ error: 'invalid_grant' }), { status: 400 });
  }) as typeof fetch;
  const send = async (body: unknown, headers: Record<string, string> = {}) => {
    const res = await handleWorkerRequest(
      new Request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin, 'X-Sportech-Request': '1', ...headers },
        body: JSON.stringify(body),
      }),
      {} as never,
      { usernameSignInConfig: cfg, usernameSignInFetch: fakeFetch, endpointLimiter: new EndpointRateLimiter() } as never
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };

  const ok = await send({ username: 'Coach.Amy', password: 'right-pass' });
  assert.equal(ok.status, 200);
  assert.deepEqual(ok.body, { ok: true, session: { access_token: 'at', refresh_token: 'rt', expires_in: 3600, token_type: 'bearer' }, displayName: 'Coach Amy' });
  assert.ok(!JSON.stringify(ok.body).includes('amy@example.test'), 'email never returned');

  const wrongPass = await send({ username: 'coach.amy', password: 'nope' });
  const wrongUser = await send({ username: 'nobody', password: 'right-pass' });
  assert.equal(wrongPass.status, 401);
  assert.deepEqual(wrongPass, wrongUser, 'same answer for a wrong password and an unknown username');

  const extra = await send({ username: 'coach.amy', password: 'right-pass', email: 'x' });
  assert.equal(extra.status, 400, 'unexpected fields refused');

  const foreign = await send({ username: 'coach.amy', password: 'right-pass' }, { Origin: 'https://evil.example' });
  assert.ok(foreign.status === 403, 'other websites refused');

  const notSetUp = await handleWorkerRequest(
    new Request(url, { method: 'POST', headers: { 'Content-Type': 'application/json', Origin: origin, 'X-Sportech-Request': '1' }, body: '{"username":"coach.amy","password":"x"}' }),
    {} as never,
    { usernameSignInConfig: null } as never
  );
  assert.equal(notSetUp.status, 503);

  const get = await handleWorkerRequest(new Request(url), {} as never, {} as never);
  assert.equal(get.status, 405);
});

test('task 9.4: the Cloudflare shared limit refuses requests once reached, and is skipped if unavailable', async () => {
  const origin = 'https://sportech-innovations-final.sportechinnovationsug.workers.dev';
  const url = `${origin}/api/auth/username-sign-in`;
  const counts = new Map<string, number>();
  const shared = (max: number) => ({
    limit: async ({ key }: { key: string }) => {
      const n = (counts.get(key) || 0) + 1;
      counts.set(key, n);
      return { success: n <= max };
    },
  });
  const okFetch = (async (input: RequestInfo | URL) =>
    String(input).includes('/rest/v1/')
      ? new Response('[]', { status: 200 })
      : new Response('{}', { status: 400 })) as typeof fetch;
  const send = (env: Record<string, unknown>) =>
    handleWorkerRequest(
      new Request(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Origin: origin, 'X-Sportech-Request': '1', 'CF-Connecting-IP': '203.0.113.9' },
        body: '{"username":"coach.amy","password":"x"}',
      }),
      env as never,
      {
        usernameSignInConfig: { supabaseUrl: 'https://x.supabase.co', publishableKey: 'p', secretKey: 's' },
        usernameSignInFetch: okFetch,
        endpointLimiter: new EndpointRateLimiter(),
      } as never
    );

  const env = { RL_SIGNIN: shared(2) };
  assert.equal((await send(env)).status, 401);
  assert.equal((await send(env)).status, 401);
  const blocked = await send(env);
  assert.equal(blocked.status, 429, 'third request in the window refused by the shared limit');
  assert.ok(blocked.headers.get('Retry-After'));
  assert.ok([...counts.keys()].every((k) => k === 'username-sign-in:203.0.113.9'), 'counted per route and address');

  const broken = { RL_SIGNIN: { limit: async () => { throw new Error('unavailable'); } } };
  assert.equal((await send(broken)).status, 401, 'if Cloudflare is unavailable, the in-memory limit still applies');
});
