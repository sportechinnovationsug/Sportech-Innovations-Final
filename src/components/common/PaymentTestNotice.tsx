// Shown next to every "Pay now online" button while Pesapal is in test mode, so nobody
// thinks they have really paid. The server decides the mode: once PESAPAL_MODE is "live",
// the notice disappears without a code change.
import React, { useEffect, useState } from 'react';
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
