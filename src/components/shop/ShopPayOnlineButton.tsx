// Task 8.4: pay for a Shop order online with Pesapal. The amount comes from the
// order in the database; the order is marked paid only after the server has
// confirmed the payment with Pesapal.
import React, { useState } from 'react';
import { startOnlinePayment } from '../../services/paymentsService';
import { OnlinePaymentComingSoon, PaymentTestNotice, useOnlinePayment } from '../common/PaymentTestNotice';
import { useAccountRules } from '../../hooks/useAccountRules';
import { ChildLimitNote } from '../common/ChildLimitNote';
import { formatUGX } from '../../services/shop/shopFormat';

interface ShopPayOnlineButtonProps {
  orderId: string;
  amount: number;
  className?: string;
}

export const ShopPayOnlineButton: React.FC<ShopPayOnlineButtonProps> = ({ orderId, amount, className = '' }) => {
  const online = useOnlinePayment();
  const { isChild } = useAccountRules();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      window.location.assign(await startOnlinePayment('shop_order', orderId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Online payment is not available right now.');
      setBusy(false);
    }
  };

  if (online === 'loading') return null;
  if (isChild) return <ChildLimitNote about="pay" className={className} />;
  if (online === 'coming_soon') {
    return <OnlinePaymentComingSoon className={className}>For now, you pay when you receive your order.</OnlinePaymentComingSoon>;
  }

  return (
    <div className={className}>
      <PaymentTestNotice className="mb-2" />
      <button type="button" onClick={pay} disabled={busy} className="btn-primary min-h-[40px] w-full px-4 text-sm">
        {busy ? 'Opening Pesapal…' : `Pay now online · ${formatUGX(amount)}`}
      </button>
      <p className="mt-1.5 text-[11px] text-slate-500">Use mobile money or card through Pesapal.</p>
      {error && (
        <p className="mt-1.5 text-[12px] text-red-700" role="alert">
          {error}
        </p>
      )}
    </div>
  );
};

export default ShopPayOnlineButton;
