import React, { useState, useEffect, useRef } from 'react';
import { Truck, MapPin, Package, RefreshCw, ArrowRight, User } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { PickupLocation, ShopOrder } from '../../types';
import {
  fetchCustomerShopOrders,
  fetchAllShopOrders,
  cancelMyShopOrder,
} from '../../services/shop/shopProductsService';
import { pickupLocationsService } from '../../services/shop/shopPickupLocations';
import { formatUGX, formatShopDate, shopPaymentShortLabel } from '../../services/shop/shopFormat';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { ShopPayOnlineButton } from './ShopPayOnlineButton';

interface ShopOrderScheduleViewProps {
  onNavigateToCatalog: () => void;
  onOpenAccount: () => void;
}

export const ShopOrderScheduleView: React.FC<ShopOrderScheduleViewProps> = ({
  onNavigateToCatalog,
  onOpenAccount,
}) => {
  const { user, isAdmin } = useAuth();
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [pickupPoints, setPickupPoints] = useState<PickupLocation[]>(() =>
    pickupLocationsService.getLocalPickupLocations().filter((p) => p.isActive)
  );
  const [loading, setLoading] = useState(true);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Our own question box: the phone's box has a "Cancel" button that means "do nothing".
  const [orderToCancel, setOrderToCancel] = useState<ShopOrder | null>(null);
  const noticeRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (notice) noticeRef.current?.scrollIntoView({ block: 'center' });
  }, [notice]);

  const handleCancel = async (ord: ShopOrder) => {
    if (!ord.id) return;
    setCancellingId(ord.id);
    setNotice(null);
    try {
      await cancelMyShopOrder(ord.id);
      setNotice({ type: 'success', message: `Order ${ord.orderNumber} is cancelled.` });
      await loadOrders();
    } catch (err) {
      const message = err instanceof Error && err.message ? err.message : 'The order could not be cancelled. Please contact the Shop.';
      setNotice({ type: 'error', message });
    } finally {
      setCancellingId(null);
      setOrderToCancel(null);
    }
  };

  const loadOrders = async () => {
    setLoading(true);
    try {
      const [points] = await Promise.all([
        pickupLocationsService.fetchPickupLocations().catch(() => []),
      ]);
      setPickupPoints(points.filter((p) => p.isActive));

      if (isAdmin && user) {
        const all = await fetchAllShopOrders();
        setOrders(all);
      } else if (user) {
        const userOrders = await fetchCustomerShopOrders(user.uid);
        setOrders(userOrders);
      } else {
        setOrders([]);
      }
    } catch (err) {
      console.warn('Orders schedule notice:', err);
      setOrders([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOrders();
  }, [user, isAdmin]);

  return (
    <div className="p-4 sm:p-6 lg:p-8 xl:p-10 space-y-8 max-w-[1600px] mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-stone-200 text-left">
        <div>
          <h1 className="text-xl sm:text-2xl md:text-3xl font-bold uppercase text-[#111111] tracking-tight">
            Orders &amp; Pickup Schedule
          </h1>
          <p className="text-xs text-slate-500 mt-1 font-medium">
            Track order fulfillment and view active pickup collection stations.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={loadOrders}
            className="p-2 text-slate-500 hover:text-[#111111] hover:bg-white border border-stone-200 rounded-xl transition-colors cursor-pointer"
            title="Refresh log"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-[#245BFF]' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onNavigateToCatalog}
            className="px-4 py-2 btn-primary text-xs uppercase tracking-wider rounded-xl cursor-pointer flex items-center gap-1.5"
          >
            <span>Order Gear</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start text-left">
        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Truck className="w-5 h-5 text-[#245BFF]" />
                <h2 className="text-base sm:text-lg font-bold text-[#111111]">
                  Pickup &amp; Collection Stations
                </h2>
              </div>
              {pickupPoints.length > 0 && (
                <span className="text-[11px] font-bold text-[#16803C] bg-emerald-50 px-2.5 py-0.5 rounded border border-emerald-200">
                  {pickupPoints.length} Active
                </span>
              )}
            </div>

            {pickupPoints.length === 0 ? (
              <div className="p-8 text-center bg-[#FAF8F5] rounded-xl border border-stone-200 text-xs text-slate-500">
                No pickup stations have been configured yet.
              </div>
            ) : (
              <div className="space-y-3.5">
                {pickupPoints.map((pt) => (
                  <div
                    key={pt.id}
                    className="p-4 rounded-xl bg-[#FAF8F5] border border-stone-200 hover:border-[#245BFF] transition-all space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-bold text-[#111111] flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-[#245BFF] shrink-0" />
                        <span>{pt.name}</span>
                      </h3>
                      <span className="text-[10px] font-bold text-[#245BFF] uppercase tracking-wider bg-[#EEF3FF] px-2 py-0.5 rounded shrink-0">
                        {pt.district}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[11px] text-slate-500 pt-1 border-t border-stone-200">
                      <div>
                        <span className="text-slate-400">Address: </span>
                        <span className="font-medium text-slate-700">{pt.address}</span>
                      </div>
                      {pt.operatingHours && (
                        <div>
                          <span className="text-slate-400">Hours: </span>
                          <span className="font-medium text-slate-700">{pt.operatingHours}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Package className="w-5 h-5 text-[#245BFF]" />
                <h2 className="text-base sm:text-lg font-bold text-[#111111]">
                  {isAdmin ? 'Storewide Fulfillments' : 'Your Placed Orders'}
                </h2>
              </div>
              {orders.length > 0 && (
                <span className="font-mono text-xs text-slate-500 font-bold tabular-nums">
                  {orders.length} orders
                </span>
              )}
            </div>

            {loading ? (
              <div className="p-8 text-center text-xs text-slate-400">Loading order log...</div>
            ) : !user ? (
              <div className="text-center py-10 px-4 bg-[#FAF8F5] rounded-xl border border-stone-200 space-y-3">
                <div className="w-10 h-10 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center mx-auto">
                  <User className="w-5 h-5" />
                </div>
                <h3 className="font-bold text-sm text-[#111111]">Sign In to View Your Dispatches</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                  Log in with your Google account or email to view real-time delivery tracking, order history, and receipts.
                </p>
                <button
                  type="button"
                  onClick={onOpenAccount}
                  className="px-4 py-2 btn-primary text-xs uppercase tracking-wider rounded-xl cursor-pointer"
                >
                  Sign In
                </button>
              </div>
            ) : orders.length === 0 ? (
              <div className="text-center py-10 px-4 bg-[#FAF8F5] rounded-xl border border-stone-200 space-y-3">
                <p className="text-sm font-bold text-[#111111]">No active orders found</p>
                <p className="text-xs text-slate-500">
                  Select matchday gear or training equipment from the catalog to initiate dispatch.
                </p>
                <button
                  type="button"
                  onClick={onNavigateToCatalog}
                  className="px-4 py-2 btn-primary text-xs uppercase tracking-wider rounded-xl cursor-pointer"
                >
                  Browse Catalog
                </button>
              </div>
            ) : (
              <div className="space-y-3.5 max-h-[500px] overflow-y-auto pr-1">
                {notice && (
                  <p
                    ref={noticeRef}
                    role={notice.type === 'error' ? 'alert' : 'status'}
                    className={`text-xs rounded-xl px-3 py-2 border ${
                      notice.type === 'error'
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : 'bg-[#EDF7F0] text-[#16803C] border-[#BBF7D0]'
                    }`}
                  >
                    {notice.message}
                  </p>
                )}
                {orders.map((ord) => (
                  <div
                    key={ord.id || ord.orderNumber}
                    className="p-4 rounded-xl border border-stone-200 bg-[#FAF8F5] hover:bg-white hover:border-[#245BFF] transition-all space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-[#245BFF]">
                        {ord.orderNumber}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${
                          ord.orderStatus === 'cancelled'
                            ? 'bg-stone-100 text-stone-500'
                            : 'bg-[#EEF3FF] text-[#245BFF]'
                        }`}
                      >
                        {ord.orderStatus}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600">
                      <p className="font-medium text-[#111111]">
                        Deliver to: {ord.customerName} · {ord.district}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{ord.deliveryAddress}</p>
                    </div>

                    <div className="pt-2 border-t border-stone-200 flex items-center justify-between text-xs">
                      <span className="text-slate-500 font-mono text-[11px]">
                        {formatShopDate(ord.createdAt)}
                      </span>
                      <span className="text-right">
                        <span className="font-bold text-[#111111] tabular-nums block">
                          {formatUGX(ord.totalAmount)}
                        </span>
                        <span
                          className={`text-[10px] font-semibold ${
                            ord.paymentStatus === 'paid' ? 'text-[#16803C]' : 'text-slate-500'
                          }`}
                        >
                          {shopPaymentShortLabel(ord)}
                        </span>
                      </span>
                    </div>

                    {!isAdmin && ord.id && (ord.paymentStatus || 'unpaid') === 'unpaid' && ord.orderStatus !== 'cancelled' && (
                      <ShopPayOnlineButton orderId={ord.id} amount={ord.totalAmount} className="pt-1" />
                    )}

                    {!isAdmin && ord.orderStatus === 'pending' && ord.id && (
                      <div className="flex items-center justify-between gap-3 pt-1">
                        <span className="text-[11px] text-slate-500">You can cancel until the Shop starts preparing it.</span>
                        <button
                          type="button"
                          onClick={() => setOrderToCancel(ord)}
                          disabled={cancellingId === ord.id}
                          className="shrink-0 px-3 py-1.5 text-xs font-semibold rounded-lg border border-red-200 text-red-700 bg-white hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                        >
                          {cancellingId === ord.id ? 'Cancelling…' : 'Cancel order'}
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialogModal
        isOpen={Boolean(orderToCancel)}
        serviceName="Sportech Shop"
        topic="Cancel order"
        title="Cancel this order?"
        message={`Order ${orderToCancel?.orderNumber || ''} will be cancelled and cannot be reopened. You can place a new order at any time.`}
        confirmLabel="Yes, cancel my order"
        cancelLabel="Keep my order"
        isProcessing={Boolean(cancellingId)}
        onConfirm={() => {
          if (orderToCancel) void handleCancel(orderToCancel);
        }}
        onClose={() => {
          if (!cancellingId) setOrderToCancel(null);
        }}
      />
    </div>
  );
};
