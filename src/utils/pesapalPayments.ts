/**
 * Online payments through Pesapal API 3.0 (task 8.2). Runs only on Sportech's server
 * (the Cloudflare Worker); never in the browser, because it uses the Pesapal consumer
 * secret and the Supabase secret key.
 *
 * Flow:
 *  1. startPayment: the database works out the amount (public.payment_start), Pesapal
 *     receives the order and returns its payment page address for the customer.
 *  2. Pesapal sends a notice (IPN) to /api/payments/pesapal-ipn, and the customer comes
 *     back to the site. Pesapal's notices are not signed, so neither is trusted alone:
 *  3. confirmPayment asks Pesapal for the transaction status and records it through
 *     public.payment_record_result, which marks a payment paid only if the amount and
 *     currency match.
 */

import { SUPER_ADMIN_EMAIL } from './rbac';

export type PaymentMode = 'sandbox' | 'live';
export type PaymentPurpose = 'course_enrolment' | 'shop_order' | 'fitness_programme';

const SERVICE_FOR_PURPOSE: Record<PaymentPurpose, 'education' | 'shop' | 'fitness'> = {
  course_enrolment: 'education',
  shop_order: 'shop',
  fitness_programme: 'fitness',
};

export const PESAPAL_BASE_URL: Record<PaymentMode, string> = {
  sandbox: 'https://cybqa.pesapal.com/pesapalv3',
  live: 'https://pay.pesapal.com/v3',
};

export interface PaymentsConfig {
  mode: PaymentMode;
  consumerKey: string;
  consumerSecret: string;
  supabaseUrl: string;
  supabaseSecretKey: string;
  /** Public address of the site, e.g. https://example.workers.dev */
  siteOrigin: string;
  /** Who may pay while payments are in test mode. Default: the super admin only. */
  testPayers?: string[];
  /** Overrides the Pesapal address (tests). */
  pesapalBaseUrl?: string;
  fetcher?: typeof fetch;
}

export class PaymentError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

/** Reads the payment settings from the server's environment; null when not set up. */
export function resolvePaymentsConfig(
  env: Record<string, string | undefined>,
  siteOrigin: string
): PaymentsConfig | null {
  const consumerKey = (env.PESAPAL_CONSUMER_KEY || '').trim();
  const consumerSecret = (env.PESAPAL_CONSUMER_SECRET || '').trim();
  const supabaseSecretKey = (env.SUPABASE_SECRET_KEY || '').trim();
  const supabaseUrl = (env.SUPABASE_URL || '').trim().replace(/\/+$/, '');
  if (!consumerKey || !consumerSecret || !supabaseSecretKey || !supabaseUrl) return null;
  // Live payments need an explicit setting; anything else stays in the sandbox.
  const mode: PaymentMode = (env.PESAPAL_MODE || '').trim().toLowerCase() === 'live' ? 'live' : 'sandbox';
  return { mode, consumerKey, consumerSecret, supabaseUrl, supabaseSecretKey, siteOrigin };
}

export const TEST_MODE_REFUSAL = 'Online payment is coming soon. Please choose another way to pay for now.';

/**
 * In test mode Pesapal accepts pretend money, so a test payment must never open a course or
 * mark an order as paid for ordinary visitors (task 10.1x). Live payments are open to everyone.
 */
export function mayPayOnline(cfg: Pick<PaymentsConfig, 'mode' | 'testPayers'>, verifiedEmail: string | null | undefined): boolean {
  if (cfg.mode === 'live') return true;
  const email = String(verifiedEmail || '').trim().toLowerCase();
  return email !== '' && (cfg.testPayers || [SUPER_ADMIN_EMAIL]).some((e) => e.toLowerCase() === email);
}

/** Pesapal status_code → what Sportech records. */
export function pesapalResult(statusCode: unknown): 'paid' | 'failed' | 'reversed' | 'pending' {
  switch (Number(statusCode)) {
    case 1:
      return 'paid'; // COMPLETED
    case 2:
      return 'failed'; // FAILED
    case 3:
      return 'reversed'; // REVERSED
    default:
      return 'pending'; // 0 INVALID or not finished yet
  }
}

const SAFE_ID = /^[A-Za-z0-9_-]{1,128}$/;
export const isSafePaymentId = (v: unknown): v is string => typeof v === 'string' && SAFE_ID.test(v);

// ---------------------------------------------------------------------------

const tokenCache = new Map<string, { token: string; expiresAt: number }>();
const ipnCache = new Map<string, string>();

/** For tests. */
export function resetPesapalCaches(): void {
  tokenCache.clear();
  ipnCache.clear();
}

function base(cfg: PaymentsConfig): string {
  return (cfg.pesapalBaseUrl || PESAPAL_BASE_URL[cfg.mode]).replace(/\/+$/, '');
}

async function pesapalCall<T>(
  cfg: PaymentsConfig,
  path: string,
  init: { method: 'GET' | 'POST'; body?: unknown; token?: string; tolerateError?: boolean }
): Promise<T> {
  const f = cfg.fetcher || fetch;
  const res = await f(`${base(cfg)}${path}`, {
    method: init.method,
    headers: {
      Accept: 'application/json',
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }
  const err = data.error as { message?: string; code?: string } | null | undefined;
  // GetTransactionStatus answers an unpaid order with HTTP 200, status_code 0 and an
  // "error" such as payment_details_not_found / "Pending Payment": that is "not paid yet".
  if (res.ok && init.tolerateError) return data as T;
  if (!res.ok || (err && (err.message || err.code))) {
    throw new PaymentError(`Pesapal could not complete the request (${path.split('/').pop()}).`, 502);
  }
  return data as T;
}

async function pesapalToken(cfg: PaymentsConfig): Promise<string> {
  const key = `${base(cfg)}|${cfg.consumerKey}`;
  const cached = tokenCache.get(key);
  if (cached && cached.expiresAt > Date.now() + 30_000) return cached.token;
  const data = await pesapalCall<{ token?: string; expiryDate?: string }>(cfg, '/api/Auth/RequestToken', {
    method: 'POST',
    body: { consumer_key: cfg.consumerKey, consumer_secret: cfg.consumerSecret },
  });
  if (!data.token) throw new PaymentError('Pesapal did not return an access token.', 502);
  const expiry = data.expiryDate ? Date.parse(data.expiryDate) : NaN;
  // Pesapal tokens last 5 minutes; keep a little margin.
  tokenCache.set(key, { token: data.token, expiresAt: Number.isFinite(expiry) ? expiry : Date.now() + 4 * 60_000 });
  return data.token;
}

export function ipnUrl(cfg: PaymentsConfig): string {
  return `${cfg.siteOrigin.replace(/\/+$/, '')}/api/payments/pesapal-ipn`;
}

async function pesapalIpnId(cfg: PaymentsConfig, token: string): Promise<string> {
  const url = ipnUrl(cfg);
  const key = `${base(cfg)}|${url}`;
  const cached = ipnCache.get(key);
  if (cached) return cached;
  const data = await pesapalCall<{ ipn_id?: string }>(cfg, '/api/URLSetup/RegisterIPN', {
    method: 'POST',
    token,
    body: { url, ipn_notification_type: 'GET' },
  });
  if (!data.ipn_id) throw new PaymentError('Pesapal did not register the payment notice address.', 502);
  ipnCache.set(key, data.ipn_id);
  return data.ipn_id;
}

// ---------------------------------------------------------------------------

async function supabaseRest<T>(cfg: PaymentsConfig, path: string, init: { method: 'GET' | 'POST'; body?: unknown }): Promise<T> {
  const f = cfg.fetcher || fetch;
  const res = await f(`${cfg.supabaseUrl}/rest/v1/${path}`, {
    method: init.method,
    headers: {
      apikey: cfg.supabaseSecretKey,
      Authorization: `Bearer ${cfg.supabaseSecretKey}`,
      Accept: 'application/json',
      ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const message = (data as { message?: string } | null)?.message || '';
    // Messages raised on purpose by the database (private.deny) are safe to show.
    if (res.status === 400 || res.status === 403 || /cannot|not |already|unknown|sign in/i.test(message)) {
      throw new PaymentError(message || 'The payment could not be started.', 400);
    }
    throw new PaymentError('The payment service is not available right now.', 502);
  }
  return data as T;
}

interface PaymentRow {
  id: string;
  user_id: string;
  service: 'education' | 'shop' | 'fitness';
  status: string;
  provider_tracking_id: string | null;
  amount?: number | string;
  confirmation_code?: string | null;
  refund_reason?: string | null;
  refund_requested_by?: string | null;
  refund_sent_at?: string | null;
}

async function loadPayment(cfg: PaymentsConfig, paymentId: string): Promise<PaymentRow | null> {
  const rows = await supabaseRest<PaymentRow[]>(
    cfg,
    `payments?id=eq.${encodeURIComponent(paymentId)}&select=id,user_id,service,status,provider_tracking_id,amount,confirmation_code,refund_reason,refund_requested_by,refund_sent_at`,
    { method: 'GET' }
  );
  return rows?.[0] ?? null;
}

/**
 * The confirmed sign-in email of a payment's owner, read from Supabase Auth. The email in
 * `profiles` is only a copy for display, so it is not used for this decision.
 */
async function confirmedEmailOf(cfg: PaymentsConfig, appUid: string): Promise<string | null> {
  const rows = await supabaseRest<Array<{ id: string }>>(cfg, `profiles?app_uid=eq.${encodeURIComponent(appUid)}&select=id`, {
    method: 'GET',
  });
  const authId = rows?.[0]?.id;
  if (!authId) return null;
  const res = await (cfg.fetcher || fetch)(`${cfg.supabaseUrl}/auth/v1/admin/users/${encodeURIComponent(authId)}`, {
    headers: { apikey: cfg.supabaseSecretKey, Authorization: `Bearer ${cfg.supabaseSecretKey}` },
  });
  if (!res.ok) return null;
  const user = (await res.json()) as { email?: string; email_confirmed_at?: string | null };
  return user.email_confirmed_at && user.email ? user.email : null;
}

const SECTION_FOR_SERVICE: Record<string, string> = {
  shop: 'sportech-shop',
  education: 'sportech-education',
  fitness: 'sportech-fitness',
};

/** Starts a Pesapal payment for something the signed-in person owns. */
export async function startPayment(
  cfg: PaymentsConfig,
  input: { uid: string; verifiedEmail?: string | null; purpose: PaymentPurpose; targetId: string }
): Promise<{ paymentId: string; redirectUrl: string }> {
  if (!Object.hasOwn(SERVICE_FOR_PURPOSE, input.purpose)) {
    throw new PaymentError('Unknown payment purpose.', 400);
  }
  if (!isSafePaymentId(input.targetId)) throw new PaymentError('Invalid item.', 400);
  if (!mayPayOnline(cfg, input.verifiedEmail)) throw new PaymentError(TEST_MODE_REFUSAL, 403);

  const started = await supabaseRest<
    Array<{
      payment_id: string;
      amount: number | string;
      currency: string;
      description: string;
      email: string | null;
      display_name: string | null;
    }>
  >(cfg, 'rpc/payment_start', {
    method: 'POST',
    body: { p_user_id: input.uid, p_purpose: input.purpose, p_target_id: input.targetId, p_mode: cfg.mode },
  });
  const p = started?.[0];
  if (!p?.payment_id) throw new PaymentError('The payment could not be started.', 400);

  const service = SERVICE_FOR_PURPOSE[input.purpose];
  // Back to the programme that was paid: the target starts with its id (36 characters).
  const place = service === 'fitness' ? `&programme=${encodeURIComponent(input.targetId.slice(0, 36))}` : '';
  const callbackUrl = `${cfg.siteOrigin.replace(/\/+$/, '')}/?section=${SECTION_FOR_SERVICE[service]}${place}&payment=${encodeURIComponent(p.payment_id)}`;
  const [firstName, ...rest] = String(p.display_name || 'Sportech customer').trim().split(/\s+/);

  const token = await pesapalToken(cfg);
  const notificationId = await pesapalIpnId(cfg, token);
  const order = await pesapalCall<{ order_tracking_id?: string; redirect_url?: string }>(
    cfg,
    '/api/Transactions/SubmitOrderRequest',
    {
      method: 'POST',
      token,
      body: {
        id: p.payment_id,
        currency: p.currency,
        amount: Number(p.amount),
        description: String(p.description).slice(0, 100),
        callback_url: callbackUrl,
        notification_id: notificationId,
        billing_address: {
          email_address: p.email || undefined,
          first_name: firstName || 'Sportech',
          last_name: rest.join(' ') || undefined,
        },
      },
    }
  );
  if (!order.order_tracking_id || !order.redirect_url) {
    throw new PaymentError('Pesapal did not return a payment page.', 502);
  }
  await supabaseRest(cfg, 'rpc/payment_set_tracking', {
    method: 'POST',
    body: { p_payment_id: p.payment_id, p_tracking_id: order.order_tracking_id },
  });
  return { paymentId: p.payment_id, redirectUrl: order.redirect_url };
}

/**
 * Asks Pesapal for the real status of a payment and records it. Returns Sportech's
 * status afterwards ('paid', 'pending', 'failed', 'refunded', 'mismatch', ...).
 * When `uid` is given, the payment must belong to that person.
 */
export async function confirmPayment(
  cfg: PaymentsConfig,
  input: { paymentId: string; trackingId?: string | null; uid?: string }
): Promise<{ status: string }> {
  if (!isSafePaymentId(input.paymentId)) throw new PaymentError('Payment not found.', 404);
  const payment = await loadPayment(cfg, input.paymentId);
  if (!payment || (input.uid !== undefined && payment.user_id !== input.uid)) {
    throw new PaymentError('Payment not found.', 404);
  }
  const trackingId = payment.provider_tracking_id || input.trackingId || null;
  if (!trackingId || !isSafePaymentId(trackingId)) return { status: payment.status };
  if (input.trackingId && payment.provider_tracking_id && input.trackingId !== payment.provider_tracking_id) {
    throw new PaymentError('Payment not found.', 404);
  }

  const token = await pesapalToken(cfg);
  const tx = await pesapalCall<{
    status_code?: number;
    payment_status_description?: string;
    amount?: number | string;
    currency?: string;
    merchant_reference?: string;
    payment_method?: string;
    confirmation_code?: string;
  }>(cfg, `/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(trackingId)}`, {
    method: 'GET',
    token,
    tolerateError: true,
  });
  // No final answer from Pesapal yet (unpaid, or an error without a status): keep it pending.
  if (pesapalResult(tx.status_code) === 'pending') return { status: payment.status };
  if (tx.merchant_reference && tx.merchant_reference !== payment.id) {
    throw new PaymentError('Payment reference does not match.', 409);
  }
  // A test payment started before the block (or by any other route) must not count as paid either.
  if (cfg.mode !== 'live' && pesapalResult(tx.status_code) === 'paid') {
    if (!mayPayOnline(cfg, await confirmedEmailOf(cfg, payment.user_id))) return { status: payment.status };
  }
  const status = await supabaseRest<string>(cfg, 'rpc/payment_record_result', {
    method: 'POST',
    body: {
      p_payment_id: payment.id,
      p_tracking_id: trackingId,
      p_result: pesapalResult(tx.status_code),
      p_amount: tx.amount === undefined || tx.amount === null ? null : Number(tx.amount),
      p_currency: tx.currency || null,
      p_provider_status: tx.payment_status_description || null,
      p_payment_method: tx.payment_method || null,
      p_confirmation_code: tx.confirmation_code || null,
    },
  });
  return { status: String(status) };
}

/**
 * Task 8.5: sends a refund request to Pesapal. The admin first records the request
 * in the database (request_payment_refund, which checks they may refund it); only
 * that same admin's request is sent, and only once. Pesapal finalises the refund
 * after the merchant approves it in the Pesapal dashboard.
 */
export async function sendRefund(cfg: PaymentsConfig, input: { paymentId: string; uid: string }): Promise<{ status: string }> {
  if (!isSafePaymentId(input.paymentId)) throw new PaymentError('Payment not found.', 404);
  const payment = await loadPayment(cfg, input.paymentId);
  if (!payment || payment.status !== 'refund_requested' || payment.refund_requested_by !== input.uid) {
    throw new PaymentError('This refund is not waiting to be sent.', 409);
  }
  if (payment.refund_sent_at) return { status: payment.status };
  if (!payment.confirmation_code) throw new PaymentError('This payment has no Pesapal confirmation code.', 409);

  let result: { status?: string | number; message?: string; error?: { message?: string } } = {};
  try {
    const token = await pesapalToken(cfg);
    result = await pesapalCall(cfg, '/api/Transactions/RefundRequest', {
      method: 'POST',
      token,
      tolerateError: true,
      body: {
        confirmation_code: payment.confirmation_code,
        amount: Number(payment.amount).toFixed(2),
        username: 'Sportech Innovations',
        remarks: (payment.refund_reason || 'Refund').slice(0, 200),
      },
    });
  } catch {
    result = { message: 'Pesapal could not be reached.' };
  }
  if (String(result.status) === '200') {
    await supabaseRest(cfg, 'rpc/payment_refund_sent', { method: 'POST', body: { p_payment_id: payment.id } });
    return { status: 'refund_requested' };
  }
  const message = String(result.error?.message || result.message || 'Pesapal refused the refund request.').slice(0, 200);
  await supabaseRest(cfg, 'rpc/payment_refund_failed', { method: 'POST', body: { p_payment_id: payment.id, p_message: message } });
  throw new PaymentError(`Pesapal did not accept the refund request: ${message}`, 502);
}

/** Task 8.5: asks Pesapal whether a requested refund has been completed. */
export async function checkRefund(cfg: PaymentsConfig, input: { paymentId: string }): Promise<{ status: string }> {
  if (!isSafePaymentId(input.paymentId)) throw new PaymentError('Payment not found.', 404);
  const payment = await loadPayment(cfg, input.paymentId);
  if (!payment || (payment.status !== 'refund_requested' && payment.status !== 'refunded')) {
    throw new PaymentError('No refund is waiting for this payment.', 409);
  }
  if (payment.status === 'refunded') return { status: 'refunded' };
  return confirmPayment(cfg, { paymentId: payment.id });
}
