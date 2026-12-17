import React from 'react';
import { ShoppingBag, Eye, Check } from 'lucide-react';
import { ShopProduct } from '../../types';
import { formatUGX } from '../../services/shop/shopFormat';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';

interface ShopProductCardProps {
  product: ShopProduct;
  onSelectProduct: (product: ShopProduct) => void;
}

export const ShopProductCard: React.FC<ShopProductCardProps> = ({ product, onSelectProduct }) => {
  const { addToCart } = useCart();
  const { user } = useAuth();
  const [justAdded, setJustAdded] = React.useState(false);

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (product.stockQuantity <= 0) return;
    if (!user) {
      window.dispatchEvent(
        new CustomEvent('sportech_require_auth', {
          detail: {
            message: `Please sign in or register to add "${product.name}" to your bag.`,
            product,
            targetPlatform: 'sportech-shop',
          },
        })
      );
      return;
    }
    addToCart(product, 1);
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1200);
  };

  const isOutOfStock = product.stockQuantity <= 0;

  return (
    <div
      onClick={() => onSelectProduct(product)}
      className="group bg-white rounded-2xl border border-stone-200 overflow-hidden hover:border-[#245BFF] hover:shadow-md hover:-translate-y-0.5 transition-all duration-200 flex flex-col cursor-pointer"
    >
      <div className="relative aspect-[4/3] bg-[#FAF8F5] overflow-hidden flex items-center justify-center">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center bg-stone-100 text-slate-400 p-4 text-center">
            <ShoppingBag className="w-8 h-8 text-slate-400 mb-1" />
            <span className="text-[11px] font-semibold text-slate-600 line-clamp-1">{product.name}</span>
          </div>
        )}

        <div className="absolute top-2.5 left-2.5 bg-white/95 px-2.5 py-1 rounded text-[10px] font-bold text-slate-800 border border-stone-200 tracking-wider uppercase">
          {(product.sportName || product.sport || 'Gear').split('/')[0].trim()}
        </div>

        <div className="absolute inset-0 bg-slate-900/20 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center gap-2 p-4">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onSelectProduct(product);
            }}
            className="p-2.5 bg-white text-slate-700 hover:text-[#245BFF] rounded-xl shadow-sm transition-colors cursor-pointer"
            title="Inspect specs and sizing"
          >
            <Eye className="w-4 h-4" />
          </button>
          {!isOutOfStock && (
            <button
              type="button"
              onClick={handleQuickAdd}
              disabled={justAdded}
              className={`p-2.5 rounded-xl transition-colors cursor-pointer shadow-sm ${
                justAdded
                  ? 'bg-emerald-600 text-white'
                  : 'bg-[#245BFF] hover:bg-[#1A46D6] text-white'
              }`}
              title="Add to bag"
            >
              {justAdded ? <Check className="w-4 h-4" /> : <ShoppingBag className="w-4 h-4" />}
            </button>
          )}
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between space-y-3 text-left">
        <div>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 mb-1.5 font-medium">
            <span>{product.brand}</span>
            <span aria-hidden="true" className="text-stone-300">·</span>
            <span>{product.segmentName}</span>
          </div>

          <h3 className="font-bold text-[#111111] text-sm sm:text-base leading-snug group-hover:text-[#245BFF] transition-colors line-clamp-2">
            {product.name}
          </h3>

          {product.specs && product.specs.length > 0 && (
            <p className="text-xs text-slate-500 mt-1 line-clamp-1">{product.specs.join(' · ')}</p>
          )}
        </div>

        <div className="pt-3 border-t border-stone-100 flex items-baseline justify-between gap-2">
          <span className="text-base sm:text-lg font-black text-[#111111] tabular-nums">
            {formatUGX(product.price)}
          </span>

          <div className="text-xs">
            {isOutOfStock ? (
              <span className="text-red-600 font-semibold">Sold Out</span>
            ) : product.stockQuantity <= 5 ? (
              <span className="text-amber-700 font-semibold tabular-nums">Only {product.stockQuantity} left</span>
            ) : (
              <span className="text-emerald-700 font-semibold">In Stock</span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
