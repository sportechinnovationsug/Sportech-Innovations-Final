import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { BookOpen, ChevronLeft, ChevronRight, Plus, Star } from 'lucide-react';
import { Course, ServiceId } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { getCourseCoverImage } from '../../utils/courseImages';
import { convertUgxToUsd, formatUsd, useForexRate } from '../../utils/forex';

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
  serviceId,
  courses,
  onSelectCourse,
  onSeeAll,
  containerBgClass = 'bg-blue-600',
  loading = false,
  isAdmin = false,
  onAddCourse,
  emptyMessage = 'No courses published in this academy yet. Real courses added by the Admin will appear here.',
}) => {
  const { isAdmin: authIsAdmin, isEducator } = useAuth();
  const isStaffUser = isAdmin || authIsAdmin || isEducator;
  const { rateData } = useForexRate();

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
      className={`relative rounded-2xl sm:rounded-3xl ${containerBgClass} p-4 sm:p-6 lg:p-8 text-white shadow-xl overflow-hidden transition-all duration-300`}
    >
      {/* Subtle ambient lighting */}
      <div className="absolute top-0 right-0 w-64 sm:w-96 h-64 sm:h-96 bg-white/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-56 sm:w-80 h-56 sm:h-80 bg-black/10 rounded-full blur-2xl pointer-events-none" />

      {/* Header Container: App Title, Quick Slide Arrows, Add Course (Admin), and See All Button */}
      <div className="relative flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 mb-4 sm:mb-6 z-10 min-w-0">
        <div className="min-w-0 flex-1 flex items-center gap-2.5 flex-wrap">
          <h2 className="text-lg sm:text-2xl lg:text-3xl font-extrabold font-['Azonix'] tracking-tight text-white leading-tight">
            {title}
          </h2>
          {!loading && (
            <span className="px-2.5 py-0.5 rounded-full bg-white/15 border border-white/25 text-white text-[11px] font-bold">
              {courses.length} {courses.length === 1 ? 'Course' : 'Courses'}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap">
          {isAdmin && onAddCourse && (
            <button
              type="button"
              onClick={onAddCourse}
              className="px-3.5 py-2 rounded-full bg-slate-950/30 hover:bg-slate-950/50 text-white border border-white/30 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Course</span>
            </button>
          )}

          {unitSequence.length > 1 && (
            <div className="flex items-center gap-1.5" role="group" aria-label={`Navigate ${title} courses`}>
              <button
                type="button"
                onClick={() => handleQuickNavigate('prev')}
                className="w-9 h-9 rounded-full bg-white/20 hover:bg-white text-white hover:text-blue-700 border border-white/30 flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-xs"
                aria-label={`Previous courses in ${title}`}
                title="Previous courses"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleQuickNavigate('next')}
                className="w-9 h-9 rounded-full bg-white/20 hover:bg-white text-white hover:text-blue-700 border border-white/30 flex items-center justify-center transition-all active:scale-95 cursor-pointer shadow-xs"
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
              className="px-4 py-2 rounded-full bg-white hover:bg-blue-50 active:scale-95 text-blue-700 text-xs sm:text-sm font-bold transition-all shadow-md cursor-pointer shrink-0"
            >
              See All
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
              className="w-[min(74vw,240px)] sm:w-[260px] lg:w-[275px] h-64 rounded-2xl bg-white/15 animate-pulse shrink-0"
            />
          ))}
        </div>
      ) : unitSequence.length === 0 ? (
        /* Clean Empty State with Room for Real Courses */
        <div className="relative z-10 rounded-2xl bg-white/10 border border-white/25 px-5 py-8 sm:px-8 sm:py-10 text-center flex flex-col items-center justify-center gap-3 backdrop-blur-xs">
          <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
            <BookOpen className="w-5 h-5 text-white" />
          </div>
          <p className="text-xs sm:text-sm text-blue-50 max-w-lg leading-relaxed font-medium">
            {emptyMessage}
          </p>
          {isAdmin && onAddCourse && (
            <button
              type="button"
              onClick={onAddCourse}
              className="mt-1 px-4 py-2 rounded-full bg-white text-blue-700 hover:bg-blue-50 text-xs font-bold shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Real Course</span>
            </button>
          )}
        </div>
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
                        tabIndex={copyIndex === 0 ? 0 : -1}
                        onClick={() => onSelectCourse?.(course)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectCourse?.(course);
                          }
                        }}
                        className="w-[min(74vw,240px)] sm:w-[260px] lg:w-[275px] 2xl:w-[295px] 3xl:w-[325px] shrink-0 bg-white rounded-2xl p-3.5 sm:p-4 text-slate-900 shadow-md hover:shadow-2xl hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between cursor-pointer border border-white/20 group select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-white/90"
                      >
                        {/* Top Image Container with Quick Action '+' and Category Badge */}
                        <div>
                          <div className="relative w-full h-36 sm:h-44 rounded-xl overflow-hidden bg-slate-100 mb-3 shadow-2xs">
                            {course.thumbnail ? (
                              <img
                                src={course.thumbnail}
                                alt={course.title}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                onError={(e) => {
                                  const target = e.currentTarget;
                                  target.onerror = null;
                                  target.src = getCourseCoverImage(undefined, serviceId);
                                }}
                              />
                            ) : (
                              <div className="w-full h-full flex items-center justify-center bg-slate-100 text-slate-400">
                                <BookOpen className="w-8 h-8" />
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
                              className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-slate-950/80 hover:bg-black text-white flex items-center justify-center transition-all duration-200 hover:scale-110 shadow-sm cursor-pointer z-10"
                              title={isStaffUser ? 'Open Course Workspace' : 'Quick View / Enroll'}
                            >
                              <Plus className="w-4 h-4 text-white" />
                            </button>

                            {/* Category badge in bottom-left corner */}
                            <div className="absolute bottom-2.5 left-2.5">
                              <span className="px-2.5 py-0.5 rounded-md bg-slate-950/80 backdrop-blur-xs text-white text-[10px] font-bold tracking-wider uppercase truncate max-w-[140px] block shadow-xs">
                                {course.category}
                              </span>
                            </div>
                          </div>

                          {/* Title */}
                          <h3 className="text-xs sm:text-sm font-bold text-slate-900 line-clamp-2 min-h-[2.5rem] leading-snug group-hover:text-blue-600 transition-colors">
                            {course.title}
                          </h3>

                          {/* Star Rating (only when real reviews exist) */}
                          {course.rating > 0 && course.reviewCount > 0 && (
                            <div className="flex items-center gap-1.5 text-xs text-slate-700 mt-2">
                              <div className="flex items-center text-amber-400">
                                <Star className="w-3.5 h-3.5 fill-current" />
                              </div>
                              <span className="font-bold text-slate-900 text-xs">
                                {course.rating.toFixed(1)}
                              </span>
                              <span className="text-[11px] text-slate-400 font-medium">
                                ({course.reviewCount})
                              </span>
                            </div>
                          )}
                        </div>

                        {/* Price section in Uganda Shillings & Live FOREX USD Equivalent */}
                        <div className="pt-3 mt-2 border-t border-slate-100 space-y-1">
                          {isFree ? (
                            <div className="space-y-1">
                              <span className="inline-block px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-extrabold uppercase tracking-wider">
                                FREE COURSE
                              </span>
                              <div className="text-[11px] text-slate-500 font-semibold">
                                UGX 0 &bull; $0.00 USD
                              </div>
                            </div>
                          ) : (
                            <>
                              <div className="flex items-baseline justify-between gap-1.5 flex-wrap">
                                <span className="text-sm sm:text-base font-black text-slate-900 font-['Space_Grotesk'] tracking-tight">
                                  UGX {course.priceUgx.toLocaleString()}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] sm:text-[11px] font-extrabold">
                                  &asymp; {formatUsd(usdEquivalent)} USD
                                </span>
                              </div>

                              {course.discountPercentage > 0 && (
                                <div className="flex items-center gap-2">
                                  <span className="text-[11px] sm:text-xs text-slate-400 line-through font-medium">
                                    UGX {course.originalPriceUgx.toLocaleString()}
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10px] font-extrabold tracking-tight">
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
