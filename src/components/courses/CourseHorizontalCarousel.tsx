import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { EmptyState } from '../common/EmptyState';
import { BrandMedallion, useServiceBrand } from '../common/BrandSurfaces';
import { BookOpen, ChevronLeft, ChevronRight, Plus, Star } from 'lucide-react';
import { Course, ServiceId } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { getCourseCoverImage } from '../../utils/courseImages';
import { convertUgxToUsd, formatUsd, useForexRate } from '../../utils/forex';
import {
  cardChip,
  cardDivider,
  cardFreeTag,
  cardIconButton,
  cardInteractiveWithin,
  cardStretchedButton,
  cardMedia,
  cardMediaImage,
  cardPrice,
  cardPriceNote,
  cardSurface,
  cardTitle,
} from '../common/cardStyles';

export interface CarouselCourseItem {
  id: string;
  title: string;
  category: string;
  thumbnail: string;
  rating: number;
  reviewCount: number;
  isFree?: boolean;
  priceUgx: number;
  originalPriceUgx: number;
  discountPercentage: number;
  serviceId: ServiceId;
  courseRef?: Course;
}

interface CourseHorizontalCarouselProps {
  title: string;
  subtitle?: string;
  badgeText?: string;
  serviceId: ServiceId;
  courses: CarouselCourseItem[];
  onSelectCourse?: (courseItem: CarouselCourseItem) => void;
  onSeeAll?: () => void;
  containerBgClass?: string;
  loading?: boolean;
  isAdmin?: boolean;
  onAddCourse?: () => void;
  emptyMessage?: string;
}

export const CourseHorizontalCarousel: React.FC<CourseHorizontalCarouselProps> = ({
  title,
  subtitle,
  serviceId,
  courses,
  onSelectCourse,
  onSeeAll,
  containerBgClass = 'bg-white',
  loading = false,
  isAdmin = false,
  onAddCourse,
  emptyMessage = 'Courses for this academy will appear here as soon as they are published.',
}) => {
  const { isAdmin: authIsAdmin, isEducator } = useAuth();
  const isStaffUser = isAdmin || authIsAdmin || isEducator;
  const { rateData } = useForexRate();
  const { logo: academyLogo, zoom: academyZoom } = useServiceBrand(serviceId);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const firstCopyRef = useRef<HTMLDivElement | null>(null);
  const floatScrollRef = useRef<number>(0);
  const pauseUntilRef = useRef<number>(0);
  const pendingTargetRef = useRef<number | null>(null);
  const targetResetTimerRef = useRef<number | null>(null);
  const resumeTimerRef = useRef<number | null>(null);

  // Only loop infinitely when there are enough distinct real courses (>= 4);
  // for 1-3 real courses, show each course once cleanly without repetitive cloning.
  const shouldLoopMarquee = courses.length >= 4;

  const unitSequence = useMemo(() => {
    if (courses.length === 0) return [];
    if (!shouldLoopMarquee) return courses;
    const minSlots = 6;
    const repeats = Math.max(1, Math.ceil(minSlots / courses.length));
    const expanded: CarouselCourseItem[] = [];
    for (let r = 0; r < repeats; r++) {
      expanded.push(...courses);
    }
    return expanded;
  }, [courses, shouldLoopMarquee]);

  // Continuous right-to-left glide powered by requestAnimationFrame when looping
  useEffect(() => {
    const viewport = viewportRef.current;
    if (!viewport || unitSequence.length === 0 || !shouldLoopMarquee) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion) return;

    let rafId = 0;
    let lastTime = performance.now();
    const speedPxPerSec = 42;

    const tick = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      if (now >= pauseUntilRef.current) {
        const halfWidth = firstCopyRef.current?.offsetWidth || viewport.scrollWidth / 2;
        if (halfWidth > 0) {
          if (Math.abs(viewport.scrollLeft - floatScrollRef.current) > 4) {
            floatScrollRef.current = viewport.scrollLeft % halfWidth;
          }
          floatScrollRef.current += speedPxPerSec * dt;
          if (floatScrollRef.current >= halfWidth) {
            floatScrollRef.current -= halfWidth;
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
  }, [unitSequence.length, shouldLoopMarquee]);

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
    (direction: 'prev' | 'next') => {
      const viewport = viewportRef.current;
      if (!viewport) return;

      const firstCard = firstCopyRef.current?.firstElementChild as HTMLElement | null;
      const singleCardStep = firstCard ? firstCard.offsetWidth + 20 : 280;
      const cardsPerClick = viewport.clientWidth >= 768 ? 2 : 1;
      const step = singleCardStep * cardsPerClick;

      if (!shouldLoopMarquee) {
        const maxScroll = Math.max(0, viewport.scrollWidth - viewport.clientWidth);
        const target =
          direction === 'prev'
            ? Math.max(0, viewport.scrollLeft - step)
            : Math.min(maxScroll, viewport.scrollLeft + step);
        viewport.scrollTo({ left: target, behavior: 'smooth' });
        return;
      }

      const halfWidth = firstCopyRef.current?.offsetWidth || viewport.scrollWidth / 2;
      if (halfWidth <= 0) return;

      pauseUntilRef.current = performance.now() + 2600;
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
      }, 2650);

      let base = pendingTargetRef.current !== null ? pendingTargetRef.current : viewport.scrollLeft;
      let target: number;

      if (direction === 'prev') {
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
    [shouldLoopMarquee]
  );

  return (
    <div
      className={`relative rounded-[24px] ${containerBgClass} border border-[#E6E6E0] p-4 sm:p-6 lg:p-7 text-black overflow-hidden`}
    >

      {/* Header Container: App Title, Quick Slide Arrows, Add Course (Admin), and See All Button */}
      <div className="relative flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 mb-4 sm:mb-6 z-10 min-w-0">
        <div className="min-w-0 flex-1 flex items-center gap-3 sm:gap-4">
          <BrandMedallion src={academyLogo} zoom={academyZoom} className="w-12 h-12 sm:w-14 sm:h-14 shadow-[0_6px_16px_-8px_rgba(0,0,0,0.35)]" />
          <div className="min-w-0">
            <h2 className="text-[20px] sm:text-[24px] lg:text-[28px] font-extrabold tracking-tight text-black leading-[1.15] pb-[0.15em] -mb-[0.15em]">
              {title}
            </h2>
            <p className="text-[13px] sm:text-[14px] text-[#5E6168] mt-0.5 leading-snug">
              {loading ? 'Loading courses…' : `${courses.length} ${courses.length === 1 ? 'course' : 'courses'}`}
              {subtitle ? <span className="hidden sm:inline">{`. ${subtitle}`}</span> : null}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto">
          {isAdmin && onAddCourse && (
            <button
              type="button"
              onClick={onAddCourse}
              className="min-h-[40px] px-3.5 py-2 rounded-full bg-white hover:bg-[#F5F5F0] text-black border border-[#C9CAC2] text-[13px] font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Add course</span>
            </button>
          )}

          {unitSequence.length > 1 && (
            <div className="hidden sm:flex items-center gap-1.5" role="group" aria-label={`Navigate ${title} courses`}>
              <button
                type="button"
                onClick={() => handleQuickNavigate('prev')}
                className="w-10 h-10 rounded-full bg-white hover:bg-[#F5F5F0] text-black border border-[#D9D9D2] flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
                aria-label={`Previous courses in ${title}`}
                title="Previous courses"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleQuickNavigate('next')}
                className="w-10 h-10 rounded-full bg-white hover:bg-[#F5F5F0] text-black border border-[#D9D9D2] flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
                aria-label={`Next courses in ${title}`}
                title="Next courses"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {onSeeAll && (
            <button
              type="button"
              onClick={onSeeAll}
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#245BFF] hover:bg-[#1A46D6] active:scale-95 text-white text-[13px] sm:text-[14px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              See all
            </button>
          )}
        </div>
      </div>

      {/* Loading State */}
      {loading && courses.length === 0 ? (
        <div className="relative z-10 flex gap-4 overflow-hidden py-2">
          {[0, 1, 2].map((skeleton) => (
            <div
              key={skeleton}
              className="w-[min(74vw,240px)] sm:w-[260px] lg:w-[275px] h-64 rounded-2xl bg-[#F5F5F0] animate-pulse shrink-0"
            />
          ))}
        </div>
      ) : unitSequence.length === 0 ? (
        /* Empty state (task 3.5e): visitors see a short "coming soon" note;
           admins also get the Add course button. */
        <EmptyState
          icon={BookOpen}
          title="Courses coming soon"
          message={emptyMessage}
          className="relative z-10 !py-8"
        >
          {isAdmin && onAddCourse && (
            <button
              type="button"
              onClick={onAddCourse}
              className="mt-1 min-h-[44px] px-5 rounded-full bg-[#245BFF] text-white hover:bg-[#1A46D6] text-[14px] font-semibold transition-colors cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              <span>Add real course</span>
            </button>
          )}
        </EmptyState>
      ) : (
        /* Course Slider / Row */
        <div className="relative z-10 group/slider w-full min-w-0">
          {shouldLoopMarquee && (
            <>
              <button
                type="button"
                onClick={() => handleQuickNavigate('prev')}
                className="hidden sm:flex items-center justify-center absolute -left-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 hover:bg-white text-slate-900 hover:text-blue-700 shadow-xl border border-slate-200/80 transition-all hover:scale-110 active:scale-95 cursor-pointer"
                aria-label={`Scroll ${title} courses left`}
                title="Slide left quickly"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => handleQuickNavigate('next')}
                className="hidden sm:flex items-center justify-center absolute -right-3 top-1/2 -translate-y-1/2 z-20 w-11 h-11 rounded-full bg-white/95 hover:bg-white text-slate-900 hover:text-blue-700 shadow-xl border border-slate-200/80 transition-all hover:scale-110 active:scale-95 cursor-pointer"
                aria-label={`Scroll ${title} courses right`}
                title="Slide right quickly"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </>
          )}

          <div
            ref={viewportRef}
            tabIndex={0}
            aria-label={`${title} course slider`}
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
                  {unitSequence.map((course, idx) => {
                    const isFree = Boolean(course.isFree) || course.priceUgx <= 0;
                    const usdEquivalent = isFree ? 0 : convertUgxToUsd(course.priceUgx, rateData.ugxPerUsd);
                    return (
                      <div
                        key={`${copyIndex}_${course.id}_${idx}`}
                        className={`w-[min(74vw,240px)] sm:w-[260px] lg:w-[275px] 2xl:w-[295px] 3xl:w-[325px] shrink-0 p-3.5 sm:p-4 flex flex-col justify-between select-none ${cardSurface} ${cardInteractiveWithin(true)}`}
                      >
                        {/* Top Image Container with Quick Action '+' and Category Badge */}
                        <div>
                          <div className={`${cardMedia} h-36 sm:h-44 mb-3`}>
                            {course.thumbnail ? (
                              <img
                                src={course.thumbnail}
                                alt={course.title}
                                className={cardMediaImage}
                                onError={(e) => {
                                  const target = e.currentTarget;
                                  target.onerror = null;
                                  target.src = getCourseCoverImage(undefined, serviceId);
                                }}
                              />
                            ) : (
                              <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(120%_90%_at_30%_20%,#FFFFFF_0%,#F1F1EC_55%,#E4E4DE_100%)]">
                                <BrandMedallion src={academyLogo} zoom={academyZoom} className="w-[38%] max-w-[96px] aspect-square h-auto opacity-90" />
                              </div>
                            )}

                            {/* Plus button in top-right corner */}
                            <button
                              type="button"
                              tabIndex={copyIndex === 0 ? 0 : -1}
                              onClick={(e) => {
                                e.stopPropagation();
                                onSelectCourse?.(course);
                              }}
                              className={`absolute top-2.5 right-2.5 z-10 ${cardIconButton}`}
                              title={isStaffUser ? 'Open Course Workspace' : 'Quick View / Enroll'}
                              aria-label={isStaffUser ? `Open ${course.title} workspace` : `Quick view ${course.title}`}
                            >
                              <Plus className="w-[18px] h-[18px] text-white" />
                            </button>

                            {/* Category badge in bottom-left corner */}
                            <div className="absolute bottom-2.5 left-2.5 right-2.5">
                              <span className={`${cardChip} max-w-[180px]`}>
                                {course.category}
                              </span>
                            </div>
                          </div>

                          {/* Title */}
                          <h3 className={`${cardTitle} min-h-[2.75em]`}>
                            <button
                              type="button"
                              data-card-target
                              tabIndex={copyIndex === 0 ? 0 : -1}
                              onClick={() => onSelectCourse?.(course)}
                              className={cardStretchedButton}
                            >
                              {course.title}
                            </button>
                          </h3>

                          {/* Star Rating (only when real reviews exist) */}
                          {course.rating > 0 && course.reviewCount > 0 && (
                            <div className="flex items-center gap-1.5 text-[12px] text-[#5E6168] mt-2">
                              <div className="flex items-center text-black">
                                <Star className="w-3.5 h-3.5 fill-current" />
                              </div>
                              <span className="font-bold text-black text-[12px]">
                                {course.rating.toFixed(1)}
                              </span>
                              <span className="text-[12px] text-[#5E6168] font-medium">
                                ({course.reviewCount})
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Price section in Uganda Shillings & Live FOREX USD Equivalent */}
                        <div className={`pt-3 mt-3 space-y-1 ${cardDivider}`}>
                          {isFree ? (
                            <div className="space-y-1">
                              <span className={cardFreeTag}>
                                Free course
                              </span>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
                                <span className={cardPrice}>
                                  UGX {course.priceUgx.toLocaleString()}
                                </span>
                                <span className={cardPriceNote}>
                                  &asymp; {formatUsd(usdEquivalent)} USD
                                </span>
                              </div>

                              {course.discountPercentage > 0 && (
                                <div className="flex items-center gap-2">
                                  <span className="text-[12px] text-[#5E6168] line-through font-medium">
                                    UGX {course.originalPriceUgx.toLocaleString()}
                                  </span>
                                  <span className="px-2 py-[2px] rounded-full bg-[#245BFF] text-white text-[11px] font-bold">
                                    -{course.discountPercentage}%
                                  </span>
                                </div>
                              )}
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
