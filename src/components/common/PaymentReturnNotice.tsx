// Task 8.3: when Pesapal sends a learner back to the site (?payment=<id>), ask the
// server to check the payment with Pesapal and say plainly what happened.
import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, X, XCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PAYMENT_PAID_EVENT, checkOnlinePayment, readPaymentReturnId, type OnlinePaymentStatus } from '../../services/paymentsService';
import { NOTIFICATION_NAVIGATE_EVENT } from './NotificationBell';
import { usePaymentTestMode } from './PaymentTestNotice';

type ViewState = 'checking' | OnlinePaymentStatus | 'error';

const RETRY_DELAYS_MS = [0, 3000, 5000, 8000];

function clearReturnParams() {
  try {
    const url = new URL(window.location.href);
    ['payment', 'OrderTrackingId', 'OrderMerchantReference', 'OrderNotificationType'].forEach((k) => url.searchParams.delete(k));
    window.history.replaceState(window.history.state, '', url.pathname + url.search + url.hash);
  } catch {
    /* ignore */
  }
}

export const PaymentReturnNotice: React.FC = () => {
  const { user, loading } = useAuth();
  const [paymentId] = useState(() => (typeof window === 'undefined' ? null : readPaymentReturnId(window.location.search)));
  const [state, setState] = useState<ViewState>('checking');
  const [message, setMessage] = useState('');
  const [open, setOpen] = useState(Boolean(paymentId));
  const started = useRef(false);
  const testMode = usePaymentTestMode();
  const section = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('section') : null;
  const isCourse = section === 'sportech-education';
  const isShop = section === 'sportech-shop';
  const where = isCourse ? 'the course page' : isShop ? 'My orders' : section === 'sportech-fitness' ? 'the programme page' : 'the page you paid from';

  useEffect(() => {
    if (!paymentId || loading || started.current) return;
    if (!user) {
      setState('error');
      setMessage('Sign in again to see the result of your payment.');
      return;
    }
    started.current = true;
    let cancelled = false;
    (async () => {
      let last: OnlinePaymentStatus = 'pending';
      for (const delay of RETRY_DELAYS_MS) {
        if (delay) await new Promise((r) => setTimeout(r, delay));
        if (cancelled) return;
        try {
          last = await checkOnlinePayment(paymentId);
        } catch (err) {
          if (cancelled) return;
          setState('error');
          setMessage(err instanceof Error ? err.message : 'Could not check your payment.');
          return;
        }
        if (last !== 'pending') break;
      }
      if (cancelled) return;
      setState(last);
      clearReturnParams();
      if (last === 'paid') window.dispatchEvent(new Event(PAYMENT_PAID_EVENT));
    })();
    return () => {
      cancelled = true;
    };
  }, [paymentId, user, loading]);

  if (!paymentId || !open) return null;

  const close = () => {
    setOpen(false);
    clearReturnParams();
  };

  const content: Record<ViewState, { icon: React.ReactNode; title: string; text: string }> = {
    checking: {
      icon: <span className="inline-block w-5 h-5 border-2 border-[#245BFF] border-t-transparent rounded-full animate-spin" aria-hidden="true" />,
      title: 'Checking your payment…',
      text: 'We are confirming your payment with Pesapal. This takes a few seconds.',
    },
    paid: {
      icon: <CheckCircle2 className="w-5 h-5 text-emerald-600" aria-hidden="true" />,
      title: testMode ? 'Test payment received' : 'Payment received',
      text: testMode
        ? 'This was a test. No real money was taken.'
        : isCourse ? 'Thank you. Your course is now open.' : isShop ? 'Thank you. Your order is marked as paid.' : section === 'sportech-fitness' ? 'Thank you. The whole programme is open now.' : 'Thank you. Your payment is confirmed.',
    },
    pending: {
      icon: <Clock className="w-5 h-5 text-[#245BFF]" aria-hidden="true" />,
      title: 'Payment not finished yet',
      text: 'Pesapal has not confirmed this payment yet. If you paid, it will be confirmed shortly and you will get a notification. Nothing has been charged twice.',
    },
    failed: {
      icon: <XCircle className="w-5 h-5 text-red-600" aria-hidden="true" />,
      title: 'Payment did not go through',
      text: `No money was taken. You can try again from ${where}.`,
    },
    cancelled: {
      icon: <XCircle className="w-5 h-5 text-slate-500" aria-hidden="true" />,
      title: 'Payment cancelled',
      text: `This payment was replaced or cancelled. You can start a new one from ${where}.`,
    },
    refunded: {
      icon: <CheckCircle2 className="w-5 h-5 text-slate-500" aria-hidden="true" />,
      title: 'Payment refunded',
      text: 'This payment was refunded.',
    },
    error: {
      icon: <XCircle className="w-5 h-5 text-red-600" aria-hidden="true" />,
      title: 'Could not check your payment',
      text: message || 'Please try again in a moment.',
    },
  };
  const c = content[state];

  return (
    <div className="fixed inset-x-3 bottom-4 z-[80] sm:inset-x-auto sm:right-6 sm:w-[24rem]" role="status" aria-live="polite">
      <div className="rounded-2xl border border-[#E6E6E0] bg-white p-4 shadow-xl">
        <div className="flex items-start gap-3">
          <div className="mt-0.5 shrink-0">{c.icon}</div>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-black">{c.title}</p>
            <p className="mt-1 text-[13px] leading-relaxed text-[#4A4A45]">{c.text}</p>
            {isShop && state !== 'checking' && (
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent(NOTIFICATION_NAVIGATE_EVENT, { detail: 'shop-orders' }));
                  close();
                }}
                className="btn-primary mt-3 min-h-[40px] px-4 text-sm"
              >
                View my orders
              </button>
            )}
            {state === 'paid' && isCourse && (
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(new CustomEvent(NOTIFICATION_NAVIGATE_EVENT, { detail: 'learner-dashboard' }));
                  close();
                }}
                className="btn-primary mt-3 min-h-[40px] px-4 text-sm"
              >
                Open my courses
              </button>
            )}
          </div>
          {state !== 'checking' && (
            <button
              type="button"
              onClick={close}
              aria-label="Close payment message"
              className="shrink-0 rounded-lg p-1 text-[#6B6B66] hover:bg-[#F5F5F0] hover:text-black"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default PaymentReturnNotice;
