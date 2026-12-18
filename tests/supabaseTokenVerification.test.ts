import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isSupabaseIssuedToken,
  verifyAppIdToken,
  verifySupabaseAccessToken,
} from '../src/utils/backendSecurity';

const URL_ = 'https://abcdefghijklmnop.supabase.co';
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
const now = Math.floor(Date.now() / 1000);

function token(claims: Record<string, unknown>): string {
  return `${b64({ alg: 'ES256', typ: 'JWT', kid: 'k1' })}.${b64(claims)}.c2lnbmF0dXJl`;
}

const goodClaims = {
  iss: `${URL_}/auth/v1`,
  sub: '11111111-2222-3333-4444-555555555555',
  aud: 'authenticated',
  role: 'authenticated',
  exp: now + 3600,
};

function fakeFetch(status: number, body: Record<string, unknown>) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fn = (async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, headers: init?.headers || {} });
    return new Response(JSON.stringify(body), { status });
  }) as unknown as typeof fetch;
  return { fn, calls };
}

test('recognises tokens issued by the configured Supabase project only', () => {
  assert.equal(isSupabaseIssuedToken(token(goodClaims), URL_), true);
  assert.equal(isSupabaseIssuedToken(token(goodClaims), 'https://other.supabase.co'), false);
  assert.equal(isSupabaseIssuedToken(token(goodClaims), ''), false);
});

test('valid token: confirmed with Supabase Auth, migrated users keep their Firebase uid', async () => {
  const { fn, calls } = fakeFetch(200, {
    id: goodClaims.sub,
    email: 'a@example.test',
    email_confirmed_at: '2026-01-01T00:00:00Z',
    app_metadata: { provider: 'email', legacy_firebase_uid: 'FbLegacyUid123' },
  });
  const res = await verifySupabaseAccessToken(token({ ...goodClaims, exp: now + 3601 }), {
    supabaseUrl: URL_,
    apiKey: 'sb_publishable_x',
    fetcher: fn,
  });
  assert.equal(res.valid, true);
  if (res.valid) {
    assert.equal(res.uid, 'FbLegacyUid123');
    assert.equal(res.emailVerified, true);
  }
  assert.equal(calls[0].url, `${URL_}/auth/v1/user`);
  assert.equal(calls[0].headers.apikey, 'sb_publishable_x');
});

test('rejected, expired, foreign or mismatched tokens are refused', async () => {
  const opts = (fetcher: typeof fetch) => ({ supabaseUrl: URL_, apiKey: 'k', fetcher });
  const ok = fakeFetch(200, { id: goodClaims.sub });
  assert.equal((await verifySupabaseAccessToken(token({ ...goodClaims, exp: now - 5 }), opts(ok.fn))).valid, false);
  assert.equal((await verifySupabaseAccessToken(token({ ...goodClaims, iss: 'https://evil.example/auth/v1' }), opts(ok.fn))).valid, false);
  assert.equal((await verifySupabaseAccessToken(token({ ...goodClaims, role: 'service_role', exp: now + 3602 }), opts(ok.fn))).valid, false);
  const revoked = fakeFetch(401, { message: 'invalid JWT' });
  assert.equal((await verifySupabaseAccessToken(token({ ...goodClaims, exp: now + 3603 }), opts(revoked.fn))).valid, false);
  const otherUser = fakeFetch(200, { id: 'someone-else' });
  assert.equal((await verifySupabaseAccessToken(token({ ...goodClaims, exp: now + 3604 }), opts(otherUser.fn))).valid, false);
  assert.equal(ok.calls.length, 0, 'locally invalid tokens never reach Supabase');
});

test('without Supabase configured, tokens go to the unchanged Firebase check', async () => {
  const res = await verifyAppIdToken({ authorization: `Bearer ${token(goodClaims)}` }, { projectId: 'demo-project' });
  assert.equal(res.valid, false);
  if (!res.valid) assert.notEqual(res.code, 'supabase_not_configured');
});
