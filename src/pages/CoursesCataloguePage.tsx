import { useSearchCount } from '../utils/useCounter';
import { courseTerms } from '../utils/academicStructure';
import { MarkedText } from '../components/courses/CourseSearchBox';
import { courseIndexFor, searchCourses } from '../utils/courseSearch';
import { ReadMore } from '../components/common/ReadMore';
import {
  courseCategories, courseInCategory, courseInSubcategory, courseSubcategories, isInformal, levelTabs, subcategoryFilterOptions, subcategoryLabels,
} from '../utils/educationLevels';
import { LevelButtons } from '../components/courses/LevelButtons';
import { categoryInAcademy } from '../utils/categoryAcademies';
import React, { useState, useMemo, useEffect, useRef, useDeferredValue } from 'react';
import { EmptyState } from '../components/common/EmptyState';
import { BrandMedallion, MilkTexture, useServiceBrand } from '../components/common/BrandSurfaces';
import {
  BookOpen,
  Search,
  ArrowRight,
  Trophy,
  CheckCircle2,
  LayoutGrid,
  Layers,
  Atom,
  DollarSign,
  Palette,
  Calculator,
  ChevronDown,
  X,
  Lock,
  Scale,
  Cpu,
  Briefcase,
} from 'lucide-react';
import { Course, Sport, CourseCategory, ServiceId } from '../types';
import { educationService } from '../services/educationService';
import { useAuth } from '../context/AuthContext';
import { catalogueSportOptions, courseSportLabel, defaultCatalogueView, NO_SPORT_ID, sportDisplayName } from '../utils/catalogueView';
import { getCourseCoverImage } from '../utils/courseImages';
import { resolveCoursePricing, useForexRate } from '../utils/forex';
import { getReadableErrorMessage } from '../firebase/errors';
import { dispatchRuntimeNotice } from '../utils/safeHelpers';
import { buildCourseSharePayload } from '../utils/shareHelpers';
import { ShareButton } from '../components/common/ShareButton';
import {
  cardChipLight,
  cardDivider,
  cardFreeTag,
  cardInteractiveWithin,
  cardOverlayAbove,
  cardStretchedButton,
  cardMedia,
  cardMediaImage,
  cardMeta,
  cardPrice,
  cardPriceNote,
  cardSurface,
  cardText,
  cardTitle,
  cardAction,
} from '../components/common/cardStyles';

const ACADEMY_LABELS: Record<string, string> = {
  'code-academy': 'Code Academy',
  'athlete-education': 'Athlete Academy',
  'coach-education': 'Coaches Academy',
  'referees-academy': 'Referees Academy',
};
const academyLabel = (id?: string | null) => (id && ACADEMY_LABELS[id]) || 'Sportech Education';

const countLabel = (n: number) => `${n} ${n === 1 ? 'course' : 'courses'}`;

const fieldLabel = 'block text-[13px] font-semibold text-black mb-1.5';
const fieldControl =
  'w-full min-h-[44px] px-3 bg-white border border-[#C9CAC2] hover:border-black rounded-[14px] text-[14px] text-black transition-colors focus:outline-none focus-visible:border-[#245BFF] focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/30';
const focusRing = 'focus:outline-none focus-visible:ring-[3px] focus-visible:ring-[#245BFF]/40';

/** Course picture, or a milky cover with the academy logo when there is none. */
const CourseCover: React.FC<{ course: Course; dimmed: boolean }> = ({ course, dimmed }) => {
  const { logo, zoom } = useServiceBrand(course.serviceId);
  const src = getCourseCoverImage(course);
  const [failedSrc, setFailedSrc] = useState('');
  if (src && src !== failedSrc) {
    return (
      <img
        src={src}
        alt=""
        onError={() => setFailedSrc(src)}
        className={`${cardMediaImage} ${dimmed ? 'grayscale-[25%] opacity-90' : ''}`}
      />
    );
  }
  return (
    <div className="absolute inset-0 flex items-center justify-center bg-[radial-gradient(120%_90%_at_30%_20%,#FFFFFF_0%,#F1F1EC_55%,#E4E4DE_100%)]">
      <BrandMedallion src={logo} zoom={zoom} keepInside className="w-[88px] h-[88px]" />
    </div>
  );
};

interface CoursesCataloguePageProps {
  courses: Course[];
  sports: Sport[];
  categories?: CourseCategory[];
  activePlatform?: ServiceId | null;
  selectedSportId?: string;
  setSelectedSportId?: (sport: string) => void;
  setSelectedCourse: (course: Course) => void;
  onManageCourse?: (course: Course) => void;
  openEnquiryModal: () => void;
  onSwitchPlatform?: () => void;
  openAuthModal?: (mode?: 'signin' | 'signup', service?: ServiceId, role?: 'learner' | 'educator' | 'admin') => void;
  initialSearchTerm?: string;
  /** Keeps the field in the top bar the same, and the search when the person comes back to this page. */
  onSearchTermChange?: (q: string) => void;
  initialCategory?: string;
  initialSubcategory?: string;
}

export const CoursesCataloguePage: React.FC<CoursesCataloguePageProps> = ({
  courses,
  sports,
  categories: initialCategories,
  activePlatform,
  selectedSportId,
  setSelectedSportId,
  setSelectedCourse,
  onManageCourse,
  onSwitchPlatform,
  openAuthModal,
  initialSearchTerm = '',
  onSearchTermChange,
  initialCategory,
  initialSubcategory,
}) => {
  const { user, profile, isAdmin, isEducator, isRegisteredForApp, registerForApp } = useAuth();
  const [registeringApp, setRegisteringApp] = useState(false);
  const [registerSuccess, setRegisterSuccess] = useState<string | null>(null);
  const [searchTerm, setTerm] = useState(initialSearchTerm);
  const setSearchTerm = (q: string) => {
    setTerm(q);
    onSearchTermChange?.(q);
  };
  const [selectedSport, setSelectedSport] = useState<string>(selectedSportId || 'all');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  /** The level button that is pressed in each category. */
  const [levelOf, setLevelOf] = useState<Record<string, string>>({});
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory || 'all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(initialSubcategory || 'all');
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const { rateData } = useForexRate();
  // The person's own choice; until they choose, the courses decide (see viewMode below).
  const [chosenView, setChosenView] = useState<'grouped' | 'grid' | null>(null);
  const [categories, setCategories] = useState<CourseCategory[]>(initialCategories || []);

  useEffect(() => {
    if (selectedSportId !== undefined) {
      // An empty sport means "all sports" (otherwise every course was hidden).
      setSelectedSport(selectedSportId || 'all');
    }
  }, [selectedSportId]);

  useEffect(() => {
    setTerm(initialSearchTerm);
  }, [initialSearchTerm]);

  useEffect(() => {
    if (initialCategory !== undefined) {
      setSelectedCategory(initialCategory);
    }
  }, [initialCategory]);

  useEffect(() => {
    if (initialSubcategory !== undefined) {
      setSelectedSubcategory(initialSubcategory);
    }
  }, [initialSubcategory]);

  useEffect(() => {
    if (initialCategories && initialCategories.length > 0) {
      setCategories(initialCategories);
    } else {
      educationService.getCategories().then((cats) => {
        setCategories(cats);
      });
    }
  }, [initialCategories]);

  const brand = useServiceBrand(activePlatform || 'sportech-education');
  const academyName = academyLabel(activePlatform);
  const getSubtitle = () => {
    switch (activePlatform) {
      case 'code-academy':
        return 'Learn software, data and digital skills for sport.';
      case 'athlete-education':
        return 'Plan your career, your money and your life beyond competition.';
      case 'coach-education':
        return 'Plan better sessions, read the game and keep players safe.';
      case 'referees-academy':
        return 'Learn the Laws of the Game, video review and match control.';
      default:
        return 'Find a course from any of our four academies.';
    }
  };

  const isUserRegisteredForThisApp = useMemo(() => {
    if (!activePlatform) return true;
    if (isAdmin || isEducator) return true;
    if (!user) return false;
    return isRegisteredForApp(activePlatform);
  }, [activePlatform, isAdmin, isEducator, user, isRegisteredForApp, profile]);

  const registeredAppNames = useMemo(() => {
    if (!profile?.registeredServices || profile.registeredServices.length === 0) {
      return academyLabel(
        profile?.targetService && profile.targetService !== 'all' ? profile.targetService : 'code-academy'
      );
    }
    return profile.registeredServices.map((s) => academyLabel(s)).join(', ');
  }, [profile]);

  const handleRegisterForCurrentApp = async () => {
    if (!activePlatform) return;
    if (!user) {
      if (openAuthModal) {
        openAuthModal('signup', activePlatform, 'learner');
      }
      return;
    }

    setRegisteringApp(true);
    try {
      await registerForApp(activePlatform);
      setRegisterSuccess(`You have joined ${academyName}. You can now open its courses.`);
      setTimeout(() => setRegisterSuccess(null), 5000);
    } catch (err: any) {
      console.info('App registration handled:', err?.code || 'register-error');
      dispatchRuntimeNotice({
        severity: 'warning',
        title: 'Academy Registration Notice',
        message: getReadableErrorMessage(err, 'Could not complete academy registration right now.'),
        userTaskPrompt: 'Confirm you are signed in with a verified account and try clicking Register again.',
        source: 'CoursesCataloguePage',
        dedupeKey: 'catalogue-register-error',
      });
    } finally {
      setRegisteringApp(false);
    }
  };

  // Helper for category icons
  const renderCategoryIcon = (categoryName: string, className: string = 'w-4 h-4') => {
    const lower = categoryName.toLowerCase();
    if (lower.includes('math')) return <Calculator className={className} />;
    if (lower.includes('tech') || lower.includes('engin') || lower.includes('software') || lower.includes('code') || lower.includes('data')) return <Cpu className={className} />;
    if (lower.includes('sport') || lower.includes('coach')) return <Trophy className={className} />;
    if (lower.includes('scien') || lower.includes('physic') || lower.includes('chem') || lower.includes('bio')) return <Atom className={className} />;
    if (lower.includes('busin') || lower.includes('financ') || lower.includes('econ') || lower.includes('commerce')) return <DollarSign className={className} />;
    if (lower.includes('manag') || lower.includes('admin') || lower.includes('lead')) return <Briefcase className={className} />;
    if (lower.includes('human') || lower.includes('art') || lower.includes('graphic') || lower.includes('design') || lower.includes('media')) return <Palette className={className} />;
    if (lower.includes('referee') || lower.includes('law') || lower.includes('var')) return <Scale className={className} />;
    return <BookOpen className={className} />;
  };

  // Categories filtered to current active platform / app (universal categories always show)
  const appCategories = useMemo(() => {
    return categories.filter((c) => {
      if (!activePlatform) return true;
      return categoryInAcademy(c, activePlatform);
    });
  }, [categories, activePlatform]);

  // Typing stays smooth on a slow phone: the list may follow one moment later.
  const asked = useDeferredValue(searchTerm).trim();
  const answer = useMemo(() => (asked ? searchCourses(courseIndexFor(courses, sports), asked) : null), [courses, sports, asked]);
  useSearchCount('courses', asked, answer?.hits.length || 0, courses.length > 0);
  const reasons = useMemo(() => new Map(answer?.hits.map((h) => [h.course.id, h.reason])), [answer]);

  /** The courses that fit the search and the filters, the best first; and those of other academies. */
  const [filteredCourses, elsewhere] = useMemo(() => {
    const fits = (answer ? answer.hits.map((h) => h.course) : courses).filter((c) => {
      const matchesCategory =
        selectedCategory === 'all' ||
        courseInCategory(c, selectedCategory);

      const matchesSubcategory =
        selectedSubcategory === 'all' ||
        courseInSubcategory(c, selectedSubcategory, categories, selectedCategory === 'all' ? undefined : selectedCategory);

      // Sport filter (in relation to the sport selected)
      const matchesSport =
        selectedSport === 'all' ||
        c.sportId === selectedSport ||
        (c.sportId === 'all-sports' && selectedSport !== NO_SPORT_ID);

      const matchesLevel = selectedLevel === 'all' || c.level === selectedLevel;

      return matchesCategory && matchesSubcategory && matchesSport && matchesLevel;
    });
    // Strict platform isolation: inside an academy, the list shows only its own courses.
    if (!activePlatform) return [fits, []];
    return [fits.filter((c) => c.serviceId === activePlatform), answer ? fits.filter((c) => c.serviceId !== activePlatform) : []];
  }, [courses, categories, activePlatform, answer, selectedCategory, selectedSubcategory, selectedSport, selectedLevel]);

  // Distinct category list from categories table + any custom ones attached to courses
  const displayCategories = useMemo(() => {
    const knownNames = new Set(appCategories.map((cat) => cat.name.toLowerCase()));
    const list: CourseCategory[] = [...appCategories];

    // Check if courses in this app have any additional categories not yet registered
    courses.forEach((c) => {
      if (activePlatform && c.serviceId !== activePlatform) return;
      courseCategories(c).forEach((name) => {
        if (knownNames.has(name.toLowerCase())) return;
        knownNames.add(name.toLowerCase());
        list.push({
          id: `cat-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name,
          slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          description: `Courses focused on ${name}.`,
          icon: 'BookOpen',
          serviceId: c.serviceId,
        });
      });
    });

    return list;
  }, [appCategories, courses, activePlatform]);

  const availableSubcategories = useMemo(() => {
    const names = new Set<string>();
    const targetCats =
      selectedCategory === 'all'
        ? displayCategories
        : displayCategories.filter((cat) => cat.name.toLowerCase() === selectedCategory.toLowerCase());
    targetCats.forEach((cat) => {
      (cat.subcategories || []).forEach((s) => {
        if (s.name) names.add(s.name);
      });
    });
    courses.forEach((c) => {
      if (activePlatform && c.serviceId !== activePlatform) return;
      courseSubcategories(c, selectedCategory === 'all' ? undefined : selectedCategory).forEach((s) => names.add(s.name));
    });
    return subcategoryFilterOptions(Array.from(names));
  }, [displayCategories, courses, activePlatform, selectedCategory]);

  // Courses in the current academy (all of them outside an academy), before any filter.
  const academyCourses = useMemo(
    () => (activePlatform ? courses.filter((c) => c.serviceId === activePlatform) : courses),
    [courses, activePlatform]
  );

  // While somebody searches, one list with the best course first; by category the order would be lost.
  const viewMode = chosenView ?? (answer ? 'grid' : defaultCatalogueView(academyCourses));
  const sportOptions = useMemo(
    () => catalogueSportOptions(academyCourses, sports, selectedSport),
    [academyCourses, sports, selectedSport]
  );

  const changeSport = (sportId: string) => {
    setSelectedSport(sportId);
    if (setSelectedSportId) setSelectedSportId(sportId);
  };
  const changeCategory = (name: string) => {
    setSelectedCategory(name);
    setSelectedSubcategory('all');
  };
  const resetFilters = () => {
    setSearchTerm('');
    changeCategory('all');
    changeSport('all');
    setSelectedLevel('all');
  };

  const activeFilters: Array<{ key: string; label: string; clear: () => void }> = [];
  if (searchTerm) activeFilters.push({ key: 'search', label: `“${searchTerm}”`, clear: () => setSearchTerm('') });
  if (selectedCategory !== 'all') activeFilters.push({ key: 'category', label: selectedCategory, clear: () => changeCategory('all') });
  if (selectedSubcategory !== 'all') activeFilters.push({ key: 'subcategory', label: selectedSubcategory, clear: () => setSelectedSubcategory('all') });
  if (selectedSport !== 'all') activeFilters.push({ key: 'sport', label: courseSportLabel(selectedSport, sports), clear: () => changeSport('all') });
  if (selectedLevel !== 'all') activeFilters.push({ key: 'level', label: selectedLevel, clear: () => setSelectedLevel('all') });

  // The category menu closes on Escape (focus returns to its button) or a click outside it.
  const categoryMenuRef = useRef<HTMLDivElement | null>(null);
  const categoryButtonRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!categoryMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setCategoryMenuOpen(false);
      categoryButtonRef.current?.focus();
    };
    const onPointer = (e: PointerEvent) => {
      if (!categoryMenuRef.current?.contains(e.target as Node)) setCategoryMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onPointer);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onPointer);
    };
  }, [categoryMenuOpen]);
  const pickCategory = (name: string) => {
    changeCategory(name);
    setCategoryMenuOpen(false);
    categoryButtonRef.current?.focus();
  };

  const marks = answer ? answer.corrected || asked : '';

  // Render a Course Card
  const renderCourseCard = (course: Course, Heading: 'h2' | 'h3' | 'h4') => {
    const isElsewhere = Boolean(activePlatform) && course.serviceId !== activePlatform;
    const isLockedForUser = Boolean(activePlatform) && !isElsewhere && !isUserRegisteredForThisApp;
    const openCourse = () => {
      if (isLockedForUser) {
        handleRegisterForCurrentApp();
      } else {
        setSelectedCourse(course);
      }
    };
    const sportName = sportDisplayName(course.sportId, sports);
    const moduleCount = course.lessonCount ? course.modules?.length || course.lessonCount : 0;
    const facts = [
      course.duration,
      moduleCount ? `${moduleCount} ${moduleCount === 1 ? 'module' : 'modules'}` : '',
      isInformal(course) ? '' : course.level,
    ].filter(Boolean);
    const topics = [
      ...subcategoryLabels(course).slice(0, 3),
      subcategoryLabels(course).length > 3 ? `+${subcategoryLabels(course).length - 3} more` : '',
      sportName,
      courseTerms(course),
    ].filter(Boolean);
    const pricing = resolveCoursePricing(course, rateData.ugxPerUsd);

    return (
      <div
        key={course.id}
        className={`overflow-hidden flex flex-col justify-between ${cardSurface} ${cardInteractiveWithin()}`}
      >
        <div>
          <div className={`${cardMedia} h-44 rounded-none rounded-t-[15px] !bg-[#F3F3EF]`}>
            <CourseCover course={course} dimmed={isLockedForUser} />

            <div className="absolute top-3 left-3 right-14 flex gap-1.5 flex-wrap">
              {(!activePlatform || isElsewhere) && <span className={`${cardChipLight} !bg-white`}>{academyLabel(course.serviceId)}</span>}
              {courseCategories(course).slice(0, 3).map((name) => <span key={name} className={`${cardChipLight} !bg-white`}>{name}</span>)}
              {courseCategories(course).length > 3 && <span className={`${cardChipLight} !bg-white`}>+{courseCategories(course).length - 3} more</span>}
            </div>

            <div className="absolute top-3 right-3 z-10">
              <ShareButton
                payload={buildCourseSharePayload({
                  id: course.id,
                  serviceId: course.serviceId,
                  title: course.title,
                  category: course.category,
                  level: course.level,
                  duration: course.duration,
                  description: course.description,
                  imageUrl: getCourseCoverImage(course),
                })}
                variant="icon"
                size="xs"
                title={`Share ${course.title}`}
                className="!w-10 !h-10 !rounded-full"
              />
            </div>
          </div>

          <div className="p-5 pb-3">
            {facts.length > 0 && <p className={`mb-1.5 ${cardMeta}`}>{facts.join(' · ')}</p>}
            <Heading className={`${cardTitle} !text-[17px]`}>
              <button type="button" data-card-target onClick={openCourse} className={cardStretchedButton}>
                <MarkedText text={course.title} query={marks} />
              </button>
            </Heading>
            {reasons.get(course.id) && <p className="mt-1.5 text-[13px] font-semibold text-[#1A46D6]">{reasons.get(course.id)}</p>}
            <ReadMore className={`mt-2 ${cardText}`}>{course.description}</ReadMore>
            {topics.length > 0 && (
              <div className="mt-3 flex gap-1.5 flex-wrap">
                {topics.map((topic) => (
                  <span key={topic} className={cardChipLight}>{topic}</span>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className={`mx-5 pb-4 pt-3 space-y-2.5 ${cardDivider}`}>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            {pricing.isFree ? (
              <span className={cardFreeTag}>Free course</span>
            ) : (
              <>
                <span className={cardPrice}>{pricing.ugxFormatted}</span>
                <span className={cardPriceNote}>&asymp; {pricing.usdFormatted} USD</span>
              </>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <span className={`min-w-0 wrap-break-word max-w-[160px] ${cardMeta}`}>{course.instructorName || 'Sportech Education'}</span>
            <div className="flex items-center gap-2 shrink-0">
              {onManageCourse && (isAdmin || isEducator) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onManageCourse(course);
                  }}
                  aria-label={`Select ${course.title}`}
                  className={`${cardOverlayAbove} ${focusRing} min-h-[40px] px-3.5 rounded-full bg-white hover:bg-[#F7F7F2] text-black border border-[#C9CAC4] text-[13px] font-semibold transition-colors cursor-pointer`}
                >
                  Select
                </button>
              )}
              <span className={cardAction}>
                {isLockedForUser && <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>
                  {isLockedForUser ? 'Join to open' : isAdmin || isEducator ? 'Open Course Workspace' : 'View course'}
                </span>
                {!isLockedForUser && <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  const courseGrid = 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 sm:gap-6';

  return (
    <div className="space-y-6 sm:space-y-8 pb-16 sm:pb-20 max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 pt-5 sm:pt-8 bg-white text-black">
      {/* Header */}
      <div className="rounded-[28px] overflow-hidden bg-white border border-[#E2E2DC] flex flex-col sm:flex-row">
        <div className="relative shrink-0 h-32 sm:h-auto sm:w-56 lg:w-72 sm:min-h-[200px] bg-[#F3F3EF] overflow-hidden flex items-center justify-center">
          <MilkTexture idPrefix="st-catalogue-milk" />
          <BrandMedallion
            src={brand.logo}
            zoom={brand.zoom}
            keepInside
            className="relative w-20 h-20 sm:w-28 sm:h-28 shadow-[0_12px_32px_rgba(0,0,0,0.14)]"
          />
        </div>
        <div className="flex-1 min-w-0 p-5 sm:p-8 flex flex-col justify-center items-start gap-3">
          <h1 className="text-[28px] sm:text-[38px] font-extrabold tracking-tight text-black leading-[1.1]">
            {activePlatform ? `${academyName} courses` : 'All courses'}
          </h1>
          <p className="text-[15px] sm:text-[16px] text-[#5E6168] leading-relaxed max-w-[60ch]">{getSubtitle()}</p>

          {!user && activePlatform && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
              <button
                type="button"
                onClick={() => openAuthModal && openAuthModal('signin', activePlatform, 'learner')}
                className="btn-primary min-h-[44px] px-5 text-[14px]"
              >
                Get started
              </button>
              <span className="text-[13px] text-[#5E6168]">Sign in or create an account to open these courses.</span>
            </div>
          )}

          {activePlatform && onSwitchPlatform && isAdmin && (
            <button
              type="button"
              onClick={onSwitchPlatform}
              className={`min-h-[40px] inline-flex items-center gap-1.5 text-[14px] text-[#245BFF] hover:underline font-semibold cursor-pointer rounded-lg ${focusRing}`}
            >
              <LayoutGrid className="w-4 h-4" aria-hidden="true" />
              <span>Switch academy (Admin)</span>
            </button>
          )}
        </div>
      </div>

      {/* Signed in, but not registered for this academy yet */}
      {activePlatform && user && !isUserRegisteredForThisApp && (
        <div className="p-5 sm:p-6 rounded-[20px] bg-[#F7F7F2] border border-[#E2E2DC] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-bold text-black text-[17px]">Join {academyName} to open its courses</h2>
            <p className="text-[14px] text-[#5E6168] mt-1 leading-relaxed break-words">
              You are signed in as <strong className="text-black font-semibold">{user.email}</strong> and registered for{' '}
              <strong className="text-black font-semibold">{registeredAppNames}</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handleRegisterForCurrentApp}
              disabled={registeringApp}
              className="btn-primary min-h-[44px] px-5 text-[14px]"
            >
              {registeringApp ? 'Joining…' : `Join ${academyName}`}
            </button>
            {openAuthModal && (
              <button
                type="button"
                onClick={() => openAuthModal('signup', activePlatform, 'learner')}
                className="btn-secondary min-h-[44px] px-5 text-[14px]"
              >
                Use the full form
              </button>
            )}
            {onSwitchPlatform && (
              <button
                type="button"
                onClick={onSwitchPlatform}
                className={`min-h-[44px] px-3 text-[14px] font-semibold text-black hover:underline cursor-pointer rounded-lg ${focusRing}`}
              >
                Switch academy
              </button>
            )}
          </div>
        </div>
      )}

      {registerSuccess && (
        <div role="status" className="p-4 rounded-[14px] bg-emerald-50 border border-emerald-200 text-emerald-800 text-[14px] font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{registerSuccess}</span>
        </div>
      )}

      {/* Search and filters */}
      <div className="p-4 sm:p-6 rounded-[20px] bg-[#F7F7F2] border border-[#E2E2DC] space-y-4">
        <div className="flex flex-col md:flex-row md:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-[18px] h-[18px] text-[#5E6168]" aria-hidden="true" />
            <input
              type="text"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              maxLength={120}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              aria-label="Search courses"
              placeholder="Search courses"
              className={`${fieldControl} !min-h-[48px] !pl-11 !pr-12 !text-[16px] placeholder:text-[#5E6168]`}
            />
            {searchTerm && (
              <button
                type="button"
                onClick={(e) => {
                  setSearchTerm('');
                  e.currentTarget.parentElement?.querySelector('input')?.focus();
                }}
                aria-label="Clear search"
                className={`absolute right-1 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full flex items-center justify-center text-[#5E6168] hover:text-black cursor-pointer ${focusRing}`}
              >
                <X className="w-[18px] h-[18px]" aria-hidden="true" />
              </button>
            )}
          </div>

          <div className="flex items-center p-1 rounded-[14px] bg-white border border-[#C9CAC2] shrink-0" role="group" aria-label="How to show courses">
            {([
              ['grouped', 'By category', Layers],
              ['grid', 'All together', LayoutGrid],
            ] as const).map(([mode, label, Icon]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={viewMode === mode}
                onClick={() => setChosenView(mode)}
                className={`flex-1 md:flex-initial min-h-[40px] px-3.5 rounded-[10px] text-[14px] font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer ${focusRing} ${
                  viewMode === mode ? 'bg-[#245BFF] text-white' : 'text-black hover:bg-[#F7F7F2]'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className={`grid grid-cols-2 ${availableSubcategories.length > 0 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-3`}>
          <div ref={categoryMenuRef} className="relative min-w-0">
            <span id="catalogue-category-label" className={fieldLabel}>Category</span>
            <button
              ref={categoryButtonRef}
              id="catalogue-category-button"
              type="button"
              aria-expanded={categoryMenuOpen}
              aria-controls="catalogue-category-menu"
              aria-labelledby="catalogue-category-label catalogue-category-button"
              onClick={() => setCategoryMenuOpen(!categoryMenuOpen)}
              className={`${fieldControl} !pl-4 flex items-center justify-between gap-2 cursor-pointer text-left`}
            >
              <span className="min-w-0 wrap-break-word">{selectedCategory === 'all' ? 'All categories' : selectedCategory}</span>
              <ChevronDown className={`w-4 h-4 shrink-0 transition-transform motion-reduce:transition-none ${categoryMenuOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>

            {categoryMenuOpen && (
              <div
                id="catalogue-category-menu"
                role="group"
                aria-label="Choose a category"
                className="absolute left-0 mt-2 w-[min(320px,calc(100vw-64px))] max-h-80 overflow-y-auto bg-white border border-[#E2E2DC] rounded-[20px] shadow-[0_24px_60px_-20px_rgba(0,0,0,0.35)] z-40 p-2 space-y-0.5"
              >
                {[
                  { id: 'all', name: 'all', label: 'All categories', count: academyCourses.length },
                  ...displayCategories.map((cat) => ({
                    id: cat.id,
                    name: cat.name,
                    label: cat.name,
                    count: academyCourses.filter((c) => courseInCategory(c, cat.name)).length,
                  })),
                ].map((option) => {
                  const isSelected = selectedCategory.toLowerCase() === option.name.toLowerCase();
                  return (
                    <button
                      key={option.id}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => pickCategory(option.name)}
                      className={`w-full min-h-[44px] px-3 rounded-[12px] text-left text-[14px] flex items-center justify-between gap-3 transition-colors cursor-pointer ${focusRing} ${
                        isSelected ? 'bg-[#245BFF] text-white font-semibold' : 'text-black hover:bg-[#F7F7F2]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span className="shrink-0" aria-hidden="true">
                          {option.name === 'all' ? <Layers className="w-4 h-4" /> : renderCategoryIcon(option.name, 'w-4 h-4')}
                        </span>
                        <span className="min-w-0 wrap-break-word">{option.label}</span>
                      </span>
                      <span className={`text-[13px] shrink-0 ${isSelected ? 'text-white' : 'text-[#5E6168]'}`}>{option.count}</span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {availableSubcategories.length > 0 && (
            <div className="min-w-0">
              <label htmlFor="catalogue-topic" className={fieldLabel}>Education level</label>
              <select
                id="catalogue-topic"
                value={selectedSubcategory}
                onChange={(e) => setSelectedSubcategory(e.target.value)}
                className={fieldControl}
              >
                <option value="all">Everyone</option>
                {availableSubcategories.map((subName) => (
                  <option key={subName} value={subName}>{subName}</option>
                ))}
              </select>
            </div>
          )}

          <div className="min-w-0">
            <label htmlFor="catalogue-sport" className={fieldLabel}>Sport</label>
            <select
              id="catalogue-sport"
              value={selectedSport}
              onChange={(e) => changeSport(e.target.value)}
              className={fieldControl}
            >
              <option value="all">All sports</option>
              {sportOptions.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>

          <div className="min-w-0">
            <label htmlFor="catalogue-level" className={fieldLabel}>Level</label>
            <select
              id="catalogue-level"
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className={fieldControl}
            >
              <option value="all">All levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap min-h-[40px]">
          <span role="status" className="text-[14px] font-semibold text-black mr-1">{countLabel(filteredCourses.length)}</span>
          {activeFilters.map((filter) => (
            <button
              key={filter.key}
              type="button"
              onClick={filter.clear}
              aria-label={`Remove filter ${filter.label}`}
              className={`min-h-[40px] max-w-full px-3.5 rounded-full bg-white border border-[#C9CAC2] hover:border-black text-[13px] font-semibold text-black inline-flex items-center gap-1.5 transition-colors cursor-pointer ${focusRing}`}
            >
              <span className="min-w-0 wrap-break-word">{filter.label}</span>
              <X className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            </button>
          ))}
          {activeFilters.length > 0 && (
            <button
              type="button"
              onClick={resetFilters}
              className={`min-h-[40px] px-2 text-[14px] text-[#245BFF] hover:underline font-semibold cursor-pointer rounded-lg ${focusRing}`}
            >
              Clear all
            </button>
          )}
        </div>
      </div>

      {/* Courses */}
      {answer && filteredCourses.length + elsewhere.length > 0 && (answer.corrected || answer.closest) && (
        <p role="status" className="text-[15px] text-[#5E6168]">
          {answer.closest ? (
            <>No course has all the words of <strong className="text-black">{asked}</strong>. These are the closest.</>
          ) : (
            <>Showing results for <strong className="text-black">{answer.corrected}</strong>. You typed “{asked}”.</>
          )}
        </p>
      )}
      {filteredCourses.length === 0 && elsewhere.length > 0 ? null : filteredCourses.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="No courses match your search"
          message={
            answer?.hits.length
              ? 'There are courses for your words, but the filters hide them. Clear the filters to see them.'
              : 'Check the spelling, or try a shorter or more general word. You can also look through the categories.'
          }
          actionLabel="Show all courses"
          onAction={resetFilters}
        />
      ) : viewMode === 'grouped' ? (
        <div className="space-y-10 sm:space-y-12">
          {displayCategories
            .filter((cat) => selectedCategory === 'all' || cat.name.toLowerCase() === selectedCategory.toLowerCase())
            .map((cat) => {
              const catCourses = filteredCourses.filter(
                (c) => courseInCategory(c, cat.name)
              );

              if (catCourses.length === 0) return null;

              // Each course once; the level buttons narrow the list. With a level chosen in the filters they are not needed.
              const tabs = selectedSubcategory === 'all' ? levelTabs(catCourses, cat) : [];
              const chosen = tabs.some((t) => t.name === levelOf[cat.id]) ? levelOf[cat.id] : '';
              const shown = chosen ? catCourses.filter((c) => courseInSubcategory(c, chosen, [cat], cat.name)) : catCourses;

              return (
                <section key={cat.id} className="space-y-5" aria-label={cat.name}>
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="flex items-start gap-3.5 min-w-0 flex-1 basis-[260px]">
                      <div className="w-12 h-12 rounded-[14px] flex items-center justify-center shrink-0 bg-[#EEF2FF] text-[#245BFF]" aria-hidden="true">
                        {renderCategoryIcon(cat.name, 'w-6 h-6')}
                      </div>
                      <div className="min-w-0">
                        <h2 className="text-[20px] sm:text-[24px] font-extrabold text-black tracking-tight leading-[1.2]">{cat.name}</h2>
                        <p className="text-[14px] text-[#5E6168] mt-0.5 max-w-[65ch] leading-relaxed">
                          {countLabel(catCourses.length)}
                          {cat.description ? `. ${cat.description}` : ''}
                        </p>
                      </div>
                    </div>

                    {selectedCategory === 'all' && (
                      <button
                        type="button"
                        onClick={() => changeCategory(cat.name)}
                        aria-label={`Show only ${cat.name}`}
                        className={`min-h-[40px] px-4 rounded-full bg-white hover:bg-[#F7F7F2] border border-[#C9CAC2] text-[13px] font-semibold text-black transition-colors cursor-pointer ${focusRing}`}
                      >
                        Show only these
                      </button>
                    )}
                  </div>

                  <LevelButtons category={cat.name} total={catCourses.length} tabs={tabs} value={chosen} onChange={(name) => setLevelOf((prev) => ({ ...prev, [cat.id]: name }))} />
                  <div className={courseGrid}>{shown.map((course) => renderCourseCard(course, 'h3'))}</div>
                </section>
              );
            })}
        </div>
      ) : (
        <div className={courseGrid}>{filteredCourses.map((course) => renderCourseCard(course, 'h2'))}</div>
      )}

      {elsewhere.length > 0 && (
        <section aria-label="In other academies" className="space-y-5">
          <h2 className="text-[20px] sm:text-[24px] font-extrabold text-black tracking-tight leading-[1.2]">In other academies</h2>
          <p className="!mt-1 text-[14px] text-[#5E6168]">
            {filteredCourses.length === 0 ? `${academyName} has no course for this search. ` : ''}{countLabel(elsewhere.length)} found in our other academies.
          </p>
          <div className={courseGrid}>{elsewhere.map((course) => renderCourseCard(course, 'h3'))}</div>
        </section>
      )}
    </div>
  );
};
