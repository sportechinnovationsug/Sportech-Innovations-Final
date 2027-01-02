import { countStep } from '../../utils/useCounter';
import React, { useState, useEffect, useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import {
  X,
  AlertCircle,
  Truck,
  Building2,
  RefreshCw,
  ArrowRight,
  Info,
} from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { UGANDAN_DISTRICTS } from '../../data/shopData';
import { formatUGX, generateShopOrderNumber, shopPaymentInstruction } from '../../services/shop/shopFormat';
import {
  ShopOrder,
  OrderItemSnapshot,
  PickupLocation,
  FulfillmentType,
} from '../../types';
import { placeShopOrder } from '../../services/shop/shopProductsService';
import { SportechShopLogo } from '../SportechShopLogo';
import { pickupLocationsService } from '../../services/shop/shopPickupLocations';
import { PaymentTestNotice, useOnlinePayment } from '../common/PaymentTestNotice';
import { useAccountRules } from '../../hooks/useAccountRules';
import { ChildLimitNote } from '../common/ChildLimitNote';
import { ShopReturnsShortNote } from './ShopPolicyTexts';

interface ShopCheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOrderSuccess: (order: ShopOrder) => void;
  onRequireAuth: () => void;
}

export const ShopCheckoutModal: React.FC<ShopCheckoutModalProps> = ({
  isOpen,
  onClose,
  onOrderSuccess,
  onRequireAuth,
}) => {
  const { items, subtotal, clearCart } = useCart();
  const { user, profile, updateUserProfile } = useAuth();

  const online = useOnlinePayment();
  const { isChild } = useAccountRules();
  const [fulfillmentType, setFulfillmentType] = useState<FulfillmentType>('delivery');
  const [pickupLocations, setPickupLocations] = useState<PickupLocation[]>(() =>
    pickupLocationsService.getLocalPickupLocations().filter((l) => l.isActive)
  );
  const [selectedPickupId, setSelectedPickupId] = useState<string>(() => {
    const active = pickupLocationsService.getLocalPickupLocations().filter((l) => l.isActive);
    return active.length > 0 ? active[0].id : '';
  });

  const [fullName, setFullName] = useState(profile?.displayName || user?.displayName || '');
  const [phone, setPhone] = useState(profile?.phoneNumber || '');
  const [email, setEmail] = useState(user?.email || '');
  const [address, setAddress] = useState(profile?.defaultDeliveryAddress || '');
  const [district, setDistrict] = useState(profile?.district || UGANDAN_DISTRICTS[0].name);
  const [instructions, setInstructions] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (profile || user) {
      setFullName(profile?.displayName || user?.displayName || '');
      setPhone(profile?.phoneNumber || '');
      setEmail(user?.email || '');
      setAddress(profile?.defaultDeliveryAddress || '');
      setDistrict(profile?.district || UGANDAN_DISTRICTS[0].name);
    }
  }, [user, profile]);

  useEffect(() => {
    pickupLocationsService.fetchPickupLocations().then((locs) => {
      const active = locs.filter((l) => l.isActive);
      setPickupLocations(active);
      if (active.length > 0 && !selectedPickupId) {
        setSelectedPickupId(active[0].id);
      }
    });

    const handleLocsUpdate = () => {
      setPickupLocations(pickupLocationsService.getLocalPickupLocations().filter((l) => l.isActive));
    };

    window.addEventListener('sportech_pickup_locations_updated', handleLocsUpdate);
    return () => {
      window.removeEventListener('sportech_pickup_locations_updated', handleLocsUpdate);
    };
  }, [selectedPickupId]);

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isOpen, onClose: onClose });
  if (!isOpen) return null;

  const selectedDistrictData = UGANDAN_DISTRICTS.find((d) => d.name === district) || UGANDAN_DISTRICTS[0];
  const isFreeDelivery = district.includes('Kampala Central') && subtotal >= 250000;
  const deliveryFee = fulfillmentType === 'pickup' ? 0 : isFreeDelivery ? 0 : selectedDistrictData.fee;
  const totalAmount = subtotal + deliveryFee;

  const activePickupLocation =
    pickupLocations.find((l) => l.id === selectedPickupId) || pickupLocations[0];

  const itemSnapshots: OrderItemSnapshot[] = items.map((it) => ({
    productId: it.product.id,
    productName: it.product.name,
    unitPrice: it.product.price,
    quantity: it.quantity,
    lineTotal: it.product.price * it.quantity,
    imageUrl: it.product.imageUrl,
    sport: it.product.sport,
    segment: it.product.segment,
    ...(it.selectedSize ? { selectedSize: it.selectedSize } : {}),
  }));

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!user) {
      onRequireAuth();
      return;
    }

    if (!fullName.trim() || !phone.trim()) {
      setErrorMsg('Please enter your full name and phone number.');
      return;
    }

    if (fulfillmentType === 'delivery' && !address.trim()) {
      setErrorMsg('Please enter your delivery address.');
      return;
    }

    if (fulfillmentType === 'pickup' && !activePickupLocation) {
      setErrorMsg('No active pickup point is currently available. Please choose delivery to your door.');
      return;
    }

    if (items.length === 0) {
      setErrorMsg('Your bag is empty.');
      return;
    }

    setIsSubmitting(true);

    try {
      if (fulfillmentType === 'delivery' && user) {
        updateUserProfile({
          defaultDeliveryAddress: address,
          district,
          phoneNumber: phone,
        }).catch(() => {});
      }

      const orderNumber = generateShopOrderNumber();

      const newOrder: ShopOrder = {
        orderNumber,
        customerId: user.uid,
        customerEmail: user.email || email,
        customerName: fullName.trim(),
        customerPhone: phone.trim(),
        fulfillmentType,
        pickupLocationId: fulfillmentType === 'pickup' ? activePickupLocation?.id : undefined,
        pickupLocationName: fulfillmentType === 'pickup' ? activePickupLocation?.name : undefined,
        pickupLocationAddress:
          fulfillmentType === 'pickup' && activePickupLocation
            ? `${activePickupLocation.address}, ${activePickupLocation.district}`
            : undefined,
        pickupContactPhone: fulfillmentType === 'pickup' ? activePickupLocation?.contactPhone : undefined,
        deliveryAddress:
          fulfillmentType === 'pickup'
            ? `Station Pickup: ${activePickupLocation?.name || 'Kampala Hub'} (${activePickupLocation?.address || ''})`
            : address.trim(),
        district:
          fulfillmentType === 'pickup'
            ? activePickupLocation?.district || 'Kampala Central'
            : district,
        deliveryInstructions: instructions.trim(),
        items: JSON.stringify(itemSnapshots),
        subtotal,
        deliveryFee,
        totalAmount,
        currency: 'UGX',
        orderStatus: 'pending',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };

      const placedOrder = await placeShopOrder(newOrder);
      countStep('order_done');
      clearCart();
      setIsSubmitting(false);
      onOrderSuccess(placedOrder);
    } catch (err: unknown) {
      console.error('Failed to place order:', err);
      setErrorMsg('Failed to record order. Please try again or contact support.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Checkout" className="bg-white rounded-2xl max-w-2xl w-full my-6 shadow-2xl border border-stone-200 overflow-hidden text-left flex flex-col max-h-[92vh]">
        <div className="p-4 sm:p-5 border-b border-stone-200 flex items-center justify-between bg-[#FAF8F5] shrink-0">
          <div className="flex items-center gap-3">
            <SportechShopLogo variant="light" size="sm" />
            <div>
              <h2 className="text-base font-bold text-slate-900 tracking-tight">
                Checkout
              </h2>
              <p className="text-[11px] text-slate-500">
                Sportech Shop · Kampala, Uganda
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-stone-200/60 transition-colors cursor-pointer"
            aria-label="Close checkout"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {isChild && <ChildLimitNote about="order" className="m-4 sm:m-6" />}
        <form onSubmit={handlePlaceOrder} hidden={isChild} className={isChild ? 'hidden' : 'flex flex-col flex-1 min-h-0'}>
          <div className="p-4 sm:p-6 overflow-y-auto space-y-6 flex-1 text-slate-800">
            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-800 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-[#FAF8F5] border border-stone-200 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700 pb-2 border-b border-stone-200">
                <span>Items ({items.length})</span>
                <span className="font-mono text-slate-900">{formatUGX(subtotal)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Delivery fee ({fulfillmentType === 'pickup' ? 'pickup point' : district})</span>
                <span className="font-mono font-bold text-slate-900">
                  {deliveryFee === 0 ? 'Free' : formatUGX(deliveryFee)}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm font-bold text-slate-900 pt-2 border-t border-stone-200">
                <span>Total</span>
                <span className="text-[#245BFF] font-mono text-base">{formatUGX(totalAmount)}</span>
              </div>
            </div>

            <div
              className="p-4 rounded-2xl bg-[#EEF3FF] border border-blue-200 space-y-1"
              aria-label="How you pay"
            >
              <p className="text-xs font-bold text-[#111111]">How you pay</p>
              <p className="text-xs text-slate-700 leading-relaxed">
                {shopPaymentInstruction(fulfillmentType)} Nothing is charged online, and you pay{' '}
                <span className="font-bold tabular-nums">{formatUGX(totalAmount)}</span> only when you receive your order.
              </p>
              {online === 'open' && (
                <>
                  <p className="text-xs text-slate-700 leading-relaxed">
                    Prefer to pay now? After placing the order you can pay online with mobile money or card through Pesapal.
                  </p>
                  <PaymentTestNotice className="!mt-2" />
                </>
              )}
            </div>

            <div className="space-y-3">
              <label className="text-sm font-bold text-slate-900 block">
                1. Delivery or pickup
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => setFulfillmentType('delivery')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    fulfillmentType === 'delivery'
                      ? 'border-[#245BFF] bg-[#EEF3FF]/60 ring-2 ring-[#245BFF]/20'
                      : 'border-stone-200 bg-white hover:border-stone-300'
                  }`}
                >
                  <div
                    className={`p-2 rounded-xl shrink-0 ${
                      fulfillmentType === 'delivery'
                        ? 'bg-[#245BFF] text-white'
                        : 'bg-stone-100 text-slate-500'
                    }`}
                  >
                    <Truck className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900">Delivery to your door</div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      Direct dispatch across Kampala &amp; Greater Uganda.
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setFulfillmentType('pickup')}
                  className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer flex items-start gap-3 ${
                    fulfillmentType === 'pickup'
                      ? 'border-[#245BFF] bg-[#EEF3FF]/60 ring-2 ring-[#245BFF]/20'
                      : 'border-stone-200 bg-white hover:border-stone-300'
                  }`}
                >
                  <div
                    className={`p-2 rounded-xl shrink-0 ${
                      fulfillmentType === 'pickup'
                        ? 'bg-[#245BFF] text-white'
                        : 'bg-stone-100 text-slate-500'
                    }`}
                  >
                    <Building2 className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-bold text-xs text-slate-900">Collect at a pickup point</div>
                    <div className="text-[11px] text-[#16803C] font-semibold mt-0.5">
                      Free (No courier fee)
                    </div>
                  </div>
                </button>
              </div>
            </div>

            <div className="space-y-4">
              <label className="text-sm font-bold text-slate-900 block">
                2. Your details
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter full name"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-200 focus:outline-hidden focus:border-[#245BFF] bg-white"
                  />
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Mobile Number *
                  </label>
                  <input
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. 0772 123 456"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-stone-200 focus:outline-hidden focus:border-[#245BFF] bg-white font-mono"
                  />
                </div>
              </div>

              {fulfillmentType === 'delivery' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      District / Delivery Zone *
                    </label>
                    <select
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-200 focus:outline-hidden focus:border-[#245BFF] bg-white cursor-pointer"
                    >
                      {UGANDAN_DISTRICTS.map((d) => (
                        <option key={d.name} value={d.name}>
                          {d.name} ({formatUGX(d.fee)})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Street Address / Training Venue *
                    </label>
                    <input
                      type="text"
                      required
                      value={address}
                      onChange={(e) => setAddress(e.target.value)}
                      placeholder="Street address or training venue"
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-200 focus:outline-hidden focus:border-[#245BFF] bg-white"
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Select Pickup Station *
                  </label>
                  {pickupLocations.length === 0 ? (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 flex items-center gap-2">
                      <Info className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>
                        No pickup points are open yet. Please choose delivery to your door, or check back soon.
                      </span>
                    </div>
                  ) : (
                    <select
                      value={selectedPickupId}
                      onChange={(e) => setSelectedPickupId(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-stone-200 focus:outline-hidden focus:border-[#245BFF] bg-white cursor-pointer"
                    >
                      {pickupLocations.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name} — {loc.address} ({loc.operatingHours})
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Delivery Notes (Optional)
                </label>
                <input
                  type="text"
                  value={instructions}
                  onChange={(e) => setInstructions(e.target.value)}
                  placeholder="Boot sizing reminders, gate code, landmark..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-stone-200 focus:outline-hidden focus:border-[#245BFF] bg-white"
                />
              </div>
            </div>
            <ShopReturnsShortNote />
          </div>

          <div className="p-4 sm:p-5 border-t border-stone-200 bg-[#FAF8F5] flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
            <div>
              <div className="text-[11px] text-slate-500">Total</div>
              <div className="text-base font-bold text-slate-900 font-mono">{formatUGX(totalAmount)}</div>
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSubmitting}
                className="px-4 py-2.5 btn-secondary text-xs font-bold cursor-pointer"
              >
                Back to Bag
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="px-5 py-2.5 btn-primary text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    <span>Placing order…</span>
                  </>
                ) : (
                  <>
                    <span>{fulfillmentType === 'pickup' ? 'Place order, pay at pickup' : 'Place order, pay on delivery'}</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </>
                )}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
