import { useShopSports } from '../../hooks/useShopSports';
import React from 'react';
import { ArrowRight } from 'lucide-react';
import { SportCategory, ShopProduct } from '../../types';
import { SEGMENTS_LIST } from '../../data/shopData';
import { ShopSportIcon, getShopSportDisplayName } from './ShopSportIcon';

interface ShopDisciplineExplorerProps {
  products: ShopProduct[];
  onSelectSport: (sport: SportCategory) => void;
}

export const ShopDisciplineExplorer: React.FC<ShopDisciplineExplorerProps> = ({
  products,
  onSelectSport,
}) => {
  const ourShopSports = useShopSports();
  return (
    <div className="p-4 sm:p-8 space-y-8 max-w-[1600px] mx-auto">
      <div className="pb-4 border-b border-stone-200 text-left">
        <h1 className="text-2xl sm:text-3xl font-black text-slate-900 tracking-tight">
          Sports &amp; Equipment
        </h1>
        <p className="text-xs text-slate-500 mt-1 font-medium">
          Find match equipment, training gear and club kit for each sport.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 text-left">
        {ourShopSports.map((sport) => {
          const sportProducts = products.filter((p) => p.sport === sport.id && p.isActive);
          const displayName = getShopSportDisplayName(sport.id);

          return (
            <button
              type="button"
              key={sport.id}
              onClick={() => onSelectSport(sport.id)}
              className="bg-white rounded-2xl border border-stone-200 p-5 flex flex-col justify-between hover:border-[#245BFF] hover:shadow-md transition-all duration-200 cursor-pointer group text-left"
            >
              <div className="w-full">
                <div className="flex items-center justify-between mb-4">
                  <span className="w-11 h-11 rounded-xl bg-[#EEF3FF] text-[#245BFF] group-hover:bg-[#245BFF] group-hover:text-white flex items-center justify-center transition-all duration-200 shadow-2xs">
                    <ShopSportIcon sportId={sport.id} size="md" />
                  </span>
                  <span className="text-xs font-bold text-[#245BFF] tabular-nums bg-[#EEF3FF] px-2.5 py-1 rounded-full border border-blue-200/60">
                    {sportProducts.length} items
                  </span>
                </div>

                <h3 className="font-bold text-base text-slate-900 group-hover:text-[#245BFF] transition-colors tracking-tight">
                  {displayName}
                </h3>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">
                  {sport.description}
                </p>
              </div>

              <div className="mt-5 pt-3 border-t border-stone-100 w-full flex items-center justify-between text-xs">
                <span className="text-slate-400 font-medium">Equipment Catalog</span>
                <span className="text-[#245BFF] font-bold flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                  <span>Browse</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-stone-200 p-6 space-y-4 shadow-2xs text-left">
        <h2 className="text-base font-bold text-slate-900">
          Equipment Segmentation Framework
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {SEGMENTS_LIST.map((sg) => (
            <div key={sg.id} className="p-3.5 bg-[#FAF8F5] border border-stone-200/80 rounded-xl space-y-1">
              <span className="text-[10px] font-bold text-[#245BFF] uppercase tracking-wider block">
                {sg.badge}
              </span>
              <h4 className="font-bold text-xs text-slate-900">{sg.name}</h4>
              <p className="text-[11px] text-slate-500 leading-normal">{sg.description}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
