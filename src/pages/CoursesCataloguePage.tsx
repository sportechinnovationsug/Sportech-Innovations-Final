import React, { useState, useMemo, useEffect } from 'react';
import {
  BookOpen,
  Search,
  Clock,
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
  ChevronRight,
  X,
  Lock,
  Unlock,
  Compass,
  Scale,
  Cpu,
  Briefcase,
} from 'lucide-react';
import { Course, Sport, CourseCategory, ServiceId } from '../types';
import { educationService } from '../services/educationService';
import { useAuth } from '../context/AuthContext';
import { getCourseCoverImage } from '../utils/courseImages';
import { resolveCoursePricing, useForexRate } from '../utils/forex';
import { getReadableErrorMessage } from '../firebase/errors';
import { dispatchRuntimeNotice } from '../utils/safeHelpers';
import { buildCourseSharePayload } from '../utils/shareHelpers';
import { ShareButton } from '../components/common/ShareButton';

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
  initialCategory,
  initialSubcategory,
}) => {
  const { user, profile, isAdmin, isEducator, isRegisteredForApp, registerForApp } = useAuth();
  const [registeringApp, setRegisteringApp] = useState(false);
  const [registerSuccess, setRegisterSuccess] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState(initialSearchTerm);
  const [selectedSport, setSelectedSport] = useState<string>(selectedSportId || 'all');
  const [selectedLevel, setSelectedLevel] = useState<string>('all');
  const [selectedCategory, setSelectedCategory] = useState<string>(initialCategory || 'all');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(initialSubcategory || 'all');
  const [categoryMenuOpen, setCategoryMenuOpen] = useState(false);
  const { rateData } = useForexRate();
  const [viewMode, setViewMode] = useState<'grouped' | 'grid'>('grouped');
  const [categories, setCategories] = useState<CourseCategory[]>(initialCategories || []);

  useEffect(() => {
    if (selectedSportId !== undefined) {
      setSelectedSport(selectedSportId);
    }
  }, [selectedSportId]);

  useEffect(() => {
    if (initialSearchTerm) {
      setSearchTerm(initialSearchTerm);
    }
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

  const getPlatformDetails = () => {
    switch (activePlatform) {
      case 'code-academy':
        return {
          title: 'Sportech Code Academy Courses',
          subtitle: 'Software engineering, Python data analytics, AI & digital skills for sports organizations.',
          badge: 'Code Academy App',
          badgeClass: 'bg-blue-50 text-blue-700 border border-blue-200',
          themeColor: 'text-blue-600',
        };
      case 'athlete-education':
        return {
          title: 'Sportech Athlete Academy Programmes',
          subtitle: 'Dual-career planning, personal finance, WADA integrity, and life beyond competition.',
          badge: 'Athlete Academy App',
          badgeClass: 'bg-indigo-50 text-indigo-700 border border-indigo-200',
          themeColor: 'text-indigo-600',
        };
      case 'coach-education':
        return {
          title: 'Sportech Coaches Academy Curricula',
          subtitle: 'Tactical periodisation, game models, session plans, and safeguarding across sporting disciplines.',
          badge: 'Coaches Academy App',
          badgeClass: 'bg-teal-50 text-teal-800 border border-teal-200',
          themeColor: 'text-teal-700',
        };
      case 'referees-academy':
        return {
          title: 'Sportech Referees Academy Curricula',
          subtitle: 'FIFA & IFAB Laws of the Game, VAR video incident review protocols, match conditioning & conflict control.',
          badge: 'Referees Academy App',
          badgeClass: 'bg-amber-50 text-amber-800 border border-amber-200',
          themeColor: 'text-amber-700',
        };
      default:
        return {
          title: 'Curriculum & Courses Catalogue',
          subtitle: 'Explore courses organized across Math, Technology and Engineering, Sports, Science, Business, Management, and Humanities and Arts.',
          badge: 'All Platform Tracks',
          badgeClass: 'bg-slate-100 text-slate-700 border border-slate-200',
          themeColor: 'text-blue-600',
        };
    }
  };

  const details = getPlatformDetails();

  const isUserRegisteredForThisApp = useMemo(() => {
    if (!activePlatform) return true;
    if (isAdmin || isEducator) return true;
    if (!user) return false;
    return isRegisteredForApp(activePlatform);
  }, [activePlatform, isAdmin, isEducator, user, isRegisteredForApp, profile]);

  const registeredAppNames = useMemo(() => {
    if (!profile?.registeredServices || profile.registeredServices.length === 0) {
      if (profile?.targetService && profile.targetService !== 'all') {
        return profile.targetService === 'code-academy' ? 'Code Academy' : profile.targetService === 'athlete-education' ? 'Athlete Education' : profile.targetService === 'referees-academy' ? 'Referees Academy' : 'Coach Education';
      }
      return 'Code Academy';
    }
    return profile.registeredServices
      .map((s) => (s === 'code-academy' ? 'Code Academy' : s === 'athlete-education' ? 'Athlete Education' : s === 'referees-academy' ? 'Referees Academy' : 'Coach Education'))
      .join(', ');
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
      setRegisterSuccess(`Account registered for ${details.badge}! The entire course menu is now unlocked.`);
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

  // Color theme per category
  const getCategoryColor = (categoryName: string) => {
    const lower = categoryName.toLowerCase();
    if (lower.includes('math')) return { bg: 'bg-purple-50', text: 'text-purple-800', border: 'border-purple-200', iconBg: 'bg-purple-100 text-purple-900 border-purple-300' };
    if (lower.includes('tech') || lower.includes('engin') || lower.includes('software') || lower.includes('code') || lower.includes('data')) return { bg: 'bg-blue-50', text: 'text-blue-800', border: 'border-blue-200', iconBg: 'bg-blue-100 text-blue-900 border-blue-300' };
    if (lower.includes('sport') || lower.includes('coach')) return { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', iconBg: 'bg-amber-100 text-amber-900 border-amber-300' };
    if (lower.includes('scien') || lower.includes('chem') || lower.includes('bio') || lower.includes('physic')) return { bg: 'bg-cyan-50', text: 'text-cyan-800', border: 'border-cyan-200', iconBg: 'bg-cyan-100 text-cyan-900 border-cyan-300' };
    if (lower.includes('busin') || lower.includes('financ') || lower.includes('econ')) return { bg: 'bg-emerald-50', text: 'text-emerald-800', border: 'border-emerald-200', iconBg: 'bg-emerald-100 text-emerald-900 border-emerald-300' };
    if (lower.includes('manag') || lower.includes('admin') || lower.includes('lead')) return { bg: 'bg-indigo-50', text: 'text-indigo-800', border: 'border-indigo-200', iconBg: 'bg-indigo-100 text-indigo-900 border-indigo-300' };
    if (lower.includes('human') || lower.includes('art') || lower.includes('graphic')) return { bg: 'bg-rose-50', text: 'text-rose-800', border: 'border-rose-200', iconBg: 'bg-rose-100 text-rose-900 border-rose-300' };
    if (lower.includes('referee') || lower.includes('law') || lower.includes('var')) return { bg: 'bg-amber-50', text: 'text-amber-800', border: 'border-amber-200', iconBg: 'bg-amber-100 text-amber-900 border-amber-300' };
    return { bg: 'bg-slate-50', text: 'text-slate-800', border: 'border-slate-200', iconBg: 'bg-slate-100 text-slate-800 border-slate-300' };
  };

  const resolveCategoryServiceId = (cat: CourseCategory): ServiceId | 'all' => {
    if (!cat.serviceId || cat.serviceId === 'all') return 'all';
    return cat.serviceId;
  };

  // Categories filtered to current active platform / app (universal categories always show)
  const appCategories = useMemo(() => {
    return categories.filter((c) => {
      if (!activePlatform) return true;
      const resolved = resolveCategoryServiceId(c);
      return resolved === 'all' || resolved === activePlatform;
    });
  }, [categories, activePlatform]);

  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      // 1. Strict platform isolation: If inside a platform app, show ONLY that service's courses!
      if (activePlatform && c.serviceId !== activePlatform) {
        return false;
      }

      // 2. Search term
      const matchesSearch =
        c.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.description.toLowerCase().includes(searchTerm.toLowerCase()) ||
        c.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (c.subcategory || '').toLowerCase().includes(searchTerm.toLowerCase());

      // 3. Category filter
      const matchesCategory =
        selectedCategory === 'all' ||
        c.category?.toLowerCase() === selectedCategory.toLowerCase();

      // 3b. Subcategory filter
      const matchesSubcategory =
        selectedSubcategory === 'all' ||
        (c.subcategory || '').toLowerCase() === selectedSubcategory.toLowerCase();

      // 4. Sport filter (in relation to the sport selected)
      const matchesSport =
        selectedSport === 'all' ||
        c.sportId === selectedSport ||
        c.sportId === 'all-sports';

      // 5. Level filter
      const matchesLevel = selectedLevel === 'all' || c.level === selectedLevel;

      return matchesSearch && matchesCategory && matchesSubcategory && matchesSport && matchesLevel;
    });
  }, [courses, activePlatform, searchTerm, selectedCategory, selectedSubcategory, selectedSport, selectedLevel]);

  // Distinct category list from categories table + any custom ones attached to courses
  const displayCategories = useMemo(() => {
    const knownNames = new Set(appCategories.map((cat) => cat.name.toLowerCase()));
    const list: CourseCategory[] = [...appCategories];

    // Check if courses in this app have any additional categories not yet registered
    courses.forEach((c) => {
      if (activePlatform && c.serviceId !== activePlatform) return;
      if (c.category && !knownNames.has(c.category.toLowerCase())) {
        knownNames.add(c.category.toLowerCase());
        list.push({
          id: `cat-${c.category.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: c.category,
          slug: c.category.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          description: `Courses focused on ${c.category}.`,
          icon: 'BookOpen',
          serviceId: c.serviceId,
        });
      }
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
      if (selectedCategory !== 'all' && c.category?.toLowerCase() !== selectedCategory.toLowerCase()) return;
      if (c.subcategory) names.add(c.subcategory);
    });
    return Array.from(names);
  }, [displayCategories, courses, activePlatform, selectedCategory]);

  // Render a Course Card
  const renderCourseCard = (course: Course) => {
    const isCode = course.serviceId === 'code-academy';
    const isAthlete = course.serviceId === 'athlete-education';
    const badgeClass = isCode
      ? 'bg-blue-50 text-blue-700 border-blue-200'
      : isAthlete
      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
      : 'bg-teal-50 text-teal-800 border-teal-200';

    const colors = getCategoryColor(course.category);
    const isLockedForUser = activePlatform && !isUserRegisteredForThisApp;

    return (
      <div
        key={course.id}
        onClick={() => {
          if (isLockedForUser) {
            handleRegisterForCurrentApp();
          } else {
            setSelectedCourse(course);
          }
        }}
        className="cursor-pointer group rounded-2xl bg-white border border-slate-200 overflow-hidden flex flex-col justify-between hover:border-slate-300 hover:shadow-md transition-all shadow-xs relative"
      >
        <div>
          <div className="relative h-44 overflow-hidden bg-[#0f172a]">
            {getCourseCoverImage(course) ? (
              <img
                src={getCourseCoverImage(course)}
                alt={course.title}
                className={`w-full h-full object-cover group-hover:scale-105 transition-transform duration-300 ${isLockedForUser ? 'filter grayscale-[25%] opacity-90' : ''}`}
              />
            ) : (
              <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950" />
            )}
            <div className="absolute inset-0 bg-linear-to-t from-slate-950/75 via-transparent to-transparent" />

            <div className="absolute top-3 left-3 flex gap-1.5 flex-wrap">
              <span className={`px-2.5 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider border shadow-xs ${badgeClass}`}>
                {isCode ? 'Code' : isAthlete ? 'Athlete' : 'Coach'}
              </span>
              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase flex items-center gap-1 border shadow-xs ${colors.bg} ${colors.text} ${colors.border}`}>
                {renderCategoryIcon(course.category, "w-3 h-3")}
                <span>{course.category}</span>
              </span>
              {course.subcategory && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-600 text-white border border-indigo-700 shadow-xs">
                  {course.subcategory}
                </span>
              )}
              {course.sportId && course.sportId !== 'all-sports' && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-400 text-slate-950 flex items-center gap-1 shadow-xs font-['Space_Grotesk']">
                  <Compass className="w-3 h-3 text-slate-900" />
                  <span>{sports.find((s) => s.id === course.sportId)?.name || course.sportId}</span>
                </span>
              )}
              {isLockedForUser && (
                <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-amber-400 text-slate-950 flex items-center gap-1 shadow-xs font-['Space_Grotesk']">
                  <Lock className="w-3 h-3" />
                  <span>Sign Up to Unlock</span>
                </span>
              )}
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
              />
            </div>

            <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between text-xs text-white">
              <span className="flex items-center gap-1 text-[11px] font-medium text-slate-100">
                <Clock className="w-3.5 h-3.5 text-blue-300" />
                {course.duration}
              </span>
              <span className="px-2 py-0.5 rounded bg-black/60 text-[10px] font-semibold text-white border border-white/20">
                {course.level}
              </span>
            </div>
          </div>

          <div className="p-5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold text-blue-600 mb-1.5 flex-wrap">
              <span className="flex items-center gap-1">
                <Layers className="w-3.5 h-3.5" />
                <span>{course.lessonCount || 4} Units / Lessons</span>
              </span>
              {(course.year || course.semester) && (
                <span className="px-2 py-0.5 rounded bg-teal-50 text-teal-800 border border-teal-200 text-[10px] font-bold">
                  {course.year || 'Year 1'}{course.semester ? ` • ${course.semester}` : ''}
                </span>
              )}
            </div>
            <h4 className="text-base font-bold text-slate-900 group-hover:text-blue-600 transition-colors line-clamp-2 font-['Azonix'] leading-snug">
              {course.title}
            </h4>
            <p className="mt-2 text-xs text-slate-600 line-clamp-3 leading-relaxed">
              {course.description}
            </p>
          </div>
        </div>

        <div className="px-5 pb-4 pt-3 border-t border-slate-100 mt-2 space-y-2.5 text-xs">
          {(() => {
            const pricing = resolveCoursePricing(course, rateData.ugxPerUsd);
            return pricing.isFree ? (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200">
                <span className="font-extrabold text-emerald-700 uppercase text-[11px] tracking-wider">
                  FREE COURSE
                </span>
                <span className="text-[11px] font-semibold text-emerald-700">
                  UGX 0 &bull; $0.00 USD
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-slate-50 border border-slate-200">
                <span className="font-extrabold text-slate-900 font-['Space_Grotesk']">
                  {pricing.ugxFormatted}
                </span>
                <span className="font-bold text-emerald-700 text-[11px]">
                  &asymp; {pricing.usdFormatted} USD
                </span>
              </div>
            );
          })()}
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px] text-slate-500 truncate max-w-[140px]">
              {course.instructorName || 'Sportech Faculty'}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onManageCourse && (isAdmin || isEducator) && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onManageCourse(course);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-[11px] font-bold transition-colors cursor-pointer"
                >
                  Select
                </button>
              )}
              <span className="text-xs font-semibold text-blue-600 group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
                <span>{isAdmin || isEducator ? 'Open Course Workspace' : 'View Syllabus'}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-8 sm:space-y-10 pb-16 sm:pb-20 max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 pt-5 sm:pt-8 bg-white text-slate-900">
      
      {/* Header */}
      <div className="text-center max-w-3xl mx-auto space-y-3">
        <div className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider ${details.badgeClass}`}>
          <BookOpen className="w-3.5 h-3.5" />
          <span>{details.badge}</span>
        </div>
        <h1 className="text-2xl sm:text-4xl font-extrabold text-slate-900 font-['Azonix'] tracking-tight">
          {details.title}
        </h1>
        <p className="text-xs sm:text-sm text-slate-600 max-w-2xl mx-auto leading-relaxed">
          {details.subtitle}
        </p>

        {activePlatform && onSwitchPlatform && isAdmin && (
          <div className="pt-1">
            <button
              onClick={onSwitchPlatform}
              className="inline-flex items-center gap-1.5 text-xs text-blue-600 hover:text-blue-700 font-semibold underline cursor-pointer"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Looking for another platform? Switch application (Admin)</span>
            </button>
          </div>
        )}

        {/* REGISTRATION NOTICE BANNER (Enforces: user signs up for another app to view entire course menu) */}
        {activePlatform && user && !isUserRegisteredForThisApp && (
          <div className="mt-4 p-5 rounded-2xl bg-linear-to-r from-blue-50 to-indigo-50 border border-blue-200 text-left space-y-3 shadow-xs animate-in fade-in">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Lock className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-bold text-slate-900 text-base font-['Azonix']">
                    Sign up for {details.badge} to View the Entire Course Menu
                  </h3>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-100 text-blue-800 border border-blue-200">
                    Registration Required
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  You are signed in as <strong className="text-slate-800">{user.email}</strong> (Currently registered for: <strong className="text-slate-800">{registeredAppNames}</strong>). To unlock the full course catalog, syllabus breakdowns, unit topics, quizzes, and learning materials in <strong>{details.title}</strong>, please sign up / register for this application.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1 flex-wrap">
              <button
                type="button"
                onClick={handleRegisterForCurrentApp}
                disabled={registeringApp}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              >
                <Unlock className="w-4 h-4" />
                <span>
                  {registeringApp ? 'Registering Account...' : `Sign Up / Register for ${details.badge} (Unlock Entire Menu)`}
                </span>
              </button>

              {openAuthModal && (
                <button
                  type="button"
                  onClick={() => openAuthModal('signup', activePlatform, 'learner')}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold transition-colors shadow-xs cursor-pointer"
                >
                  Sign Up with Full Form
                </button>
              )}

              {onSwitchPlatform && (
                <button
                  type="button"
                  onClick={onSwitchPlatform}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 hover:text-slate-900 hover:underline cursor-pointer"
                >
                  Switch back to your registered app
                </button>
              )}
            </div>
          </div>
        )}

        {registerSuccess && (
          <div className="mt-4 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{registerSuccess}</span>
          </div>
        )}

        {/* GUEST NOTICE BANNER */}
        {!user && activePlatform && (
          <div className="mt-4 p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-left">
            <div className="flex items-start sm:items-center gap-3 min-w-0 w-full sm:w-auto">
              <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-slate-900">
                  Welcome to {details.badge}
                </p>
                <p className="text-[11px] text-slate-500 leading-snug">
                  Sign in to your registered application, or sign up for this app to unlock the entire course menu.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
              <button
                type="button"
                onClick={() => openAuthModal && openAuthModal('signup', activePlatform, 'learner')}
                className="flex-1 sm:flex-initial px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer text-center"
              >
                Get started
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Filter and Search Bar with Category Dropdown Menu */}
      <div className="p-4 sm:p-6 rounded-2xl bg-slate-50 border border-slate-200 space-y-4 shadow-xs">
        
        {/* Top Search & Category Menu Bar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
          {/* Search input */}
          <div className="relative flex-1 w-full">
            <Search className="absolute left-3.5 top-3 w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search courses, topics, keywords..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-300 rounded-xl text-xs sm:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
            />
          </div>

          {/* CATEGORY DROPDOWN MENU (No horizontal scrolling!) */}
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => setCategoryMenuOpen(!categoryMenuOpen)}
              className="w-full md:w-auto px-4 py-2.5 bg-white border border-slate-300 hover:border-slate-400 rounded-xl text-xs font-semibold text-slate-800 flex items-center justify-between gap-2 shadow-xs transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Layers className="w-4 h-4 text-blue-600 shrink-0" />
                <span className="truncate">
                  {selectedCategory === 'all'
                    ? `Categories Menu (${displayCategories.length})`
                    : `Category: ${selectedCategory}`}
                </span>
              </div>
              <ChevronDown className={`w-3.5 h-3.5 text-slate-400 transition-transform ${categoryMenuOpen ? 'rotate-180' : ''}`} />
            </button>

            {/* Menu Dropdown Panel */}
            {categoryMenuOpen && (
              <div className="absolute right-0 mt-2 w-[min(90vw,20rem)] bg-white border border-slate-200 rounded-2xl shadow-2xl z-40 p-2 space-y-1 animate-in fade-in">
                <div className="px-3 py-2 border-b border-slate-100 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <span>Select Curriculum Category</span>
                  <button
                    type="button"
                    onClick={() => setCategoryMenuOpen(false)}
                    className="p-1 text-slate-400 hover:text-slate-700 rounded"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="max-h-72 overflow-y-auto space-y-1 py-1">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSelectedSubcategory('all');
                      setCategoryMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2 rounded-xl text-left text-xs font-semibold flex items-center justify-between transition-colors ${
                      selectedCategory === 'all'
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <Layers className="w-4 h-4" />
                      <span>All Categories</span>
                    </div>
                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-slate-200 text-slate-800 font-bold">
                      {courses.length}
                    </span>
                  </button>

                  {displayCategories.map((cat) => {
                    const count = courses.filter(
                      (c) => c.category?.toLowerCase() === cat.name.toLowerCase()
                    ).length;
                    const isSelected = selectedCategory.toLowerCase() === cat.name.toLowerCase();

                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => {
                          setSelectedCategory(cat.name);
                          setSelectedSubcategory('all');
                          setCategoryMenuOpen(false);
                        }}
                        className={`w-full px-3 py-2 rounded-xl text-left text-xs flex items-center justify-between transition-colors ${
                          isSelected
                            ? 'bg-blue-600 text-white font-semibold'
                            : 'text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="shrink-0">{renderCategoryIcon(cat.name, "w-4 h-4")}</span>
                          <span className="truncate">{cat.name}</span>
                        </div>
                        <span
                          className={`ml-2 px-1.5 py-0.2 rounded-full text-[10px] font-bold shrink-0 ${
                            isSelected ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* View mode toggle */}
          <div className="flex items-center justify-center bg-white p-1 rounded-xl border border-slate-300 text-xs shrink-0 self-stretch sm:self-end md:self-auto">
            <button
              type="button"
              onClick={() => setViewMode('grouped')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'grouped'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Grouped</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>
          </div>
        </div>

        {/* Secondary Filters & Active Category Badge */}
        <div className={`grid grid-cols-1 sm:grid-cols-2 ${availableSubcategories.length > 0 ? 'md:grid-cols-4' : 'md:grid-cols-3'} gap-3 pt-3 border-t border-slate-200`}>
          
          {/* Active Category Indicator */}
          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Selected Category
            </label>
            <div className="flex items-center gap-2">
              <span className="px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 flex-1 truncate">
                {selectedCategory === 'all' ? 'All Categories in this App' : selectedCategory}
              </span>
              {selectedCategory !== 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategory('all');
                    setSelectedSubcategory('all');
                  }}
                  className="px-2.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold"
                  title="Clear Category Filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {availableSubcategories.length > 0 && (
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                Subcategory
              </label>
              <div className="flex items-center gap-2">
                <select
                  value={selectedSubcategory}
                  onChange={(e) => setSelectedSubcategory(e.target.value)}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-100 focus:border-indigo-600 font-medium"
                >
                  <option value="all">All Subcategories</option>
                  {availableSubcategories.map((subName) => (
                    <option key={subName} value={subName}>
                      {subName}
                    </option>
                  ))}
                </select>
                {selectedSubcategory !== 'all' && (
                  <button
                    type="button"
                    onClick={() => setSelectedSubcategory('all')}
                    className="px-2.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold shrink-0"
                    title="Clear Subcategory Filter"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Associated Sport Discipline
            </label>
            <div className="flex items-center gap-2">
              <select
                value={selectedSport}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedSport(val);
                  if (setSelectedSportId) {
                    setSelectedSportId(val);
                  }
                }}
                className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-medium"
              >
                <option value="all">All Sports / Cross-Discipline</option>
                {sports.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              {selectedSport !== 'all' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSport('all');
                    if (setSelectedSportId) {
                      setSelectedSportId('all');
                    }
                  }}
                  className="px-2.5 py-2 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 text-xs font-semibold shrink-0"
                  title="Clear Sport Filter"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
              Target Level
            </label>
            <select
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
            >
              <option value="all">All Levels</option>
              <option value="Beginner">Beginner</option>
              <option value="Intermediate">Intermediate</option>
              <option value="Advanced">Advanced</option>
            </select>
          </div>
        </div>

        {/* Active Filters Bar */}
        {(searchTerm || selectedCategory !== 'all' || selectedSubcategory !== 'all' || selectedSport !== 'all' || selectedLevel !== 'all') && (
          <div className="pt-2 flex items-center justify-between text-xs text-slate-600 border-t border-slate-200">
            <span>Showing {filteredCourses.length} courses matching your criteria</span>
            <button
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('all');
                setSelectedSubcategory('all');
                setSelectedSport('all');
                if (setSelectedSportId) setSelectedSportId('all');
                setSelectedLevel('all');
              }}
              className="text-blue-600 hover:underline font-semibold cursor-pointer"
            >
              Reset all filters
            </button>
          </div>
        )}
      </div>

      {/* Courses Content */}
      {filteredCourses.length === 0 ? (
        <div className="text-center py-16 p-8 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
          <BookOpen className="w-12 h-12 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-900">No courses found matching your query</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Try choosing another category from the categories menu or resetting your search.
          </p>
          <button
            onClick={() => {
              setSearchTerm('');
              setSelectedCategory('all');
              setSelectedSubcategory('all');
              setSelectedSport('all');
              setSelectedLevel('all');
            }}
            className="px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold text-xs transition-colors hover:bg-blue-700 cursor-pointer"
          >
            Show All Courses
          </button>
        </div>
      ) : viewMode === 'grouped' ? (
        /* Grouped by Category View */
        <div className="space-y-12">
          {displayCategories
            .filter((cat) => selectedCategory === 'all' || cat.name.toLowerCase() === selectedCategory.toLowerCase())
            .map((cat) => {
              const catCourses = filteredCourses.filter(
                (c) => c.category?.toLowerCase() === cat.name.toLowerCase()
              );

              if (catCourses.length === 0) return null;

              const colors = getCategoryColor(cat.name);

              // Collect ordered subcategories for this category (declared + any on courses)
              const orderedSubNames: string[] = [];
              const seenSubLower = new Set<string>();
              (cat.subcategories || []).forEach((s) => {
                if (s.name && !seenSubLower.has(s.name.toLowerCase())) {
                  seenSubLower.add(s.name.toLowerCase());
                  orderedSubNames.push(s.name);
                }
              });
              catCourses.forEach((c) => {
                if (c.subcategory && !seenSubLower.has(c.subcategory.toLowerCase())) {
                  seenSubLower.add(c.subcategory.toLowerCase());
                  orderedSubNames.push(c.subcategory);
                }
              });

              const coursesWithSub = catCourses.filter((c) => c.subcategory && c.subcategory.trim());
              const coursesWithoutSub = catCourses.filter((c) => !c.subcategory || !c.subcategory.trim());
              const shouldGroupBySub = orderedSubNames.length > 0 && coursesWithSub.length > 0;

              return (
                <section key={cat.id} className="space-y-6">
                  {/* Category Banner */}
                  <div className={`p-5 rounded-2xl border ${colors.border} ${colors.bg} flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs`}>
                    <div className="flex items-start gap-3.5">
                      <div className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 border shadow-xs ${colors.iconBg}`}>
                        {renderCategoryIcon(cat.name, "w-6 h-6")}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-xl font-extrabold text-slate-900 font-['Azonix'] tracking-tight">
                            {cat.name}
                          </h2>
                          {orderedSubNames.length > 0 && (
                            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-indigo-600 text-white shadow-xs">
                              {orderedSubNames.length} {orderedSubNames.length === 1 ? 'Subcategory' : 'Subcategories'}
                            </span>
                          )}
                          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase bg-white/80 text-slate-800 border border-slate-200 shadow-xs">
                            {catCourses.length} {catCourses.length === 1 ? 'Course' : 'Courses'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 max-w-2xl leading-relaxed">
                          {cat.description}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat.name);
                        setSelectedSubcategory('all');
                      }}
                      className="text-xs font-bold text-blue-700 hover:text-blue-800 hover:underline flex items-center gap-1 self-start sm:self-auto cursor-pointer"
                    >
                      <span>Filter to {cat.name}</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Courses grouped by Subcategory or Flat Grid */}
                  {shouldGroupBySub ? (
                    <div className="space-y-7 pl-0 sm:pl-3 border-l-0 sm:border-l-2 sm:border-slate-200">
                      {orderedSubNames.map((subName) => {
                        const subCourses = catCourses.filter(
                          (c) => (c.subcategory || '').toLowerCase() === subName.toLowerCase()
                        );
                        if (subCourses.length === 0) return null;

                        return (
                          <div key={subName} className="space-y-4">
                            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                              <div className="flex items-center gap-2">
                                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-xs font-bold font-['Space_Grotesk']">
                                  {subName}
                                </span>
                                <span className="text-xs font-semibold text-slate-500">
                                  {subCourses.length} {subCourses.length === 1 ? 'Course' : 'Courses'}
                                </span>
                              </div>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                              {subCourses.map((course) => renderCourseCard(course))}
                            </div>
                          </div>
                        );
                      })}

                      {coursesWithoutSub.length > 0 && (
                        <div className="space-y-4">
                          <div className="flex items-center gap-2 pb-2 border-b border-slate-200">
                            <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 border border-slate-200 text-xs font-bold font-['Space_Grotesk']">
                              General / Core Modules
                            </span>
                            <span className="text-xs font-semibold text-slate-500">
                              {coursesWithoutSub.length} {coursesWithoutSub.length === 1 ? 'Course' : 'Courses'}
                            </span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {coursesWithoutSub.map((course) => renderCourseCard(course))}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {catCourses.map((course) => renderCourseCard(course))}
                    </div>
                  )}
                </section>
              );
            })}
        </div>
      ) : (
        /* Flat Grid View */
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredCourses.map((course) => renderCourseCard(course))}
        </div>
      )}

    </div>
  );
};
