import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  isTrustedApiOrigin,
  resolveFirebaseProjectId,
  signWebhookPayloadHmacSha256,
  verifySignedWebhookRequest,
  WebhookReplayGuard,
} from '../src/utils/backendSecurity';
import { redactSecretsInText, sanitizeLogText } from '../src/utils/serverAuthGuard';
import { probeYouTubeLiveStatus } from '../src/utils/youtubeLiveProbe';
import { handleWorkerRequest } from '../worker';

function walkSourceFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '.git') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkSourceFiles(full, acc);
    } else if (/\.(ts|tsx|js|mjs|json|html)$/i.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

test('A. Repository scan verifies zero private credentials, service-account keys, or webhook secrets in source', () => {
  const root = process.cwd();
  const files = walkSourceFiles(root).filter(
    (f) =>
      !f.endsWith('bun.lock') &&
      !f.endsWith('package-lock.json') &&
      !f.includes(`${path.sep}tests${path.sep}`)
  );

  // Private key blocks, server tokens, cloud keys, and webhook signing secrets must never exist in source
  const forbiddenSecretPatterns: RegExp[] = [
    /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/,
    /\bAIza[0-9A-Za-z_-]{35}\b/, // checked separately for firebase-applet-config.json only
    /\bsk-(?:proj-|live-|test-)[A-Za-z0-9_-]{20,}\b/,
    /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{25,}\b/,
    /\bAKIA[0-9A-Z]{16}\b/,
    /\bwhsec_[A-Za-z0-9]{20,}\b/,
    /\bSG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\b/,
    /"type"\s*:\s*"service_account"/,
  ];

  for (const file of files) {
    const rel = path.relative(root, file).replace(/\\/g, '/');
    const content = fs.readFileSync(file, 'utf8');
    for (const pattern of forbiddenSecretPatterns) {
      const matched = pattern.test(content);
      // firebase-applet-config.json holds Firebase's public browser web SDK apiKey by design
      if (matched && rel === 'firebase-applet-config.json' && pattern.source.startsWith('\\bAIza')) {
        continue;
      }
      assert.equal(matched, false, `Unexpected secret-like pattern (${pattern}) found in ${rel}`);
    }
  }

  // Ensure Vite client env never exposes private secret prefixes
  const envExample = fs.readFileSync(path.join(root, '.env.example'), 'utf8');
  assert.equal(/VITE_.*(?:SECRET|PRIVATE|SERVICE_ACCOUNT|PASSWORD|WEBHOOK)/i.test(envExample), false);
});

test('B. Secret redaction scrubs embedded Bearer tokens, API keys, JWTs, and PEM blocks from logs', () => {
  const syntheticSample = [
    'Failed request with Bearer eyJhbGciOiJSUzI1NiJ9.payloadSegment123.sigSegment456',
    'key=AIzaSyDummyPublicOrPrivateExample1234567890',
    'secret="whsec_abcdefghijklmnopqrstuvwxyz"',
    '-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQE\n-----END PRIVATE KEY-----',
  ].join(' | ');

  const cleaned = redactSecretsInText(syntheticSample);
  assert.equal(cleaned.includes('sigSegment456'), false);
  assert.equal(cleaned.includes('DummyPublicOrPrivateExample'), false);
  assert.equal(cleaned.includes('whsec_abcdefghijklmnopqrstuvwxyz'), false);
  assert.equal(cleaned.includes('MIIEvQIBADANBgkqhkiG9w0BAQE'), false);
  assert.match(cleaned, /Bearer \[redacted\]/);
  assert.match(cleaned, /\[redacted-api-key\]/);
  assert.match(cleaned, /\[redacted-private-key\]/);

  const singleLine = sanitizeLogText('Error token=superSecretToken99\nline2', 200);
  assert.equal(singleLine.includes('superSecretToken99'), false);
  assert.match(singleLine, /token=\[redacted\]/);
});

test('C. Environment separation resolves custom Firebase project IDs and configured trusted origins', () => {
  assert.equal(resolveFirebaseProjectId('sportech-staging-env'), 'sportech-staging-env');

  const prevProj = process.env.FIREBASE_PROJECT_ID;
  try {
    process.env.FIREBASE_PROJECT_ID = 'sportech-prod-env';
    assert.equal(resolveFirebaseProjectId(), 'sportech-prod-env');
  } finally {
    if (prevProj === undefined) delete process.env.FIREBASE_PROJECT_ID;
    else process.env.FIREBASE_PROJECT_ID = prevProj;
  }

  assert.equal(
    isTrustedApiOrigin('https://staging.custom-partner.org', 'https://sportech.ug', 'https://staging.custom-partner.org'),
    true
  );
  assert.equal(
    isTrustedApiOrigin('https://untrusted.example', 'https://sportech.ug', 'https://staging.custom-partner.org'),
    false
  );
});

test('D. Worker error telemetry strips query strings/fragments from pageUrl and redacts embedded credentials', async () => {
  const originalWarn = console.warn;
  const captured: string[] = [];
  console.warn = (...args: unknown[]) => {
    captured.push(args.map((a) => String(a)).join(' '));
  };

  try {
    const res = await handleWorkerRequest(
      new Request('https://sportech-education.sportechinnovationsug.workers.dev/api/error-report', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Origin: 'https://sportech-education.sportechinnovationsug.workers.dev',
        },
        body: JSON.stringify({
          severity: 'warning',
          title: 'Auth diagnostic',
          message: 'Call failed with Bearer secretHeader.payloadData123.signatureXYZ',
          pageUrl: 'https://sportech-education.sportechinnovationsug.workers.dev/verify?oobCode=SENSITIVE_CODE_999#access_token=ABC123',
        }),
      }),
      {
        TRUSTED_API_ORIGINS: 'https://staging.sportech.ug',
      }
    );

    assert.equal(res.status, 200);
    const joinedLogs = captured.join('\n');
    assert.equal(joinedLogs.includes('SENSITIVE_CODE_999'), false);
    assert.equal(joinedLogs.includes('access_token=ABC123'), false);
    assert.equal(joinedLogs.includes('signatureXYZ'), false);
    assert.match(joinedLogs, /Bearer \[redacted\]/);
  } finally {
    console.warn = originalWarn;
  }
});

test('E. Outbound external probes omit browser credentials and referrer headers', async () => {
  let observedInit: RequestInit | undefined;
  await probeYouTubeLiveStatus('https://www.youtube.com/watch?v=dQw4w9WgXcQ', {
    fetcher: async (_input, init) => {
      observedInit = init;
      return new Response('<html><title>Test</title></html>', {
        status: 200,
        headers: { 'content-type': 'text/html' },
      });
    },
  });

  assert.equal(observedInit?.credentials, 'omit');
  assert.equal(observedInit?.referrerPolicy, 'no-referrer');
});

test('F. Inbound webhook verifier enforces HMAC-SHA256 signatures, timestamp skew, replay prevention & schema bounds', async () => {
  const secret = 'test-signing-secret-for-unit-checks-only';
  const guard = new WebhookReplayGuard();
  const nowSec = 1_750_000_000;
  const payload = JSON.stringify({
    id: 'evt_payment_001',
    type: 'checkout.completed',
    amount: 50000,
  });

  const sigHex = await signWebhookPayloadHmacSha256(payload, nowSec, secret);
  const sigHeader = `t=${nowSec},v1=${sigHex}`;

  // 1. Valid signed webhook passes
  const valid = await verifySignedWebhookRequest({
    rawBody: payload,
    signatureHeader: sigHeader,
    secret,
    replayGuard: guard,
    nowSeconds: nowSec + 10,
    allowedTopLevelKeys: ['id', 'type', 'amount'],
  });
  assert.equal(valid.ok, true);
  if (valid.ok) assert.equal(valid.eventId, 'evt_payment_001');

  // 2. Duplicate event ID replay rejected (409)
  const duplicate = await verifySignedWebhookRequest({
    rawBody: payload,
    signatureHeader: sigHeader,
    secret,
    replayGuard: guard,
    nowSeconds: nowSec + 15,
    allowedTopLevelKeys: ['id', 'type', 'amount'],
  });
  assert.equal(duplicate.ok, false);
  if (!duplicate.ok) assert.equal(duplicate.status, 409);

  // 3. Tampered payload with original signature rejected (401)
  const tamperedBody = JSON.stringify({
    id: 'evt_payment_002',
    type: 'checkout.completed',
    amount: 1,
  });
  const tampered = await verifySignedWebhookRequest({
    rawBody: tamperedBody,
    signatureHeader: sigHeader,
    secret,
    replayGuard: guard,
    nowSeconds: nowSec + 10,
  });
  assert.equal(tampered.ok, false);
  if (!tampered.ok) assert.equal(tampered.status, 401);

  // 4. Stale timestamp beyond skew window rejected (401)
  const stale = await verifySignedWebhookRequest({
    rawBody: payload,
    signatureHeader: sigHeader,
    secret,
    nowSeconds: nowSec + 900,
    maxSkewSeconds: 300,
  });
  assert.equal(stale.ok, false);
  if (!stale.ok) assert.equal(stale.status, 401);

  // 5. Missing configured secret fails closed (503)
  const unconfigured = await verifySignedWebhookRequest({
    rawBody: payload,
    signatureHeader: sigHeader,
    secret: '',
    nowSeconds: nowSec,
  });
  assert.equal(unconfigured.ok, false);
  if (!unconfigured.ok) assert.equal(unconfigured.status, 503);
});
