import React, { useEffect, useState } from 'react';
import { ReadMore } from '../common/ReadMore';
import {
  ArrowRight,
  Award,
  Building2,
  ChevronLeft,
  ChevronRight,
  Compass,
  GraduationCap,
  MonitorSmartphone,
  Newspaper,
  Users,
} from 'lucide-react';
import { InnovationsHeroSlide } from '../../types';
import { resolveInnovationsImage } from '../../utils/siteContent';
import { PageHeroBanner } from '../common/PageHeroBanner';
import { SportechInnovationsLogo } from '../SportechInnovationsLogo';

export interface VisualCarouselCardItem {
  id: string;
  title: string;
  caption?: string;
  metaLabel?: string;
  imageUrl?: string;
  fallbackKind?: 'hero' | 'devices' | 'education' | 'company' | 'events' | 'team' | 'community';
  badgeLabel?: string;
  badgeTone?: 'live' | 'beta' | 'soon';
  ctaLabel?: string;
  featured?: boolean;
  onAction?: () => void;
}

interface HeroVisualCarouselProps {
  slides?: InnovationsHeroSlide[];
  imageUrl?: string;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  serviceLogo?: React.ReactNode;
  onAction?: (slide: InnovationsHeroSlide) => void;
  secondaryCtaLabel?: string;
  onSecondaryAction?: () => void;
  autoPlayMs?: number;
  /** Optional buttons under the subtitle. */
  actions?: React.ReactNode;
}

export const HeroVisualCarousel: React.FC<HeroVisualCarouselProps> = ({
  slides = [],
  imageUrl,
  eyebrow,
  title,
  subtitle,
  serviceLogo,
  actions,
}) => {
  const primarySlide = slides[0];
  const resolvedImg = resolveInnovationsImage(imageUrl || primarySlide?.imageUrl, 'hero');
  const resolvedTitle = title?.trim() || primarySlide?.title || 'Sportech Innovations';
  const resolvedEyebrow = eyebrow?.trim() || primarySlide?.eyebrow;
  const resolvedSubtitle = subtitle?.trim() || primarySlide?.subtitle;

  return (
    <PageHeroBanner
      variant="full"
      imageUrl={resolvedImg}
      imageAlt={resolvedTitle}
      serviceLogo={
        serviceLogo !== undefined ? (
          serviceLogo
        ) : (
          <SportechInnovationsLogo
            variant="dark"
            size="md"
            showBorder={false}
            className="drop-shadow-[0_4px_16px_rgba(12,20,39,0.75)]"
          />
        )
      }
      eyebrow={resolvedEyebrow}
      title={resolvedTitle}
      subtitle={resolvedSubtitle}
      ariaLabel={resolvedTitle}
    >
      {actions}
    </PageHeroBanner>
  );
};

/** Icon shown on a card that has no picture yet (task 3.4). */
const FALLBACK_ICONS = {
  hero: Compass,
  devices: MonitorSmartphone,
  education: GraduationCap,
  company: Building2,
  events: Newspaper,
  team: Users,
  community: Award,
} as const;

interface CardVisualCarouselProps {
  items: VisualCarouselCardItem[];
  ariaLabel: string;
  aspectClass?: string;
}

export const CardVisualCarousel: React.FC<CardVisualCarouselProps> = ({
  items,
  ariaLabel,
  aspectClass = 'aspect-[16/10]',
}) => {
  const [startIndex, setStartIndex] = useState(0);
  const [perView, setPerView] = useState(3);

  useEffect(() => {
    const updatePerView = () => {
      if (typeof window === 'undefined') return;
      if (window.innerWidth < 640) setPerView(1);
      else if (window.innerWidth < 1024) setPerView(2);
      else setPerView(3);
    };
    updatePerView();
    window.addEventListener('resize', updatePerView);
    return () => window.removeEventListener('resize', updatePerView);
  }, []);

  const maxStart = Math.max(0, items.length - perView);

  useEffect(() => {
    if (startIndex > maxStart) {
      setStartIndex(maxStart);
    }
  }, [startIndex, maxStart]);

  if (items.length === 0) return null;

  const canPrev = startIndex > 0;
  const canNext = startIndex < maxStart;
  const visibleItems = items.slice(startIndex, startIndex + Math.min(perView, items.length));

  return (
    <div aria-roledescription="carousel" aria-label={ariaLabel} className="space-y-5">
      <div
        className={`grid gap-5 ${
          perView === 1 ? 'grid-cols-1' : perView === 2 ? 'grid-cols-2' : 'grid-cols-3'
        }`}
      >
        {visibleItems.map((item) => {
          const resolvedImg = resolveInnovationsImage(item.imageUrl, item.fallbackKind || 'education');
          return (
            <article
              key={item.id}
              onClick={item.onAction}
              className={`group rounded-2xl overflow-hidden border transition-all flex flex-col bg-white cursor-pointer ${
                item.featured
                  ? 'border-[#245BFF]/60 shadow-[0_18px_42px_-18px_rgba(36,91,255,0.28)]'
                  : 'border-stone-200 hover:border-[#245BFF]/50 shadow-xs hover:shadow-lg'
              }`}
            >
              <div className={`relative ${aspectClass} bg-black overflow-hidden`}>
                {!resolvedImg && (() => {
                  // No picture yet: a neat black panel with the section's icon instead of an empty box.
                  const FallbackIcon = FALLBACK_ICONS[item.fallbackKind || 'education'];
                  return (
                    <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(circle_at_50%_40%,#1C1C1F_0%,#000_70%)]">
                      <span className="w-16 h-16 rounded-full bg-[#1C1C1F] ring-1 ring-[#2E2F33] flex items-center justify-center text-white group-hover:bg-[#245BFF] group-hover:ring-[#245BFF] transition-colors">
                        <FallbackIcon className="w-7 h-7" aria-hidden="true" />
                      </span>
                    </div>
                  );
                })()}
                {resolvedImg && (
                  <img
                    src={resolvedImg}
                    alt={item.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                  />
                )}
                {resolvedImg && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-0 bg-gradient-to-t from-slate-950/35 via-transparent to-transparent"
                  />
                )}
              </div>

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  {(item.badgeLabel || item.metaLabel) && (
                    <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] min-w-0 wrap-break-word">
                      {item.badgeLabel && (
                        <span
                          className={
                            item.badgeTone === 'live'
                              ? 'text-emerald-700'
                              : item.badgeTone === 'beta'
                              ? 'text-[#245BFF]'
                              : 'text-slate-500'
                          }
                        >
                          {item.badgeLabel}
                        </span>
                      )}
                      {item.badgeLabel && item.metaLabel && (
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                      )}
                      {item.metaLabel && (
                        <span className="text-[#245BFF] min-w-0 wrap-break-word">{item.metaLabel}</span>
                      )}
                    </div>
                  )}
                  <h3 className=" text-lg sm:text-xl font-bold text-slate-950 group-hover:text-[#245BFF] transition-colors tracking-tight wrap-break-word">
                    {item.title}
                  </h3>
                  {item.caption && (
                    <ReadMore lines={2} className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                      {item.caption}
                    </ReadMore>
                  )}
                </div>

                {item.ctaLabel && item.onAction && (
                  <div className="pt-2 border-t border-stone-100 flex items-center justify-between text-xs sm:text-sm font-bold text-[#245BFF]">
                    <span>{item.ctaLabel}</span>
                    <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform shrink-0" />
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {items.length > perView && (
        <div className="flex items-center justify-between gap-4 pt-1">
          <div className="flex items-center">
            {Array.from({ length: maxStart + 1 }).map((_, idx) => (
              // The dot stays small, but the button around it is a 24px tap area (task 9.8d).
              <button
                key={idx}
                type="button"
                aria-label={`View slide group ${idx + 1}`}
                aria-current={idx === startIndex ? 'true' : undefined}
                onClick={() => setStartIndex(idx)}
                className="group/dot h-6 min-w-6 px-[3px] flex items-center justify-center cursor-pointer rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#245BFF]"
              >
                <span
                  aria-hidden="true"
                  className={`block h-1.5 rounded-full transition-all ${
                    idx === startIndex ? 'w-7 bg-[#245BFF]' : 'w-3 bg-stone-300 group-hover/dot:bg-stone-400'
                  }`}
                />
              </button>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!canPrev}
              onClick={() => setStartIndex((prev) => Math.max(0, prev - 1))}
              aria-label="Previous items"
              className="p-2 rounded-xl border border-stone-200 bg-white hover:bg-[#EEF2FF] text-slate-700 hover:text-[#245BFF] hover:border-blue-200 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors shadow-2xs"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={!canNext}
              onClick={() => setStartIndex((prev) => Math.min(maxStart, prev + 1))}
              aria-label="Next items"
              className="p-2 rounded-xl border border-stone-200 bg-white hover:bg-[#EEF2FF] text-slate-700 hover:text-[#245BFF] hover:border-blue-200 disabled:opacity-35 cursor-pointer disabled:cursor-not-allowed transition-colors shadow-2xs"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

interface SingleFrameCarouselProps {
  slides: {
    id: string;
    title: string;
    caption?: string;
    metaLabel?: string;
    imageUrl?: string;
    ctaLabel?: string;
    onAction?: () => void;
  }[];
  fallbackKind?: 'hero' | 'devices' | 'education' | 'company' | 'events' | 'team' | 'community';
  autoPlayMs?: number;
}

export const SingleFrameCarousel: React.FC<SingleFrameCarouselProps> = ({
  slides,
  fallbackKind = 'devices',
  autoPlayMs = 5500,
}) => {
  const [idx, setIdx] = useState(0);

  useEffect(() => {
    if (idx >= slides.length) setIdx(0);
  }, [idx, slides.length]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const t = window.setInterval(() => {
      setIdx((prev) => (prev + 1) % slides.length);
    }, autoPlayMs);
    return () => window.clearInterval(t);
  }, [slides.length, autoPlayMs]);

  if (slides.length === 0) return null;

  const active = slides[idx] || slides[0];
  const imgUrl = resolveInnovationsImage(active.imageUrl, fallbackKind);

  return (
    <div
      className="relative rounded-2xl overflow-hidden border border-stone-200 bg-white shadow-lg group cursor-pointer"
    >
      <div className="relative aspect-[16/9] bg-[#0f172a]">
        {imgUrl && (
          <img
            key={active.id + imgUrl}
            src={imgUrl}
            alt={active.title}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover transition-opacity duration-500"
          />
        )}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-t from-[#0c1427]/90 via-[#0c1427]/30 to-transparent"
        />

        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1 max-w-xl">
            {active.metaLabel && (
              <div className="text-[11px] font-bold uppercase tracking-[0.16em] text-sky-300">
                {active.metaLabel}
              </div>
            )}
            <h3 className=" text-lg sm:text-xl font-bold text-white tracking-tight">
              {active.title}
            </h3>
            {active.caption && (
              <ReadMore lines={2} className="text-xs sm:text-sm text-blue-100/90">{active.caption}</ReadMore>
            )}
          </div>

          {active.ctaLabel && active.onAction && (
            <button
              type="button"
              onClick={active.onAction}
              className="self-start sm:self-end px-4 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{active.ctaLabel}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {slides.length > 1 && (
        <div className="px-4 py-3 bg-[#faf8f5] border-t border-stone-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            {slides.map((s, sIdx) => (
              <button
                key={s.id}
                type="button"
                aria-label={`Slide ${sIdx + 1}: ${s.title}`}
                onClick={() => setIdx(sIdx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  sIdx === idx ? 'w-7 bg-[#245BFF]' : 'w-3 bg-stone-300 hover:bg-stone-400'
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIdx((prev) => (prev - 1 + slides.length) % slides.length)}
              aria-label="Previous frame"
              className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-[#EEF2FF] text-slate-700 hover:text-[#245BFF] hover:border-blue-200 cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIdx((prev) => (prev + 1) % slides.length)}
              aria-label="Next frame"
              className="p-1.5 rounded-lg border border-stone-200 bg-white hover:bg-[#EEF2FF] text-slate-700 hover:text-[#245BFF] hover:border-blue-200 cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
