import React, { useEffect, useState } from 'react';
import { ArrowRight, ShoppingBag } from 'lucide-react';
import { useAccountRules } from '../../hooks/useAccountRules';
import { formatUGX } from '../../services/shop/shopFormat';
import { fittingProducts, productsOnSale, type ShopItem } from '../../services/fitness/shopEquipment';
import { cardInteractiveWithin, cardStretchedButton, cardSurface } from '../common/cardStyles';

/** Piece F16b: equipment that the Shop has now. Shows nothing when it has none, and nothing to a child, who cannot order. */
export const FitnessShopLinks: React.FC<{ things: string[]; onOpen: (productId: string) => void }> = ({ things, onOpen }) => {
  const { isChild } = useAccountRules();
  const [items, setItems] = useState<ShopItem[]>([]);
  const key = things.join(',');
  useEffect(() => {
    setItems([]);
    if (!key) return;
    let left = false;
    productsOnSale()
      .then((all) => !left && setItems(fittingProducts([key], all)))
      .catch(() => undefined); // The page is complete without these links.
    return () => { left = true; };
  }, [key]);
  if (isChild || items.length === 0) return null;
  return (
    <section aria-label="Equipment in Sportech Shop" className="space-y-3">
      <div>
        <h3 className="flex items-center gap-2 text-[18px] font-extrabold sm:text-[20px]"><ShoppingBag className="h-5 w-5 shrink-0 text-[#245BFF]" aria-hidden="true" />Equipment in Sportech Shop</h3>
        <p className="mt-0.5 text-[14px] text-[#5E6168]">Do you have it already? Then you do not need to buy it.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((p) => (
          <li key={p.id} className={`${cardSurface} ${cardInteractiveWithin()} flex items-center gap-3 p-3`}>
            <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-[12px] bg-[#EEF2FF] text-[#245BFF]">
              {p.imageUrl ? <img src={p.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <ShoppingBag className="h-6 w-6" aria-hidden="true" />}
            </span>
            <div className="min-w-0 flex-1">
              <h4 className=" wrap-break-word break-words text-[15px] font-bold leading-snug"><button type="button" data-card-target onClick={() => onOpen(p.id)} className={cardStretchedButton}>{p.name}</button></h4>
              <p className="text-[14px] text-[#5E6168]">{formatUGX(p.price)}</p>
            </div>
            <ArrowRight className="h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" />
          </li>
        ))}
      </ul>
    </section>
  );
};
