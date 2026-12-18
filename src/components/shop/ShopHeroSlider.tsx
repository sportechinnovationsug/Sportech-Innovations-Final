import React, { useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, ArrowRight, Trophy } from 'lucide-react';
import {
  shopSiteContentService,
  HeroAdvertSlide,
  AdvertTheme,
  DEFAULT_HERO_ADVERTS,
} from '../../services/shop/shopSiteContent';
import { SportCategory } from '../../types';
import { SportechShopLogo } from '../SportechShopLogo';

interface ShopHeroSliderProps {
  onNavigateToCatalog: (sport?: SportCategory) => void;
  onSelectDealProduct?: (dealName: string) => void;
}

export const ShopHeroSlider: React.FC<ShopHeroSliderProps> = ({
  onNavigateToCatalog,
  onSelectDealProduct,
}) => {
  const [advertsConfig, setAdvertsConfig] = useState(() => {
    const home = shopSiteContentService.getSiteContent().home;
    return home.heroAdverts || DEFAULT_HERO_ADVERTS;
  });

  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    const handleUpdate = () => {
      const home = shopSiteContentService.getSiteContent().home;
      if (home.heroAdverts) {
        setAdvertsConfig(home.heroAdverts);
      }
    };
    window.addEventListener('sportech_shop_site_content_updated', handleUpdate);
    return () => window.removeEventListener('sportech_shop_site_content_updated', handleUpdate);
  }, []);

  const slides: HeroAdvertSlide[] = (
    advertsConfig?.slides?.length ? advertsConfig.slides : DEFAULT_HERO_ADVERTS.slides
  ).filter((s) => s.isActive !== false);

  const autoplaySpeed = advertsConfig?.autoplaySpeedMs || 4500;

  useEffect(() => {
    if (isPaused || slides.length <= 1) return;
    const interval = setInterval(() => {
      setCurrentSlideIndex((prev) => (prev + 1) % slides.length);
    }, autoplaySpeed);

    return () => clearInterval(interval);
  }, [isPaused, slides.length, autoplaySpeed]);

  if (advertsConfig?.isActive === false || slides.length === 0) {
    return null;
  }

  const currentSlide = slides[currentSlideIndex % slides.length] || slides[0];

  const handleNext = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentSlideIndex((prev) => (prev + 1) % slides.length);
  };

  const handlePrev = (e: React.MouseEvent) => {
    e.stopPropagation();
    setCurrentSlideIndex((prev) => (prev - 1 + slides.length) % slides.length);
  };

  const handleAction = () => {
    if (onSelectDealProduct && currentSlide.productPillText) {
      onSelectDealProduct(currentSlide.productPillText);
    }
    onNavigateToCatalog(currentSlide.sportCategory as SportCategory);
  };

  const getThemeStyling = (theme: AdvertTheme) => {
    switch (theme) {
      case 'athletic_red':
        return {
          accentGradient: 'from-red-600 to-red-800',
          badgeBg: 'bg-red-600',
          scheduleTimeColor: 'text-red-300',
          indicatorActive: 'bg-red-500',
        };
      case 'monochrome_dark':
        return {
          accentGradient: 'from-slate-800 to-[#0F172A]',
          badgeBg: 'bg-[#245BFF]',
          scheduleTimeColor: 'text-slate-200',
          indicatorActive: 'bg-[#245BFF]',
        };
      case 'black_blue':
      case 'vivid_blue':
      default:
        return {
          accentGradient: 'from-[#245BFF] to-[#1238C7]',
          badgeBg: 'bg-[#245BFF]',
          scheduleTimeColor: 'text-blue-300',
          indicatorActive: 'bg-[#245BFF]',
        };
    }
  };

  const themeStyle = getThemeStyling(currentSlide.theme);

  return (
    <div
      className="relative w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mt-4 mb-6"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="relative overflow-hidden rounded-2xl shadow-lg bg-[#0F172A] border border-slate-800 min-h-[320px] sm:min-h-[360px] flex flex-col justify-center">
        <div
          className={`absolute top-0 right-0 bottom-0 w-full sm:w-[58%] bg-gradient-to-br ${themeStyle.accentGradient} transition-all duration-700`}
          style={{
            clipPath: 'polygon(14% 0, 100% 0, 100% 100%, 0% 100%)',
          }}
        />
        <div className="hidden sm:block absolute top-0 left-0 bottom-0 w-[50%] bg-[#0F172A] z-0" />

        <div className="relative z-10 grid grid-cols-1 sm:grid-cols-12 items-center h-full p-6 sm:p-9 lg:p-10 gap-6">
          <div className="sm:col-span-7 lg:col-span-6 space-y-3.5 text-left">
            <div className="flex flex-wrap items-center gap-4">
              <SportechShopLogo variant="dark" size="sm" showBorder={false} />
              <span
                className={`${themeStyle.badgeBg} text-white font-bold text-[10px] px-2.5 py-0.5 rounded uppercase tracking-wider`}
              >
                {currentSlide.badgeTag}
              </span>
            </div>

            <div className="space-y-1">
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-black text-white tracking-tight leading-tight">
                {currentSlide.headlineTitle}
              </h1>
              <p className="text-base sm:text-xl text-slate-200 font-semibold tracking-tight">
                {currentSlide.headlineSubtitle}
              </p>
            </div>

            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white font-mono">
              <span>{currentSlide.scheduleDate}</span>
              <span className={themeStyle.scheduleTimeColor}>{currentSlide.scheduleTime}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleAction}
                className="bg-white hover:bg-stone-100 text-[#0F172A] font-bold text-xs sm:text-sm px-4 sm:px-5 py-2.5 rounded-xl shadow-md transition-colors cursor-pointer"
              >
                {currentSlide.productPillText}
              </button>
              <span className="text-[11px] text-white/70">{currentSlide.tcsText}</span>
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={handleAction}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-white hover:text-blue-200 transition-colors cursor-pointer group"
              >
                <span className="underline underline-offset-4">{currentSlide.discoverLinkText}</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </button>
            </div>
          </div>

          <div className="sm:col-span-5 lg:col-span-6 flex items-center justify-center relative">
            <div
              className="relative w-full max-w-sm sm:max-w-md aspect-[4/3] rounded-2xl overflow-hidden shadow-xl border border-white/20 bg-slate-900 group cursor-pointer"
              onClick={handleAction}
            >
              {currentSlide.visualImage ? (
                <img
                  src={currentSlide.visualImage}
                  alt={currentSlide.headlineTitle}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
              ) : (
                <div className="w-full h-full bg-gradient-to-br from-slate-800 via-slate-900 to-blue-950 flex items-center justify-center">
                  <Trophy className="w-12 h-12 text-blue-300/60" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent" />

              {currentSlide.visualBadge && (
                <div className="absolute top-3 right-3 bg-black/80 text-white border border-white/20 px-2.5 py-1 rounded-lg text-right">
                  <div className="text-[10px] font-bold tracking-wider flex items-center gap-1">
                    <Trophy className="w-3 h-3 text-[#245BFF]" />
                    <span>{currentSlide.visualBadge}</span>
                  </div>
                  {currentSlide.visualBadgeSubtitle && (
                    <div className="text-[9px] text-slate-300">{currentSlide.visualBadgeSubtitle}</div>
                  )}
                </div>
              )}

              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-white text-[11px] font-semibold">
                <span>{currentSlide.discoverLinkText || 'Browse Catalog'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handlePrev}
          className="absolute left-2 sm:left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg flex items-center justify-center cursor-pointer z-20 transition-colors"
          aria-label="Previous advert"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={handleNext}
          className="absolute right-2 sm:right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/90 hover:bg-white text-slate-900 shadow-lg flex items-center justify-center cursor-pointer z-20 transition-colors"
          aria-label="Next advert"
        >
          <ChevronRight className="w-5 h-5" />
        </button>

        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-black/50 border border-white/15">
          {slides.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => setCurrentSlideIndex(idx)}
              className={`transition-all duration-300 rounded-full cursor-pointer ${
                idx === currentSlideIndex ? `w-5 h-1.5 ${themeStyle.indicatorActive}` : 'w-1.5 h-1.5 bg-white/40'
              }`}
              aria-label={`Jump to slide ${idx + 1}`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
