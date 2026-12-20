// Online payments with Pesapal (tasks 8.2 and 8.3).
// The browser only asks the server to start a payment and to check its status.
// The price comes from the database and "paid" is decided by the server after it
// has asked Pesapal, never by the browser.
import { auth } from '../backend/compat/instances';

export type OnlinePaymentPurpose = 'shop_order' | 'course_enrolment';
export type OnlinePaymentStatus = 'pending' | 'paid' | 'failed' | 'cancelled' | 'refunded';

export const PAYMENT_RETURN_PARAM = 'payment';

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
