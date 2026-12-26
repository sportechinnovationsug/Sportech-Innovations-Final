// While Pesapal is in test mode only the super admin can pay online (the server refuses
// everyone else, task 10.1x) and sees a "Test mode" notice beside the button. Other visitors
// see that online payment is coming soon. The server decides the mode: once PESAPAL_MODE is
// "live", the button opens for everyone without a code change.
import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { getPaymentsModeOnce } from '../../services/paymentsService';

export function usePaymentTestMode(): boolean {
  const [testMode, setTestMode] = useState(false);
  useEffect(() => {
    let active = true;
    void getPaymentsModeOnce().then((info) => {
      if (active) setTestMode(info?.mode === 'sandbox');
    });
    return () => {
      active = false;
    };
  }, []);
  return testMode;
}

export type OnlinePaymentState = 'loading' | 'open' | 'coming_soon';

/** Whether this visitor can pay online now. If the mode cannot be read, the server still decides. */
export function useOnlinePayment(): OnlinePaymentState {
  const { isSuperAdmin } = useAuth();
  const [mode, setMode] = useState<'loading' | 'unknown' | 'live' | 'sandbox' | 'off'>('loading');
  useEffect(() => {
    let active = true;
    void getPaymentsModeOnce().then((info) => {
      if (active) setMode(!info ? 'unknown' : !info.configured || !info.mode ? 'off' : info.mode);
    });
    return () => {
      active = false;
    };
  }, []);
  if (mode === 'loading') return 'loading';
  if (mode === 'off' || (mode === 'sandbox' && !isSuperAdmin)) return 'coming_soon';
  return 'open';
}

export const PaymentTestNotice: React.FC<{ className?: string }> = ({ className = '' }) => {
  if (!usePaymentTestMode()) return null;
  return (
    <span
      role="note"
      className={`block rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[13px] leading-relaxed text-black ${className}`}
    >
      <strong className="font-semibold">Test mode: no real money is taken.</strong> We are still testing online payment. Please
      don&rsquo;t enter your real card or mobile money details.
    </span>
  );
};

export default PaymentTestNotice;

/** Replaces the pay button while online payment is not open yet. */
export const OnlinePaymentComingSoon: React.FC<{ children: React.ReactNode; className?: string }> = ({ children, className = '' }) => (
  <p className={`rounded-xl border border-[#E6E6E0] bg-white px-3 py-2 text-[13px] leading-relaxed text-black ${className}`}>
    <strong className="font-semibold">Online payment is coming soon.</strong> {children}
  </p>
);
