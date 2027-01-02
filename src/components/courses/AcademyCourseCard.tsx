import React from 'react';
import { ReadMore } from '../common/ReadMore';
import { ArrowRight, BookOpen, Clock } from 'lucide-react';
import { Course } from '../../types';
import { resolveCoursePricing } from '../../utils/forex';
import { isComingSoon } from '../../utils/comingSoon';
import {
  cardAction,
  cardChip,
  cardDivider,
  cardFreeTag,
  cardInteractiveWithin,
  cardStretchedButton,
  cardMedia,
  cardMediaFallback,
  cardMediaImage,
  cardMeta,
  cardPrice,
  cardPriceNote,
  cardSoonTag,
  cardSurface,
  cardText,
  cardTitle,
} from '../common/cardStyles';

interface AcademyCourseCardProps {
  course: Course;
  /** Live UGX per USD rate, from useForexRate() on the page. */
  ugxPerUsd: number;
  onOpen: (course: Course) => void;
  /** Text of the card's action link, e.g. "View details". */
  actionLabel?: string;
  /** Shown when the course has no instructor name. */
  instructorFallback?: string;
  /** Shown when the course has no description. */
  descriptionFallback?: string;
  /** Shown when the course has no category. */
  categoryFallback?: string;
  /** Optional icon before the category (e.g. the sport's icon). */
  categoryIcon?: React.ReactNode;
  /** Show the instructor's name in the footer (default true). */
  showInstructor?: boolean;
}

/**
 * One course card for the academy pages (Code, Athlete, Coaches, Referees),
 * in the approved design (task 3.5c). Opens with a click, Enter or Space.
 */
export const AcademyCourseCard: React.FC<AcademyCourseCardProps> = ({
  course,
  ugxPerUsd,
  onOpen,
  actionLabel = 'View details',
  instructorFallback = 'Sportech Faculty',
  descriptionFallback = '',
  categoryFallback = '',
  categoryIcon,
  showInstructor = true,
}) => {
  const pricing = resolveCoursePricing(course, ugxPerUsd);
  const category = course.category || categoryFallback;
  const description = course.description || descriptionFallback;

  return (
    <div className={`overflow-hidden flex flex-col justify-between ${cardSurface} ${cardInteractiveWithin()}`}>
      <div>
        <div className={`${cardMedia} h-44 rounded-none rounded-t-[15px]`}>
          {course.thumbnail ? (
            <img src={course.thumbnail} alt={course.title} className={cardMediaImage} />
          ) : (
            <div className={cardMediaFallback}>
              <BookOpen className="w-8 h-8" aria-hidden="true" />
            </div>
          )}
          <div className="absolute inset-0 bg-linear-to-t from-black/70 via-transparent to-transparent" />
          {category && (
            <div className="absolute top-3 left-3 right-3">
              <span className={cardChip}>
                {categoryIcon}
                <span className="min-w-0 wrap-break-word">{category}</span>
              </span>
            </div>
          )}
          <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 text-white">
            {course.duration ? (
              <span className="flex items-center gap-1 text-[12px] font-medium">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {course.duration}
              </span>
            ) : (
              <span />
            )}
            {course.level && <span className={cardChip}>{course.level}</span>}
          </div>
        </div>

        <div className="p-5">
          <h3 className={cardTitle}>
            <button type="button" data-card-target onClick={() => onOpen(course)} className={cardStretchedButton}>
              {course.title}
            </button>
          </h3>
          {description && <ReadMore lines={2} className={`mt-2 ${cardText}`}>{description}</ReadMore>}
        </div>
      </div>

      <div className={`px-5 pb-4 pt-3 mt-1 space-y-2.5 ${cardDivider}`}>
        {pricing.isFree ? (
          <div className="flex items-center justify-between gap-2">
            <span className={cardFreeTag}>Free</span>
            {isComingSoon(course) && <span className={cardSoonTag}>Coming soon</span>}
          </div>
        ) : (
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {isComingSoon(course) && <span className={cardSoonTag}>Coming soon</span>}
            <span className={cardPrice}>{pricing.ugxFormatted}</span>
            <span className={cardPriceNote}>&asymp; {pricing.usdFormatted} USD</span>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className={`min-w-0 wrap-break-word ${cardMeta}`}>{showInstructor ? course.instructorName || instructorFallback : ''}</span>
          <span className={`${cardAction} shrink-0`}>
            <span>{actionLabel}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </span>
        </div>
      </div>
    </div>
  );
};
