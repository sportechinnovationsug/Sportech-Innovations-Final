import React from 'react';
import { ShoppingBag, Check } from 'lucide-react';
import { ShopProduct } from '../../types';
import { formatUGX } from '../../services/shop/shopFormat';
import { useCart } from '../../context/CartContext';
import { useAuth } from '../../context/AuthContext';
import {
  cardChipLight,
  cardDivider,
  cardInteractive,
  cardMediaFallback,
  cardMediaImage,
  cardMeta,
  cardPrice,
  cardSurface,
  cardTitle,
} from '../common/cardStyles';

interface ShopProductCardProps {
  product: ShopProduct;
  onSelectProduct: (product: ShopProduct) => void;
}

export const ShopProductCard: React.FC<ShopProductCardProps> = ({ product, onSelectProduct }) => {
  const { addToCart } = useCart();
  const { user } = useAuth();
  const [justAdded, setJustAdded] = React.useState(false);

  const handleQuickAdd = (e: React.SyntheticEvent) => {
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
      role="button"
      tabIndex={0}
      aria-label={`${product.name}: view details`}
      onClick={() => onSelectProduct(product)}
      onKeyDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectProduct(product);
        }
      }}
      className={`overflow-hidden flex flex-col ${cardSurface} ${cardInteractive()}`}
    >
      <div className="relative w-full overflow-hidden aspect-[4/3] rounded-t-[15px] bg-white">
        {product.imageUrl ? (
          <img
            src={product.imageUrl}
            alt={product.name}
            referrerPolicy="no-referrer"
            className={cardMediaImage}
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
        ) : (
          <div className={cardMediaFallback}>
            <ShoppingBag className="w-8 h-8" aria-hidden="true" />
          </div>
        )}

        <div className="absolute top-2.5 left-2.5">
          <span className={cardChipLight}>
            {(product.sportName || product.sport || 'Gear').split('/')[0].trim()}
          </span>
        </div>
      </div>

      <div className="p-4 flex-1 flex flex-col justify-between gap-3 text-left">
        <div>
          <div className={`flex items-center gap-1.5 mb-1.5 font-medium ${cardMeta}`}>
            <span>{product.brand}</span>
            <span aria-hidden="true">·</span>
            <span>{product.segmentName}</span>
          </div>

          <h3 className={cardTitle}>{product.name}</h3>

          {product.specs && product.specs.length > 0 && (
            <p className={`mt-1 line-clamp-1 ${cardMeta}`}>{product.specs.join(' · ')}</p>
          )}
        </div>

        <div className={`pt-3 flex items-center justify-between gap-2 ${cardDivider}`}>
          <div className="min-w-0">
            <div className={`${cardPrice} tabular-nums`}>{formatUGX(product.price)}</div>
            <div className="text-[12px] font-semibold mt-0.5">
              {isOutOfStock ? (
                <span className="text-[#D21F2B]">Sold out</span>
              ) : product.stockQuantity <= 5 ? (
                <span className="text-black tabular-nums">Only {product.stockQuantity} left</span>
              ) : (
                <span className="text-[#10803F]">In stock</span>
              )}
            </div>
          </div>

          {!isOutOfStock && (
            <button
              type="button"
              onClick={handleQuickAdd}
              onKeyDown={(e) => e.stopPropagation()}
              disabled={justAdded}
              className={`shrink-0 w-[44px] h-[44px] rounded-full flex items-center justify-center text-white transition-colors cursor-pointer focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40 ${
                justAdded ? 'bg-[#10803F]' : 'bg-[#245BFF] hover:bg-[#1A46D6]'
              }`}
              title={justAdded ? 'Added to bag' : 'Add to bag'}
              aria-label={justAdded ? `${product.name} added to bag` : `Add ${product.name} to bag`}
            >
              {justAdded ? <Check className="w-[18px] h-[18px]" /> : <ShoppingBag className="w-[18px] h-[18px]" />}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
