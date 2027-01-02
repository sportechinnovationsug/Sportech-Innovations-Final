import React, { useMemo } from 'react';
import { CardRowSteps, cardRowCard, cardRowSet, cardRowViewport, useCardRow } from '../common/cardRow';
import { EmptyState } from '../common/EmptyState';
import { BrandMedallion, useServiceBrand } from '../common/BrandSurfaces';
import { BookOpen, ChevronLeft, ChevronRight, Plus, Star } from 'lucide-react';
import { Course, ServiceId } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { isComingSoon } from '../../utils/comingSoon';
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
  cardSoonTag,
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

  const { viewportRef, firstCopyRef, go: handleQuickNavigate, place } = useCardRow({ count: courses.length, loop: shouldLoopMarquee });

  return (
    <div
      className={`relative rounded-[24px] ${containerBgClass} border border-[#E6E6E0] p-4 sm:p-6 lg:p-7 text-black overflow-hidden`}
    >

      {/* Header Container: App Title, Quick Slide Arrows, Add Course (Admin), and See All Button */}
      <div className="relative flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 mb-4 sm:mb-6 z-10 min-w-0">
        <div className="min-w-0 flex-1 flex items-center gap-3 sm:gap-4">
          <BrandMedallion src={academyLogo} zoom={academyZoom} className="w-12 h-12 sm:w-14 sm:h-14 shadow-[0_6px_16px_-8px_rgba(0,0,0,0.35)]" />
          <div className="min-w-0">
            <h2 className="text-[18px] sm:text-[24px] lg:text-[28px] font-extrabold tracking-tight text-black leading-[1.15] pb-[0.15em] -mb-[0.15em]">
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
            className={cardRowViewport}
          >
            <div className="flex w-max items-stretch">
              {(shouldLoopMarquee ? [0, 1] : [0]).map((copyIndex) => (
                <div
                  key={copyIndex}
                  ref={copyIndex === 0 ? firstCopyRef : undefined}
                  aria-hidden={copyIndex === 1}
                  className={cardRowSet}
                >
                  {unitSequence.map((course, idx) => {
                    const isFree = Boolean(course.isFree) || course.priceUgx <= 0;
                    const usdEquivalent = isFree ? 0 : convertUgxToUsd(course.priceUgx, rateData.ugxPerUsd);
                    return (
                      <div
                        key={`${copyIndex}_${course.id}_${idx}`}
                        className={`${cardRowCard} p-3.5 sm:p-4 flex flex-col justify-between select-none ${cardSurface} ${cardInteractiveWithin(true)}`}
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
                          {isComingSoon(course.courseRef) && <span className={cardSoonTag}>Coming soon</span>}
                          {isComingSoon(course.courseRef) && isFree ? null : isFree ? (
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
          <CardRowSteps place={place} count={courses.length} name={`courses in ${title}`} onGo={handleQuickNavigate} />
        </div>
      )}
    </div>
  );
};
