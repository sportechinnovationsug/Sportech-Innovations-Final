import React, { useState, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { CheckCircle2, Copy, Mail, Check, ArrowRight, MapPin, Truck } from 'lucide-react';
import { ShopOrder, OrderItemSnapshot } from '../../types';
import { formatUGX, formatShopDate, shopPaymentInstruction } from '../../services/shop/shopFormat';
import { useAuth } from '../../context/AuthContext';
import { ShopPayOnlineButton } from './ShopPayOnlineButton';

interface ShopOrderConfirmationModalProps {
  order: ShopOrder | null;
  onClose: () => void;
  onViewOrders: () => void;
}

export const ShopOrderConfirmationModal: React.FC<ShopOrderConfirmationModalProps> = ({
  order,
  onClose,
  onViewOrders,
}) => {
  const [copied, setCopied] = useState(false);
  const { user } = useAuth();

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: Boolean(order), onClose: onClose });
  if (!order) return null;

  let parsedItems: OrderItemSnapshot[] = [];
  try {
    parsedItems = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
  } catch (err) {
    console.warn('Items parse notice:', err);
  }

  const handleCopyOrderNumber = () => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(order.orderNumber).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div onClick={onClose} className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs" />

      <div className="min-h-screen px-4 text-center flex items-center justify-center p-4">
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Order confirmed" className="inline-block w-full max-w-lg my-8 text-left align-middle bg-white border border-stone-200 shadow-2xl rounded-2xl overflow-hidden relative text-[#111111]">
          <div className="p-6 text-center border-b border-stone-200 bg-[#FAF8F5]">
            <div className="w-12 h-12 rounded-xl bg-emerald-50 border border-emerald-200 text-[#16803C] flex items-center justify-center mx-auto mb-3">
              <CheckCircle2 className="w-6 h-6" />
            </div>
            <h2 className="text-xl font-bold text-[#111111] tracking-tight">
              Order Confirmed &amp; Queued
            </h2>
            <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto">
              Your equipment order has been registered in the Sportech Shop dispatch queue.
            </p>

            <div className="mt-4 inline-flex items-center gap-2 px-3.5 py-1.5 bg-white border border-stone-200 rounded-xl text-xs">
              <span className="text-slate-500">Order Ref:</span>
              <span className="font-mono font-bold text-[#111111] tabular-nums">{order.orderNumber}</span>
              <button
                type="button"
                onClick={handleCopyOrderNumber}
                className="text-slate-400 hover:text-[#245BFF] transition-colors cursor-pointer p-0.5"
                title="Copy order number"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-[#16803C]" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="p-6 space-y-5 text-xs">
            <div className="p-3.5 bg-[#FAF8F5] border border-stone-200 rounded-xl space-y-2">
              <div className="flex items-center justify-between text-slate-500">
                <span className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <Truck className="w-3.5 h-3.5 text-[#245BFF]" />
                  <span>
                    {order.fulfillmentType === 'pickup' ? 'Station Pickup' : 'Courier Fulfillment'}
                  </span>
                </span>
                <span className="font-mono text-slate-400 tabular-nums">
                  {formatShopDate(order.createdAt)}
                </span>
              </div>
              <p className="text-slate-700">
                <strong className="text-[#111111]">{order.customerName}</strong>
                {order.customerPhone ? ` · ${order.customerPhone}` : ''}
              </p>
              <p className="text-slate-600 flex items-start gap-1">
                <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                <span>
                  {order.deliveryAddress}, {order.district}
                </span>
              </p>
            </div>

            {parsedItems.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-bold text-slate-800 uppercase tracking-wider text-[11px]">
                  Ordered Athletic Gear ({parsedItems.length} items)
                </h4>
                <div className="max-h-40 overflow-y-auto space-y-2 divide-y divide-stone-100 pr-1">
                  {parsedItems.map((item, idx) => (
                    <div key={idx} className="pt-2 first:pt-0 flex items-center justify-between">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <img
                          src={item.imageUrl}
                          alt={item.productName}
                          referrerPolicy="no-referrer"
                          className="w-9 h-9 object-cover rounded-lg border border-stone-200 shrink-0"
                        />
                        <div className="min-w-0">
                          <p className="font-bold text-[#111111] wrap-break-word">{item.productName}</p>
                          <p className="text-[11px] text-slate-500">
                            Qty: {item.quantity}
                            {item.selectedSize ? ` · Size ${item.selectedSize}` : ''}
                          </p>
                        </div>
                      </div>
                      <span className="font-bold text-[#111111] tabular-nums shrink-0">
                        {formatUGX(item.lineTotal)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="pt-3 border-t border-stone-200 flex justify-between items-baseline font-bold">
              <span className="text-slate-600 text-xs">Total Amount</span>
              <span className="text-base text-[#245BFF] tabular-nums">{formatUGX(order.totalAmount)}</span>
            </div>

            <p className="text-xs text-slate-700 bg-[#EEF3FF] border border-blue-200 rounded-xl px-3 py-2 leading-relaxed">
              <span className="font-bold">How you pay: </span>
              {shopPaymentInstruction(order.fulfillmentType)} Nothing has been charged online.
            </p>

            {order.id && (order.paymentStatus || 'unpaid') === 'unpaid' && order.orderStatus !== 'cancelled' && (
              <ShopPayOnlineButton orderId={order.id} amount={order.totalAmount} />
            )}

            {/* Emails go only to a confirmed sign-in address (task 10.6b). */}
            {user?.email && user.emailVerified && (
              <p className="text-xs text-slate-700 bg-[#FAF8F5] border border-stone-200 rounded-xl px-3 py-2 leading-relaxed flex items-start gap-2">
                <Mail className="w-4 h-4 text-[#245BFF] shrink-0 mt-0.5" aria-hidden="true" />
                <span className="min-w-0 wrap-break-word">
                  We are sending the details to <strong className="font-semibold">{user.email}</strong>. If you do not see the
                  email in a few minutes, check your Spam folder too.
                </span>
              </p>
            )}

            <div className="pt-2 flex items-center gap-3">
              <button
                type="button"
                onClick={onViewOrders}
                className="flex-1 py-2.5 btn-primary text-xs uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>View Orders &amp; Dispatch</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 btn-secondary text-xs uppercase tracking-wider rounded-xl cursor-pointer"
              >
                Continue Browsing
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
