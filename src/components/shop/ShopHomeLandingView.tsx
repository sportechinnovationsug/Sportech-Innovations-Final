import React, { useState, useEffect } from 'react';
import {
  ArrowRight,
  ShieldCheck,
  Truck,
  MapPin,
  PhoneCall,
  ShoppingBag,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  Compass,
  PackageCheck,
} from 'lucide-react';
import {
  ShopProduct,
  SportCategory,
  ProductSegment,
  ShopHelpTab,
  ShopActiveScreen,
} from '../../types';
import {
  shopSiteContentService,
  HomePageContent,
  DEFAULT_HOME_CONTENT,
} from '../../services/shop/shopSiteContent';
import { formatUGX } from '../../services/shop/shopFormat';
import { SEGMENTS_LIST, SPORTS_LIST } from '../../data/shopData';
import { PageHeroBanner } from '../common/PageHeroBanner';
import { SportechShopLogo } from '../SportechShopLogo';
import { ShopHeroSlider } from './ShopHeroSlider';
import { ShopDealsSection } from './ShopDealsSection';
import { ShopProductCard } from './ShopProductCard';
import { ShopSportIcon } from './ShopSportIcon';
import shopHeroBackdropDefault from '../../assets/images/sportech_shop_hero_1797236075900.jpg';

interface ShopHomeLandingViewProps {
  products: ShopProduct[];
  onSelectProduct: (p: ShopProduct) => void;
  onNavigateToCatalog: (sport?: SportCategory) => void;
  onSelectSegment?: (segment: ProductSegment) => void;
  onNavigateToScreen?: (screen: ShopActiveScreen) => void;
  onNavigateToHelp: (tab?: ShopHelpTab) => void;
  belowHeroSlot?: React.ReactNode;
}

const SEGMENT_SHOWCASE_IMAGES: Record<string, string> = {
  match_equipment: '/assets/shop/product_football_boots_1792492062727.jpg',
  training_gear: '/assets/shop/product_training_gear_1792496133586.jpg',
  off_pitch_wear: '/assets/shop/product_athlete_tracksuit_1792496133674.jpg',
  recovery_gear: '/assets/shop/product_basketball_court_1792496132627.jpg',
  other: '/assets/shop/product_gym_accessories_1792496678775.jpg',
};

function resolveSafeShopHeroUrl(candidate?: string): string {
  const trimmed = (candidate || '').trim();
  if (
    trimmed &&
    !trimmed.includes('hero_warm_white') &&
    (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/'))
  ) {
    return trimmed;
  }
  return shopHeroBackdropDefault;
}

export const ShopHomeLandingView: React.FC<ShopHomeLandingViewProps> = ({
  products,
  onSelectProduct,
  onNavigateToCatalog,
  onSelectSegment,
  onNavigateToScreen,
  onNavigateToHelp,
  belowHeroSlot,
}) => {
  const [homeContent, setHomeContent] = useState<HomePageContent>(
    () => shopSiteContentService.getSiteContent().home
  );

  useEffect(() => {
    const handleUpdate = () => {
      setHomeContent(shopSiteContentService.getSiteContent().home);
    };
    window.addEventListener('sportech_shop_site_content_updated', handleUpdate);
    shopSiteContentService
      .syncFromFirestore()
      .then((c) => {
        if (c && c.home) setHomeContent(c.home);
      })
      .catch(() => {});
    return () => window.removeEventListener('sportech_shop_site_content_updated', handleUpdate);
  }, []);

  const heroEyebrow =
    (homeContent?.hero?.kicker || '').trim() || DEFAULT_HOME_CONTENT.hero.kicker;
  const heroTitle =
    [homeContent?.hero?.title, homeContent?.hero?.titleGradient]
      .filter((part) => Boolean(part && part.trim()))
      .join(' ')
      .trim() || DEFAULT_HOME_CONTENT.hero.title;
  const heroSubtitle =
    (homeContent?.hero?.subtitle || '').trim() || DEFAULT_HOME_CONTENT.hero.subtitle;
  const heroImageUrl = resolveSafeShopHeroUrl(homeContent?.hero?.heroBackdropUrl);

  const primaryCtaLabel =
    (homeContent?.hero?.primaryButtonText || '').trim() ||
    DEFAULT_HOME_CONTENT.hero.primaryButtonText;
  const secondaryCtaLabel =
    (homeContent?.hero?.secondaryButtonText || '').trim() ||
    DEFAULT_HOME_CONTENT.hero.secondaryButtonText;
  const trackOrderCtaLabel =
    (homeContent?.hero?.trackOrderButtonText || '').trim() ||
    DEFAULT_HOME_CONTENT.hero.trackOrderButtonText;

  const sampleProducts = products.filter((p) => p.isActive).slice(0, 8);

  const configuredDisciplines = homeContent?.disciplinesSection?.disciplines;
  const disciplinesPool =
    Array.isArray(configuredDisciplines) && configuredDisciplines.length > 0
      ? configuredDisciplines
      : DEFAULT_HOME_CONTENT.disciplinesSection.disciplines;
  const disabledDisciplineIds = new Set(
    disciplinesPool.filter((d) => d && d.isActive === false).map((d) => d.id)
  );
  const baseActiveDisciplines = disciplinesPool.filter((d) => d && d.isActive !== false);
  const existingDisciplineIds = new Set(baseActiveDisciplines.map((d) => d.id));
  const extraCatalogDisciplines = SPORTS_LIST.filter(
    (sp) => !existingDisciplineIds.has(sp.id) && !disabledDisciplineIds.has(sp.id)
  ).map((sp) => ({
    id: sp.id,
    name: sp.name,
    shortName: sp.name.split(' ')[0].replace('/', ''),
    icon: sp.icon,
    description: sp.description,
    badge: 'Catalog Track',
    isActive: true,
  }));
  const activeDisciplines = [...baseActiveDisciplines, ...extraCatalogDisciplines];

  const configuredPillars = homeContent?.whyChooseSection?.pillars;
  const activePillars =
    Array.isArray(configuredPillars) && configuredPillars.length > 0
      ? configuredPillars
      : DEFAULT_HOME_CONTENT.whyChooseSection.pillars;

  const showcaseRanges = SEGMENTS_LIST;
  const [activeRangeIndex, setActiveRangeIndex] = useState(1);

  const totalDisciplines = activeDisciplines.length;
  const disciplineCarouselDurationSeconds = Math.max(26, totalDisciplines * 4.5);

  const supportKicker =
    (homeContent?.supportCallout?.kicker || '').trim() ||
    DEFAULT_HOME_CONTENT.supportCallout.kicker;
  const supportTitle =
    (homeContent?.supportCallout?.title || '').trim() ||
    DEFAULT_HOME_CONTENT.supportCallout.title;
  const supportDescription =
    (homeContent?.supportCallout?.description || '').trim() ||
    DEFAULT_HOME_CONTENT.supportCallout.description;

  const handleOpenRange = (segmentId: ProductSegment) => {
    if (onSelectSegment) {
      onSelectSegment(segmentId);
    } else {
      onNavigateToCatalog();
    }
  };

  return (
    <div className="bg-[#FAF8F5] text-slate-900 overflow-x-clip">
      {/* 1. OPENING SINGLE-IMAGE CENTERED HERO BANNER (Consistent with Sportech Innovations, Education & Podcast) */}
      <PageHeroBanner
        variant="section"
        imageUrl={heroImageUrl}
        imageAlt={heroTitle}
        serviceLogo={
          <SportechShopLogo
            variant="dark"
            size="md"
            format="icon-only"
            showBorder={false}
            className="drop-shadow-[0_4px_16px_rgba(12,20,39,0.75)]"
          />
        }
        eyebrow={heroEyebrow}
        title={heroTitle}
        subtitle={heroSubtitle}
      />

      {belowHeroSlot}

      {/* 2. EDITORIAL STOREFRONT ACTION BAR */}
      <section className="bg-white border-b border-stone-200 py-4 sm:py-5">
        <div className="max-w-7xl mx-auto px-4 sm:px-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="text-left space-y-0.5">
            <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#245BFF]">
              {homeContent?.hero?.kickerLocation?.trim() || 'Official Equipment Storefront'}
            </div>
            <p className="text-xs sm:text-sm text-slate-600 font-medium">
              Verified Athletic Gear · Live UGX Pricing · Courier Delivery &amp; Station Pickup
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigateToCatalog()}
              className="px-5 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors shadow-xs cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{primaryCtaLabel}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() =>
                onNavigateToScreen ? onNavigateToScreen('disciplines') : onNavigateToCatalog()
              }
              className="px-4 py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-stone-100 border border-stone-200 text-slate-800 font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Compass className="w-4 h-4 text-[#245BFF] shrink-0" />
              <span>{secondaryCtaLabel}</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateToHelp('track')}
              className="px-4 py-2.5 rounded-xl bg-slate-950 hover:bg-[#245BFF] text-white font-semibold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <PackageCheck className="w-4 h-4 shrink-0" />
              <span>{trackOrderCtaLabel}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 3. WARM GRADIENT MESH STOREFRONT BODY */}
      <div className="relative">
        <div className="absolute top-0 left-0 right-0 h-[520px] sm:h-[620px] overflow-hidden pointer-events-none">
          <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-full max-w-[1000px] h-[420px] bg-linear-to-tr from-amber-100/50 via-blue-100/40 to-sky-100/30 rounded-full blur-[110px] pointer-events-none" />
          <div className="absolute top-20 left-6 w-48 sm:w-80 h-48 sm:h-80 bg-blue-100/40 rounded-full blur-[90px] pointer-events-none" />
          <div className="absolute top-28 right-6 w-48 sm:w-80 h-48 sm:h-80 bg-amber-100/35 rounded-full blur-[90px] pointer-events-none" />
        </div>

        <div className="relative z-10 space-y-12 sm:space-y-16 py-8 sm:py-12 pb-16">
          {/* CMS HERO ADVERTS SLIDER (Shown when enabled in Shop Admin CMS) */}
          <ShopHeroSlider
            onNavigateToCatalog={onNavigateToCatalog}
            onSelectDealProduct={(dealName) => {
              const match = products.find((p) =>
                p.name.toLowerCase().includes(dealName.toLowerCase().slice(0, 12))
              );
              if (match) onSelectProduct(match);
            }}
          />

          {/* FEATURED PRODUCTS COBALT CAROUSEL (Shown when active products exist) */}
          <ShopDealsSection
            products={products}
            onSelectProduct={onSelectProduct}
            onNavigateToCatalog={onNavigateToCatalog}
          />

          {/* 4. CURATED EQUIPMENT RANGES — 5-CARD STEPPED COVERFLOW SHOWCASE */}
          <section className="bg-white border-y border-stone-200 py-12 sm:py-16 overflow-x-clip">
            <div className="max-w-7xl mx-auto px-4 sm:px-8 space-y-8">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div className="text-left space-y-1.5">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#245BFF]">
                    Equipment Ranges
                  </p>
                  <h2 className="text-xl sm:text-3xl font-extrabold text-slate-950 tracking-tight text-balance">
                    Gear Engineered for Every Phase of Play
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-600 max-w-2xl">
                    Explore matchday footwear and balls, field conditioning hardware, team travel apparel, recovery tools, and athlete accessories.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateToCatalog()}
                  className="self-start sm:self-auto px-4 py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-stone-100 border border-stone-200 text-slate-800 text-xs font-bold uppercase tracking-wider inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>Browse Full Catalog</span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#245BFF]" />
                </button>
              </div>

              {/* Desktop / Tablet Stepped Overlapping Coverflow Deck (5 cards centered, smoothly slides on click) */}
              {showcaseRanges.length > 0 && (() => {
                const totalRanges = showcaseRanges.length;
                const safeCenter = ((activeRangeIndex % totalRanges) + totalRanges) % totalRanges;
                const half = Math.floor(totalRanges / 2);

                return (
                  <div className="space-y-6">
                    <div
                      aria-roledescription="carousel"
                      aria-label="Gear Engineered for Every Phase of Play"
                      className="hidden md:block relative h-[450px] lg:h-[520px] select-none [--deck-step:152px] lg:[--deck-step:200px] xl:[--deck-step:228px]"
                    >
                      {showcaseRanges.map((segment, itemIndex) => {
                        let offset = itemIndex - safeCenter;
                        if (offset > half) offset -= totalRanges;
                        if (offset < -half) offset += totalRanges;

                        const absOffset = Math.abs(offset);
                        const isCenter = offset === 0;
                        const isFlank = absOffset === 1;
                        const isOuter = absOffset === 2;
                        const isVisible = absOffset <= 2;

                        const previewImg = SEGMENT_SHOWCASE_IMAGES[segment.id];
                        const matchingCount = products.filter(
                          (p) => p.isActive && p.segment === segment.id
                        ).length;

                        const xShiftExpr = isCenter
                          ? '0px'
                          : isFlank
                          ? `calc(var(--deck-step) * ${offset})`
                          : `calc(var(--deck-step) * ${offset > 0 ? 1.85 : -1.85})`;
                        const scale = isCenter ? 1 : isFlank ? 0.84 : isOuter ? 0.68 : 0.55;
                        const zIndex = isCenter ? 30 : isFlank ? 20 : isOuter ? 10 : 0;

                        const activateSlide = () => {
                          if (isCenter) {
                            handleOpenRange(segment.id);
                          } else {
                            setActiveRangeIndex(itemIndex);
                          }
                        };

                        return (
                          <article
                            key={segment.id}
                            aria-hidden={!isVisible}
                            // Mouse and touch: a click anywhere on the slide. Keyboard and screen
                            // readers use the real button on the title below (task 9.8d).
                            onClick={activateSlide}
                            style={{
                              transform: `translate3d(calc(-50% + ${xShiftExpr}), -50%, 0) scale(${scale})`,
                              zIndex,
                              opacity: isVisible ? 1 : 0,
                              pointerEvents: isVisible ? 'auto' : 'none',
                            }}
                            className={`group absolute left-1/2 top-1/2 w-[270px] lg:w-[335px] xl:w-[360px] h-[430px] lg:h-[500px] rounded-[24px] overflow-hidden bg-[#0f172a] transition-[transform,filter,opacity,box-shadow] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer flex flex-col justify-end text-left will-change-transform has-[[data-card-target]:focus-visible]:ring-2 has-[[data-card-target]:focus-visible]:ring-[#245BFF] ${
                              isCenter
                                ? 'shadow-[0_28px_65px_-16px_rgba(15,23,42,0.58)] ring-1 ring-white/20 brightness-100'
                                : isFlank
                                ? 'shadow-[0_20px_48px_-14px_rgba(15,23,42,0.45)] brightness-[0.84] hover:brightness-95'
                                : 'shadow-[0_14px_36px_-12px_rgba(15,23,42,0.35)] brightness-[0.72] hover:brightness-90'
                            }`}
                          >
                            {previewImg && (
                              <img
                                src={previewImg}
                                alt={segment.name}
                                referrerPolicy="no-referrer"
                                loading="lazy"
                                className={`absolute inset-0 w-full h-full object-cover transition-transform duration-500 ${
                                  isCenter ? 'group-hover:scale-105' : 'group-hover:scale-[1.03]'
                                }`}
                              />
                            )}
                            <div
                              aria-hidden="true"
                              className={`absolute inset-0 transition-opacity duration-500 ${
                                isCenter
                                  ? 'bg-gradient-to-t from-slate-950/95 via-slate-950/48 to-slate-950/10'
                                  : 'bg-gradient-to-t from-slate-950/92 via-slate-950/38 to-slate-950/20'
                              }`}
                            />

                            <div className="relative z-10 p-6 lg:p-7">
                              <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/85 truncate drop-shadow-xs">
                                <span>{segment.badge}</span>
                                <span aria-hidden="true" className="text-white/50">
                                  ·
                                </span>
                                <span className="tabular-nums">
                                  {matchingCount > 0 ? `${matchingCount} items` : 'Official Range'}
                                </span>
                              </div>

                              <h3 className="font-['Plus_Jakarta_Sans'] font-extrabold text-white tracking-tight leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)] mt-1 text-xl lg:text-2xl line-clamp-2">
                                <button
                                  type="button"
                                  data-card-target
                                  tabIndex={isVisible ? 0 : -1}
                                  aria-describedby={isCenter ? undefined : `${segment.id}-slide-hint`}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    activateSlide();
                                  }}
                                  className="text-left [font:inherit] [letter-spacing:inherit] text-inherit bg-transparent border-0 p-0 m-0 cursor-pointer focus:outline-none"
                                >
                                  {segment.name}
                                </button>
                              </h3>
                              {!isCenter && (
                                <span id={`${segment.id}-slide-hint`} className="sr-only">
                                  Shows this slide in the centre
                                </span>
                              )}

                              <div
                                className={`grid transition-[grid-template-rows,opacity,margin] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                  isCenter
                                    ? 'grid-rows-[1fr] opacity-100 mt-2'
                                    : 'grid-rows-[0fr] opacity-0 mt-0 pointer-events-none'
                                }`}
                              >
                                <div className="overflow-hidden">
                                  <p className="text-xs sm:text-[13px] text-white/85 leading-relaxed line-clamp-3 drop-shadow-xs">
                                    {segment.description}
                                  </p>
                                  <div className="mt-4 inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                                    <span>Explore range</span>
                                    <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform shrink-0" />
                                  </div>
                                </div>
                              </div>
                            </div>
                          </article>
                        );
                      })}
                    </div>

                    {/* Mobile Horizontal Sliding Track (< md) */}
                    <div className="md:hidden overflow-hidden rounded-[24px]">
                      <div
                        className="flex transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)]"
                        style={{ transform: `translate3d(-${safeCenter * 100}%, 0, 0)` }}
                      >
                        {showcaseRanges.map((segment) => {
                          const segImg = SEGMENT_SHOWCASE_IMAGES[segment.id];
                          const segCount = products.filter(
                            (p) => p.isActive && p.segment === segment.id
                          ).length;

                          return (
                            <article
                              key={segment.id}
                              onClick={() => handleOpenRange(segment.id)}
                              className="group relative h-[410px] w-full shrink-0 rounded-[24px] overflow-hidden bg-[#0f172a] shadow-[0_22px_50px_-14px_rgba(15,23,42,0.5)] flex flex-col justify-end text-left cursor-pointer"
                            >
                              {segImg && (
                                <img
                                  src={segImg}
                                  alt={segment.name}
                                  referrerPolicy="no-referrer"
                                  className="absolute inset-0 w-full h-full object-cover"
                                />
                              )}
                              <div
                                aria-hidden="true"
                                className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/48 to-slate-950/10"
                              />
                              <div className="relative z-10 p-6">
                                <div className="flex items-center gap-1.5 text-xs font-medium text-white/85">
                                  <span>{segment.badge}</span>
                                  <span aria-hidden="true" className="text-white/50">
                                    ·
                                  </span>
                                  <span className="tabular-nums">
                                    {segCount > 0 ? `${segCount} items` : 'Official Range'}
                                  </span>
                                </div>
                                <h3 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-white tracking-tight leading-snug mt-1">
                                  {segment.name}
                                </h3>
                                <p className="text-xs text-white/85 leading-relaxed line-clamp-3 mt-2">
                                  {segment.description}
                                </p>
                                <div className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-white">
                                  <span>Explore range</span>
                                  <ArrowRight className="w-4 h-4 shrink-0" />
                                </div>
                              </div>
                            </article>
                          );
                        })}
                      </div>
                    </div>

                    {/* Interactive Coverflow Navigation Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {showcaseRanges.map((seg, idx) => {
                          const isSelected = idx === safeCenter;
                          return (
                            <button
                              key={seg.id}
                              type="button"
                              onClick={() => setActiveRangeIndex(idx)}
                              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                                isSelected
                                  ? 'bg-slate-950 text-white'
                                  : 'bg-[#FAF8F5] hover:bg-stone-100 text-slate-700 border border-stone-200'
                              }`}
                            >
                              {seg.badge}
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setActiveRangeIndex(
                              (prev) => (prev - 1 + totalRanges) % totalRanges
                            )
                          }
                          aria-label="Previous equipment range"
                          className="w-9 h-9 rounded-xl bg-white hover:bg-[#EEF3FF] border border-stone-200 hover:border-blue-200 text-slate-700 hover:text-[#245BFF] flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setActiveRangeIndex((prev) => (prev + 1) % totalRanges)
                          }
                          aria-label="Next equipment range"
                          className="w-9 h-9 rounded-xl bg-white hover:bg-[#EEF3FF] border border-stone-200 hover:border-blue-200 text-slate-700 hover:text-[#245BFF] flex items-center justify-center transition-colors cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })()}
            </div>
          </section>

          {/* 5. SHOP BY SPORT DISCIPLINE — CONTINUOUS LEFT-TO-RIGHT CATALOG CAROUSEL */}
          {totalDisciplines > 0 && (
            <section className="max-w-7xl mx-auto px-4 sm:px-8 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 pb-3 border-b border-stone-200">
                <div className="text-left space-y-1">
                  <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#245BFF]">
                    Sports Disciplines
                  </p>
                  <h2 className="text-xl sm:text-2xl font-extrabold text-[#111111] tracking-tight">
                    {(homeContent?.disciplinesSection?.title || '').trim() ||
                      DEFAULT_HOME_CONTENT.disciplinesSection.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    {(homeContent?.disciplinesSection?.subtitle || '').trim() ||
                      DEFAULT_HOME_CONTENT.disciplinesSection.subtitle}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigateToCatalog()}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-slate-700 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0"
                >
                  <span>
                    {(homeContent?.disciplinesSection?.viewAllButtonText || '').trim() ||
                      DEFAULT_HOME_CONTENT.disciplinesSection.viewAllButtonText}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5 text-[#245BFF]" />
                </button>
              </div>

              <div
                aria-roledescription="carousel"
                aria-label="Shop by Sport Discipline Catalog Carousel"
                className="relative partner-marquee-viewport overflow-hidden py-1"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 left-0 w-6 sm:w-12 bg-linear-to-r from-[#FAF8F5] to-transparent z-20"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 right-0 w-6 sm:w-12 bg-linear-to-l from-[#FAF8F5] to-transparent z-20"
                />

                <div
                  className="partner-marquee-track-ltr items-stretch"
                  style={{
                    ['--marquee-duration' as string]: `${disciplineCarouselDurationSeconds}s`,
                  }}
                >
                  {[0, 1].map((copyIndex) => (
                    <div
                      key={copyIndex}
                      aria-hidden={copyIndex === 1}
                      className="flex items-stretch shrink-0 gap-5 pr-5"
                    >
                      {activeDisciplines.map((sport, idx) => {
                        const sportProducts = products.filter(
                          (p) => p.isActive && p.sport === sport.id
                        );
                        const previewCatalogItems = sportProducts.slice(0, 2);
                        const isDuplicate = copyIndex === 1;

                        return (
                          <article
                            key={`${copyIndex}-${sport.id}-${idx}`}
                            className="group relative w-[290px] sm:w-[340px] lg:w-[370px] shrink-0 bg-white rounded-2xl border border-stone-200 hover:border-[#245BFF] p-5 sm:p-6 shadow-xs hover:shadow-md transition-all duration-200 text-left flex flex-col justify-between gap-4 overflow-hidden"
                          >
                            <div className="space-y-3.5">
                              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#245BFF] truncate">
                                <span>{sport.badge || 'Discipline'}</span>
                                <span aria-hidden="true" className="text-slate-300">
                                  ·
                                </span>
                                <span className="text-slate-500 tabular-nums">
                                  {sportProducts.length > 0
                                    ? `${sportProducts.length} catalog ${
                                        sportProducts.length === 1 ? 'item' : 'items'
                                      }`
                                    : sport.shortName || sport.name}
                                </span>
                              </div>

                              <div
                                onClick={() => onNavigateToCatalog(sport.id as SportCategory)}
                                className="flex items-start gap-3.5 cursor-pointer"
                              >
                                <div className="w-11 h-11 rounded-xl bg-[#245BFF] text-white flex items-center justify-center shrink-0">
                                  <ShopSportIcon sportId={sport.id} size="lg" />
                                </div>
                                <div className="space-y-1 min-w-0">
                                  <h3 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-[#245BFF] transition-colors line-clamp-1">
                                    {sport.name}
                                  </h3>
                                  {sport.description && (
                                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                                      {sport.description}
                                    </p>
                                  )}
                                </div>
                              </div>

                              {previewCatalogItems.length > 0 && (
                                <div className="pt-2.5 border-t border-stone-100 space-y-1.5">
                                  {previewCatalogItems.map((prod) => (
                                    <button
                                      key={prod.id}
                                      type="button"
                                      tabIndex={isDuplicate ? -1 : undefined}
                                      onClick={() => onSelectProduct(prod)}
                                      className="w-full flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl bg-[#FAF8F5] hover:bg-[#EEF3FF] border border-stone-200/70 hover:border-blue-200 transition-colors text-left cursor-pointer"
                                    >
                                      <span className="flex items-center gap-2 min-w-0">
                                        {prod.imageUrl ? (
                                          <img
                                            src={prod.imageUrl}
                                            alt={prod.name}
                                            referrerPolicy="no-referrer"
                                            className="w-7 h-7 rounded-lg object-cover shrink-0 bg-slate-100"
                                          />
                                        ) : (
                                          <span className="w-7 h-7 rounded-lg bg-white border border-stone-200 flex items-center justify-center shrink-0">
                                            <ShoppingBag className="w-3.5 h-3.5 text-[#245BFF]" />
                                          </span>
                                        )}
                                        <span className="text-xs font-semibold text-slate-800 truncate">
                                          {prod.name}
                                        </span>
                                      </span>
                                      <span className="text-[11px] font-bold text-[#245BFF] tabular-nums whitespace-nowrap shrink-0">
                                        {formatUGX(prod.price)}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              )}
                            </div>

                            <button
                              type="button"
                              tabIndex={isDuplicate ? -1 : undefined}
                              onClick={() => onNavigateToCatalog(sport.id as SportCategory)}
                              className="w-full px-4 py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-[#245BFF] text-slate-700 hover:text-white border border-stone-200 hover:border-transparent text-xs font-bold uppercase tracking-wider flex items-center justify-between transition-colors cursor-pointer"
                            >
                              <span className="truncate">
                                Explore {sport.shortName || sport.name} Catalog
                              </span>
                              <ArrowRight className="w-4 h-4 shrink-0" />
                            </button>
                          </article>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* 6. FEATURED PRODUCTS CATALOG PREVIEW */}
          <section className="max-w-7xl mx-auto px-4 sm:px-8 pt-2">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-6 pb-3 border-b border-stone-200">
              <div className="text-left space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#245BFF]">
                  {(homeContent?.sampleGearSection?.badge || '').trim() ||
                    DEFAULT_HOME_CONTENT.sampleGearSection.badge}
                </p>
                <h2 className="text-xl sm:text-2xl font-extrabold text-slate-950 tracking-tight">
                  {(homeContent?.sampleGearSection?.title || '').trim() ||
                    DEFAULT_HOME_CONTENT.sampleGearSection.title}
                </h2>
                <p className="text-xs sm:text-sm text-slate-500">
                  {(homeContent?.sampleGearSection?.subtitle || '').trim() ||
                    DEFAULT_HOME_CONTENT.sampleGearSection.subtitle}
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigateToCatalog()}
                className="px-4 py-2 rounded-xl bg-white hover:bg-stone-100 border border-stone-200 text-slate-700 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap shrink-0"
              >
                <span>
                  {(homeContent?.sampleGearSection?.exploreButtonText || '').trim() ||
                    DEFAULT_HOME_CONTENT.sampleGearSection.exploreButtonText}
                </span>
                <ArrowRight className="w-3.5 h-3.5 text-[#245BFF]" />
              </button>
            </div>

            {sampleProducts.length === 0 ? (
              <div className="p-8 sm:p-10 rounded-2xl bg-white border border-stone-200 flex flex-col md:flex-row items-center justify-between gap-6 text-left shadow-xs">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-xl bg-[#EEF3FF] text-[#245BFF] flex items-center justify-center shrink-0">
                    <ShoppingBag className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base sm:text-lg font-bold text-slate-900">
                      Catalog Ready for Live Equipment Drops
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-500 max-w-xl leading-relaxed">
                      Store inventory added in the Sportech Shop Admin Console appears here automatically. Browse discipline standards or contact our desk for custom team orders.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 shrink-0 self-start md:self-center">
                  <button
                    type="button"
                    onClick={() => onNavigateToCatalog()}
                    className="px-5 py-2.5 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold text-xs uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Open Catalog
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigateToScreen ? onNavigateToScreen('contact') : onNavigateToHelp('message')
                    }
                    className="px-4 py-2.5 rounded-xl bg-[#FAF8F5] hover:bg-stone-100 border border-stone-200 text-slate-800 font-bold text-xs uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap"
                  >
                    Team Inquiry
                  </button>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {sampleProducts.map((product) => (
                  <ShopProductCard
                    key={product.id}
                    product={product}
                    onSelectProduct={onSelectProduct}
                  />
                ))}
              </div>
            )}
          </section>

          {/* 7. STORE STANDARDS & FULFILLMENT VALUE PILLARS */}
          {activePillars.length > 0 && (
            <section className="max-w-7xl mx-auto px-4 sm:px-8">
              <div className="bg-white rounded-2xl border border-stone-200 p-6 sm:p-10 shadow-xs">
                <div className="text-center max-w-2xl mx-auto space-y-2 mb-10">
                  <span className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#245BFF]">
                    {(homeContent?.whyChooseSection?.kicker || '').trim() ||
                      DEFAULT_HOME_CONTENT.whyChooseSection.kicker}
                  </span>
                  <h2 className="text-xl sm:text-3xl font-extrabold text-slate-950 tracking-tight text-balance">
                    {(homeContent?.whyChooseSection?.title || '').trim() ||
                      DEFAULT_HOME_CONTENT.whyChooseSection.title}
                  </h2>
                  <p className="text-xs sm:text-sm text-slate-500">
                    {(homeContent?.whyChooseSection?.subtitle || '').trim() ||
                      DEFAULT_HOME_CONTENT.whyChooseSection.subtitle}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {activePillars.map((pillar, idx) => (
                    <div
                      key={idx}
                      className="group p-6 rounded-2xl bg-[#FAF8F5] hover:bg-white border border-stone-200 hover:border-[#245BFF] transition-all duration-200 space-y-4 text-left"
                    >
                      <div
                        className={`w-11 h-11 rounded-xl flex items-center justify-center ${
                          idx === 0
                            ? 'bg-[#EEF3FF] text-[#245BFF]'
                            : idx === 1
                            ? 'bg-emerald-50 text-emerald-600'
                            : 'bg-amber-50 text-amber-600'
                        }`}
                      >
                        {idx === 0 ? (
                          <ShieldCheck className="w-5 h-5" />
                        ) : idx === 1 ? (
                          <Truck className="w-5 h-5" />
                        ) : (
                          <MapPin className="w-5 h-5" />
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <h3 className="text-base sm:text-lg font-bold text-slate-900 group-hover:text-[#245BFF] transition-colors">
                          {pillar.title}
                        </h3>
                        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                          {pillar.description}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </section>
          )}

          {/* 8. BOTTOM SUPPORT & ORDER TRACKING CALLOUT */}
          {supportTitle && (
            <section className="max-w-7xl mx-auto px-4 sm:px-8">
              <div className="bg-[#0F172A] text-white rounded-2xl p-6 sm:p-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6 border border-slate-800">
                <div className="space-y-2 text-left">
                  {supportKicker && (
                    <div className="inline-flex items-center gap-2 text-xs font-bold text-blue-300 uppercase tracking-wider">
                      <PhoneCall className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>{supportKicker}</span>
                    </div>
                  )}
                  <h3 className="text-lg sm:text-xl md:text-2xl font-bold text-white text-balance">
                    {supportTitle}
                  </h3>
                  {supportDescription && (
                    <p className="text-xs sm:text-sm text-slate-300 max-w-xl leading-relaxed">
                      {supportDescription}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onNavigateToHelp('track')}
                    className="px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-white text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {(homeContent?.supportCallout?.trackButtonText || '').trim() ||
                      DEFAULT_HOME_CONTENT.supportCallout.trackButtonText}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateToHelp('message')}
                    className="px-5 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold uppercase tracking-wider transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <span>
                      {(homeContent?.supportCallout?.whatsappButtonText || '').trim() ||
                        DEFAULT_HOME_CONTENT.supportCallout.whatsappButtonText}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                  </button>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>
    </div>
  );
};
