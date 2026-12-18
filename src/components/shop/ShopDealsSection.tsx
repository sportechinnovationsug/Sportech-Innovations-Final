import React, { useRef, useState } from 'react';
import { ArrowRight, Plus, Check, ChevronLeft, ChevronRight, ShoppingBag } from 'lucide-react';
import { ShopProduct, SportCategory } from '../../types';
import { useCart } from '../../context/CartContext';
import { formatUGX } from '../../services/shop/shopFormat';
import {
  cardChip,
  cardIconButton,
  cardInteractive,
  cardMediaFallback,
  cardMediaImage,
  cardPrice,
  cardSurface,
  cardTitle,
} from '../common/cardStyles';

interface ShopDealsSectionProps {
  products: ShopProduct[];
  onSelectProduct: (product: ShopProduct) => void;
  onNavigateToCatalog: (sport?: SportCategory) => void;
}

export const ShopDealsSection: React.FC<ShopDealsSectionProps> = ({
  products,
  onSelectProduct,
  onNavigateToCatalog,
}) => {
  const { addToCart } = useCart();
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const [addedItemIds, setAddedItemIds] = useState<Set<string>>(new Set());

  const displayDeals = React.useMemo(() => {
    const active = products.filter((p) => p.isActive);
    const featured = active.filter((p) => p.featured);
    const ordered = [...featured, ...active.filter((p) => !p.featured)];
    return ordered.slice(0, 10);
  }, [products]);

  if (displayDeals.length === 0) {
    return null;
  }

  const handleQuickAdd = (e: React.MouseEvent, product: ShopProduct) => {
    e.stopPropagation();
    if (product.stockQuantity <= 0) return;
    addToCart(product, 1);
    setAddedItemIds((prev) => new Set(prev).add(product.id));
    setTimeout(() => {
      setAddedItemIds((prev) => {
        const next = new Set(prev);
        next.delete(product.id);
        return next;
      });
    }, 1500);
  };

  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-6">
      <div className="relative overflow-hidden bg-gradient-to-r from-[#245BFF] to-[#1238C7] rounded-2xl p-5 sm:p-7 shadow-lg text-white">
        <div className="relative z-10 flex items-center justify-between gap-4 pb-5">
          <div className="space-y-1 text-left">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-blue-100">
              <span>Featured Products</span>
            </div>
            <h2 className="text-xl sm:text-2xl lg:text-3xl font-black tracking-tight text-white">
              Store Highlights
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => scrollContainerRef.current?.scrollBy({ left: -320, behavior: 'smooth' })}
              className="hidden md:flex w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center transition-colors cursor-pointer"
              aria-label="Scroll products left"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={() => scrollContainerRef.current?.scrollBy({ left: 320, behavior: 'smooth' })}
              className="hidden md:flex w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white items-center justify-center transition-colors cursor-pointer"
              aria-label="Scroll products right"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <button
              type="button"
              onClick={() => onNavigateToCatalog()}
              className="bg-white hover:bg-stone-100 text-[#245BFF] font-bold text-xs px-4 py-2 rounded-xl shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
            >
              <span>See All</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <div
          ref={scrollContainerRef}
          className="relative z-10 flex items-stretch gap-3 sm:gap-4 overflow-x-auto pb-2 scroll-smooth snap-x snap-mandatory"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {displayDeals.map((product) => {
            const isAdded = addedItemIds.has(product.id);
            const isOutOfStock = product.stockQuantity <= 0;

            return (
              <div
                key={product.id}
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
                className={`w-[196px] sm:w-[224px] shrink-0 snap-start p-3 flex flex-col justify-between ${cardSurface} ${cardInteractive(true)}`}
              >
                <div className="relative w-full aspect-square bg-white rounded-[12px] overflow-hidden flex items-center justify-center">
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className={cardMediaImage}
                      loading="lazy"
                    />
                  ) : (
                    <div className={cardMediaFallback}>
                      <ShoppingBag className="w-8 h-8" aria-hidden="true" />
                    </div>
                  )}

                  {!isOutOfStock && (
                    <button
                      type="button"
                      onClick={(e) => handleQuickAdd(e, product)}
                      onKeyDown={(e) => e.stopPropagation()}
                      className={`absolute top-2 right-2 z-10 ${cardIconButton} ${isAdded ? '!bg-[#10803F]' : ''}`}
                      title="Quick add to bag"
                      aria-label={isAdded ? `${product.name} added to bag` : `Add ${product.name} to bag`}
                    >
                      {isAdded ? <Check className="w-[18px] h-[18px]" /> : <Plus className="w-[18px] h-[18px]" />}
                    </button>
                  )}

                  {product.brand && (
                    <div className="absolute bottom-2 left-2 right-2">
                      <span className={cardChip}>{product.brand}</span>
                    </div>
                  )}
                </div>

                <div className="mt-2.5 flex-1 flex flex-col justify-between text-left">
                  <h3 className={`${cardTitle} min-h-[2.75em]`}>
                    {product.name}
                  </h3>

                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className={`${cardPrice} tabular-nums`}>
                      {formatUGX(product.price)}
                    </div>
                    <span className={`text-[12px] font-semibold ${isOutOfStock ? 'text-[#D21F2B]' : 'text-[#5E6168]'}`}>
                      {isOutOfStock ? 'Sold out' : `${product.stockQuantity} in stock`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
