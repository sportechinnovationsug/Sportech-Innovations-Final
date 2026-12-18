import React, { useState, useEffect } from 'react';
import { Phone, ArrowRight, Sparkles } from 'lucide-react';
import {
  shopSiteContentService,
  TopBannerContent,
  DEFAULT_TOP_BANNER,
} from '../../services/shop/shopSiteContent';
import { sanitizeTelHref } from '../../utils/safeHelpers';

interface ShopTopBannerProps {
  onNavigateToCatalog: () => void;
  onCallForDeals?: () => void;
}

export const ShopTopBanner: React.FC<ShopTopBannerProps> = ({
  onNavigateToCatalog,
  onCallForDeals,
}) => {
  const [topBannerConfig, setTopBannerConfig] = useState<TopBannerContent>(() => {
    const home = shopSiteContentService.getSiteContent().home;
    return home.topBanner || DEFAULT_TOP_BANNER;
  });

  const [currentDealIndex, setCurrentDealIndex] = useState(0);
  const [fadeAnim, setFadeAnim] = useState(true);

  useEffect(() => {
    const handleUpdate = () => {
      const home = shopSiteContentService.getSiteContent().home;
      if (home.topBanner) {
        setTopBannerConfig(home.topBanner);
      }
    };
    window.addEventListener('sportech_shop_site_content_updated', handleUpdate);
    return () => window.removeEventListener('sportech_shop_site_content_updated', handleUpdate);
  }, []);

  const deals = topBannerConfig?.deals?.length ? topBannerConfig.deals : DEFAULT_TOP_BANNER.deals;

  useEffect(() => {
    if (deals.length <= 1) return;
    const timer = setInterval(() => {
      setFadeAnim(false);
      setTimeout(() => {
        setCurrentDealIndex((prev) => (prev + 1) % deals.length);
        setFadeAnim(true);
      }, 200);
    }, 3800);

    return () => clearInterval(timer);
  }, [deals.length]);

  if (topBannerConfig.isActive === false || deals.length === 0) {
    return null;
  }

  const activeDeal = deals[currentDealIndex % deals.length] || deals[0];
  const hotlineDisplay = (topBannerConfig.hotlineDisplay || '').trim();
  const hotlineNumber = (topBannerConfig.hotlineNumber || hotlineDisplay).trim();

  const handleCall = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (onCallForDeals) {
      onCallForDeals();
    } else if (hotlineNumber) {
      const telHref = sanitizeTelHref(hotlineNumber);
      if (telHref) {
        window.location.href = telHref;
      }
    }
  };

  return (
    <div className="w-full bg-[#0F172A] text-white border-b border-white/10 shrink-0 z-20">
      <div className="max-w-7xl mx-auto px-3 sm:px-5 h-9 flex items-center justify-between gap-2 overflow-hidden text-xs">
        <button
          type="button"
          onClick={onNavigateToCatalog}
          className="flex items-center gap-1.5 shrink-0 cursor-pointer text-left"
        >
          <span className="font-bold text-[10px] uppercase tracking-wider text-white bg-white/10 px-2 py-0.5 rounded flex items-center gap-1">
            <Sparkles className="w-2.5 h-2.5 text-[#245BFF]" />
            <span>DEALS</span>
          </span>
        </button>

        <button
          type="button"
          onClick={onNavigateToCatalog}
          className="flex-1 min-w-0 px-1 sm:px-2 cursor-pointer group flex items-center justify-center overflow-hidden"
          title="View equipment offers"
        >
          <div
            className={`flex items-center justify-center gap-2 whitespace-nowrap overflow-hidden text-ellipsis transition-opacity duration-200 ${
              fadeAnim ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {activeDeal.kicker && (
              <span className="bg-[#245BFF] text-white font-bold text-[10px] px-2 py-0.5 rounded uppercase tracking-wider shrink-0">
                {activeDeal.kicker}
              </span>
            )}
            <span className="text-[11px] font-medium text-slate-200 group-hover:text-white truncate max-w-[260px] sm:max-w-md md:max-w-lg">
              {activeDeal.headline}
            </span>
            {activeDeal.percentageCut && (
              <span className="text-[11px] font-bold text-white bg-red-600 px-1.5 py-0.5 rounded shrink-0 font-mono">
                {activeDeal.percentageCut}
              </span>
            )}
            <span className="hidden lg:inline-flex items-center gap-1 text-[11px] font-semibold text-blue-300 group-hover:text-white shrink-0">
              <span>{activeDeal.actionText || 'Shop'}</span>
              <ArrowRight className="w-3 h-3" />
            </span>
          </div>
        </button>

        <div className="flex items-center gap-2 shrink-0">
          {hotlineDisplay && (
            <button
              type="button"
              onClick={handleCall}
              className="hidden md:flex items-center gap-1 text-[11px] text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 px-2 py-0.5 rounded cursor-pointer transition-colors border border-white/10"
              title="Call Sportech Shop hotline"
            >
              <Phone className="w-2.5 h-2.5 text-[#245BFF]" />
              <span className="font-mono font-semibold">{hotlineDisplay}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onNavigateToCatalog}
            className="px-2.5 py-0.5 rounded bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-[10px] uppercase tracking-wider transition-colors flex items-center gap-1 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <span>{topBannerConfig.actionButtonText || 'Shop'}</span>
            <ArrowRight className="w-2.5 h-2.5" />
          </button>
        </div>
      </div>
    </div>
  );
};
