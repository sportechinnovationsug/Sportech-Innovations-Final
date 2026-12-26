// Task 10.1x: while Pesapal is in test mode, only the super admin can complete a payment.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { handleWorkerRequest } from '../worker';
import { mayPayOnline, resetPesapalCaches } from '../src/utils/pesapalPayments';
import { SUPER_ADMIN_EMAIL } from '../src/utils/rbac';

const site = 'https://sportech.example.test';
type Caller = { uid: string; email?: string; emailVerified: boolean };
const visitor: Caller = { uid: 'visitor', email: 'visitor@example.test', emailVerified: true };
const owner: Caller = { uid: 'owner', email: SUPER_ADMIN_EMAIL, emailVerified: true };

/** Pretend Supabase and Pesapal, where Pesapal always says the payment is completed. */
function setup(mode: 'sandbox' | 'live', payer: Caller, authStatus = 200) {
  resetPesapalCaches();
  const calls: string[] = [];
  const json = (v: unknown, status = 200) => new Response(JSON.stringify(v), { status, headers: { 'Content-Type': 'application/json' } });
  const fetcher = (async (input: RequestInfo | URL) => {
    const url = String(input);
    calls.push(url);
    if (url.includes('/rpc/payment_start')) return json([{ payment_id: 'pay1', amount: 1000, currency: 'UGX', description: 'x', email: null, display_name: null }]);
    if (url.includes('/rpc/payment_record_result')) return json('paid');
    if (url.includes('/rpc/')) return json(null);
    if (url.includes('/rest/v1/payments')) return json([{ id: 'pay1', user_id: payer.uid, service: 'education', status: 'pending', provider_tracking_id: 'trk1', amount: 1000 }]);
    // The profile copy always claims to be the super admin: it must not be believed.
    if (url.includes('/rest/v1/profiles')) return json([{ id: 'auth-' + payer.uid, email: SUPER_ADMIN_EMAIL }]);
    if (url.endsWith('/auth/v1/admin/users/auth-' + payer.uid)) return json({ email: payer.email, email_confirmed_at: payer.emailVerified ? '2026-01-01' : null }, authStatus);
    if (url.includes('RequestToken')) return json({ token: 't', expiryDate: new Date(Date.now() + 300_000).toISOString() });
    if (url.includes('RegisterIPN')) return json({ ipn_id: 'ipn1' });
    if (url.includes('SubmitOrderRequest')) return json({ order_tracking_id: 'trk1', redirect_url: 'https://pesapal.test/pay' });
    if (url.includes('GetTransactionStatus')) return json({ status_code: 1, amount: 1000, currency: 'UGX', merchant_reference: 'pay1' });
    throw new Error('unexpected call ' + url);
  }) as typeof fetch;
  const deps = {
    paymentsConfig: { mode, consumerKey: 'k', consumerSecret: 's', supabaseUrl: 'https://db.test', supabaseSecretKey: 'x', siteOrigin: site, fetcher },
    tokenVerifier: async () => ({ valid: true as const, claims: {}, ...payer }),
  };
  const post = async (path: string, body: unknown) => {
    const res = await handleWorkerRequest(
      new Request(site + path, { method: 'POST', headers: { Origin: site, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }) as never,
      {} as never,
      deps as never
    );
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  return {
    start: () => post('/api/payments/start', { purpose: 'course_enrolment', targetId: 'c1' }),
    check: () => post('/api/payments/check', { paymentId: 'pay1' }),
    notice: () =>
      handleWorkerRequest(new Request(`${site}/api/payments/pesapal-ipn?OrderTrackingId=trk1&OrderMerchantReference=pay1`) as never, {} as never, deps as never),
    called: (part: string) => calls.some((c) => c.includes(part)),
  };
}

test('test mode: other people cannot start a payment, and nothing is created', async () => {
  for (const who of [visitor, { ...owner, emailVerified: false }, { uid: 'x', emailVerified: true }]) {
    const s = setup('sandbox', who);
    const res = await s.start();
    assert.equal(res.status, 403);
    assert.match(String(res.body.error), /coming soon/);
    assert.ok(!s.called('payment_start') && !s.called('SubmitOrderRequest'));
  }
});

test('test mode: an older test payment by someone else is never recorded as paid', async () => {
  const s = setup('sandbox', visitor);
  assert.equal((await s.check()).body.status, 'pending');
  assert.equal((await s.notice()).status, 200);
  assert.ok(s.called('GetTransactionStatus') && !s.called('payment_record_result'));

  const unconfirmed = setup('sandbox', { ...owner, emailVerified: false });
  await unconfirmed.check();
  assert.ok(!unconfirmed.called('payment_record_result'));

  const authDown = setup('sandbox', owner, 500);
  await authDown.check();
  assert.ok(!authDown.called('payment_record_result'), 'refuses when the owner cannot be confirmed');
});

test('test mode: the super admin can still test the whole payment', async () => {
  const s = setup('sandbox', owner);
  assert.equal((await s.start()).status, 200);
  assert.equal((await s.check()).body.status, 'paid');
  assert.ok(s.called('payment_record_result'));
});

test('live mode is open to everyone', async () => {
  const s = setup('live', visitor);
  assert.equal((await s.start()).status, 200);
  assert.equal((await s.check()).body.status, 'paid');
  assert.ok(mayPayOnline({ mode: 'live' }, null));
});

test('every screen with a pay button follows the same rule', () => {
  for (const f of ['src/pages/CourseDetailPage.tsx', 'src/components/shop/ShopPayOnlineButton.tsx']) {
    const src = readFileSync(f, 'utf8');
    assert.match(src, /useOnlinePayment\(\)/);
    assert.match(src, /<OnlinePaymentComingSoon/);
  }
});
