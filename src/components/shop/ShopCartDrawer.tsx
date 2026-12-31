import React, { useRef } from 'react';
import { useDialogA11y } from '../../hooks/useDialogA11y';
import { X, Trash2, Plus, Minus, ArrowRight, ShoppingBag, Check } from 'lucide-react';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import { formatUGX } from '../../services/shop/shopFormat';

interface ShopCartDrawerProps {
  onProceedToCheckout: () => void;
}

export const ShopCartDrawer: React.FC<ShopCartDrawerProps> = ({ onProceedToCheckout }) => {
  const { items, removeFromCart, updateQuantity, subtotal, totalItems, isCartOpen, setIsCartOpen } =
    useCart();
  const { user } = useAuth();

  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogA11y(dialogRef, { active: isCartOpen, onClose: () => setIsCartOpen(false) });
  if (!isCartOpen) return null;

  const freeDeliveryThreshold = 250000;
  const progressToFreeDelivery = Math.min((subtotal / freeDeliveryThreshold) * 100, 100);

  return (
    <div className="fixed inset-0 z-50 overflow-hidden">
      <div
        onClick={() => setIsCartOpen(false)}
        className="absolute inset-0 bg-slate-900/45 backdrop-blur-xs transition-opacity"
      />

      <div className="absolute inset-y-0 right-0 max-w-full flex pl-10">
        <div ref={dialogRef} role="dialog" aria-modal="true" aria-label="Shopping bag" className="w-screen max-w-md bg-white border-l border-stone-200 shadow-2xl flex flex-col text-[#111111]">
          <div className="p-5 border-b border-stone-200 flex items-center justify-between bg-white">
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#245BFF]" />
              <h2 className="text-base font-bold text-[#111111]">Shopping Bag</h2>
              <span className="text-xs text-slate-500 font-mono tabular-nums">({totalItems})</span>
            </div>
            <button
              type="button"
              onClick={() => setIsCartOpen(false)}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-stone-100 rounded-lg transition-colors cursor-pointer"
              aria-label="Close bag"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="px-5 py-2.5 bg-[#FAF8F5] border-b border-stone-200 text-xs">
            {subtotal >= freeDeliveryThreshold ? (
              <p className="text-[#16803C] font-semibold flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span>Unlocked complimentary delivery in Kampala Central!</span>
              </p>
            ) : (
              <div>
                <p className="text-slate-600">
                  Add{' '}
                  <span className="font-bold text-[#245BFF] tabular-nums">
                    {formatUGX(freeDeliveryThreshold - subtotal)}
                  </span>{' '}
                  for free Kampala delivery
                </p>
                <div className="w-full bg-stone-200 h-1.5 rounded-full mt-1.5 overflow-hidden">
                  <div
                    className="bg-[#245BFF] h-full rounded-full transition-all duration-300"
                    style={{ width: `${progressToFreeDelivery}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-5 divide-y divide-stone-100">
            {items.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center py-12">
                <ShoppingBag className="w-12 h-12 text-slate-300 mb-3" />
                <p className="text-sm font-bold text-[#111111]">Your bag is empty</p>
                <p className="text-xs text-slate-500 mt-1 max-w-xs">
                  Discover professional matchday gear, training equipment, and off-the-pitch apparel.
                </p>
                <button
                  type="button"
                  onClick={() => setIsCartOpen(false)}
                  className="mt-5 px-5 py-2.5 btn-primary text-xs rounded-xl cursor-pointer"
                >
                  Start shopping
                </button>
              </div>
            ) : (
              items.map(({ product, quantity, selectedSize }) => (
                <div key={`${product.id}-${selectedSize || 'default'}`} className="py-4 flex gap-4">
                  <div className="w-16 h-16 bg-[#FAF8F5] rounded-xl overflow-hidden shrink-0 border border-stone-200">
                    {product.imageUrl ? (
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <ShoppingBag className="w-5 h-5" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 flex flex-col justify-between min-w-0">
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-xs font-bold text-[#111111] wrap-break-word">{product.name}</h4>
                        <button
                          type="button"
                          onClick={() => removeFromCart(product.id)}
                          className="text-slate-400 hover:text-[#D92D20] transition-colors cursor-pointer p-0.5 shrink-0"
                          title="Remove from bag"
                          aria-label={`Remove ${product.name} from bag`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5 min-w-0 wrap-break-word">
                        {product.brand} · {product.segmentName}
                        {selectedSize ? ` · Size ${selectedSize}` : ''}
                      </p>
                    </div>

                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center border border-stone-200 rounded-lg bg-[#FAF8F5]">
                        <button
                          type="button"
                          onClick={() => updateQuantity(product.id, quantity - 1)}
                          className="p-1 text-slate-500 hover:text-[#111111] cursor-pointer"
                          aria-label={`One fewer ${product.name}`}
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="px-2 text-xs font-bold text-[#111111] tabular-nums">{quantity}</span>
                        <button
                          type="button"
                          onClick={() => updateQuantity(product.id, quantity + 1)}
                          disabled={quantity >= product.stockQuantity}
                          className="p-1 text-slate-500 hover:text-[#111111] disabled:opacity-30 cursor-pointer"
                          aria-label={`One more ${product.name}`}
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>

                      <span className="text-xs font-bold text-[#111111] tabular-nums">
                        {formatUGX(product.price * quantity)}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {items.length > 0 && (
            <div className="p-5 border-t border-stone-200 bg-[#FAF8F5] space-y-3">
              <div className="space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-500">
                  <span>Subtotal</span>
                  <span className="font-bold text-[#111111] tabular-nums">{formatUGX(subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-500 text-[11px]">
                  <span>Delivery</span>
                  <span>Worked out at checkout</span>
                </div>
              </div>

              <div className="pt-2 border-t border-stone-200 flex justify-between items-baseline">
                <span className="font-bold text-[#111111] text-sm">Total before delivery</span>
                <span className="text-lg font-bold text-[#245BFF] tabular-nums">{formatUGX(subtotal)}</span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsCartOpen(false);
                  onProceedToCheckout();
                }}
                className="w-full py-3 btn-primary rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Go to checkout</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <p className="text-[11px] text-slate-500 text-center">
                {user
                  ? 'You pay on delivery or at pickup. Nothing is charged online.'
                  : "You'll sign in or create a free account at checkout. Your bag is kept."}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
