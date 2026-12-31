import React from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  ArrowRight,
  Plus,
  ShoppingBag,
  Truck,
  CheckCircle2,
  Flame,
  FileText,
  Trophy,
  ChevronRight,
  Zap,
} from 'lucide-react';
import { ShopProduct, SportCategory } from '../../types';
import { formatUGX } from '../../services/shop/shopFormat';
import { useAuth } from '../../context/AuthContext';
import { SportechShopLogo } from '../SportechShopLogo';

interface ShopAthleteDashboardProps {
  products: ShopProduct[];
  onSelectProduct: (product: ShopProduct) => void;
  onNavigateToCatalog: (sport?: SportCategory) => void;
  onOpenAddProduct: () => void;
  onNavigateToSchedule: () => void;
}

export const ShopAthleteDashboard: React.FC<ShopAthleteDashboardProps> = ({
  products,
  onSelectProduct,
  onNavigateToCatalog,
  onOpenAddProduct,
  onNavigateToSchedule,
}) => {
  const { user, profile, isAdmin } = useAuth();

  const athleteName = user?.displayName
    ? user.displayName.split(' ')[0]
    : profile?.displayName
    ? profile.displayName.split(' ')[0]
    : user?.email
    ? user.email.split('@')[0]
    : 'Athlete';

  const activeProducts = products.filter((p) => p.isActive);
  const featuredGear = activeProducts.slice(0, 2);
  const resourceGear = activeProducts.slice(2, 5);

  const today = new Date();
  const dayNames = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
  const daysOfWeek = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - today.getDay() + i);
    return {
      label: dayNames[d.getDay()],
      date: String(d.getDate()),
      isToday: d.toDateString() === today.toDateString(),
    };
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 xl:p-10 space-y-8 max-w-[1600px] mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-8">
          <div className="relative rounded-2xl overflow-hidden bg-gradient-to-r from-[#245BFF] via-[#1A4AE6] to-[#0F172A] p-6 sm:p-10 text-white shadow-md">
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-12 gap-6 items-center">
              <div className="sm:col-span-8 space-y-2.5 text-left">
                <div className="pb-1">
                  <SportechShopLogo variant="dark" size="sm" showBorder={false} />
                </div>
                <h1 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight uppercase text-white leading-tight">
                  Hi, {athleteName}!
                </h1>
                <p className="text-blue-100 text-xs sm:text-sm font-medium leading-relaxed max-w-md">
                  Welcome to your Sportech Shop Athlete Hub. Browse equipment, apparel, and scheduled courier dispatches configured in the Shop Admin.
                </p>

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onNavigateToCatalog()}
                    className="px-5 py-2.5 bg-white text-[#245BFF] hover:bg-blue-50 font-bold text-xs uppercase tracking-wider rounded-xl transition-colors cursor-pointer inline-flex items-center gap-2"
                  >
                    <span>Explore All Gear</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={onNavigateToSchedule}
                    className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white font-semibold text-xs rounded-xl transition-colors cursor-pointer"
                  >
                    Dispatch Schedule
                  </button>
                </div>
              </div>

              <div className="sm:col-span-4 flex justify-center sm:justify-end">
                <div className="relative w-24 h-24 sm:w-28 sm:h-28 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
                  <Trophy className="w-12 h-12 text-white" />
                  <span className="absolute -bottom-2 -right-2 w-8 h-8 rounded-xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-sm">
                    <Zap className="w-4 h-4" />
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base sm:text-lg md:text-xl font-bold text-[#111111]">
                Featured Equipment
              </h2>
              <button
                type="button"
                onClick={() => onNavigateToCatalog()}
                className="text-xs font-semibold text-[#245BFF] hover:underline cursor-pointer flex items-center gap-1"
              >
                <span>View all</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {featuredGear.map((prod) => (
                <div
                  key={prod.id}
                  onClick={() => onSelectProduct(prod)}
                  className="bg-white rounded-2xl border border-stone-200 p-4 flex flex-col justify-between hover:border-[#245BFF] hover:shadow-sm transition-all duration-200 cursor-pointer group text-left"
                >
                  <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#FAF8F5] mb-3.5 border border-stone-100 flex items-center justify-center">
                    {prod.imageUrl ? (
                      <img
                        src={prod.imageUrl}
                        alt={prod.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                      />
                    ) : (
                      <ShoppingBag className="w-8 h-8 text-slate-400" />
                    )}
                    <div className="absolute top-2 left-2 bg-white px-2 py-0.5 rounded text-[10px] font-bold text-slate-700 uppercase tracking-wider border border-stone-200">
                      {(prod.sportName || prod.sport || 'Gear').split('/')[0]}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <h3 className="font-bold text-[#111111] text-sm sm:text-base group-hover:text-[#245BFF] transition-colors wrap-break-word">
                      {prod.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 font-medium">
                      Range: {prod.segmentName}
                    </p>
                  </div>

                  <div className="mt-4 pt-3 border-t border-stone-100 space-y-2">
                    <div className="w-full bg-stone-100 h-1.5 rounded-full overflow-hidden">
                      <div
                        className="bg-[#245BFF] h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, (prod.stockQuantity / 25) * 100)}%`,
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-medium">
                      <span className="text-[#111111] font-semibold">
                        In Stock: {prod.stockQuantity} units
                      </span>
                      <span className="text-[#245BFF] font-bold tabular-nums">
                        {formatUGX(prod.price)}
                      </span>
                    </div>
                  </div>
                </div>
              ))}

              <div
                onClick={isAdmin ? onOpenAddProduct : () => onNavigateToCatalog()}
                className="bg-[#FAF8F5] rounded-2xl border-2 border-dashed border-stone-200 hover:border-[#245BFF] hover:bg-[#EEF3FF]/40 p-6 flex flex-col items-center justify-center text-center transition-all cursor-pointer group min-h-[240px]"
              >
                <div className="w-12 h-12 rounded-xl bg-white border border-stone-200 group-hover:border-[#245BFF] group-hover:bg-[#245BFF] text-[#245BFF] group-hover:text-white flex items-center justify-center transition-all mb-3">
                  {isAdmin ? <Plus className="w-5 h-5" /> : <ShoppingBag className="w-5 h-5" />}
                </div>
                <h3 className="font-bold text-sm text-[#111111] group-hover:text-[#245BFF] transition-colors">
                  {isAdmin ? 'Add New Equipment' : 'Browse Full Catalog'}
                </h3>
                <p className="text-xs text-slate-500 mt-1 max-w-[190px]">
                  {isAdmin
                    ? 'Create new product entry, set SKU, stock & pricing'
                    : 'Explore athletic gear across all sporting disciplines'}
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-base sm:text-lg md:text-xl font-bold text-[#111111]">
              Relevant Resources &amp; Gear
            </h2>

            {resourceGear.length === 0 ? (
              <div className="p-6 rounded-2xl bg-white border border-stone-200 text-center space-y-2">
                <p className="text-xs font-bold text-slate-800">Additional Resources &amp; Equipment</p>
                <p className="text-[11px] text-slate-500 max-w-sm mx-auto">
                  Additional sports equipment stocked in the Sportech Shop catalog will appear here.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
                {resourceGear.map((prod) => (
                  <div
                    key={prod.id}
                    onClick={() => onSelectProduct(prod)}
                    className="bg-white rounded-2xl border border-stone-200 p-4 hover:border-[#245BFF] hover:shadow-sm transition-all duration-200 cursor-pointer flex flex-col justify-between group text-left"
                  >
                    <div className="relative aspect-[4/3] rounded-xl overflow-hidden bg-[#FAF8F5] mb-3 border border-stone-100 flex items-center justify-center">
                      {prod.imageUrl ? (
                        <img
                          src={prod.imageUrl}
                          alt={prod.name}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-102 transition-transform duration-300"
                        />
                      ) : (
                        <ShoppingBag className="w-6 h-6 text-slate-400" />
                      )}
                      <div className="absolute top-2 right-2 bg-white px-2 py-0.5 rounded text-[10px] font-bold text-[#245BFF] border border-stone-200">
                        {formatUGX(prod.price)}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-bold text-[#111111] text-xs group-hover:text-[#245BFF] transition-colors wrap-break-word">
                        {prod.name}
                      </h3>
                      <ReadMore lines={2} className="text-[11px] text-slate-500 mt-1">
                        {prod.description}
                      </ReadMore>
                    </div>

                    <div className="mt-3 pt-2.5 border-t border-stone-100 flex items-center justify-between text-[11px]">
                      <span className="text-slate-400 font-mono">{prod.brand}</span>
                      <span className="text-[#245BFF] font-semibold group-hover:underline">
                        Inspect Specs
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="lg:col-span-4 space-y-6">
          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-[#111111]">Weekly Dispatch</h3>
              <span className="text-[11px] font-bold text-[#16803C] uppercase tracking-wider">
                Kampala Active
              </span>
            </div>

            <div className="grid grid-cols-7 gap-1.5 text-center">
              {daysOfWeek.map((d, idx) => (
                <div
                  key={idx}
                  className={`py-2 px-1 rounded-xl flex flex-col items-center transition-all ${
                    d.isToday
                      ? 'bg-[#245BFF] text-white font-bold'
                      : 'bg-[#FAF8F5] text-slate-600'
                  }`}
                >
                  <span className="text-[10px] font-semibold uppercase">{d.label}</span>
                  <span className="text-sm font-bold tabular-nums mt-0.5">{d.date}</span>
                </div>
              ))}
            </div>

            <div className="pt-2 text-xs text-slate-500 border-t border-stone-100 flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Truck className="w-3.5 h-3.5 text-[#245BFF]" />
                <span>Orders &amp; Pickup Schedule</span>
              </span>
              <button
                type="button"
                onClick={onNavigateToSchedule}
                className="text-[#245BFF] font-semibold hover:underline cursor-pointer"
              >
                View Orders
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3.5">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base text-[#111111]">Quick Actions</h3>
              <button
                type="button"
                onClick={onNavigateToSchedule}
                className="text-[11px] font-semibold text-[#245BFF] hover:underline cursor-pointer"
              >
                All Orders
              </button>
            </div>

            <div className="space-y-2.5 text-left">
              <div
                onClick={() => onNavigateToCatalog('football')}
                className="p-3 rounded-xl bg-[#FAF8F5] hover:bg-[#EEF3FF] border border-stone-200 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-100 text-[#245BFF] flex items-center justify-center shrink-0">
                    <Flame className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-[#111111] group-hover:text-[#245BFF] transition-colors">
                      Football Catalog
                    </h4>
                    <p className="text-[11px] text-slate-500">Browse stocked football gear</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#245BFF]" />
              </div>

              <div
                onClick={() => onNavigateToCatalog('running')}
                className="p-3 rounded-xl bg-[#FAF8F5] hover:bg-[#EEF3FF] border border-stone-200 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-[#245BFF] flex items-center justify-center shrink-0">
                    <FileText className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-[#111111] group-hover:text-[#245BFF] transition-colors">
                      Athletics &amp; Running
                    </h4>
                    <p className="text-[11px] text-slate-500">Browse running equipment</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#245BFF]" />
              </div>

              <div
                onClick={onNavigateToSchedule}
                className="p-3 rounded-xl bg-emerald-50/70 hover:bg-emerald-50 border border-emerald-200 transition-colors flex items-center justify-between gap-3 cursor-pointer group"
              >
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-emerald-100 text-[#16803C] flex items-center justify-center shrink-0">
                    <CheckCircle2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="font-bold text-xs text-[#111111] group-hover:text-[#16803C] transition-colors">
                      Order Fulfillment
                    </h4>
                    <p className="text-[11px] text-[#16803C] font-medium">View Order Status</p>
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[#16803C]" />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-stone-200 p-5 space-y-3.5 text-left">
            <h3 className="font-bold text-base text-[#111111]">Inventory Summary</h3>
            {activeProducts.length === 0 ? (
              <p className="text-xs text-slate-500">
                No products stocked yet. Inventory counts will update automatically as products are added.
              </p>
            ) : (
              <div className="space-y-3 text-xs">
                {[
                  { label: 'Football & Matchday', key: 'football' },
                  { label: 'Running & Athletics', key: 'running' },
                  { label: 'Basketball & Court', key: 'basketball' },
                ].map((cat) => {
                  const count = activeProducts.filter((p) => p.sport === cat.key).length;
                  const pct = Math.round((count / activeProducts.length) * 100);
                  return (
                    <div key={cat.key}>
                      <div className="flex justify-between text-slate-600 mb-1 font-medium">
                        <span>{cat.label}</span>
                        <span className="font-bold text-[#111111] tabular-nums">{count} items</span>
                      </div>
                      <div className="w-full bg-stone-100 h-2 rounded-full overflow-hidden">
                        <div className="bg-[#245BFF] h-full rounded-full" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
