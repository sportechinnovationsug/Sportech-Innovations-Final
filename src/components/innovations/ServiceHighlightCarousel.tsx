import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight, Edit3, Layers, Plus } from 'lucide-react';
import {
  InnovationsServiceCarouselGroup,
  ServiceCarouselCardAction,
  ServiceCarouselCardItem,
} from '../../types';
import { resolveInnovationsImage } from '../../utils/siteContent';

interface ServiceHighlightCarouselProps {
  group: InnovationsServiceCarouselGroup;
  isAdmin?: boolean;
  layoutMode?: 'marquee' | 'deck';
  onCardAction: (
    actionType: ServiceCarouselCardAction,
    targetUrl?: string,
    card?: ServiceCarouselCardItem,
    group?: InnovationsServiceCarouselGroup
  ) => void;
  onPrimaryAction: (group: InnovationsServiceCarouselGroup) => void;
  onManageCarousel?: (groupId: string) => void;
}

const resolveGetStartedLabel = (rawLabel?: string): string => {
  const trimmed = (rawLabel || '').trim();
  if (!trimmed || /^open sportech (education|podcast)$/i.test(trimmed)) {
    return 'Get Started';
  }
  return trimmed;
};

export const ServiceHighlightCarousel: React.FC<ServiceHighlightCarouselProps> = ({
  group,
  isAdmin = false,
  layoutMode = 'marquee',
  onCardAction,
  onPrimaryAction,
  onManageCarousel,
}) => {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const firstCopyRef = useRef<HTMLDivElement | null>(null);
  const floatScrollRef = useRef<number>(0);
  const initializedRef = useRef<boolean>(false);
  const pauseUntilRef = useRef<number>(0);
  const pendingTargetRef = useRef<number | null>(null);
  const targetResetTimerRef = useRef<number | null>(null);
  const resumeTimerRef = useRef<number | null>(null);
  const deckInitializedRef = useRef<boolean>(false);

  const isLtr = group.direction === 'ltr';
  const isDeckMode = layoutMode === 'deck';

  const activeCards = useMemo(
    () =>
      [...(group.cards || [])]
        .filter((card) => card.isActive !== false)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)),
    [group.cards]
  );

  const [activeDeckIndex, setActiveDeckIndex] = useState<number>(() =>
    activeCards.length >= 3 ? Math.min(2, Math.floor(activeCards.length / 2)) : 0
  );

  useEffect(() => {
    if (activeCards.length === 0) {
      deckInitializedRef.current = false;
      setActiveDeckIndex(0);
      return;
    }
    if (!deckInitializedRef.current) {
      deckInitializedRef.current = true;
      setActiveDeckIndex(
        activeCards.length >= 3 ? Math.min(2, Math.floor(activeCards.length / 2)) : 0
      );
      return;
    }
    setActiveDeckIndex((prev) => (prev >= activeCards.length ? 0 : prev));
  }, [activeCards.length]);

  const shouldLoopMarquee = !isDeckMode && activeCards.length >= 2;

  const unitSequence = useMemo(() => {
    if (activeCards.length === 0) return [];
    if (!shouldLoopMarquee) return activeCards;
    const minSlots = 6;
    const repeats = Math.max(1, Math.ceil(minSlots / activeCards.length));
    const expanded: ServiceCarouselCardItem[] = [];
    for (let r = 0; r < repeats; r++) {
      expanded.push(...activeCards);
    }
    return expanded;
  }, [activeCards, shouldLoopMarquee]);

  // Continuous horizontal glide powered by requestAnimationFrame (marquee mode only)
  useEffect(() => {
    const viewport = viewportRef.current;
    if (isDeckMode || !viewport || unitSequence.length === 0 || !shouldLoopMarquee) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    initializedRef.current = false;
    let rafId = 0;
    let lastTime = performance.now();
    const speedPxPerSec = 42;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      const halfWidth = firstCopyRef.current?.offsetWidth || viewport.scrollWidth / 2;
      if (halfWidth > 0) {
        if (!initializedRef.current) {
          if (isLtr) {
            floatScrollRef.current = halfWidth;
            viewport.scrollLeft = halfWidth;
          } else {
            floatScrollRef.current = 0;
            viewport.scrollLeft = 0;
          }
          initializedRef.current = true;
        }

        if (now >= pauseUntilRef.current) {
          if (Math.abs(viewport.scrollLeft - floatScrollRef.current) > 4) {
            floatScrollRef.current = viewport.scrollLeft % halfWidth;
          }
          if (isLtr) {
            // Left-to-right visual movement
            floatScrollRef.current -= speedPxPerSec * dt;
            if (floatScrollRef.current <= 0) {
              floatScrollRef.current += halfWidth;
            }
          } else {
            // Right-to-left visual movement
            floatScrollRef.current += speedPxPerSec * dt;
            if (floatScrollRef.current >= halfWidth) {
              floatScrollRef.current -= halfWidth;
            }
          }
          viewport.scrollLeft = floatScrollRef.current;
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [isDeckMode, unitSequence.length, shouldLoopMarquee, isLtr]);

  useEffect(() => {
    return () => {
      if (targetResetTimerRef.current !== null) {
        window.clearTimeout(targetResetTimerRef.current);
      }
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
    };
  }, []);

  const handleQuickNavigate = useCallback(
    (navDirection: 'prev' | 'next') => {
      if (isDeckMode) {
        const totalCards = activeCards.length;
        if (totalCards <= 1) return;
        setActiveDeckIndex((prev) =>
          navDirection === 'prev'
            ? (prev - 1 + totalCards) % totalCards
            : (prev + 1) % totalCards
        );
        return;
      }

      const viewport = viewportRef.current;
      if (!viewport) return;

      const firstCard = firstCopyRef.current?.firstElementChild as HTMLElement | null;
      const singleCardStep = firstCard ? firstCard.offsetWidth + 20 : 280;
      const cardsPerClick = viewport.clientWidth >= 768 ? 2 : 1;
      const step = singleCardStep * cardsPerClick;

      if (!shouldLoopMarquee) {
        const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
        const target =
          navDirection === 'prev'
            ? Math.max(0, viewport.scrollLeft - step)
            : Math.min(maxScroll, viewport.scrollLeft + step);
        viewport.scrollTo({ left: target, behavior: 'smooth' });
        return;
      }

      const halfWidth = firstCopyRef.current?.offsetWidth || viewport.scrollWidth / 2;
      if (halfWidth <= 0) return;

      pauseUntilRef.current = performance.now() + 2400;
      if (resumeTimerRef.current !== null) {
        window.clearTimeout(resumeTimerRef.current);
      }
      resumeTimerRef.current = window.setTimeout(() => {
        if (viewportRef.current) {
          const half = firstCopyRef.current?.offsetWidth || viewportRef.current.scrollWidth / 2;
          if (half > 0) {
            floatScrollRef.current = viewportRef.current.scrollLeft % half;
          }
        }
      }, 2450);

      let base = pendingTargetRef.current !== null ? pendingTargetRef.current : viewport.scrollLeft;
      let target: number;

      if (navDirection === 'prev') {
        if (base - step < 0) {
          const shifted = base + halfWidth;
          viewport.scrollTo({ left: shifted, behavior: 'auto' });
          base = shifted;
        }
        target = Math.max(0, base - step);
      } else {
        const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
        if (base + step > maxScroll) {
          const shifted = Math.max(0, base - halfWidth);
          viewport.scrollTo({ left: shifted, behavior: 'auto' });
          base = shifted;
        }
        target = Math.min(viewport.scrollWidth - viewport.clientWidth, base + step);
      }

      pendingTargetRef.current = target;
      floatScrollRef.current = target % halfWidth;
      viewport.scrollTo({ left: target, behavior: 'smooth' });

      if (targetResetTimerRef.current !== null) {
        window.clearTimeout(targetResetTimerRef.current);
      }
      targetResetTimerRef.current = window.setTimeout(() => {
        pendingTargetRef.current = null;
      }, 450);
    },
    [isDeckMode, activeCards.length, shouldLoopMarquee]
  );

  const safeFallbackKind = group.serviceKey.includes('podcast') ? 'events' : 'education';
  const primaryButtonLabel = resolveGetStartedLabel(group.ctaLabel);
  const canNavigateItems = isDeckMode ? activeCards.length > 1 : unitSequence.length > 1;

  return (
    <div className="relative py-1 sm:py-2 transition-all duration-300">
      {/* Clean Header Container: Service Title, Arrows, and Get Started Button Only */}
      <div className="relative flex flex-wrap items-center justify-between gap-3 sm:gap-4 mb-4 sm:mb-5 z-10 min-w-0">
        <h3 className="text-base sm:text-xl lg:text-2xl font-extrabold tracking-tight text-slate-950 leading-tight line-clamp-2 min-w-0">
          {group.title}
        </h3>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {isAdmin && onManageCarousel && (
            <button
              type="button"
              onClick={() => onManageCarousel(group.id)}
              className="px-3.5 py-2 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-800 border border-stone-200 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Edit Carousel</span>
            </button>
          )}

          {canNavigateItems && (
            <div className="flex items-center gap-1.5" role="group" aria-label={`Navigate ${group.title} items`}>
              <button
                type="button"
                onClick={() => handleQuickNavigate('prev')}
                className="w-9 h-9 rounded-full bg-white hover:bg-[#245BFF] text-slate-700 hover:text-white border border-stone-200 flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-xs"
                aria-label={`Previous items in ${group.title}`}
                title="Previous items"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleQuickNavigate('next')}
                className="w-9 h-9 rounded-full bg-white hover:bg-[#245BFF] text-slate-700 hover:text-white border border-stone-200 flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-xs"
                aria-label={`Next items in ${group.title}`}
                title="Next items"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => onPrimaryAction(group)}
            className="px-4 py-2 rounded-full bg-[#245BFF] hover:bg-[#1A46D6] active:scale-95 text-white text-xs sm:text-sm font-bold transition-all shadow-sm cursor-pointer shrink-0 inline-flex items-center gap-1.5"
          >
            <span>{primaryButtonLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Empty State */}
      {activeCards.length === 0 ? (
        <div className="relative z-10 rounded-2xl bg-[#faf8f5] border border-stone-200 px-5 py-8 sm:px-8 sm:py-10 text-center flex flex-col items-center justify-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-center">
            <Layers className="w-5 h-5 text-[#245BFF]" />
          </div>
        </div>
      ) : isDeckMode ? (
        /* Sliding Stepped Overlapping Coverflow Deck (Sportech Shop Deck Format) */
        (() => {
          const totalCards = activeCards.length;
          const safeCenter = ((activeDeckIndex % totalCards) + totalCards) % totalCards;
          const half = Math.floor(totalCards / 2);

          return (
            <div className="relative z-10 space-y-6">
              {/* Desktop / Tablet Stepped Coverflow Stage */}
              <div
                aria-roledescription="carousel"
                aria-label={`${group.title} coverflow deck`}
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    handleQuickNavigate('prev');
                  } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    handleQuickNavigate('next');
                  }
                }}
                className="hidden md:block relative h-[450px] lg:h-[520px] select-none focus:outline-none [--deck-step:152px] lg:[--deck-step:200px] xl:[--deck-step:228px]"
              >
                {activeCards.map((card, itemIndex) => {
                  let offset = itemIndex - safeCenter;
                  if (totalCards >= 3) {
                    if (offset > half) offset -= totalCards;
                    if (offset < -half) offset += totalCards;
                  } else if (totalCards === 2) {
                    offset = itemIndex === safeCenter ? 0 : 1;
                  }

                  const absOffset = Math.abs(offset);
                  const isCenter = offset === 0;
                  const isFlank = absOffset === 1;
                  const isOuter = absOffset === 2;
                  const isVisible = absOffset <= 2;

                  const thumbUrl = resolveInnovationsImage(card.imageUrl, safeFallbackKind);

                  const xShiftExpr = isCenter
                    ? '0px'
                    : isFlank
                    ? `calc(var(--deck-step) * ${offset})`
                    : `calc(var(--deck-step) * ${offset > 0 ? 1.85 : -1.85})`;
                  const scale = isCenter ? 1 : isFlank ? 0.84 : isOuter ? 0.68 : 0.55;
                  const zIndex = isCenter ? 30 : isFlank ? 20 : isOuter ? 10 : 0;

                  const triggerCard = () =>
                    onCardAction(
                      card.actionType || group.ctaAction,
                      card.targetUrl || group.targetUrl,
                      card,
                      group
                    );

                  const activateSlide = () => {
                    if (isCenter) {
                      triggerCard();
                    } else {
                      setActiveDeckIndex(itemIndex);
                    }
                  };

                  return (
                    <article
                      key={card.id}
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
                      {thumbUrl ? (
                        <img
                          src={thumbUrl}
                          alt={card.title}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          className={`absolute inset-0 w-full h-full object-cover transition-transform duration-500 ${
                            isCenter ? 'group-hover:scale-105' : 'group-hover:scale-[1.03]'
                          }`}
                        />
                      ) : (
                        <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 flex items-center justify-center">
                          <Layers className="w-10 h-10 text-blue-300/50" />
                        </div>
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
                        {(card.badgeText || card.metaText) && (
                          <div className="flex items-center gap-1.5 text-[11px] font-medium text-white/85 truncate drop-shadow-xs">
                            {card.badgeText && <span className="uppercase">{card.badgeText}</span>}
                            {card.badgeText && card.metaText && (
                              <span aria-hidden="true" className="text-white/50">
                                ·
                              </span>
                            )}
                            {card.metaText && <span className="truncate">{card.metaText}</span>}
                          </div>
                        )}

                        <h4 className="font-['Plus_Jakarta_Sans'] font-extrabold text-white tracking-tight leading-snug drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)] mt-1 text-xl lg:text-2xl line-clamp-2">
                          <button
                            type="button"
                            data-card-target
                            tabIndex={isVisible ? 0 : -1}
                            aria-describedby={isCenter ? undefined : `${card.id}-slide-hint`}
                            onClick={(e) => {
                              e.stopPropagation();
                              activateSlide();
                            }}
                            className="text-left [font:inherit] [letter-spacing:inherit] text-inherit bg-transparent border-0 p-0 m-0 cursor-pointer focus:outline-none"
                          >
                            {card.title}
                          </button>
                        </h4>
                        {!isCenter && (
                          <span id={`${card.id}-slide-hint`} className="sr-only">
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
                            {card.description && (
                              <p className="text-xs sm:text-[13px] text-white/85 leading-relaxed line-clamp-3 drop-shadow-xs">
                                {card.description}
                              </p>
                            )}
                            <div className="mt-4 inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                              <span>{card.ctaLabel || primaryButtonLabel}</span>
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
                  {activeCards.map((card) => {
                    const thumbUrl = resolveInnovationsImage(card.imageUrl, safeFallbackKind);
                    return (
                      <article
                        key={card.id}
                        onClick={() =>
                          onCardAction(
                            card.actionType || group.ctaAction,
                            card.targetUrl || group.targetUrl,
                            card,
                            group
                          )
                        }
                        className="group relative h-[410px] w-full shrink-0 rounded-[24px] overflow-hidden bg-[#0f172a] shadow-[0_22px_50px_-14px_rgba(15,23,42,0.5)] flex flex-col justify-end text-left cursor-pointer"
                      >
                        {thumbUrl ? (
                          <img
                            src={thumbUrl}
                            alt={card.title}
                            referrerPolicy="no-referrer"
                            className="absolute inset-0 w-full h-full object-cover"
                          />
                        ) : (
                          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 flex items-center justify-center">
                            <Layers className="w-10 h-10 text-blue-300/50" />
                          </div>
                        )}
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/48 to-slate-950/10"
                        />
                        <div className="relative z-10 p-6">
                          {(card.badgeText || card.metaText) && (
                            <div className="flex items-center gap-1.5 text-xs font-medium text-white/85 truncate">
                              {card.badgeText && <span className="uppercase">{card.badgeText}</span>}
                              {card.badgeText && card.metaText && (
                                <span aria-hidden="true" className="text-white/50">
                                  ·
                                </span>
                              )}
                              {card.metaText && <span className="truncate">{card.metaText}</span>}
                            </div>
                          )}
                          <h4 className="font-['Plus_Jakarta_Sans'] text-xl font-extrabold text-white tracking-tight leading-snug mt-1 line-clamp-2">
                            {card.title}
                          </h4>
                          {card.description && (
                            <p className="text-xs text-white/85 leading-relaxed line-clamp-3 mt-2">
                              {card.description}
                            </p>
                          )}
                          <div className="mt-4 inline-flex items-center gap-2 text-xs font-bold text-white">
                            <span>{card.ctaLabel || primaryButtonLabel}</span>
                            <ArrowRight className="w-4 h-4 shrink-0" />
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>

              {/* Interactive Coverflow Navigation Bar */}
              {totalCards > 1 && (
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeCards.map((card, idx) => {
                      const isSelected = idx === safeCenter;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          onClick={() => setActiveDeckIndex(idx)}
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap max-w-[200px] truncate ${
                            isSelected
                              ? 'bg-slate-950 text-white'
                              : 'bg-[#FAF8F5] hover:bg-stone-100 text-slate-700 border border-stone-200'
                          }`}
                          title={card.title}
                        >
                          {card.title}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleQuickNavigate('prev')}
                      aria-label={`Previous item in ${group.title}`}
                      className="w-9 h-9 rounded-xl bg-white hover:bg-[#EEF3FF] border border-stone-200 hover:border-blue-200 text-slate-700 hover:text-[#245BFF] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleQuickNavigate('next')}
                      aria-label={`Next item in ${group.title}`}
                      className="w-9 h-9 rounded-xl bg-white hover:bg-[#EEF3FF] border border-stone-200 hover:border-blue-200 text-slate-700 hover:text-[#245BFF] flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          );
        })()
      ) : (
        /* Continuous Marquee Slider Row */
        <div className="relative z-10 group/slider w-full min-w-0">
          {shouldLoopMarquee && (
            <>
              <button
                type="button"
                onClick={() => handleQuickNavigate('prev')}
                className="hidden sm:flex items-center justify-center absolute -left-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 hover:bg-white text-slate-900 hover:text-[#245BFF] shadow-lg border border-stone-200 transition-all hover:scale-110 active:scale-95 cursor-pointer"
                aria-label={`Scroll ${group.title} left`}
                title="Slide left"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => handleQuickNavigate('next')}
                className="hidden sm:flex items-center justify-center absolute -right-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 hover:bg-white text-slate-900 hover:text-[#245BFF] shadow-lg border border-stone-200 transition-all hover:scale-110 active:scale-95 cursor-pointer"
                aria-label={`Scroll ${group.title} right`}
                title="Slide right"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div
            ref={viewportRef}
            tabIndex={0}
            aria-label={`${group.title} service details carousel`}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                handleQuickNavigate('prev');
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                handleQuickNavigate('next');
              }
            }}
            className="w-full max-w-full min-w-0 overflow-x-auto touch-auto py-3 -my-1 px-1 sm:px-2 [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] focus:outline-none"
          >
            <div className="flex w-max items-stretch">
              {(shouldLoopMarquee ? [0, 1] : [0]).map((copyIndex) => (
                <div
                  key={copyIndex}
                  ref={copyIndex === 0 ? firstCopyRef : undefined}
                  aria-hidden={copyIndex === 1}
                  className="flex items-stretch gap-4 sm:gap-5 pr-4 sm:pr-5 shrink-0"
                >
                  {unitSequence.map((card, idx) => (
                    <div
                      key={`${copyIndex}_${card.id}_${idx}`}
                      tabIndex={copyIndex === 0 ? 0 : -1}
                      onClick={() =>
                        onCardAction(card.actionType || group.ctaAction, card.targetUrl || group.targetUrl, card, group)
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onCardAction(
                            card.actionType || group.ctaAction,
                            card.targetUrl || group.targetUrl,
                            card,
                            group
                          );
                        }
                      }}
                      className="w-[min(74vw,240px)] sm:w-[260px] lg:w-[275px] 2xl:w-[295px] 3xl:w-[325px] shrink-0 bg-white rounded-2xl p-3.5 sm:p-4 text-slate-900 shadow-sm hover:shadow-xl hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between cursor-pointer border border-stone-200 hover:border-blue-300 group select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-[#245BFF]"
                    >
                      <div>
                        {/* Card Thumbnail with '+' quick trigger & corner badge */}
                        <div className="relative w-full h-36 sm:h-44 rounded-xl overflow-hidden bg-[#0f172a] mb-3 shadow-2xs">
                          {(() => {
                            const thumbUrl = resolveInnovationsImage(card.imageUrl, safeFallbackKind);
                            return thumbUrl ? (
                              <img
                                src={thumbUrl}
                                alt={card.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                              />
                            ) : (
                              <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 flex items-center justify-center">
                                <Layers className="w-7 h-7 text-blue-300/60" />
                              </div>
                            );
                          })()}

                          <button
                            type="button"
                            tabIndex={copyIndex === 0 ? 0 : -1}
                            onClick={(e) => {
                              e.stopPropagation();
                              onCardAction(
                                card.actionType || group.ctaAction,
                                card.targetUrl || group.targetUrl,
                                card,
                                group
                              );
                            }}
                            className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-slate-950/80 hover:bg-black text-white flex items-center justify-center transition-all duration-200 hover:scale-110 shadow-sm cursor-pointer z-10"
                            title={card.ctaLabel || `Open ${group.title}`}
                          >
                            <Plus className="w-4 h-4 text-white" />
                          </button>

                          {card.badgeText && (
                            <div className="absolute bottom-2.5 left-2.5">
                              <span className="px-2.5 py-0.5 rounded-md bg-slate-950/85 backdrop-blur-xs text-white text-[10px] font-bold tracking-wider uppercase truncate max-w-[165px] block shadow-xs">
                                {card.badgeText}
                              </span>
                            </div>
                          )}
                        </div>

                        {card.metaText && (
                          <div className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-blue-600 mb-1 truncate">
                            {card.metaText}
                          </div>
                        )}

                        <h4 className="text-xs sm:text-sm font-extrabold text-slate-900 line-clamp-2 leading-snug group-hover:text-blue-600 transition-colors">
                          {card.title}
                        </h4>

                        {card.description && (
                          <p className="text-xs text-slate-600 line-clamp-2 mt-1.5 leading-relaxed min-h-[2.25rem]">
                            {card.description}
                          </p>
                        )}
                      </div>

                      {/* Concise Bottom CTA Footer */}
                      <div className="pt-3 mt-3 border-t border-slate-100 flex items-center justify-between text-xs font-bold text-[#245BFF]">
                        <span className="truncate">{card.ctaLabel || primaryButtonLabel}</span>
                        <ArrowRight className="w-3.5 h-3.5 shrink-0 group-hover:translate-x-1 transition-transform" />
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
