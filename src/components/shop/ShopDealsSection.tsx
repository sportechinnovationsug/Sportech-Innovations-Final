import React, { useRef, useState } from 'react';
import { ArrowRight, Plus, Check, ChevronLeft, ChevronRight, ShoppingBag } from 'lucide-react';
import { ShopProduct, SportCategory } from '../../types';
import { useCart } from '../../context/CartContext';
import { formatUGX } from '../../services/shop/shopFormat';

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
                onClick={() => onSelectProduct(product)}
                className="w-[196px] sm:w-[224px] shrink-0 snap-start bg-white rounded-2xl p-3 text-slate-900 shadow-sm hover:shadow-xl transition-all duration-200 hover:-translate-y-0.5 flex flex-col justify-between cursor-pointer group border border-stone-200"
              >
                <div className="relative w-full aspect-square bg-[#FAF8F5] rounded-xl overflow-hidden flex items-center justify-center border border-stone-100">
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      loading="lazy"
                    />
                  ) : (
                    <ShoppingBag className="w-8 h-8 text-slate-400" />
                  )}

                  {!isOutOfStock && (
                    <button
                      type="button"
                      onClick={(e) => handleQuickAdd(e, product)}
                      className={`absolute top-2 right-2 w-8 h-8 rounded-full flex items-center justify-center shadow-md transition-colors cursor-pointer z-10 ${
                        isAdded ? 'bg-emerald-600 text-white' : 'bg-[#0F172A] hover:bg-[#245BFF] text-white'
                      }`}
                      title="Quick add to bag"
                      aria-label={`Add ${product.name} to bag`}
                    >
                      {isAdded ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                    </button>
                  )}

                  {product.brand && (
                    <div className="absolute bottom-1.5 left-1.5 bg-black/70 text-[10px] text-white font-semibold px-2 py-0.5 rounded">
                      {product.brand}
                    </div>
                  )}
                </div>

                <div className="mt-2.5 flex-1 flex flex-col justify-between text-left">
                  <h3 className="text-xs font-bold text-slate-900 leading-snug line-clamp-2 min-h-[2.2rem] group-hover:text-[#245BFF] transition-colors">
                    {product.name}
                  </h3>

                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <div className="font-bold text-sm text-slate-900 tabular-nums">
                      {formatUGX(product.price)}
                    </div>
                    <span className="text-[10px] font-semibold text-slate-500">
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
