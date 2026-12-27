/**
 * Online payments foundation (task 8.2), exercised through the real Worker routes
 * against a running Supabase stack, with a pretend Pesapal (no real money, no network
 * call to Pesapal).
 *
 *   SUPABASE_IT=1 npx tsx --test tests/integration/supabasePayments.integration.test.ts
 *
 * Checks: the amount comes from the database; only the server writes payments; a
 * payment becomes paid only after the server asks Pesapal and the amount and currency
 * match; repeated notices change nothing; people only see their own payments.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';

const enabled = process.env.SUPABASE_IT === '1';

function keys(): { url: string; publishable: string; secret: string } {
  if (process.env.SUPABASE_IT_URL) {
    return {
      url: process.env.SUPABASE_IT_URL,
      publishable: process.env.SUPABASE_IT_PUBLISHABLE_KEY || '',
      secret: process.env.SUPABASE_IT_SECRET_KEY || '',
    };
  }
  const out = execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8' });
  const status = JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
  return { url: status.API_URL, publishable: status.PUBLISHABLE_KEY, secret: status.SECRET_KEY };
}

test('online payments foundation (Pesapal sandbox, pretend Pesapal)', { skip: !enabled && 'set SUPABASE_IT=1 to run' }, async (t) => {
  const k = keys();
  const { handleWorkerRequest } = await import('../../worker');
  const P = await import('../../src/utils/pesapalPayments');
  const { createClient } = await import('@supabase/supabase-js');
  const admin = createClient(k.url, k.secret, { auth: { persistSession: false } });

  const suffix = Date.now().toString(36);
  const password = 'Pay-Passw0rd!' + suffix;
  const userIds: string[] = [];
  const orderIds: string[] = [];
  const courseIds: string[] = [];

  t.after(async () => {
    for (const id of orderIds) await admin.from('payments').delete().eq('target_id', id);
    for (const id of orderIds) await admin.from('orders').delete().eq('id', id);
    for (const id of courseIds) {
      await admin.from('payments').delete().like('target_id', `%_${id}`);
      await admin.from('enrolments').delete().eq('course_id', id);
      await admin.from('lessons').delete().eq('course_id', id);
      await admin.from('courses').delete().eq('id', id);
    }
    for (const id of userIds) {
      await admin.from('admins').delete().eq('id', id);
      await admin.from('notifications').delete().eq('user_id', id);
      await admin.auth.admin.deleteUser(id).catch(() => undefined);
    }
  });

  async function makeUser(label: string) {
    const email = `it-pay-${label}-${suffix}@example.test`;
    const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { sportech_signup: { adult: 'yes' } } });
    if (error) throw error;
    const id = data.user.id;
    userIds.push(id);
    const p = await admin.from('profiles').insert({ id, app_uid: id, email, role: 'learner', display_name: `Okello ${label}`, email_verified: true });
    if (p.error) throw p.error;
    return { id, email };
  }
  async function makeOrder(customerId: string, total = 50000) {
    const id = `it-pay-order-${Math.random().toString(36).slice(2, 10)}`;
    const { error } = await admin.from('orders').insert({
      id, order_number: `SPT-IT-${id.slice(-6)}`, customer_id: customerId, customer_email: 'x@example.test',
      customer_name: 'IT', customer_phone: '+256700000000', delivery_address: 'Plot 1', district: 'Kampala',
      items: '[]', subtotal: total, delivery_fee: 0, total_amount: total, currency: 'UGX', order_status: 'pending',
    });
    if (error) throw error;
    orderIds.push(id);
    return id;
  }

  const customer = await makeUser('customer');
  const other = await makeUser('other');

  // ---- Pretend Pesapal -----------------------------------------------------
  const PESAPAL = 'https://pesapal.test/pesapalv3';
  const pesapal = {
    submitted: [] as Array<Record<string, unknown>>,
    statusFor: new Map<string, { status_code: number; amount: number; currency: string; merchant_reference: string }>(),
    tokenCalls: 0,
    refunds: [] as Array<Record<string, unknown>>,
    refuseRefunds: false,
  };
  const realFetch = globalThis.fetch;
  const fakeFetch: typeof fetch = async (input, init) => {
    const url = String(input instanceof Request ? input.url : input);
    if (!url.startsWith(PESAPAL)) return realFetch(input, init);
    const path = url.slice(PESAPAL.length);
    const body = init?.body ? JSON.parse(String(init.body)) : {};
    const json = (v: unknown) => new Response(JSON.stringify(v), { status: 200, headers: { 'Content-Type': 'application/json' } });
    if (path === '/api/Auth/RequestToken') {
      pesapal.tokenCalls++;
      assert.equal(body.consumer_key, 'sandbox-key');
      return json({ token: 'tok-' + pesapal.tokenCalls, expiryDate: new Date(Date.now() + 300_000).toISOString(), status: '200' });
    }
    assert.match(String((init?.headers as Record<string, string>)?.Authorization || ''), /^Bearer tok-/);
    if (path === '/api/URLSetup/RegisterIPN') return json({ ipn_id: 'ipn-1', url: body.url });
    if (path === '/api/Transactions/RefundRequest') {
      pesapal.refunds.push(body);
      if (pesapal.refuseRefunds) return json({ status: '500', error: { code: 'refund_failed', message: 'Refund amount exceeds limit' } });
      return json({ status: '200', message: 'Refund request successfully' });
    }
    if (path === '/api/Transactions/SubmitOrderRequest') {
      pesapal.submitted.push(body);
      const tracking = `trk-${body.id}`;
      pesapal.statusFor.set(tracking, { status_code: 0, amount: body.amount, currency: body.currency, merchant_reference: body.id });
      return json({ order_tracking_id: tracking, merchant_reference: body.id, redirect_url: `https://pesapal.test/pay/${tracking}` });
    }
    const m = path.match(/^\/api\/Transactions\/GetTransactionStatus\?orderTrackingId=(.+)$/);
    if (m) {
      const s = pesapal.statusFor.get(decodeURIComponent(m[1]));
      if (!s) return json({ error: { code: 'not_found', message: 'not found' } });
      return json({
        ...s,
        payment_status_description: ['INVALID', 'COMPLETED', 'FAILED', 'REVERSED'][s.status_code],
        payment_method: 'MTN Mobile Money', confirmation_code: 'CONF123',
        // Like the real sandbox: an unpaid order comes back with an "error" and status "500".
        ...(s.status_code === 0
          ? { error: { error_type: 'api_error', code: 'payment_details_not_found', message: 'Pending Payment' }, status: '500' }
          : {}),
      });
    }
    throw new Error('unexpected Pesapal call ' + path);
  };

  P.resetPesapalCaches();
  const site = 'https://sportech.example.test';
  const cfg = {
    mode: 'sandbox' as const, consumerKey: 'sandbox-key', consumerSecret: 'sandbox-secret',
    supabaseUrl: k.url, supabaseSecretKey: k.secret, siteOrigin: site, pesapalBaseUrl: PESAPAL, fetcher: fakeFetch,
    // In test mode only the super admin may pay (task 10.1x); these test customers stand in for them.
    testPayers: [customer.email, other.email],
  };
  const call = (path: string, opts: { uid?: string | null; body?: unknown; method?: string; config?: typeof cfg | null } = {}) =>
    handleWorkerRequest(
      new Request(`${site}${path}`, {
        method: opts.method || 'POST',
        // A different client address per call keeps the worker's rate limit out of these tests.
        headers: { Origin: site, 'Content-Type': 'application/json', Authorization: 'Bearer a.b.c', 'CF-Connecting-IP': `10.0.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` },
        body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      }) as never,
      {} as never,
      {
        paymentsConfig: opts.config === undefined ? cfg : opts.config,
        tokenVerifier: async () =>
          opts.uid
            ? { valid: true, uid: opts.uid, email: [customer, other].find((u) => u.id === opts.uid)?.email, emailVerified: true, claims: {} }
            : ({ valid: false, status: 401, code: 'no', error: 'Authentication required.' } as never),
      }
    );
  const ipn = (trackingId: string, reference: string) =>
    handleWorkerRequest(
      new Request(`${site}/api/payments/pesapal-ipn?OrderTrackingId=${trackingId}&OrderMerchantReference=${reference}&OrderNotificationType=IPNCHANGE`) as never,
      {} as never,
      { paymentsConfig: cfg }
    );
  const row = async (id: string) => (await admin.from('payments').select('*').eq('id', id).single()).data!;

  let orderId = '';
  let paymentId = '';
  let trackingId = '';

  await t.test('signed-out people and an unconfigured server are refused', async () => {
    orderId = await makeOrder(customer.id);
    assert.equal((await call('/api/payments/start', { uid: null, body: { purpose: 'shop_order', targetId: orderId } })).status, 401);
    const off = await call('/api/payments/start', { uid: customer.id, body: { purpose: 'shop_order', targetId: orderId }, config: null });
    assert.equal(off.status, 503);
    assert.match((await off.json()).error, /not set up/);
  });

  await t.test('a customer starts a payment; the amount comes from the database', async () => {
    const res = await call('/api/payments/start', { uid: customer.id, body: { purpose: 'shop_order', targetId: orderId, amount: 1 } });
    assert.equal(res.status, 400, 'extra fields such as an amount are rejected');

    const ok = await call('/api/payments/start', { uid: customer.id, body: { purpose: 'shop_order', targetId: orderId } });
    const body = await ok.json();
    assert.equal(ok.status, 200, JSON.stringify(body));
    paymentId = body.paymentId;
    trackingId = `trk-${paymentId}`;
    assert.equal(body.redirectUrl, `https://pesapal.test/pay/${trackingId}`);
    const sent = pesapal.submitted.at(-1)!;
    assert.equal(sent.amount, 50000);
    assert.equal(sent.currency, 'UGX');
    assert.equal(sent.notification_id, 'ipn-1');
    assert.equal(sent.callback_url, `${site}/?section=sportech-shop&payment=${paymentId}`);
    const r = await row(paymentId);
    assert.equal(r.status, 'pending');
    assert.equal(r.provider_tracking_id, trackingId);
    assert.equal(r.provider_mode, 'sandbox');
    assert.equal(Number(r.amount), 50000);
  });

  await t.test("nobody can start a payment for someone else's order or an unknown course", async () => {
    const res = await call('/api/payments/start', { uid: other.id, body: { purpose: 'shop_order', targetId: orderId } });
    assert.equal(res.status, 400);
    assert.match((await res.json()).error, /cannot be paid online/);
    const course = await call('/api/payments/start', { uid: customer.id, body: { purpose: 'course_enrolment', targetId: 'abc' } });
    assert.match((await course.json()).error, /not available/);
  });

  await t.test('only the server writes payments; people see only their own', async () => {
    const asUser = async (email: string) => {
      const c = createClient(k.url, k.publishable, { auth: { persistSession: false } });
      const { error } = await c.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return c;
    };
    const c = await asUser(customer.email);
    assert.equal((await c.from('payments').select('id').eq('id', paymentId)).data?.length, 1, 'customer sees their payment');
    const upd = await c.from('payments').update({ status: 'paid' }).eq('id', paymentId).select('id');
    assert.ok(upd.error || !upd.data?.length, 'customer cannot mark it paid');
    const ins = await c.from('payments').insert({ user_id: customer.id, purpose: 'shop_order', target_id: orderId, service: 'shop', amount: 1, currency: 'UGX', description: 'x', provider_mode: 'sandbox' });
    assert.ok(ins.error, 'customer cannot create payments');
    const rpc = await c.rpc('payment_record_result', { p_payment_id: paymentId, p_tracking_id: trackingId, p_result: 'paid', p_amount: 50000, p_currency: 'UGX', p_provider_status: 'x', p_payment_method: null, p_confirmation_code: null });
    assert.ok(rpc.error, 'customer cannot call the server-only functions');
    const o = await asUser(other.email);
    assert.equal((await o.from('payments').select('id').eq('id', paymentId)).data?.length || 0, 0, 'others see nothing');
    assert.equal((await row(paymentId)).status, 'pending');
  });

  await t.test('a notice alone proves nothing: the status comes from Pesapal', async () => {
    const res = await ipn(trackingId, paymentId);
    const body = await res.json();
    assert.equal(body.status, 200);
    assert.equal(body.orderTrackingId, trackingId);
    assert.equal((await row(paymentId)).status, 'pending', 'Pesapal still says not paid');

    // Pesapal reports a different amount: not accepted.
    pesapal.statusFor.set(trackingId, { status_code: 1, amount: 100, currency: 'UGX', merchant_reference: paymentId });
    await ipn(trackingId, paymentId);
    const r = await row(paymentId);
    assert.equal(r.status, 'pending');
    assert.equal(r.provider_status, 'AMOUNT_MISMATCH');

    // A notice naming another payment's tracking id is refused.
    const other2 = await ipn('trk-someone-else', paymentId);
    assert.equal((await other2.json()).status, 500);
  });

  await t.test('Pesapal confirms the payment: paid once, repeated notices change nothing', async () => {
    pesapal.statusFor.set(trackingId, { status_code: 1, amount: 50000, currency: 'UGX', merchant_reference: paymentId });
    assert.equal((await (await ipn(trackingId, paymentId)).json()).status, 200);
    let r = await row(paymentId);
    assert.equal(r.status, 'paid');
    assert.ok(r.paid_at);
    assert.equal(r.confirmation_code, 'CONF123');
    assert.equal(r.payment_method, 'MTN Mobile Money');
    const paidAt = r.paid_at;
    await ipn(trackingId, paymentId);
    r = await row(paymentId);
    assert.equal(r.paid_at, paidAt, 'second notice changes nothing');

    // The customer's own check sees "paid"; someone else gets "not found".
    const mine = await call('/api/payments/check', { uid: customer.id, body: { paymentId } });
    assert.equal((await mine.json()).status, 'paid');
    const theirs = await call('/api/payments/check', { uid: other.id, body: { paymentId } });
    assert.equal(theirs.status, 404);

    // It cannot be paid a second time.
    const again = await call('/api/payments/start', { uid: customer.id, body: { purpose: 'shop_order', targetId: orderId } });
    // Task 8.4: the order itself is now marked paid, so it is refused outright.
    assert.match((await again.json()).error, /already been paid|cannot be paid online/);
  });

  await t.test('a failed payment stays unpaid; a reversed one is recorded as refunded', async () => {
    const order2 = await makeOrder(customer.id, 30000);
    const res = await (await call('/api/payments/start', { uid: customer.id, body: { purpose: 'shop_order', targetId: order2 } })).json();
    const trk = `trk-${res.paymentId}`;
    pesapal.statusFor.set(trk, { status_code: 2, amount: 30000, currency: 'UGX', merchant_reference: res.paymentId });
    await ipn(trk, res.paymentId);
    assert.equal((await row(res.paymentId)).status, 'failed');

    // Starting again closes nothing paid and creates a fresh payment.
    const retry = await (await call('/api/payments/start', { uid: customer.id, body: { purpose: 'shop_order', targetId: order2 } })).json();
    assert.notEqual(retry.paymentId, res.paymentId);
    const trk2 = `trk-${retry.paymentId}`;
    pesapal.statusFor.set(trk2, { status_code: 1, amount: 30000, currency: 'UGX', merchant_reference: retry.paymentId });
    await ipn(trk2, retry.paymentId);
    assert.equal((await row(retry.paymentId)).status, 'paid');
    pesapal.statusFor.set(trk2, { status_code: 3, amount: 30000, currency: 'UGX', merchant_reference: retry.paymentId });
    await ipn(trk2, retry.paymentId);
    assert.equal((await row(retry.paymentId)).status, 'refunded');
  });

  await t.test('task 8.3: a confirmed course payment unlocks the whole course for that learner only', async () => {
    const make = async (patch: Record<string, unknown>) => {
      const id = `itpaycourse${Math.random().toString(36).slice(2, 10)}`;
      courseIds.push(id);
      const c = await admin.from('courses').insert({ id, service_id: 'code-academy', title: `Paid course ${id}`, publication_status: 'published', ...patch });
      if (c.error) throw c.error;
      return id;
    };
    const paid = await make({ is_free: false, price_ugx: 120000 });
    const free = await make({ is_free: true, price_ugx: 0 });
    const draft = await make({ is_free: false, price_ugx: 90000, publication_status: 'draft' });
    for (const n of [1, 2]) {
      const l = await admin.from('lessons').insert({ id: `${paid}-u${n}`, course_id: paid, title: `Unit ${n}` });
      if (l.error) throw l.error;
    }
    const start = async (uid: string, targetId: string) =>
      call('/api/payments/start', { uid, body: { purpose: 'course_enrolment', targetId } });

    assert.match((await (await start(customer.id, free)).json()).error, /free/);
    assert.match((await (await start(customer.id, draft)).json()).error, /not available/);

    // The learner already sent a manual request (task 4.1); paying online replaces it.
    const enrolmentId = `${customer.id}_${paid}`;
    const req = await admin.from('enrolments').insert({
      id: enrolmentId, user_id: customer.id, course_id: paid, course_title: 'Paid', service_id: 'code-academy',
      status: 'pending_payment', payment_orders: [{ id: 'ord_req', scope: 'full', status: 'requested', amountUgx: 120000 }],
    });
    if (req.error) throw req.error;

    const body = await (await start(customer.id, paid)).json();
    assert.ok(body.paymentId, JSON.stringify(body));
    const sent = pesapal.submitted.at(-1)!;
    assert.equal(sent.amount, 120000, 'the price comes from the course in the database');
    assert.equal(sent.callback_url, `${site}/?section=sportech-education&payment=${body.paymentId}`);
    const r = await row(body.paymentId);
    assert.equal(r.target_id, enrolmentId);
    assert.equal(r.service, 'education');

    const trk = `trk-${body.paymentId}`;
    // Not paid yet: the course stays locked.
    await ipn(trk, body.paymentId);
    let e = (await admin.from('enrolments').select('*').eq('id', enrolmentId).single()).data!;
    assert.equal(e.status, 'pending_payment');

    pesapal.statusFor.set(trk, { status_code: 1, amount: 120000, currency: 'UGX', merchant_reference: body.paymentId });
    await ipn(trk, body.paymentId);
    e = (await admin.from('enrolments').select('*').eq('id', enrolmentId).single()).data!;
    assert.equal(e.status, 'active');
    assert.equal(e.access_scope, 'full');
    assert.equal(Number(e.paid_amount_ugx), 120000);
    assert.equal(Number(e.paid_percentage), 100);
    assert.deepEqual(e.paid_unit_ids, [`${paid}-u1`, `${paid}-u2`]);
    const orders = e.payment_orders as Array<{ status: string; reference?: string }>;
    assert.ok(!orders.some((o) => o.status === 'requested'), 'the manual request is replaced');
    assert.ok(orders.some((o) => o.status === 'paid' && o.reference === body.paymentId));
    const note = await admin.from('notifications').select('kind').eq('user_id', customer.id).eq('kind', 'enrolment_confirmed');
    assert.ok((note.data?.length || 0) >= 1, 'the learner is told the course is open');

    // A repeated notice adds nothing; paying again is refused.
    await ipn(trk, body.paymentId);
    e = (await admin.from('enrolments').select('payment_orders').eq('id', enrolmentId).single()).data!;
    assert.equal((e.payment_orders as unknown[]).filter((o) => (o as { status: string }).status === 'paid').length, 1);
    assert.match((await (await start(customer.id, paid)).json()).error, /already open/);

    // Another learner pays for their own place, without a request first.
    const b2 = await (await start(other.id, paid)).json();
    const trk2 = `trk-${b2.paymentId}`;
    pesapal.statusFor.set(trk2, { status_code: 1, amount: 120000, currency: 'UGX', merchant_reference: b2.paymentId });
    await ipn(trk2, b2.paymentId);
    const e2 = (await admin.from('enrolments').select('status, access_scope').eq('id', `${other.id}_${paid}`).single()).data!;
    assert.equal(e2.status, 'active');
    assert.equal(e2.access_scope, 'full');
  });

  await t.test('task 8.4: a confirmed Shop payment marks the order paid; only a refund can undo it', async () => {
    // The order paid in the earlier subtest is now marked paid online.
    const o = (await admin.from('orders').select('payment_status, payment_method, paid_by, paid_at').eq('id', orderId).single()).data!;
    assert.equal(o.payment_status, 'paid');
    assert.equal(o.payment_method, 'pesapal');
    assert.equal(o.paid_by, 'pesapal');
    assert.ok(o.paid_at);
    const note = await admin.from('notifications').select('kind').eq('user_id', customer.id).eq('kind', 'order_paid');
    assert.ok((note.data?.length || 0) >= 1, 'the customer is told');

    // A Shop admin cannot "Undo" an online payment, and nobody can set "pesapal" by hand.
    const shopAdmin = await makeUser('shopadmin');
    const a = await admin.from('admins').insert({ id: shopAdmin.id, email: shopAdmin.email, status: 'active', assigned_platforms: ['sportech-shop'] });
    if (a.error) throw a.error;
    const c = createClient(k.url, k.publishable, { auth: { persistSession: false } });
    const si = await c.auth.signInWithPassword({ email: shopAdmin.email, password });
    if (si.error) throw si.error;
    const undo = await c.from('orders').update({ payment_status: 'unpaid' }).eq('id', orderId).select('id');
    assert.ok(undo.error && /refund/.test(undo.error.message), JSON.stringify(undo));
    assert.equal((await admin.from('orders').select('payment_status').eq('id', orderId).single()).data!.payment_status, 'paid');

    const manual = await makeOrder(customer.id, 20000);
    const mark = await c.from('orders').update({ payment_status: 'paid', payment_method: 'pesapal' }).eq('id', manual).select('payment_status, payment_method, paid_by');
    assert.ifError(mark.error);
    assert.equal(mark.data![0].payment_status, 'paid');
    assert.equal(mark.data![0].payment_method, 'pay_on_handover', 'the admin cannot claim an online payment');
    assert.equal(mark.data![0].paid_by, shopAdmin.id);
    const undo2 = await c.from('orders').update({ payment_status: 'unpaid' }).eq('id', manual).select('payment_status');
    assert.ifError(undo2.error);
    assert.equal(undo2.data![0].payment_status, 'unpaid', 'a payment on delivery can still be undone');

    // A payment confirmed after the order was cancelled leaves the order alone (refund, task 8.5).
    const late = await makeOrder(customer.id, 15000);
    const st = await (await call('/api/payments/start', { uid: customer.id, body: { purpose: 'shop_order', targetId: late } })).json();
    await admin.from('orders').update({ order_status: 'cancelled' }).eq('id', late);
    const trk = `trk-${st.paymentId}`;
    pesapal.statusFor.set(trk, { status_code: 1, amount: 15000, currency: 'UGX', merchant_reference: st.paymentId });
    await ipn(trk, st.paymentId);
    assert.equal((await row(st.paymentId)).status, 'paid');
    const lo = (await admin.from('orders').select('payment_status, order_status').eq('id', late).single()).data!;
    assert.equal(lo.payment_status, 'unpaid');
    assert.equal(lo.order_status, 'cancelled');

    // Fix N1: that late payment is flagged and announced, so it gets refunded.
    assert.equal((await row(st.paymentId)).paid_after_cancel, true);
    const custNote = await admin.from('notifications').select('kind').eq('user_id', customer.id).eq('kind', 'payment_after_cancel');
    assert.equal(custNote.data?.length, 1, 'the customer is told a refund is coming');
    const adminNote = await admin.from('notifications').select('kind').eq('user_id', shopAdmin.id).eq('kind', 'payment_after_cancel');
    assert.equal(adminNote.data?.length, 1, 'the Shop admin is told to refund it');
    const listed = ((await c.rpc('admin_payments_list')).data as Array<{ id: string; paid_after_cancel: boolean }>)
      .find((p) => p.id === st.paymentId);
    assert.equal(listed?.paid_after_cancel, true, 'the admin Payments list shows it');
    assert.equal((await row(paymentId)).paid_after_cancel, false, 'a normal payment is not flagged');

    // Fix N1: a customer cannot cancel an order that is already paid online.
    const cust = createClient(k.url, k.publishable, { auth: { persistSession: false } });
    const cs = await cust.auth.signInWithPassword({ email: customer.email, password });
    if (cs.error) throw cs.error;
    const stockBefore = (await admin.from('orders').select('order_status, payment_status').eq('id', orderId).single()).data!;
    assert.equal(stockBefore.order_status, 'pending');
    const refused = await cust.rpc('cancel_my_order', { p_order_id: orderId });
    assert.ok(refused.error && /already paid/.test(refused.error.message), JSON.stringify(refused));
    const still = (await admin.from('orders').select('order_status, payment_status').eq('id', orderId).single()).data!;
    assert.equal(still.order_status, 'pending', 'the paid order stays open');
    assert.equal(still.payment_status, 'paid');
    // An unpaid order can still be cancelled by its customer.
    const ok = await cust.rpc('cancel_my_order', { p_order_id: manual });
    assert.ifError(ok.error);
    assert.equal((await admin.from('orders').select('order_status').eq('id', manual).single()).data!.order_status, 'cancelled');
  });

  await t.test('task 8.5: refunds are asked for by an admin of the service, sent once, and applied when Pesapal confirms', async () => {
    const asUser = async (email: string) => {
      const c = createClient(k.url, k.publishable, { auth: { persistSession: false } });
      const { error } = await c.auth.signInWithPassword({ email, password });
      if (error) throw error;
      return c;
    };
    // A fresh paid Shop order.
    const order = await makeOrder(customer.id, 40000);
    const st = await (await call('/api/payments/start', { uid: customer.id, body: { purpose: 'shop_order', targetId: order } })).json();
    const trk = `trk-${st.paymentId}`;
    pesapal.statusFor.set(trk, { status_code: 1, amount: 40000, currency: 'UGX', merchant_reference: st.paymentId });
    await ipn(trk, st.paymentId);
    assert.equal((await row(st.paymentId)).status, 'paid');

    const shopAdmin = await makeUser('refundshop');
    const eduAdmin = await makeUser('refundedu');
    for (const [u, platform] of [[shopAdmin, 'sportech-shop'], [eduAdmin, 'code-academy']] as const) {
      const a = await admin.from('admins').insert({ id: u.id, email: u.email, status: 'active', assigned_platforms: [platform] });
      if (a.error) throw a.error;
    }
    const cust = await asUser(customer.email);
    const shop = await asUser(shopAdmin.email);
    const edu = await asUser(eduAdmin.email);

    // The admin list: the Shop admin sees Shop payments with the customer's name; others do not.
    const list = await shop.rpc('admin_payments_list');
    assert.ifError(list.error);
    const mine = (list.data as Array<{ id: string; customer_name: string }>).find((r) => r.id === st.paymentId);
    assert.ok(mine, 'shop admin sees the payment');
    assert.equal(mine!.customer_name, 'Okello customer');
    assert.equal(((await edu.rpc('admin_payments_list')).data as Array<{ id: string }>).some((r) => r.id === st.paymentId), false);
    assert.equal(((await cust.rpc('admin_payments_list')).data as unknown[]).length, 0, 'customers see no admin list');

    // Only an admin of the service may ask, with a reason.
    assert.ok((await cust.rpc('request_payment_refund', { p_payment_id: st.paymentId, p_reason: 'I want my money' })).error);
    assert.ok((await edu.rpc('request_payment_refund', { p_payment_id: st.paymentId, p_reason: 'Wrong service' })).error);
    assert.match((await shop.rpc('request_payment_refund', { p_payment_id: st.paymentId, p_reason: 'x' })).error?.message || '', /reason/);
    // Nobody can mark an order refunded by hand.
    const hand = await shop.from('orders').update({ payment_status: 'refunded' }).eq('id', order).select('id');
    assert.ok(hand.error && /automatically/.test(hand.error.message), JSON.stringify(hand));

    // Pesapal refuses: the payment goes back to paid with the reason shown.
    pesapal.refuseRefunds = true;
    assert.ifError((await shop.rpc('request_payment_refund', { p_payment_id: st.paymentId, p_reason: 'Order cancelled by the customer' })).error);
    assert.equal((await row(st.paymentId)).status, 'refund_requested');
    const refused = await call('/api/payments/refund', { uid: shopAdmin.id, body: { paymentId: st.paymentId } });
    assert.equal(refused.status, 502);
    let r = await row(st.paymentId);
    assert.equal(r.status, 'paid');
    assert.match(r.refund_error, /exceeds limit/);

    // Pesapal accepts: sent once, with the confirmation code, full amount and reason.
    pesapal.refuseRefunds = false;
    assert.ifError((await shop.rpc('request_payment_refund', { p_payment_id: st.paymentId, p_reason: 'Order cancelled by the customer' })).error);
    assert.match((await shop.rpc('request_payment_refund', { p_payment_id: st.paymentId, p_reason: 'Again please' })).error?.message || '', /already been requested/);
    const other = await call('/api/payments/refund', { uid: eduAdmin.id, body: { paymentId: st.paymentId } });
    assert.equal(other.status, 409, 'only the admin who asked can send it');
    const before = pesapal.refunds.length;
    const ok = await call('/api/payments/refund', { uid: shopAdmin.id, body: { paymentId: st.paymentId } });
    assert.equal(ok.status, 200, JSON.stringify(await ok.clone().json()));
    await call('/api/payments/refund', { uid: shopAdmin.id, body: { paymentId: st.paymentId } });
    assert.equal(pesapal.refunds.length, before + 1, 'sent to Pesapal only once');
    const sentRefund = pesapal.refunds.at(-1)!;
    assert.equal(sentRefund.confirmation_code, 'CONF123');
    assert.equal(sentRefund.amount, '40000.00');
    assert.equal(sentRefund.remarks, 'Order cancelled by the customer');
    r = await row(st.paymentId);
    assert.equal(r.status, 'refund_requested');
    assert.ok(r.refund_sent_at);

    // Not approved in Pesapal yet: still waiting; the order stays paid; no second payment possible.
    let chk = await (await call('/api/payments/refund-check', { uid: shopAdmin.id, body: { paymentId: st.paymentId } })).json();
    assert.equal(chk.status, 'refund_requested');
    assert.equal((await admin.from('orders').select('payment_status').eq('id', order).single()).data!.payment_status, 'paid');

    // Pesapal reports it reversed: refunded, order marked refunded, customer told.
    pesapal.statusFor.set(trk, { status_code: 3, amount: 40000, currency: 'UGX', merchant_reference: st.paymentId });
    chk = await (await call('/api/payments/refund-check', { uid: shopAdmin.id, body: { paymentId: st.paymentId } })).json();
    assert.equal(chk.status, 'refunded');
    r = await row(st.paymentId);
    assert.equal(r.status, 'refunded');
    assert.ok(r.refunded_at);
    assert.equal((await admin.from('orders').select('payment_status').eq('id', order).single()).data!.payment_status, 'refunded');
    const note = await admin.from('notifications').select('kind').eq('user_id', customer.id).eq('kind', 'payment_refunded');
    assert.ok((note.data?.length || 0) >= 1);
    // A refunded payment cannot be refunded again.
    assert.ok((await shop.rpc('request_payment_refund', { p_payment_id: st.paymentId, p_reason: 'One more time' })).error);
  });

  await t.test('task 8.5: a refunded course payment closes the course again', async () => {
    const id = `itpaycourse${Math.random().toString(36).slice(2, 10)}`;
    courseIds.push(id);
    const c = await admin.from('courses').insert({ id, service_id: 'code-academy', title: `Refund course ${id}`, publication_status: 'published', is_free: false, price_ugx: 70000 });
    if (c.error) throw c.error;
    await admin.from('lessons').insert({ id: `${id}-u1`, course_id: id, title: 'Unit 1' });
    const st = await (await call('/api/payments/start', { uid: other.id, body: { purpose: 'course_enrolment', targetId: id } })).json();
    const trk = `trk-${st.paymentId}`;
    pesapal.statusFor.set(trk, { status_code: 1, amount: 70000, currency: 'UGX', merchant_reference: st.paymentId });
    await ipn(trk, st.paymentId);
    const enrolmentId = `${other.id}_${id}`;
    assert.equal((await admin.from('enrolments').select('status').eq('id', enrolmentId).single()).data!.status, 'active');

    // Pesapal reverses it (e.g. after a refund approved in the dashboard): the course closes.
    pesapal.statusFor.set(trk, { status_code: 3, amount: 70000, currency: 'UGX', merchant_reference: st.paymentId });
    await ipn(trk, st.paymentId);
    assert.equal((await row(st.paymentId)).status, 'refunded');
    const e = (await admin.from('enrolments').select('*').eq('id', enrolmentId).single()).data!;
    assert.equal(e.status, 'cancelled');
    assert.equal(e.access_scope, null);
    assert.equal(Number(e.paid_amount_ugx), 0);
    assert.deepEqual(e.paid_unit_ids, []);
    assert.ok((e.payment_orders as Array<{ status: string; reference?: string }>).some((o) => o.reference === st.paymentId && o.status === 'refunded'));
    const note = await admin.from('notifications').select('kind').eq('user_id', other.id).eq('kind', 'payment_refunded');
    assert.ok((note.data?.length || 0) >= 1);
    // The learner can pay again afterwards.
    const again = await (await call('/api/payments/start', { uid: other.id, body: { purpose: 'course_enrolment', targetId: id } })).json();
    assert.ok(again.paymentId, JSON.stringify(again));
  });
});
