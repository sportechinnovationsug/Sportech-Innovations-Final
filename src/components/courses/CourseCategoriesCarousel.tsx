import { courseCategories, courseInCategory, courseSubcategories } from '../../utils/educationLevels';
import { ReadMore } from '../common/ReadMore';
import React, { useMemo } from 'react';
import { CardRowSteps, cardRowCard, cardRowSet, cardRowViewport, useCardRow } from '../common/cardRow';
import {
  Atom,
  BookOpen,
  Briefcase,
  ChevronLeft,
  ChevronRight,
  Coins,
  Cpu,
  FolderOpen,
  Layers,
  Palette,
  Plus,
  Sigma,
  TrendingUp,
  Trophy,
  ArrowRight,
} from 'lucide-react';
import { Course, CourseCategory } from '../../types';

interface CourseCategoriesCarouselProps {
  categories: CourseCategory[];
  courses?: Course[];
  loading?: boolean;
  isAdmin?: boolean;
  onSelectCategory?: (categoryName: string) => void;
  onSeeAll?: () => void;
  onManageCategories?: () => void;
  containerBgClass?: string;
}

const getCategoryIcon = (iconName?: string, color?: string) => {
  const colorMap: Record<string, string> = {
    purple: 'bg-purple-50 text-purple-600 border-purple-200/70',
    blue: 'bg-blue-50 text-[#245BFF] border-blue-200/70',
    amber: 'bg-amber-50 text-amber-600 border-amber-200/70',
    cyan: 'bg-cyan-50 text-cyan-600 border-cyan-200/70',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-200/70',
    teal: 'bg-teal-50 text-teal-600 border-teal-200/70',
    indigo: 'bg-indigo-50 text-indigo-600 border-indigo-200/70',
    rose: 'bg-rose-50 text-rose-600 border-rose-200/70',
  };
  const badgeClasses = colorMap[color || 'blue'] || colorMap.blue;

  let IconComponent: React.ComponentType<{ className?: string }> = BookOpen;
  switch ((iconName || '').toLowerCase()) {
    case 'sigma':
      IconComponent = Sigma;
      break;
    case 'cpu':
      IconComponent = Cpu;
      break;
    case 'trophy':
      IconComponent = Trophy;
      break;
    case 'atom':
      IconComponent = Atom;
      break;
    case 'coins':
      IconComponent = Coins;
      break;
    case 'trendingup':
      IconComponent = TrendingUp;
      break;
    case 'briefcase':
      IconComponent = Briefcase;
      break;
    case 'palette':
      IconComponent = Palette;
      break;
    case 'layers':
      IconComponent = Layers;
      break;
    case 'folderopen':
      IconComponent = FolderOpen;
      break;
    default:
      IconComponent = BookOpen;
  }

  return { IconComponent, badgeClasses };
};

export const CourseCategoriesCarousel: React.FC<CourseCategoriesCarouselProps> = ({
  categories = [],
  courses = [],
  loading = false,
  isAdmin = false,
  onSelectCategory,
  onSeeAll,
  onManageCategories,
  containerBgClass = 'bg-[#1A46D6]',
}) => {
  // Merge Admin categories with any category names attached to courses, sorted by sortOrder
  const displayCategories = useMemo(() => {
    const sorted = [...categories].sort(
      (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)
    );
    const seen = new Set(sorted.map((c) => c.name.trim().toLowerCase()));
    const merged: CourseCategory[] = [...sorted];

    courses.forEach((course) => {
      courseCategories(course).forEach((catName) => {
      if (catName && !seen.has(catName.toLowerCase())) {
        seen.add(catName.toLowerCase());
        merged.push({
          id: `cat-${catName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: catName,
          slug: catName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          description: `Explore courses and structured lessons in ${catName}.`,
          icon: 'BookOpen',
          color: 'blue',
          serviceId: course.serviceId,
          subcategories: [],
        });
      }
      });
    });

    return merged.map((cat) => {
      const catCourses = courses.filter(
        (c) => courseInCategory(c, cat.name)
      );
      const subNames = new Set<string>();
      (cat.subcategories || []).forEach((s) => {
        if (s.name?.trim()) subNames.add(s.name.trim());
      });
      catCourses.forEach((c) => {
        courseSubcategories(c, cat.name).forEach((s) => subNames.add(s.name.trim()));
      });

      return {
        ...cat,
        courseCount: catCourses.length,
        subNames: Array.from(subNames),
      };
    });
  }, [categories, courses]);

  const shouldLoopMarquee = displayCategories.length >= 2;

  const unitSequence = useMemo(() => {
    if (displayCategories.length === 0) return [];
    if (!shouldLoopMarquee) return displayCategories;
    const minSlots = 6;
    const repeats = Math.max(1, Math.ceil(minSlots / displayCategories.length));
    const expanded: typeof displayCategories = [];
    for (let r = 0; r < repeats; r++) {
      expanded.push(...displayCategories);
    }
    return expanded;
  }, [displayCategories, shouldLoopMarquee]);

  const { viewportRef, firstCopyRef, go: handleQuickNavigate, place } = useCardRow({
    count: displayCategories.length,
    loop: shouldLoopMarquee,
    reverse: true,
  });

  return (
    <div
      className={`relative rounded-2xl sm:rounded-3xl ${containerBgClass} p-4 sm:p-6 lg:p-8 text-white shadow-xl overflow-hidden transition-all duration-300`}
    >
      {/* Subtle ambient lighting */}
      <div className="absolute top-0 right-0 w-64 sm:w-96 h-64 sm:h-96 bg-white/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-0 w-56 sm:w-80 h-56 sm:h-80 bg-black/10 rounded-full blur-2xl pointer-events-none" />

      {/* Header Container: Title, Quick Slide Arrows, Manage Categories (Admin), and See All Button */}
      <div className="relative flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 mb-4 sm:mb-6 z-10 min-w-0">
        <div className="min-w-0 flex-1">
          <h2 className="text-[20px] sm:text-[24px] lg:text-[28px] font-extrabold tracking-tight text-white leading-[1.15] pb-[0.15em] -mb-[0.15em]">
            Course categories
          </h2>
          <p className="text-[13px] sm:text-[14px] text-white/80 mt-0.5">
            {loading ? 'Loading categories…' : `${displayCategories.length} ${displayCategories.length === 1 ? 'category' : 'categories'}`}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end ml-auto">
          {isAdmin && onManageCategories && (
            <button
              type="button"
              onClick={onManageCategories}
              className="px-3.5 py-2 rounded-full bg-slate-950/30 hover:bg-slate-950/50 text-white border border-white/30 text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Manage categories</span>
            </button>
          )}

          {unitSequence.length > 1 && (
            <div className="hidden sm:flex items-center gap-1.5" role="group" aria-label="Navigate course categories">
              <button
                type="button"
                onClick={() => handleQuickNavigate('prev')}
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white text-white hover:text-[#245BFF] border border-white/30 flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
                aria-label="Slide categories left"
                title="Previous categories"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => handleQuickNavigate('next')}
                className="w-10 h-10 rounded-full bg-white/15 hover:bg-white text-white hover:text-[#245BFF] border border-white/30 flex items-center justify-center transition-colors active:scale-95 cursor-pointer"
                aria-label="Slide categories right"
                title="Next categories"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}

          {onSeeAll && (
            <button
              type="button"
              onClick={onSeeAll}
              className="min-h-[40px] px-4 py-2 rounded-full bg-white hover:bg-[#EEF2FF] active:scale-95 text-[#245BFF] text-[13px] sm:text-[14px] font-semibold transition-colors cursor-pointer shrink-0"
            >
              See all
            </button>
          )}
        </div>
      </div>

      {/* Loading State */}
      {loading && displayCategories.length === 0 ? (
        <div className="relative z-10 flex gap-4 overflow-hidden py-2">
          {[0, 1, 2, 3].map((skeleton) => (
            <div
              key={skeleton}
              className="w-[min(76vw,250px)] sm:w-[270px] lg:w-[285px] h-52 rounded-2xl bg-white/15 animate-pulse shrink-0"
            />
          ))}
        </div>
      ) : unitSequence.length === 0 ? (
        <div className="relative z-10 rounded-2xl bg-white/10 border border-white/25 px-5 py-8 sm:px-8 sm:py-10 text-center flex flex-col items-center justify-center gap-3 backdrop-blur-xs">
          <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center">
            <FolderOpen className="w-5 h-5 text-white" />
          </div>
          <p className="text-xs sm:text-sm text-white max-w-lg leading-relaxed font-medium">
            {isAdmin
              ? 'No course categories have been added yet. Categories created in the Admin Panel will appear here automatically.'
              : 'Course categories are coming soon.'}
          </p>
          {isAdmin && onManageCategories && (
            <button
              type="button"
              onClick={onManageCategories}
              className="mt-1 px-4 py-2 rounded-full bg-white text-blue-700 hover:bg-blue-50 text-xs font-bold shadow-sm transition-all cursor-pointer flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create Category</span>
            </button>
          )}
        </div>
      ) : (
        /* Left-to-Right Sliding Categories Row */
        <div className="relative z-10 group/slider w-full min-w-0">
          <div
            ref={viewportRef}
            tabIndex={0}
            aria-label="Course categories slider"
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
                  {unitSequence.map((cat, idx) => {
                    const { IconComponent, badgeClasses } = getCategoryIcon(cat.icon, cat.color);
                    const subPreview =
                      cat.subNames.length > 0
                        ? cat.subNames.slice(0, 3).join(' · ')
                        : 'Core & specialized study tracks';
                    return (
                      <div
                        key={`${copyIndex}_${cat.id}_${idx}`}
                        tabIndex={copyIndex === 0 ? 0 : -1}
                        onClick={() => onSelectCategory?.(cat.name)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            onSelectCategory?.(cat.name);
                          }
                        }}
                        className={`${cardRowCard} bg-white rounded-2xl p-4 sm:p-5 text-slate-900 shadow-md hover:shadow-2xl hover:-translate-y-1.5 transition-all duration-300 flex flex-col justify-between cursor-pointer border border-white/20 group select-none focus:outline-none focus-visible:ring-2 focus-visible:ring-white/90`}
                      >
                        <div className="space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <div
                              className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${badgeClasses}`}
                            >
                              <IconComponent className="w-5 h-5" />
                            </div>
                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums whitespace-nowrap">
                              {cat.courseCount} {cat.courseCount === 1 ? 'Course' : 'Courses'}
                            </span>
                          </div>

                          <div>
                            <h3 className="text-sm sm:text-base font-extrabold text-slate-900 wrap-break-word group-hover:text-blue-600 transition-colors">
                              {cat.name}
                            </h3>
                            <ReadMore lines={2} className="text-xs text-slate-600 mt-1 leading-relaxed">
                              {cat.description || `Explore structured learning pathways in ${cat.name}.`}
                            </ReadMore>
                          </div>
                        </div>

                        <div className="pt-3 mt-3 border-t border-slate-100 space-y-2">
                          <div className="text-[11px] text-slate-500 min-w-0 wrap-break-word">
                            {cat.subNames.length > 0 ? (
                              <>
                                <span className="font-semibold text-slate-700">
                                  {cat.subNames.length}{' '}
                                  {cat.subNames.length === 1 ? 'Subcategory' : 'Subcategories'}:
                                </span>{' '}
                                {subPreview}
                              </>
                            ) : (
                              <span>{subPreview}</span>
                            )}
                          </div>

                          <div className="flex items-center justify-between text-xs font-bold text-[#245BFF]">
                            <span>Explore Category</span>
                            <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
          <CardRowSteps onDark place={place} count={displayCategories.length} name="categories" onGo={handleQuickNavigate} />
        </div>
      )}
    </div>
  );
};
