// Online payments with Pesapal (tasks 8.2 and 8.3).
// The browser only asks the server to start a payment and to check its status.
// The price comes from the database and "paid" is decided by the server after it
// has asked Pesapal, never by the browser.
import { auth } from '../backend/compat/instances';

export type OnlinePaymentPurpose = 'shop_order' | 'course_enrolment' | 'fitness_programme';
export type OnlinePaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';

export const PAYMENT_RETURN_PARAM = 'payment';
/** Sent on window when a payment is confirmed, so an open page can load again. */
export const PAYMENT_PAID_EVENT = 'sportech:payment-paid';

async function postPayments(path: string, body: Record<string, string>): Promise<Record<string, unknown>> {
  const token = await auth?.currentUser?.getIdToken().catch(() => null);
  if (!token) throw new Error('Please sign in first.');
  const res = await fetch(`/api/payments/${path}`, {
    method: 'POST',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Sportech-Request': '1',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  let data: Record<string, unknown> = {};
  try {
    data = (await res.json()) as Record<string, unknown>;
  } catch {
    data = {};
  }
  if (!res.ok || data.ok === false) {
    throw new Error(typeof data.error === 'string' && data.error ? data.error : 'Online payment is not available right now. Please try again later.');
  }
  return data;
}

/** Starts a payment and returns Pesapal's payment page address. */
export async function startOnlinePayment(purpose: OnlinePaymentPurpose, targetId: string): Promise<string> {
  const data = await postPayments('start', { purpose, targetId });
  const url = typeof data.redirectUrl === 'string' ? data.redirectUrl : '';
  if (!/^https:\/\//.test(url)) throw new Error('Pesapal did not return a payment page. Please try again.');
  return url;
}

/** Asks the server to check a payment with Pesapal. */
export async function checkOnlinePayment(paymentId: string): Promise<OnlinePaymentStatus> {
  const data = await postPayments('check', { paymentId });
  const status = String(data.status || 'pending');
  return (['pending', 'paid', 'failed', 'cancelled', 'refunded'].includes(status) ? status : 'pending') as OnlinePaymentStatus;
}

/** The payment id Pesapal sends the learner back with (?payment=...), if any. */
export function readPaymentReturnId(search: string): string | null {
  const id = new URLSearchParams(search).get(PAYMENT_RETURN_PARAM);
  return id && /^[A-Za-z0-9_-]{1,128}$/.test(id) ? id : null;
}

// ---------------------------------------------------------------------------
// Task 8.5: admin list of online payments, and refunds.

export type AdminPaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'refund_requested' | 'refunded';

export interface AdminPayment {
  id: string;
  createdAt: string;
  service: 'education' | 'shop' | 'fitness';
  purpose: OnlinePaymentPurpose;
  description: string;
  amount: number;
  currency: string;
  status: AdminPaymentStatus;
  providerMode: 'sandbox' | 'live';
  paymentMethod: string | null;
  confirmationCode: string | null;
  paidAt: string | null;
  refundReason: string | null;
  refundRequestedAt: string | null;
  refundSentAt: string | null;
  refundError: string | null;
  refundedAt: string | null;
  customerName: string | null;
  customerEmail: string | null;
  /** Pesapal confirmed the payment after the order was cancelled: it needs a refund. */
  paidAfterCancel: boolean;
}

export const ADMIN_PAYMENT_STATUS_LABEL: Record<AdminPaymentStatus, string> = {
  pending: 'Waiting',
  paid: 'Paid',
  failed: 'Failed',
  cancelled: 'Not finished',
  refund_requested: 'Refund requested',
  refunded: 'Refunded',
};

export async function listAdminPayments(): Promise<AdminPayment[]> {
  const { callFunction } = await import('../backend/supabase/repository');
  const rows = await callFunction<Array<Record<string, unknown>>>('admin_payments_list');
  return (rows || []).map((r) => ({
    id: String(r.id),
    createdAt: String(r.created_at),
    service: r.service as AdminPayment['service'],
    purpose: r.purpose as OnlinePaymentPurpose,
    description: String(r.description || ''),
    amount: Number(r.amount) || 0,
    currency: String(r.currency || 'UGX'),
    status: r.status as AdminPaymentStatus,
    providerMode: r.provider_mode as AdminPayment['providerMode'],
    paymentMethod: (r.payment_method as string) || null,
    confirmationCode: (r.confirmation_code as string) || null,
    paidAt: (r.paid_at as string) || null,
    refundReason: (r.refund_reason as string) || null,
    refundRequestedAt: (r.refund_requested_at as string) || null,
    refundSentAt: (r.refund_sent_at as string) || null,
    refundError: (r.refund_error as string) || null,
    refundedAt: (r.refunded_at as string) || null,
    customerName: (r.customer_name as string) || null,
    customerEmail: (r.customer_email as string) || null,
    paidAfterCancel: r.paid_after_cancel === true,
  }));
}

/** Records the refund request (the database checks the admin may refund it), then sends it to Pesapal. */
export async function requestRefund(paymentId: string, reason: string): Promise<void> {
  const { callFunction } = await import('../backend/supabase/repository');
  await callFunction('request_payment_refund', { p_payment_id: paymentId, p_reason: reason });
  await postPayments('refund', { paymentId });
}

/** Sends a recorded refund request that has not reached Pesapal yet (e.g. after a network break). */
export async function resendRefund(paymentId: string): Promise<void> {
  await postPayments('refund', { paymentId });
}

/** Asks Pesapal whether a requested refund has been completed. */
export async function checkRefund(paymentId: string): Promise<AdminPaymentStatus> {
  const data = await postPayments('refund-check', { paymentId });
  return String(data.status || 'refund_requested') as AdminPaymentStatus;
}

const csvCell = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};
const csvDate = (iso: string | null) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
};

/** A spreadsheet (CSV) of payments; cells that could run as formulas are made safe. */
export function adminPaymentsToCsv(rows: AdminPayment[]): string {
  const header = ['Date', 'Service', 'For', 'Customer', 'Email', 'Amount', 'Currency', 'Status', 'Method', 'Pesapal code', 'Paid', 'Refund reason', 'Refunded', 'Mode'];
  const lines = rows.map((r) =>
    [
      csvDate(r.createdAt), r.service === 'shop' ? 'Shop' : r.service === 'fitness' ? 'Fitness' : 'Education', r.description, r.customerName, r.customerEmail,
      r.amount, r.currency, ADMIN_PAYMENT_STATUS_LABEL[r.status] || r.status, r.paymentMethod, r.confirmationCode,
      csvDate(r.paidAt), r.refundReason, csvDate(r.refundedAt), r.providerMode === 'live' ? 'Live' : 'Test (sandbox)',
    ].map(csvCell).join(',')
  );
  return [header.map(csvCell).join(','), ...lines].join('\r\n');
}

export type PaymentsModeInfo = { configured: boolean; mode: 'sandbox' | 'live' | null };

let paymentsModeOnce: Promise<PaymentsModeInfo | null> | null = null;

/** The payment mode, asked for once per visit. A failed answer is asked for again next time. */
export function getPaymentsModeOnce(): Promise<PaymentsModeInfo | null> {
  if (!paymentsModeOnce) {
    paymentsModeOnce = getPaymentsMode().then((info) => {
      if (!info) paymentsModeOnce = null;
      return info;
    });
  }
  return paymentsModeOnce;
}

/** Which Pesapal mode the server is in (task 8.8). Never throws: unknown on failure. */
export async function getPaymentsMode(): Promise<PaymentsModeInfo | null> {
  try {
    const res = await fetch('/api/payments/mode', { method: 'GET', headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = (await res.json()) as { configured?: boolean; mode?: string | null };
    return {
      configured: Boolean(data.configured),
      mode: data.mode === 'live' ? 'live' : data.mode === 'sandbox' ? 'sandbox' : null,
    };
  } catch {
    return null;
  }
}
