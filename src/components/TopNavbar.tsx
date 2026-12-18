import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  UserPlus,
  ChevronDown,
  ChevronRight,
  HelpCircle,
  BookOpen,
  Layers,
  Settings,
  LogOut,
  Mail,
  ShieldCheck,
  Calendar,
  Phone,
  Edit3,
  GraduationCap,
  LifeBuoy,
  FileCheck,
  Award,
  Shield,
  Monitor,
  Home,
  LayoutGrid,
  Compass,
  Code2,
  Trophy,
  Scale,
  Mic,
  Radio,
  Users,
  Database,
  Cpu,
  MessageSquare,
  Building2,
  ClipboardCheck,
  Lightbulb,
  BarChart3,
  LayoutTemplate,
  Bug,
  KeyRound,
  FileText,
  X,
  Info,
  FolderOpen,
  Newspaper,
  QrCode,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Course, CourseCategory, ServiceId, Sport } from '../types';
import { SportechInnovationsLogo } from './SportechInnovationsLogo';
import { SportIcon } from './SportIcon';
import type { AdminTab } from '../pages/AdminPage';

export interface TopNavbarProps {
  currentView: string;
  setCurrentView: (view: string) => void;
  activePlatform?: ServiceId | null;
  onSelectPlatform?: (serviceId: ServiceId | null, targetView?: string) => void;
  sports?: Sport[];
  onSelectSport?: (sportId: string) => void;
  categories?: CourseCategory[];
  courses?: Course[];
  onSelectCourse?: (course: Course) => void;
  onSelectCategory?: (categoryName: string, subcategoryName?: string) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onSearchSubmit: (q: string) => void;
  openAuthModal: (mode?: 'signin' | 'signup', service?: ServiceId) => void;
  openEnquiryModal: () => void;
  openDocsModal: () => void;
  openScheduleModal: () => void;
  openAccountSettings: () => void;
  openBrandModal?: () => void;
  adminActiveTab?: AdminTab;
  setAdminActiveTab?: (tab: AdminTab) => void;
  openHelpDeskModal?: (topic?: string) => void;
  pendingApprovalsCount?: number;
  openErrorReportsCount?: number;
  overlayHero?: boolean;
}

export const TopNavbar: React.FC<TopNavbarProps> = ({
  currentView,
  setCurrentView,
  activePlatform,
  onSelectPlatform,
  sports = [],
  onSelectSport,
  categories = [],
  courses = [],
  onSelectCourse,
  onSelectCategory,
  searchQuery,
  setSearchQuery,
  onSearchSubmit,
  openAuthModal,
  openEnquiryModal,
  openDocsModal,
  overlayHero = false,
  openScheduleModal,
  openAccountSettings,
  openBrandModal,
  adminActiveTab = 'materials',
  setAdminActiveTab,
  openHelpDeskModal,
  pendingApprovalsCount = 0,
  openErrorReportsCount = 0,
}) => {
  type ExploreCategoryKey =
    | 'course-categories'
    | 'platform'
    | 'academies'
    | 'sports'
    | 'tools'
    | 'educator'
    | 'admin-governance'
    | 'admin-cms'
    | 'admin-system';

  const {
    user,
    profile,
    isAdmin,
    isSuperAdmin,
    isEducator,
    activeAdminPlatform,
    setActiveAdminPlatform,
    getPlatformDisplayName,
    logout,
  } = useAuth();

  const allowedAdminPlatforms =
    !isAdmin
      ? []
      : isSuperAdmin
      ? ['all']
      : profile?.assignedPlatforms && profile.assignedPlatforms.length > 0
      ? profile.assignedPlatforms
      : ['sportech-education'];

  const customAdminPlatformId =
    allowedAdminPlatforms.find(
      (p) =>
        p !== 'all' &&
        p !== 'sportech-education' &&
        p !== 'sportech-innovations' &&
        p !== 'sportech-podcast' &&
        p !== 'sportech-shop'
    ) ||
    (isSuperAdmin &&
    activeAdminPlatform !== 'sportech-education' &&
    activeAdminPlatform !== 'sportech-innovations' &&
    activeAdminPlatform !== 'sportech-podcast' &&
    activeAdminPlatform !== 'sportech-shop'
      ? activeAdminPlatform
      : null);

  const effectiveNavAdminPlatform = !isAdmin
    ? 'sportech-education'
    : isSuperAdmin ||
      allowedAdminPlatforms.includes('all') ||
      allowedAdminPlatforms.includes(activeAdminPlatform)
    ? activeAdminPlatform
    : allowedAdminPlatforms[0] || 'sportech-education';

  const isViewingEducationAdmin = !isAdmin || effectiveNavAdminPlatform === 'sportech-education';
  const isViewingInnovationsAdmin = isAdmin && effectiveNavAdminPlatform === 'sportech-innovations';
  const isViewingPodcastAdmin = isAdmin && effectiveNavAdminPlatform === 'sportech-podcast';
  const isViewingShopAdmin = isAdmin && effectiveNavAdminPlatform === 'sportech-shop';
  const isViewingCustomAdmin =
    isAdmin &&
    !isViewingEducationAdmin &&
    !isViewingInnovationsAdmin &&
    !isViewingPodcastAdmin &&
    !isViewingShopAdmin;
  const isPodcastContext =
    currentView === 'sportech-podcast' ||
    currentView === 'sportech-talks' ||
    (currentView === 'admin' && adminActiveTab === 'sportech-talks');
  const [exploreOpen, setExploreOpen] = useState(false);
  const [activeExploreHeading, setActiveExploreHeading] = useState<ExploreCategoryKey | null>(null);
  const [activeExploreHeadingTop, setActiveExploreHeadingTop] = useState<number>(0);
  const [hoveredCourseCategoryId, setHoveredCourseCategoryId] = useState<string | null>(null);
  const [hoveredCourseCategoryTop, setHoveredCourseCategoryTop] = useState<number>(0);
  const [hoveredSubcategoryKey, setHoveredSubcategoryKey] = useState<string | null>(null);
  const [hoveredSubcategoryTop, setHoveredSubcategoryTop] = useState<number>(0);
  const [mobileExpandedHeading, setMobileExpandedHeading] = useState<ExploreCategoryKey | null>(null);
  const [mobileExpandedCategoryId, setMobileExpandedCategoryId] = useState<string | null>(null);
  const [mobileExpandedSubKey, setMobileExpandedSubKey] = useState<string | null>(null);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [helpDropdownOpen, setHelpDropdownOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const exploreTriggerRef = useRef<HTMLButtonElement>(null);
  const exploreDesktopPanelRef = useRef<HTMLDivElement>(null);
  const exploreMobilePanelRef = useRef<HTMLDivElement>(null);
  const helpMenuRef = useRef<HTMLDivElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const mobileSearchTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileSearchPanelRef = useRef<HTMLDivElement>(null);

  const closeAllMenus = () => {
    setExploreOpen(false);
    setActiveExploreHeading(null);
    setActiveExploreHeadingTop(0);
    setHoveredCourseCategoryId(null);
    setHoveredCourseCategoryTop(0);
    setHoveredSubcategoryKey(null);
    setHoveredSubcategoryTop(0);
    setMobileExpandedHeading(null);
    setMobileExpandedCategoryId(null);
    setMobileExpandedSubKey(null);
    setUserDropdownOpen(false);
    setHelpDropdownOpen(false);
  };

  useEffect(() => {
    const isInside = (ref: React.RefObject<HTMLElement | null>, target: Node) =>
      Boolean(ref.current && ref.current.contains(target));

    const handleOutsidePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;

      const insideExplore =
        isInside(exploreTriggerRef, target) ||
        isInside(exploreDesktopPanelRef, target) ||
        isInside(exploreMobilePanelRef, target);

      if (!insideExplore) {
        setExploreOpen(false);
        setActiveExploreHeading(null);
        setHoveredCourseCategoryId(null);
        setHoveredSubcategoryKey(null);
        setMobileExpandedHeading(null);
        setMobileExpandedCategoryId(null);
        setMobileExpandedSubKey(null);
      }

      if (!isInside(helpMenuRef, target)) {
        setHelpDropdownOpen(false);
      }

      if (!isInside(userMenuRef, target)) {
        setUserDropdownOpen(false);
      }

      if (
        !isInside(mobileSearchTriggerRef, target) &&
        !isInside(mobileSearchPanelRef, target)
      ) {
        setMobileSearchOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        closeAllMenus();
        setMobileSearchOpen(false);
      }
    };

    document.addEventListener('pointerdown', handleOutsidePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsidePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const handleSearchKeyPress = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      closeAllMenus();
      setMobileSearchOpen(false);
      onSearchSubmit(searchQuery);
    }
  };

  const navigateTo = (view: string) => {
    closeAllMenus();
    setCurrentView(view);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handlePlatformSelect = (serviceId: ServiceId | null) => {
    closeAllMenus();
    if (onSelectPlatform) {
      onSelectPlatform(serviceId, serviceId ? 'platform-home' : 'gateway');
    } else {
      setCurrentView(serviceId ? 'platform-home' : 'gateway');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleAdminTabSelect = (tab: AdminTab, platformOverride?: string) => {
    closeAllMenus();
    if (isAdmin) {
      if (platformOverride) {
        setActiveAdminPlatform(platformOverride);
      } else if (tab === 'innovations-cms' || tab === 'company-cms') {
        setActiveAdminPlatform('sportech-innovations');
      } else if (tab === 'podcast-cms' || tab === 'sportech-talks') {
        setActiveAdminPlatform('sportech-podcast');
      } else if (tab === 'shop-admin') {
        setActiveAdminPlatform('sportech-shop');
      } else if (tab === 'platform-service-admin' && customAdminPlatformId) {
        setActiveAdminPlatform(customAdminPlatformId);
      } else if (
        (tab === 'partner-logos' || tab === 'sport-logos' || tab === 'service-carousels') &&
        isViewingInnovationsAdmin
      ) {
        setActiveAdminPlatform('sportech-innovations');
      } else if (
        tab !== 'admin-accounts' &&
        tab !== 'enquiries'
      ) {
        setActiveAdminPlatform('sportech-education');
      }
    }
    if (setAdminActiveTab) {
      setAdminActiveTab(tab);
    }
    setCurrentView('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDashboardClick = () => {
    closeAllMenus();
    if (!user) {
      openAuthModal('signin');
      return;
    }
    if (isAdmin || isEducator) {
      if (isEducator && !isAdmin && setAdminActiveTab) {
        setAdminActiveTab('educator-courses');
      }
      setCurrentView('admin');
    } else {
      setCurrentView('learner-dashboard');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const activePlatformLabel =
    activePlatform === 'code-academy'
      ? 'Code Academy'
      : activePlatform === 'athlete-education'
      ? 'Athlete Academy'
      : activePlatform === 'coach-education'
      ? 'Coaches Academy'
      : activePlatform === 'referees-academy'
      ? 'Referees Academy'
      : 'Unified Gateway';

  const isHomeActive = (currentView === 'gateway' || currentView === 'home') && !activePlatform;
  const isCoursesActive = currentView === 'courses' || currentView === 'course-detail';
  const isTalksActive = currentView === 'sportech-podcast' || currentView === 'sportech-talks';
  const isDashboardActive =
    currentView === 'learner-dashboard' || (currentView === 'admin' && !isAdmin);

  const handleCategorySelectNav = (categoryName: string, subcategoryName?: string) => {
    closeAllMenus();
    if (onSelectCategory) {
      onSelectCategory(categoryName, subcategoryName);
    } else {
      setCurrentView('courses');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleCourseSelectNav = (course: Course) => {
    closeAllMenus();
    if (onSelectCourse) {
      onSelectCourse(course);
    } else {
      setCurrentView('courses');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Build live Category -> Subcategory -> Courses hierarchy from Admin-managed categories & courses
  const exploreCourseCategories = React.useMemo(() => {
    const scopedCourses = courses.filter((c) => {
      if (activePlatform && c.serviceId !== activePlatform) return false;
      if (c.publicationStatus === 'draft' && !isAdmin && !isEducator) return false;
      return true;
    });

    const filteredAdminCats = categories
      .filter((cat) => {
        if (!activePlatform) return true;
        return !cat.serviceId || cat.serviceId === 'all' || cat.serviceId === activePlatform;
      })
      .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));

    const combinedCats: CourseCategory[] = [...filteredAdminCats];
    const seenCatLower = new Set(combinedCats.map((c) => c.name.trim().toLowerCase()));

    scopedCourses.forEach((course) => {
      const catName = (course.category || '').trim();
      if (catName && !seenCatLower.has(catName.toLowerCase())) {
        seenCatLower.add(catName.toLowerCase());
        combinedCats.push({
          id: `cat-${catName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
          name: catName,
          slug: catName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
          description: `Courses in ${catName}`,
          serviceId: course.serviceId,
          subcategories: [],
        });
      }
    });

    return combinedCats.map((cat) => {
      const catLower = cat.name.trim().toLowerCase();
      const catCourses = scopedCourses.filter(
        (c) => (c.category || '').trim().toLowerCase() === catLower
      );

      const subList: {
        key: string;
        name: string;
        isGeneralFallback?: boolean;
        courses: Course[];
      }[] = [];
      const seenSubLower = new Set<string>();

      // 1. Subcategories defined in Admin Panel for this category (ordered)
      const declaredSubs = [...(cat.subcategories || [])].sort(
        (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)
      );
      declaredSubs.forEach((sub) => {
        const subName = (sub.name || '').trim();
        if (!subName || seenSubLower.has(subName.toLowerCase())) return;
        seenSubLower.add(subName.toLowerCase());
        const matchingCourses = catCourses.filter(
          (c) =>
            (c.subcategory || '').trim().toLowerCase() === subName.toLowerCase() ||
            (sub.id && c.subcategoryId === sub.id)
        );
        subList.push({
          key: `${cat.id}::${sub.id || subName}`,
          name: subName,
          courses: matchingCourses,
        });
      });

      // 2. Any extra subcategory names directly assigned on courses in this category
      catCourses.forEach((c) => {
        const subName = (c.subcategory || '').trim();
        if (subName && !seenSubLower.has(subName.toLowerCase())) {
          seenSubLower.add(subName.toLowerCase());
          const matchingCourses = catCourses.filter(
            (item) => (item.subcategory || '').trim().toLowerCase() === subName.toLowerCase()
          );
          subList.push({
            key: `${cat.id}::${subName.toLowerCase()}`,
            name: subName,
            courses: matchingCourses,
          });
        }
      });

      // 3. Courses in this category without a subcategory
      const uncategorizedCourses = catCourses.filter(
        (c) => !(c.subcategory || '').trim()
      );
      if (uncategorizedCourses.length > 0) {
        subList.push({
          key: `${cat.id}::__general__`,
          name: 'General & Core Modules',
          isGeneralFallback: true,
          courses: uncategorizedCourses,
        });
      }

      return {
        ...cat,
        totalCourses: catCourses.length,
        subItems: subList,
      };
    });
  }, [categories, courses, activePlatform, isAdmin, isEducator]);

  const academiesList: {
    id: ServiceId;
    title: string;
    desc: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }[] = [
    {
      id: 'code-academy',
      title: 'Sportech Code Academy',
      desc: 'Software engineering, React, Python telemetry & sports AI',
      icon: Code2,
      accent: 'text-[#245BFF] bg-blue-50',
    },
    {
      id: 'athlete-education',
      title: 'Sportech Athlete Academy',
      desc: 'Dual-career readiness, wealth preservation & media training',
      icon: GraduationCap,
      accent: 'text-indigo-600 bg-indigo-50',
    },
    {
      id: 'coach-education',
      title: 'Sportech Coaches Academy',
      desc: 'Tactical periodisation & coaching science across sports tracks',
      icon: Trophy,
      accent: 'text-teal-700 bg-teal-50',
    },
    {
      id: 'referees-academy',
      title: 'Sportech Referees Academy',
      desc: 'FIFA/IFAB Laws of the Game, VAR labs & conditioning',
      icon: Scale,
      accent: 'text-amber-700 bg-amber-50',
    },
  ];

  return (
    <div
      className={`sticky top-0 z-50 ${
        overlayHero ? 'h-0 overflow-visible ' : ''
      }w-full max-w-full pointer-events-none`}
    >
      <div
        className={`w-full px-2 min-[380px]:px-3 sm:px-5 lg:px-10 pt-2 sm:pt-3 lg:pt-3.5${
          overlayHero ? '' : ' pb-1.5'
        }`}
      >
        {/* Main Floating Top Header Bar — Milky-white rounded-full capsule inset from edges */}
        <header className="pointer-events-auto relative z-50 mx-auto max-w-[1440px] rounded-full bg-[#faf8f5]/92 backdrop-blur-xl border border-white/85 shadow-[0_12px_32px_-10px_rgba(15,23,42,0.24)] px-2.5 min-[380px]:px-3.5 sm:px-5 lg:px-7">
          <div className="h-[46px] sm:h-[54px] lg:h-[58px] 3xl:h-[62px] flex items-center justify-between gap-1 min-[390px]:gap-1.5 sm:gap-2.5 lg:gap-4 2xl:gap-6 3xl:gap-8 min-w-0">
          {/* Left Zone: Sportech Innovations Parent Brand Logo + Explore Trigger */}
          <div className="flex items-center gap-2.5 min-[390px]:gap-3 sm:gap-4 lg:gap-5 shrink min-w-0">
            <div className="shrink-0 flex items-center">
              <SportechInnovationsLogo
                variant="light"
                size="nav"
                format="rectangular"
                showBorder={false}
                onClick={() => navigateTo('innovations')}
                ariaLabel="Sportech Innovations Home"
              />
            </div>

            <span className="hidden xl:inline-block h-5 sm:h-6 w-px bg-stone-200 shrink-0" aria-hidden="true" />

            {/* Organized Top Explore Mega-Menu Trigger */}
            <button
              ref={exploreTriggerRef}
              type="button"
              onClick={() => {
                setUserDropdownOpen(false);
                setHelpDropdownOpen(false);
                setMobileSearchOpen(false);
                setExploreOpen((prev) => {
                  const next = !prev;
                  setActiveExploreHeading(null);
                  setHoveredCourseCategoryId(null);
                  setHoveredSubcategoryKey(null);
                  setMobileExpandedHeading(null);
                  setMobileExpandedCategoryId(null);
                  setMobileExpandedSubKey(null);
                  return next;
                });
              }}
              aria-expanded={exploreOpen}
              aria-haspopup="true"
              aria-label="Explore"
              className={`ml-0.5 sm:ml-1.5 lg:ml-2 w-7 h-7 min-[390px]:w-7.5 min-[390px]:h-7.5 justify-center sm:w-auto sm:h-auto sm:justify-start sm:px-4.5 lg:px-5 sm:py-1.5 lg:py-2 rounded-full text-[11px] min-[390px]:text-xs sm:text-[13px] font-bold flex items-center gap-1 min-[390px]:gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                exploreOpen
                  ? 'bg-[#245BFF] text-white shadow-sm'
                  : 'bg-[#EEF2FF] hover:bg-[#245BFF] text-[#245BFF] hover:text-white border border-blue-200/80'
              }`}
            >
              <Compass className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              {/* Narrow phones show the compass only, so the top bar fits without overlapping */}
              <span className="hidden sm:inline">Explore</span>
              <ChevronDown
                className={`hidden sm:block w-3 h-3 sm:w-3.5 sm:h-3.5 transition-transform duration-200 shrink-0 ${
                  exploreOpen ? 'rotate-180' : ''
                }`}
              />
            </button>
          </div>

          {/* Center Zone: Fluid Course & Curriculum Search Bar */}
          <div className="flex-1 max-w-sm lg:max-w-lg xl:max-w-xl 2xl:max-w-2xl 3xl:max-w-3xl hidden md:block min-w-0">
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Search className="w-3.5 h-3.5 lg:w-4 lg:h-4" />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyPress}
                placeholder="What do you want to learn today? Search courses, sports..."
                className="w-full pl-9 lg:pl-10 pr-20 py-1.5 lg:py-2 bg-white/80 border border-stone-200 rounded-full text-xs lg:text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF] focus:bg-white transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute inset-y-0 right-11 px-1.5 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
              <button
                type="button"
                onClick={() => onSearchSubmit(searchQuery)}
                aria-label="Search"
                className="absolute inset-y-1 right-1 px-3 rounded-full bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-semibold flex items-center justify-center transition-colors cursor-pointer"
              >
                <Search className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Right Zone: Mobile Search Toggle + Quick Utilities + Auth/Account */}
          <div className="flex items-center gap-1 min-[390px]:gap-1.5 sm:gap-2 lg:gap-2.5 shrink-0">
            {/* Mobile Search Toggle */}
            <button
              ref={mobileSearchTriggerRef}
              type="button"
              onClick={() => {
                closeAllMenus();
                setMobileSearchOpen((prev) => !prev);
              }}
              aria-label="Toggle search bar"
              className="md:hidden w-7 h-7 min-[390px]:w-7.5 min-[390px]:h-7.5 flex items-center justify-center rounded-full text-slate-600 hover:text-[#245BFF] hover:bg-blue-50 border border-stone-200 transition-colors cursor-pointer shrink-0"
            >
              <Search className="w-3.5 h-3.5" />
            </button>

            {/* Quick Enquiry Action */}
            <button
              type="button"
              onClick={() => {
                closeAllMenus();
                openEnquiryModal();
              }}
              className="hidden md:inline-flex items-center gap-1.5 px-3 lg:px-3.5 py-1.5 lg:py-2 rounded-full text-xs lg:text-[13px] font-semibold text-slate-700 hover:text-[#245BFF] hover:bg-blue-50 border border-stone-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Send Institutional or Student Enquiry"
            >
              <Mail className="w-3.5 h-3.5 text-slate-500" />
              <span className="hidden lg:inline">Enquire</span>
            </button>

            {/* Academic Help Desk Dropdown */}
            <div ref={helpMenuRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setExploreOpen(false);
                  setUserDropdownOpen(false);
                  setHelpDropdownOpen((prev) => !prev);
                }}
                aria-expanded={helpDropdownOpen}
                className="w-7 h-7 min-[390px]:w-7.5 min-[390px]:h-7.5 sm:w-auto sm:h-auto sm:px-3 lg:px-3.5 sm:py-1.5 lg:py-2 rounded-full border border-stone-200 text-slate-700 hover:border-blue-300 hover:bg-blue-50/50 text-xs lg:text-[13px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <HelpCircle className="w-3.5 h-3.5 text-[#245BFF]" />
                <span className="hidden lg:inline">Help Desk</span>
                <ChevronDown
                  className={`hidden sm:block w-3.5 h-3.5 text-slate-400 transition-transform ${
                    helpDropdownOpen ? 'rotate-180' : ''
                  }`}
                />
              </button>

              {helpDropdownOpen && (
                <div className="absolute right-0 mt-2 w-[min(92vw,19rem)] max-h-[75dvh] overflow-y-auto bg-white border border-stone-200 rounded-2xl shadow-2xl p-2.5 z-50 text-slate-800 space-y-1">
                  <div className="px-3 py-2 border-b border-stone-100 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <LifeBuoy className="w-4 h-4 text-[#245BFF]" />
                      <span className="text-xs font-bold text-slate-900 font-['Space_Grotesk']">
                        Academic Help Desk
                      </span>
                    </div>
                    <span className="text-[11px] font-semibold text-emerald-700">
                      Student Services
                    </span>
                  </div>

                  <div className="pt-1 space-y-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setHelpDropdownOpen(false);
                        if (openHelpDeskModal) openHelpDeskModal('getting_started');
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <GraduationCap className="w-4 h-4 text-[#245BFF] shrink-0" />
                      <div>
                        <div className="font-semibold leading-tight">Student Desk &amp; Orientation</div>
                        <div className="text-[10px] text-slate-500">How to navigate academies &amp; trials</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHelpDropdownOpen(false);
                        openEnquiryModal();
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <Mail className="w-4 h-4 text-purple-600 shrink-0" />
                      <div>
                        <div className="font-semibold leading-tight">Submit Support Ticket</div>
                        <div className="text-[10px] text-slate-500">Direct inquiry to Registrar &amp; Advisors</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHelpDropdownOpen(false);
                        if (openHelpDeskModal) openHelpDeskModal('assessments');
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <FileCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                      <div>
                        <div className="font-semibold leading-tight">Study Notes vs Submissions</div>
                        <div className="text-[10px] text-slate-500">Study guides vs graded assignments</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHelpDropdownOpen(false);
                        if (openHelpDeskModal) openHelpDeskModal('grading');
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <Award className="w-4 h-4 text-indigo-600 shrink-0" />
                      <div>
                        <div className="font-semibold leading-tight">Gradebook &amp; Certificates</div>
                        <div className="text-[10px] text-slate-500">Grading scale, GPA &amp; credentials</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHelpDropdownOpen(false);
                        if (openHelpDeskModal) openHelpDeskModal('integrity');
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <Shield className="w-4 h-4 text-rose-600 shrink-0" />
                      <div>
                        <div className="font-semibold leading-tight">Academic Honor Code</div>
                        <div className="text-[10px] text-slate-500">Original work expectations &amp; citations</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setHelpDropdownOpen(false);
                        if (openHelpDeskModal) openHelpDeskModal('technical');
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-medium text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2.5 cursor-pointer transition-colors"
                    >
                      <Monitor className="w-4 h-4 text-slate-600 shrink-0" />
                      <div>
                        <div className="font-semibold leading-tight">Video &amp; Tech Troubleshooting</div>
                        <div className="text-[10px] text-slate-500">Video player, streaming &amp; browser check</div>
                      </div>
                    </button>

                    <div className="pt-1.5 border-t border-stone-100 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => {
                          setHelpDropdownOpen(false);
                          openScheduleModal();
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Academic Term Schedule</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHelpDropdownOpen(false);
                          openDocsModal();
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Layers className="w-3.5 h-3.5 text-[#245BFF]" />
                        <span>System Architecture Docs</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setHelpDropdownOpen(false);
                          navigateTo('contact');
                        }}
                        className="w-full text-left px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Admissions &amp; Desk Hotline</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Get started OR Authenticated Account Dropdown */}
            {!user ? (
              <button
                type="button"
                onClick={() => {
                  closeAllMenus();
                  openAuthModal('signup');
                }}
                className="px-2.5 min-[390px]:px-3 sm:px-3.5 lg:px-4 py-1.5 lg:py-2 rounded-full bg-slate-950 hover:bg-[#245BFF] text-white font-bold text-[11px] min-[390px]:text-xs sm:text-[13px] flex items-center gap-1 sm:gap-1.5 transition-colors cursor-pointer shrink-0 whitespace-nowrap"
              >
                <UserPlus className="hidden sm:block w-3.5 h-3.5 shrink-0" />
                {/* Short label on narrow phones so the top bar fits */}
                <span className="hidden sm:inline">Get started</span>
                <span className="sm:hidden">Join</span>
              </button>
            ) : (
              <div ref={userMenuRef} className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setExploreOpen(false);
                    setHelpDropdownOpen(false);
                    setUserDropdownOpen((prev) => !prev);
                  }}
                  aria-expanded={userDropdownOpen}
                  className="flex items-center gap-1.5 sm:gap-2 p-0.5 sm:px-2 lg:px-2.5 sm:py-1 rounded-full border border-stone-200 hover:border-blue-300 hover:bg-blue-50/40 transition-colors cursor-pointer shrink-0"
                >
                  <div className="w-7 h-7 sm:w-7.5 sm:h-7.5 lg:w-8 lg:h-8 rounded-full bg-[#245BFF] flex items-center justify-center text-[11px] font-bold text-white shadow-2xs overflow-hidden shrink-0">
                    {profile?.photoURL || user.photoURL ? (
                      <img
                        src={profile?.photoURL || user.photoURL || ''}
                        alt={profile?.displayName || user.displayName || 'Profile'}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      profile?.displayName?.charAt(0).toUpperCase() ||
                      user.email?.charAt(0).toUpperCase() ||
                      'U'
                    )}
                  </div>
                  <span className="text-xs lg:text-[13px] font-semibold text-slate-800 max-w-[96px] xl:max-w-[130px] truncate hidden xl:inline">
                    {profile?.displayName?.split(' ')[0] ||
                      user.displayName?.split(' ')[0] ||
                      user.email?.split('@')[0]}
                  </span>
                  <ChevronDown
                    className={`hidden xl:block w-3.5 h-3.5 text-slate-400 transition-transform ${
                      userDropdownOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {userDropdownOpen && (
                  <div className="absolute right-0 mt-2 w-[min(92vw,16.5rem)] max-h-[75dvh] overflow-y-auto bg-white border border-stone-200 rounded-2xl shadow-xl p-2 z-50 text-slate-800">
                    <div className="px-3 py-2.5 border-b border-stone-100 mb-1 flex items-center gap-3">
                      <div className="w-9 h-9 rounded-full bg-slate-100 flex items-center justify-center overflow-hidden shrink-0 border border-stone-200">
                        {profile?.photoURL || user.photoURL ? (
                          <img
                            src={profile?.photoURL || user.photoURL || ''}
                            alt={profile?.displayName || user.displayName || 'Profile'}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <span className="text-xs font-bold text-slate-700">
                            {profile?.displayName?.charAt(0).toUpperCase() ||
                              user.email?.charAt(0).toUpperCase() ||
                              'U'}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {profile?.displayName || user.displayName || user.email?.split('@')[0]}
                        </p>
                        <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#245BFF]">
                          {isSuperAdmin
                            ? 'Super Admin'
                            : isAdmin
                            ? 'Administrator'
                            : isEducator
                            ? isPodcastContext
                              ? 'Host'
                              : 'Educator'
                            : isPodcastContext
                            ? 'Member'
                            : 'Learner'}
                        </span>
                      </div>
                    </div>

                    {!isAdmin && !isEducator && (
                      <button
                        type="button"
                        onClick={() => navigateTo('learner-dashboard')}
                        className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                      >
                        <BookOpen className="w-4 h-4 text-[#245BFF]" />
                        <span>My Learning Dashboard</span>
                      </button>
                    )}

                    {(isAdmin || isEducator) && (
                      <button
                        type="button"
                        onClick={() => navigateTo('admin')}
                        className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#245BFF] shrink-0" />
                        <span className="truncate">
                          {isSuperAdmin
                            ? `Super Admin · ${getPlatformDisplayName(effectiveNavAdminPlatform)}`
                            : isAdmin
                            ? `${getPlatformDisplayName(effectiveNavAdminPlatform)} Admin`
                            : isPodcastContext
                            ? 'Host Workspace'
                            : 'Educator Workspace'}
                        </span>
                      </button>
                    )}

                    {isAdmin && isViewingEducationAdmin && openBrandModal && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserDropdownOpen(false);
                          openBrandModal();
                        }}
                        className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                      >
                        <Edit3 className="w-4 h-4 text-[#245BFF]" />
                        <span>Logos &amp; Slogans</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setUserDropdownOpen(false);
                        openAccountSettings();
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-blue-50 hover:text-[#245BFF] rounded-xl flex items-center gap-2 cursor-pointer"
                    >
                      <Settings className="w-4 h-4 text-slate-500" />
                      <span>Profile &amp; Settings</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        closeAllMenus();
                        void logout();
                      }}
                      className="w-full text-left px-3 py-2 text-xs font-semibold text-red-600 hover:bg-red-50 rounded-xl flex items-center gap-2 mt-1 border-t border-stone-100 pt-2 cursor-pointer"
                    >
                      <LogOut className="w-4 h-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          </div>
        </header>

        {/* Collapsible Mobile Search Drawer (Floats cleanly beneath the rounded-full capsule) */}
        {mobileSearchOpen && (
          <div
            ref={mobileSearchPanelRef}
            className="md:hidden pointer-events-auto mx-auto max-w-[1440px] mt-2 rounded-2xl bg-[#faf8f5]/95 backdrop-blur-xl border border-white/85 shadow-[0_14px_36px_-10px_rgba(15,23,42,0.22)] p-2.5"
          >
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleSearchKeyPress}
                placeholder="Search courses, curricula, sports..."
                className="w-full pl-9 pr-16 py-2 bg-white border border-stone-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF]"
              />
              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen(false);
                  onSearchSubmit(searchQuery);
                }}
                className="absolute inset-y-1 right-1 px-2.5 rounded-lg bg-[#245BFF] text-white text-xs font-semibold cursor-pointer"
              >
                Go
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ORGANIZED HEADING-BASED "EXPLORE" MENU */}
      {exploreOpen && (() => {
        const exploreHeadings: {
          key: ExploreCategoryKey;
          label: string;
          subtitle: string;
          countLabel: string;
          icon: React.ComponentType<{ className?: string }>;
          group: 'Main Directory' | 'Role Workspace';
        }[] = [
          {
            key: 'course-categories',
            label: 'Course Categories',
            subtitle: 'Categories, sub-categories & course catalogue',
            countLabel: `${exploreCourseCategories.length} ${
              exploreCourseCategories.length === 1 ? 'category' : 'categories'
            }`,
            icon: FolderOpen,
            group: 'Main Directory',
          },
          {
            key: 'platform',
            label: 'Platform Navigation',
            subtitle: 'Home gateway, courses, shop & verify',
            countLabel: '9 items',
            icon: Compass,
            group: 'Main Directory',
          },
          {
            key: 'academies',
            label: 'Specialized Academies',
            subtitle: 'Code, Athlete, Coaches & Referees tracks',
            countLabel: `${academiesList.length} academies`,
            icon: GraduationCap,
            group: 'Main Directory',
          },
          {
            key: 'sports',
            label: 'Sports Disciplines',
            subtitle: 'Browse curricula by sport',
            countLabel: `${sports.length} sports`,
            icon: Trophy,
            group: 'Main Directory',
          },
          {
            key: 'tools',
            label: isEducator || isAdmin ? 'Workspace Tools & Support' : 'Student Tools & Support',
            subtitle: 'Calendar, help desk, enquiry & account',
            countLabel: '6 tools',
            icon: LifeBuoy,
            group: 'Main Directory',
          },
        ];

        if (user && isEducator && !isAdmin) {
          exploreHeadings.push({
            key: 'educator',
            label: isPodcastContext ? 'Host Workspace' : 'Educator Workspace',
            subtitle: isPodcastContext
              ? 'Podcast studio, live stages & episodes'
              : 'Select courses, materials, grading & live studios',
            countLabel: isPodcastContext ? '8 tools' : '7 tools',
            icon: BookOpen,
            group: 'Role Workspace',
          });
        }

        if (user && isAdmin) {
          exploreHeadings.push(
            {
              key: 'admin-governance',
              label: isViewingEducationAdmin ? 'Governance & Live Studios' : 'Platform Operations & Desk',
              subtitle: isViewingEducationAdmin
                ? 'Approvals, certificates & audits'
                : `${getPlatformDisplayName(effectiveNavAdminPlatform)} enquiries & access`,
              countLabel: isViewingEducationAdmin ? (isSuperAdmin ? '9 tools' : '8 tools') : 'Platform Scope',
              icon: ShieldCheck,
              group: 'Role Workspace',
            },
            {
              key: 'admin-cms',
              label: 'Edit Updates & CMS',
              subtitle: isViewingEducationAdmin
                ? 'Courses, categories, faculty & pages'
                : `${getPlatformDisplayName(effectiveNavAdminPlatform)} editor`,
              countLabel: isViewingEducationAdmin ? '11 tools' : 'Platform CMS',
              icon: Edit3,
              group: 'Role Workspace',
            },
            ...(isViewingEducationAdmin
              ? [
                  {
                    key: 'admin-system' as ExploreCategoryKey,
                    label: 'System & Architecture',
                    subtitle: 'Sync overview, error logs & manual',
                    countLabel: openErrorReportsCount > 0 ? `${openErrorReportsCount} open` : '3 tools',
                    icon: Database,
                    group: 'Role Workspace' as const,
                  },
                ]
              : [])
          );
        }

        const renderHeadingItems = (headingKey: ExploreCategoryKey) => {
          switch (headingKey) {
            case 'course-categories':
              if (exploreCourseCategories.length === 0) {
                return (
                  <div className="p-4 rounded-xl bg-[#faf8f5] border border-stone-200/70 text-xs text-slate-600 space-y-2">
                    <p className="font-semibold text-slate-800">
                      No course categories created yet.
                    </p>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleAdminTabSelect('categories')}
                        className="text-xs font-bold text-[#245BFF] hover:underline cursor-pointer"
                      >
                        Create categories in Admin Panel →
                      </button>
                    )}
                  </div>
                );
              }
              return (
                <div className="space-y-1.5">
                  {exploreCourseCategories.map((cat) => {
                    const hasSubCategories = cat.subItems.length > 0;
                    const isCatExpanded = hasSubCategories && mobileExpandedCategoryId === cat.id;
                    return (
                      <div
                        key={cat.id}
                        className="border border-stone-200/80 rounded-xl bg-[#faf8f5]/50 overflow-hidden"
                      >
                        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                          <button
                            type="button"
                            onClick={() => {
                              if (!hasSubCategories) {
                                handleCategorySelectNav(cat.name);
                                return;
                              }
                              setMobileExpandedCategoryId((prev) =>
                                prev === cat.id ? null : cat.id
                              );
                              setMobileExpandedSubKey(null);
                            }}
                            className="flex-1 text-left min-w-0 cursor-pointer"
                          >
                            <div className="text-xs font-bold text-slate-900 truncate">
                              {cat.name}
                            </div>
                            <div className="text-[11px] text-slate-500">
                              {cat.subItems.length} {cat.subItems.length === 1 ? 'subcategory' : 'subcategories'} · {cat.totalCourses} {cat.totalCourses === 1 ? 'course' : 'courses'}
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCategorySelectNav(cat.name)}
                            className="text-[11px] font-bold text-[#245BFF] px-2 py-1 rounded-lg hover:bg-blue-50 shrink-0 cursor-pointer"
                          >
                            View all
                          </button>
                          {hasSubCategories && (
                            <button
                              type="button"
                              onClick={() => {
                                setMobileExpandedCategoryId((prev) =>
                                  prev === cat.id ? null : cat.id
                                );
                                setMobileExpandedSubKey(null);
                              }}
                              aria-label={`Toggle ${cat.name} subcategories`}
                              className="p-1 text-slate-400 cursor-pointer"
                            >
                              <ChevronDown
                                className={`w-4 h-4 transition-transform ${
                                  isCatExpanded ? 'rotate-180 text-[#245BFF]' : ''
                                }`}
                              />
                            </button>
                          )}
                        </div>

                        {isCatExpanded && (
                          <div className="p-2 bg-white border-t border-stone-100 space-y-1">
                            {cat.subItems.map((sub) => {
                              const hasCourses = sub.courses.length > 0;
                              const isSubExpanded = hasCourses && mobileExpandedSubKey === sub.key;
                              return (
                                <div
                                  key={sub.key}
                                  className="border border-stone-100 rounded-lg overflow-hidden"
                                >
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!hasCourses) {
                                        handleCategorySelectNav(
                                          cat.name,
                                          sub.isGeneralFallback ? 'all' : sub.name
                                        );
                                        return;
                                      }
                                      setMobileExpandedSubKey((prev) =>
                                        prev === sub.key ? null : sub.key
                                      );
                                    }}
                                    className={`w-full text-left px-3 py-2 flex items-center justify-between gap-2 text-xs font-semibold cursor-pointer ${
                                      isSubExpanded
                                        ? 'bg-[#EEF2FF] text-[#245BFF]'
                                        : 'text-slate-700 hover:bg-slate-50'
                                    }`}
                                  >
                                    <span className="truncate">{sub.name}</span>
                                    <span className="flex items-center gap-1.5 shrink-0 text-[11px] text-slate-500 tabular-nums">
                                      <span>{sub.courses.length}</span>
                                      {hasCourses && (
                                        <ChevronDown
                                          className={`w-3.5 h-3.5 transition-transform ${
                                            isSubExpanded ? 'rotate-180 text-[#245BFF]' : ''
                                          }`}
                                        />
                                      )}
                                    </span>
                                  </button>

                                  {isSubExpanded && (
                                    <div className="p-2 bg-[#faf8f5] border-t border-stone-100 space-y-1">
                                      {sub.courses.map((course) => (
                                        <button
                                          key={course.id}
                                          type="button"
                                          onClick={() => handleCourseSelectNav(course)}
                                          className="w-full text-left px-2.5 py-2 rounded-lg bg-white hover:bg-blue-50 border border-stone-200/70 transition-colors cursor-pointer"
                                        >
                                          <div className="text-xs font-bold text-slate-900 truncate">
                                            {course.title}
                                          </div>
                                          <div className="text-[11px] text-slate-500 truncate">
                                            {course.level} · {course.duration}
                                          </div>
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              );

            case 'platform':
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handlePlatformSelect(null)}
                    className={`w-full text-left px-3.5 py-3 rounded-xl flex items-start gap-3 transition-colors cursor-pointer ${
                      isHomeActive
                        ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                        : 'hover:bg-slate-50 text-slate-800 border border-stone-200/60'
                    }`}
                  >
                    <Home className={`w-4 h-4 mt-0.5 shrink-0 ${isHomeActive ? 'text-[#245BFF]' : 'text-slate-500'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">Home &amp; Gateway</div>
                      <div className="text-[11px] text-slate-500 truncate">Unified overview &amp; highlights</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('courses')}
                    className={`w-full text-left px-3.5 py-3 rounded-xl flex items-start gap-3 transition-colors cursor-pointer ${
                      isCoursesActive
                        ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                        : 'hover:bg-slate-50 text-slate-800 border border-stone-200/60'
                    }`}
                  >
                    <BookOpen className={`w-4 h-4 mt-0.5 shrink-0 ${isCoursesActive ? 'text-[#245BFF]' : 'text-slate-500'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">Courses Catalogue</div>
                      <div className="text-[11px] text-slate-500 truncate">Browse certified courses &amp; units</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={handleDashboardClick}
                    className={`w-full text-left px-3.5 py-3 rounded-xl flex items-start gap-3 transition-colors cursor-pointer ${
                      isDashboardActive
                        ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                        : 'hover:bg-slate-50 text-slate-800 border border-stone-200/60'
                    }`}
                  >
                    <LayoutGrid className={`w-4 h-4 mt-0.5 shrink-0 ${isDashboardActive ? 'text-[#245BFF]' : 'text-slate-500'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">
                        {isAdmin
                          ? 'Admin Console'
                          : isEducator
                          ? isPodcastContext
                            ? 'Host Studio'
                            : 'Educator Dashboard'
                          : 'My Dashboard'}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">
                        {user ? 'Progress, grades & saved courses' : 'Sign in to access your workspace'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('about')}
                    className={`w-full text-left px-3.5 py-3 rounded-xl flex items-start gap-3 transition-colors cursor-pointer ${
                      currentView === 'about'
                        ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                        : 'hover:bg-slate-50 text-slate-800 border border-stone-200/60'
                    }`}
                  >
                    <Info className={`w-4 h-4 mt-0.5 shrink-0 ${currentView === 'about' ? 'text-[#245BFF]' : 'text-slate-500'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">About Us</div>
                      <div className="text-[11px] text-slate-500 truncate">Mission, leadership &amp; vision</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('contact')}
                    className={`w-full text-left px-3.5 py-3 rounded-xl flex items-start gap-3 transition-colors cursor-pointer ${
                      currentView === 'contact'
                        ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                        : 'hover:bg-slate-50 text-slate-800 border border-stone-200/60'
                    }`}
                  >
                    <Phone className={`w-4 h-4 mt-0.5 shrink-0 ${currentView === 'contact' ? 'text-[#245BFF]' : 'text-slate-500'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">Contact Us</div>
                      <div className="text-[11px] text-slate-500 truncate">Campus desk &amp; direct support</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('verify-certificate')}
                    className={`w-full text-left px-3.5 py-3 rounded-xl flex items-start gap-3 transition-colors cursor-pointer ${
                      currentView === 'verify-certificate'
                        ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                        : 'hover:bg-slate-50 text-slate-800 border border-stone-200/60'
                    }`}
                  >
                    <QrCode className={`w-4 h-4 mt-0.5 shrink-0 ${currentView === 'verify-certificate' ? 'text-[#245BFF]' : 'text-emerald-600'}`} />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">Verify Certificate</div>
                      <div className="text-[11px] text-slate-500 truncate">Check QR code or credential ID</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('innovations')}
                    className={`w-full text-left px-3.5 py-3 rounded-xl flex items-start gap-3 transition-colors cursor-pointer ${
                      currentView === 'innovations'
                        ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                        : 'hover:bg-slate-50 text-slate-800 border border-stone-200/60'
                    }`}
                  >
                    <Sparkles className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">Sportech Innovations</div>
                      <div className="text-[11px] text-slate-500 truncate">Parent portal &amp; company overview</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('innovations-news')}
                    className="w-full text-left px-3.5 py-3 rounded-xl flex items-start gap-3 transition-colors cursor-pointer hover:bg-slate-50 text-slate-800 border border-stone-200/60"
                  >
                    <Newspaper className="w-4 h-4 mt-0.5 shrink-0 text-[#245BFF]" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">Sportech Newsroom</div>
                      <div className="text-[11px] text-slate-500 truncate">Dispatches, launches &amp; cohorts</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => navigateTo('sportech-shop')}
                    className={`w-full text-left px-3.5 py-3 rounded-xl flex items-start gap-3 transition-colors cursor-pointer ${
                      currentView === 'sportech-shop'
                        ? 'bg-[#EEF2FF] text-[#245BFF] border border-blue-200/80'
                        : 'hover:bg-slate-50 text-slate-800 border border-stone-200/60'
                    }`}
                  >
                    <ShoppingBag className="w-4 h-4 mt-0.5 shrink-0 text-[#245BFF]" />
                    <div className="min-w-0">
                      <div className="text-xs font-bold leading-snug">Sportech Shop</div>
                      <div className="text-[11px] text-slate-500 truncate">Official sports gear, kits &amp; equipment</div>
                    </div>
                  </button>
                </div>
              );

            case 'academies':
              return (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                  {academiesList.map((academy) => {
                    const Icon = academy.icon;
                    const isActive = activePlatform === academy.id && currentView === 'platform-home';
                    return (
                      <button
                        key={academy.id}
                        type="button"
                        onClick={() => handlePlatformSelect(academy.id)}
                        className={`w-full text-left p-3 rounded-xl flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#EEF2FF] border border-blue-200'
                            : 'hover:bg-slate-50 border border-stone-200/60'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${academy.accent}`}>
                            <Icon className="w-4.5 h-4.5" />
                          </div>
                          <div className="min-w-0">
                            <div className={`text-xs font-bold truncate ${isActive ? 'text-[#245BFF]' : 'text-slate-900'}`}>
                              {academy.title}
                            </div>
                            <div className="text-[11px] text-slate-500 truncate">
                              {academy.desc}
                            </div>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              );

            case 'sports':
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {sports.map((sport) => (
                    <button
                      key={sport.id}
                      type="button"
                      onClick={() => {
                        closeAllMenus();
                        if (onSelectSport) {
                          onSelectSport(sport.id);
                        } else {
                          setCurrentView('courses');
                        }
                      }}
                      className="text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold text-slate-700 hover:text-[#245BFF] hover:bg-blue-50/70 border border-stone-200/60 flex items-center gap-2.5 transition-colors cursor-pointer min-w-0"
                    >
                      <SportIcon sportId={sport.id} size={15} className="text-[#245BFF] shrink-0" />
                      <span className="truncate">{sport.name}</span>
                    </button>
                  ))}
                </div>
              );

            case 'tools':
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      closeAllMenus();
                      openScheduleModal();
                    }}
                    className="w-full text-left px-3.5 py-3 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] border border-stone-200/60 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Calendar className="w-4 h-4 text-slate-500 shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900">Schedule &amp; Calendar</div>
                      <div className="text-[11px] text-slate-500">Academic dates &amp; live sessions</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeAllMenus();
                      if (openHelpDeskModal) openHelpDeskModal('getting_started');
                    }}
                    className="w-full text-left px-3.5 py-3 rounded-xl text-xs font-semibold text-[#245BFF] hover:bg-blue-50 border border-stone-200/60 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <LifeBuoy className="w-4 h-4 shrink-0" />
                    <div>
                      <div className="font-bold">Academic Help Desk</div>
                      <div className="text-[11px] text-slate-500">Orientation, grading &amp; tech support</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeAllMenus();
                      openEnquiryModal();
                    }}
                    className="w-full text-left px-3.5 py-3 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] border border-stone-200/60 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Mail className="w-4 h-4 text-slate-500 shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900">Submit Enquiry</div>
                      <div className="text-[11px] text-slate-500">Admissions &amp; partnership desk</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeAllMenus();
                      openDocsModal();
                    }}
                    className="w-full text-left px-3.5 py-3 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] border border-stone-200/60 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Layers className="w-4 h-4 text-slate-500 shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900">Architecture Docs</div>
                      <div className="text-[11px] text-slate-500">Platform guides &amp; user manual</div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      closeAllMenus();
                      openAccountSettings();
                    }}
                    className="w-full text-left px-3.5 py-3 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-[#245BFF] border border-stone-200/60 flex items-center gap-3 transition-colors cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-slate-500 shrink-0" />
                    <div>
                      <div className="font-bold text-slate-900">Profile &amp; Settings</div>
                      <div className="text-[11px] text-slate-500">Account preferences &amp; password</div>
                    </div>
                  </button>

                  {!user ? (
                    <button
                      type="button"
                      onClick={() => {
                        closeAllMenus();
                        openAuthModal('signup');
                      }}
                      className="w-full text-left px-3.5 py-3 rounded-xl text-xs font-bold text-white bg-slate-950 hover:bg-[#245BFF] flex items-center gap-3 transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4 shrink-0" />
                      <div>
                        <div>Get Started</div>
                        <div className="text-[11px] text-slate-300 font-normal">Register or sign in to courses</div>
                      </div>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        closeAllMenus();
                        logout();
                      }}
                      className="w-full text-left px-3.5 py-3 rounded-xl text-xs font-semibold text-red-600 hover:bg-red-50 border border-red-200/70 flex items-center gap-3 transition-colors cursor-pointer"
                    >
                      <LogOut className="w-4 h-4 shrink-0" />
                      <div>
                        <div className="font-bold">Sign Out</div>
                        <div className="text-[11px] text-red-500">End current session safely</div>
                      </div>
                    </button>
                  )}
                </div>
              );

            case 'educator':
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { tab: 'educator-courses' as AdminTab, label: 'Courses & Workspace', icon: GraduationCap },
                    { tab: 'materials' as AdminTab, label: 'Learning Material', icon: FileText },
                    { tab: 'grading' as AdminTab, label: 'Grade Learners', icon: Award },
                    { tab: 'interactions' as AdminTab, label: 'My Student Concerns', icon: MessageSquare },
                    { tab: 'suggestions' as AdminTab, label: 'Course Suggestions', icon: Lightbulb },
                    { tab: 'progress-reports' as AdminTab, label: 'Progress & Reports', icon: BarChart3 },
                    { tab: 'live-lectures' as AdminTab, label: 'Live Lectures Studio', icon: Radio },
                    ...(isPodcastContext
                      ? [{ tab: 'sportech-talks' as AdminTab, label: 'Sportech Podcast Studio', icon: Mic }]
                      : []),
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = currentView === 'admin' && adminActiveTab === item.tab;
                    return (
                      <button
                        key={item.tab}
                        type="button"
                        onClick={() => handleAdminTabSelect(item.tab)}
                        className={`text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#245BFF] text-white shadow-xs'
                            : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 hover:text-[#245BFF] border border-stone-200/70'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              );

            case 'admin-governance':
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => handleAdminTabSelect('admin-accounts')}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold flex items-center justify-between transition-colors cursor-pointer ${
                        currentView === 'admin' && adminActiveTab === 'admin-accounts'
                          ? 'bg-slate-950 text-amber-300'
                          : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-800 border border-stone-200/70'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <KeyRound className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>Admin Passwords</span>
                      </span>
                      <span
                        className={`text-[10px] font-bold ${
                          currentView === 'admin' && adminActiveTab === 'admin-accounts'
                            ? 'text-amber-300'
                            : 'text-amber-700'
                        }`}
                      >
                        Super
                      </span>
                    </button>
                  )}

                  {!isViewingEducationAdmin && (
                    <button
                      type="button"
                      onClick={() =>
                        handleAdminTabSelect(
                          isViewingInnovationsAdmin
                            ? 'innovations-cms'
                            : isViewingPodcastAdmin
                            ? 'sportech-talks'
                            : isViewingShopAdmin
                            ? 'shop-admin'
                            : 'platform-service-admin',
                          effectiveNavAdminPlatform
                        )
                      }
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                        currentView === 'admin' &&
                        (adminActiveTab === 'innovations-cms' ||
                          adminActiveTab === 'sportech-talks' ||
                          adminActiveTab === 'podcast-cms' ||
                          adminActiveTab === 'shop-admin' ||
                          adminActiveTab === 'platform-service-admin')
                          ? 'bg-[#245BFF] text-white'
                          : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-700 border border-stone-200/70'
                      }`}
                    >
                      <Layers className="w-4 h-4 shrink-0" />
                      <span className="truncate">
                        {getPlatformDisplayName(effectiveNavAdminPlatform)} Console
                      </span>
                    </button>
                  )}

                  {isViewingEducationAdmin && (
                    <button
                      type="button"
                      onClick={() => handleAdminTabSelect('approvals')}
                      className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                        currentView === 'admin' && adminActiveTab === 'approvals'
                          ? 'bg-[#245BFF] text-white'
                          : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-700 border border-stone-200/70'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <ClipboardCheck className="w-4 h-4 shrink-0" />
                        <span>Approval Queue</span>
                      </span>
                      {pendingApprovalsCount > 0 && (
                        <span className="text-[11px] font-bold tabular-nums">{pendingApprovalsCount}</span>
                      )}
                    </button>
                  )}

                  {[
                    ...(isViewingEducationAdmin
                      ? [
                          { tab: 'certificates' as AdminTab, label: 'Certificates Registry', icon: QrCode },
                          { tab: 'live-lectures' as AdminTab, label: 'Live Lectures', icon: Radio },
                        ]
                      : []),
                    ...(isViewingPodcastAdmin
                      ? [
                          { tab: 'sportech-talks' as AdminTab, label: 'Podcast Studio', icon: Mic },
                          { tab: 'podcast-cms' as AdminTab, label: 'Logo & Page CMS', icon: LayoutTemplate },
                        ]
                      : []),
                    { tab: 'enquiries' as AdminTab, label: 'Enquiries', icon: Mail },
                    ...(isViewingEducationAdmin
                      ? [
                          { tab: 'enrolments' as AdminTab, label: 'Enrolments Audit', icon: Users },
                          { tab: 'progress-reports' as AdminTab, label: 'Progress & Reports', icon: BarChart3 },
                          { tab: 'interactions' as AdminTab, label: 'Q&A & Sentiment', icon: MessageSquare },
                        ]
                      : []),
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = currentView === 'admin' && adminActiveTab === item.tab;
                    return (
                      <button
                        key={item.tab}
                        type="button"
                        onClick={() => handleAdminTabSelect(item.tab)}
                        className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#245BFF] text-white'
                            : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-700 border border-stone-200/70'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              );

            case 'admin-cms':
              return (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                    {[
                      ...(isViewingEducationAdmin
                        ? [
                            { tab: 'materials' as AdminTab, label: 'Learning Material', icon: FileText },
                            { tab: 'grading' as AdminTab, label: 'Grade Learners', icon: Award },
                            { tab: 'courses' as AdminTab, label: 'Courses & Syllabus', icon: BookOpen },
                            { tab: 'categories' as AdminTab, label: 'Categories & Subcategories', icon: Layers },
                            { tab: 'sports' as AdminTab, label: 'Sports Methodology', icon: Trophy },
                            { tab: 'educators' as AdminTab, label: 'Educators Faculty', icon: GraduationCap },
                            { tab: 'logos-slogans' as AdminTab, label: 'Logos & Slogans', icon: Edit3, opensBrand: true },
                            { tab: 'partner-logos' as AdminTab, label: 'Partner Logos', icon: Building2 },
                            { tab: 'sport-logos' as AdminTab, label: 'Sport Logos', icon: Trophy },
                            { tab: 'service-carousels' as AdminTab, label: 'Service Carousels', icon: Layers },
                            { tab: 'news-cms' as AdminTab, label: 'Newsroom & Articles', icon: Newspaper },
                            { tab: 'page-editor' as AdminTab, label: 'Site Pages CMS', icon: LayoutTemplate },
                          ]
                        : []),
                      ...(isViewingInnovationsAdmin
                        ? [
                            { tab: 'innovations-cms' as AdminTab, label: 'Sportech Innovations CMS', icon: Sparkles },
                            ...(isSuperAdmin
                              ? [{ tab: 'company-cms' as AdminTab, label: 'Company Sub-Tabs CRUD', icon: Building2 }]
                              : []),
                            { tab: 'news-cms' as AdminTab, label: 'Newsroom & Articles', icon: Newspaper },
                            { tab: 'service-carousels' as AdminTab, label: 'Service Carousels', icon: Layers },
                            { tab: 'partner-logos' as AdminTab, label: 'Partner Logos', icon: Building2 },
                            { tab: 'sport-logos' as AdminTab, label: 'Sport Logos', icon: Trophy },
                          ]
                        : []),
                      ...(isViewingPodcastAdmin
                        ? [
                            { tab: 'sportech-talks' as AdminTab, label: 'Sportech Podcast Studio', icon: Mic },
                            { tab: 'podcast-cms' as AdminTab, label: 'Podcast Logo & Page CMS', icon: LayoutTemplate },
                          ]
                        : []),
                      ...(isViewingShopAdmin
                        ? [
                            { tab: 'shop-admin' as AdminTab, label: 'Sportech Shop Store & Orders', icon: ShoppingBag },
                          ]
                        : []),
                      ...(isViewingCustomAdmin
                        ? [
                            {
                              tab: 'platform-service-admin' as AdminTab,
                              label: `${getPlatformDisplayName(effectiveNavAdminPlatform)} Settings`,
                              icon: Layers,
                            },
                          ]
                        : []),
                    ].map((item) => {
                      const Icon = item.icon;
                      const active = currentView === 'admin' && adminActiveTab === item.tab;
                      return (
                        <button
                          key={item.tab}
                          type="button"
                          onClick={() => {
                            handleAdminTabSelect(item.tab);
                            if (item.opensBrand && openBrandModal) {
                              openBrandModal();
                            }
                          }}
                          className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#245BFF] text-white'
                              : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-700 border border-stone-200/70'
                          }`}
                        >
                          <Icon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                  {isViewingEducationAdmin && openBrandModal && (
                    <div className="pt-2 border-t border-stone-100 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          closeAllMenus();
                          openBrandModal();
                        }}
                        className="text-xs font-semibold text-[#245BFF] hover:underline flex items-center gap-1.5 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Open Quick Brand &amp; Logo Editor</span>
                      </button>
                    </div>
                  )}
                </div>
              );

            case 'admin-system':
              return (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => handleAdminTabSelect('overview')}
                    className={`w-full text-left px-3.5 py-3 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentView === 'admin' && adminActiveTab === 'overview'
                        ? 'bg-[#245BFF] text-white'
                        : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-700 border border-stone-200/70'
                    }`}
                  >
                    <Database className="w-4 h-4 shrink-0" />
                    <span>Overview &amp; Sync</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAdminTabSelect('error-reports')}
                    className={`w-full text-left px-3.5 py-3 rounded-xl text-xs font-semibold flex items-center justify-between transition-colors cursor-pointer ${
                      currentView === 'admin' && adminActiveTab === 'error-reports'
                        ? 'bg-red-600 text-white'
                        : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-700 border border-stone-200/70'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Bug className="w-4 h-4 shrink-0" />
                      <span>Error Reports</span>
                    </span>
                    {openErrorReportsCount > 0 && (
                      <span
                        className={`text-[11px] font-bold tabular-nums ${
                          currentView === 'admin' && adminActiveTab === 'error-reports'
                            ? 'text-white'
                            : 'text-red-600'
                        }`}
                      >
                        {openErrorReportsCount} open
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleAdminTabSelect('documentation')}
                    className={`w-full text-left px-3.5 py-3 rounded-xl text-xs font-semibold flex items-center gap-2.5 transition-colors cursor-pointer ${
                      currentView === 'admin' && adminActiveTab === 'documentation'
                        ? 'bg-[#245BFF] text-white'
                        : 'bg-[#faf8f5] hover:bg-blue-50 text-slate-700 border border-stone-200/70'
                    }`}
                  >
                    <Cpu className="w-4 h-4 shrink-0" />
                    <span>Documentation</span>
                  </button>
                </div>
              );
          }
        };

        const mainHeadings = exploreHeadings.filter((h) => h.group === 'Main Directory');
        const roleHeadings = exploreHeadings.filter((h) => h.group === 'Role Workspace');

        const activeHeadingObj =
          exploreHeadings.find((h) => h.key === activeExploreHeading) || null;
        const activeHoveredCategory =
          exploreCourseCategories.find((c) => c.id === hoveredCourseCategoryId) || null;
        const activeHoveredSubcategory =
          activeHoveredCategory?.subItems.find((s) => s.key === hoveredSubcategoryKey) || null;

        const getFlyoutWidthClass = (key: ExploreCategoryKey) => {
          switch (key) {
            case 'course-categories':
              return 'md:w-40 lg:w-56';
            case 'academies':
              return 'md:w-[420px] lg:w-[540px]';
            case 'admin-system':
              return 'md:w-[320px] lg:w-[360px]';
            case 'admin-cms':
              return 'md:w-[420px] lg:w-[600px]';
            case 'sports':
              return 'md:w-[360px] lg:w-[420px]';
            default:
              return 'md:w-[380px] lg:w-[480px]';
          }
        };

        const renderDesktopCourseCategoriesFlyout = () => {
          if (exploreCourseCategories.length === 0) {
            return (
              <div className="p-4 rounded-xl bg-[#faf8f5] border border-stone-200/70 text-xs text-slate-600 space-y-2">
                <p className="font-semibold text-slate-800">
                  No course categories created yet.
                </p>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => handleAdminTabSelect('categories')}
                    className="text-xs font-bold text-[#245BFF] hover:underline cursor-pointer"
                  >
                    Create categories in Admin Panel →
                  </button>
                )}
              </div>
            );
          }

          const compactRows = exploreCourseCategories.length > 8;

          return (
            <div className="space-y-0.5">
              {exploreCourseCategories.map((cat) => {
                const hasSubCategories = cat.subItems.length > 0;
                const isCatHovered = hasSubCategories && hoveredCourseCategoryId === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onMouseEnter={(e) => {
                      setHoveredCourseCategoryId(hasSubCategories ? cat.id : null);
                      setHoveredCourseCategoryTop(e.currentTarget.offsetTop);
                      setHoveredSubcategoryKey(null);
                    }}
                    onFocus={(e) => {
                      setHoveredCourseCategoryId(hasSubCategories ? cat.id : null);
                      setHoveredCourseCategoryTop(e.currentTarget.offsetTop);
                      setHoveredSubcategoryKey(null);
                    }}
                    onClick={() => handleCategorySelectNav(cat.name)}
                    className={`w-full text-left px-2.5 ${
                      compactRows ? 'py-1.5' : 'py-2'
                    } rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isCatHovered
                        ? 'bg-[#EEF2FF] text-[#245BFF]'
                        : 'text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block text-xs font-bold truncate">{cat.name}</span>
                      <span className="block text-[11px] text-slate-500 truncate leading-tight">
                        {cat.subItems.length}{' '}
                        {cat.subItems.length === 1 ? 'subcategory' : 'subcategories'} ·{' '}
                        {cat.totalCourses} {cat.totalCourses === 1 ? 'course' : 'courses'}
                      </span>
                    </span>
                    {hasSubCategories && (
                      <ChevronRight
                        className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                          isCatHovered ? 'text-[#245BFF] translate-x-0.5' : 'text-slate-300'
                        }`}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          );
        };

        const renderDesktopHeadingRow = (heading: (typeof exploreHeadings)[number]) => {
          const Icon = heading.icon;
          const isHovered = activeExploreHeading === heading.key;
          return (
            <button
              key={heading.key}
              type="button"
              onMouseEnter={(e) => {
                setActiveExploreHeading(heading.key);
                setActiveExploreHeadingTop(e.currentTarget.offsetTop);
                if (heading.key !== 'course-categories') {
                  setHoveredCourseCategoryId(null);
                  setHoveredSubcategoryKey(null);
                }
              }}
              onFocus={(e) => {
                setActiveExploreHeading(heading.key);
                setActiveExploreHeadingTop(e.currentTarget.offsetTop);
              }}
              onClick={(e) => {
                setActiveExploreHeading(heading.key);
                setActiveExploreHeadingTop(e.currentTarget.offsetTop);
              }}
              aria-expanded={isHovered}
              aria-haspopup="true"
              className={`w-full text-left px-3 py-2 rounded-xl flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                isHovered
                  ? 'bg-[#EEF2FF] text-[#245BFF]'
                  : 'text-slate-800 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isHovered ? 'text-[#245BFF]' : 'text-slate-500'
                  }`}
                />
                <span className="min-w-0">
                  <span className="block text-xs font-bold truncate">{heading.label}</span>
                  <span className="block text-[11px] text-slate-500 truncate">
                    {heading.countLabel}
                  </span>
                </span>
              </span>
              <ChevronRight
                className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                  isHovered ? 'text-[#245BFF] translate-x-0.5' : 'text-slate-300'
                }`}
              />
            </button>
          );
        };

        return (
          <>
            {/* Click-outside Backdrop in space */}
            <div
              onClick={() => closeAllMenus()}
              className="fixed inset-0 z-40 bg-slate-950/15 pointer-events-auto"
              aria-hidden="true"
            />

            {/* Anchored Headings Menu (Aligned beneath floating rounded-full navbar) */}
            <div className="fixed inset-x-0 top-[62px] sm:top-[76px] lg:top-[82px] 3xl:top-[88px] z-50 px-2 min-[380px]:px-3 sm:px-5 lg:px-10 pointer-events-none">
              <div className="max-w-[1440px] mx-auto">
                {/* DESKTOP HOVER-FLYOUT HEADINGS MENU (md+) */}
                <div
                  ref={exploreDesktopPanelRef}
                  role="dialog"
                  aria-label="Explore Sportech Navigation Menu"
                  onMouseLeave={() => {
                    setActiveExploreHeading(null);
                    setHoveredCourseCategoryId(null);
                    setHoveredSubcategoryKey(null);
                  }}
                  className="hidden md:block relative pointer-events-auto md:w-44 lg:w-60 bg-white border border-stone-200 rounded-2xl shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22)] overflow-visible"
                >
                  {/* Compact Header */}
                  <div
                    onMouseEnter={() => {
                      setActiveExploreHeading(null);
                      setHoveredCourseCategoryId(null);
                      setHoveredSubcategoryKey(null);
                    }}
                    className="px-4 py-2 bg-[#faf8f5] border-b border-stone-200 rounded-t-2xl flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex items-center gap-1.5 text-xs">
                      <span className="font-extrabold text-slate-950 truncate">
                        Explore
                      </span>
                      <span className="text-stone-300" aria-hidden="true">·</span>
                      <span className="font-semibold text-[#245BFF] truncate">
                        {activePlatformLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => closeAllMenus()}
                      aria-label="Close explore menu"
                      className="p-1 rounded-lg text-slate-400 hover:text-slate-900 hover:bg-stone-200/70 transition-colors cursor-pointer shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {/* Headings List (No scrollbars, compact height so entire list fits on screen) */}
                  <div className="p-2 space-y-0.5">
                    <div className="px-3 pt-0.5 pb-0.5 text-[10px] font-bold tracking-wider uppercase text-slate-400">
                      Hover a heading
                    </div>
                    {mainHeadings.map((heading) => renderDesktopHeadingRow(heading))}

                    {roleHeadings.length > 0 && (
                      <div className="pt-1.5 mt-1 border-t border-stone-100 space-y-0.5">
                        <div className="px-3 pt-0.5 pb-0.5 text-[10px] font-bold tracking-wider uppercase text-blue-700">
                          {isAdmin ? 'Admin Operations' : isPodcastContext ? 'Host Studio' : 'Educator Studio'}
                        </div>
                        {roleHeadings.map((heading) => renderDesktopHeadingRow(heading))}
                      </div>
                    )}
                  </div>

                  {/* TIER 2 FLYOUT: Compact card height hugs its content list */}
                  {activeHeadingObj && (
                    <div
                      onMouseLeave={() => {
                        setHoveredCourseCategoryId(null);
                        setHoveredSubcategoryKey(null);
                      }}
                      style={{ top: `${Math.max(0, activeExploreHeadingTop - 80)}px` }}
                      className="absolute left-full pl-2 z-50"
                    >
                      <div
                        className={`relative ${getFlyoutWidthClass(
                          activeHeadingObj.key
                        )} bg-white border border-stone-200 rounded-2xl shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22)] ${
                          activeHeadingObj.key === 'course-categories'
                            ? 'p-3 space-y-2 overflow-visible'
                            : 'p-4 space-y-3'
                        }`}
                      >
                        <div className="px-1.5 pb-2 border-b border-stone-100 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <h3 className="text-sm font-extrabold text-slate-950 truncate">
                              {activeHeadingObj.label}
                            </h3>
                            <p className="text-[11px] text-slate-500 truncate mt-0.5">
                              {activeHeadingObj.subtitle}
                            </p>
                          </div>
                          <span className="text-[11px] font-semibold text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                            {activeHeadingObj.countLabel}
                          </span>
                        </div>

                        {activeHeadingObj.key === 'course-categories'
                          ? renderDesktopCourseCategoriesFlyout()
                          : renderHeadingItems(activeHeadingObj.key)}

                        {/* TIER 3 FLYOUT: Sub-Categories aligned to hovered row, height hugs list */}
                        {activeHeadingObj.key === 'course-categories' && activeHoveredCategory && (
                          <div
                            onMouseLeave={() => setHoveredSubcategoryKey(null)}
                            style={{ top: `${Math.max(0, hoveredCourseCategoryTop - 48)}px` }}
                            className="absolute left-full pl-2 z-50"
                          >
                            <div className="relative md:w-40 lg:w-56 bg-white border border-stone-200 rounded-2xl shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22)] p-2.5 space-y-1.5 overflow-visible">
                              <div className="px-2 pb-2 border-b border-stone-100 flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-extrabold text-slate-950 truncate">
                                    {activeHoveredCategory.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 truncate">
                                    Sub-categories
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => handleCategorySelectNav(activeHoveredCategory.name)}
                                  className="text-[11px] font-bold text-[#245BFF] hover:underline shrink-0 cursor-pointer"
                                >
                                  All
                                </button>
                              </div>

                              {activeHoveredCategory.subItems.length === 0 ? (
                                <div className="px-2 py-3 text-xs text-slate-500 space-y-1.5">
                                  <p>No sub-categories added yet.</p>
                                  <button
                                    type="button"
                                    onClick={() => handleCategorySelectNav(activeHoveredCategory.name)}
                                    className="text-[11px] font-bold text-[#245BFF] hover:underline cursor-pointer"
                                  >
                                    View {activeHoveredCategory.name} in catalogue →
                                  </button>
                                </div>
                              ) : (
                                <div className="space-y-0.5">
                                  {activeHoveredCategory.subItems.map((sub) => {
                                    const hasCourses = sub.courses.length > 0;
                                    const isSubHovered = hasCourses && hoveredSubcategoryKey === sub.key;
                                    const compactSub = activeHoveredCategory.subItems.length > 8;
                                    return (
                                      <button
                                        key={sub.key}
                                        type="button"
                                        onMouseEnter={(e) => {
                                          setHoveredSubcategoryKey(hasCourses ? sub.key : null);
                                          setHoveredSubcategoryTop(e.currentTarget.offsetTop);
                                        }}
                                        onFocus={(e) => {
                                          setHoveredSubcategoryKey(hasCourses ? sub.key : null);
                                          setHoveredSubcategoryTop(e.currentTarget.offsetTop);
                                        }}
                                        onClick={() =>
                                          handleCategorySelectNav(
                                            activeHoveredCategory.name,
                                            sub.isGeneralFallback ? 'all' : sub.name
                                          )
                                        }
                                        className={`w-full text-left px-2.5 ${
                                          compactSub ? 'py-1.5' : 'py-2'
                                        } rounded-xl flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                                          isSubHovered
                                            ? 'bg-[#EEF2FF] text-[#245BFF]'
                                            : 'text-slate-700 hover:bg-slate-50'
                                        }`}
                                      >
                                        <span className="min-w-0">
                                          <span className="block text-xs font-bold truncate">
                                            {sub.name}
                                          </span>
                                          <span className="block text-[11px] text-slate-500 tabular-nums">
                                            {sub.courses.length}{' '}
                                            {sub.courses.length === 1 ? 'course' : 'courses'}
                                          </span>
                                        </span>
                                        {hasCourses && (
                                          <ChevronRight
                                            className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                                              isSubHovered
                                                ? 'text-[#245BFF] translate-x-0.5'
                                                : 'text-slate-300'
                                            }`}
                                          />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              )}

                              {/* TIER 4 FLYOUT: Courses aligned to hovered subcategory, height hugs list */}
                              {activeHoveredSubcategory && (
                                <div
                                  style={{ top: `${Math.max(0, hoveredSubcategoryTop - 48)}px` }}
                                  className="absolute left-full pl-2 z-50"
                                >
                                  <div
                                    className={`${
                                      activeHoveredSubcategory.courses.length > 10
                                        ? 'md:w-44 lg:w-64 xl:w-[460px] 2xl:w-[580px]'
                                        : activeHoveredSubcategory.courses.length > 5
                                        ? 'md:w-44 lg:w-64 xl:w-[420px]'
                                        : 'md:w-44 lg:w-60 xl:w-72'
                                    } bg-white border border-stone-200 rounded-2xl shadow-[0_24px_60px_-14px_rgba(15,23,42,0.22)] p-3 space-y-2`}
                                  >
                                    <div className="px-1 pb-2 border-b border-stone-100 flex items-center justify-between gap-2">
                                      <div className="min-w-0">
                                        <div className="text-xs font-extrabold text-slate-950 truncate">
                                          {activeHoveredSubcategory.name}
                                        </div>
                                        <div className="text-[11px] text-slate-500 truncate">
                                          Courses in {activeHoveredCategory.name}
                                        </div>
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleCategorySelectNav(
                                            activeHoveredCategory.name,
                                            activeHoveredSubcategory.isGeneralFallback
                                              ? 'all'
                                              : activeHoveredSubcategory.name
                                          )
                                        }
                                        className="text-[11px] font-bold text-[#245BFF] hover:underline shrink-0 cursor-pointer"
                                      >
                                        Filter
                                      </button>
                                    </div>

                                    {activeHoveredSubcategory.courses.length === 0 ? (
                                      <div className="px-1.5 py-2.5 text-xs text-slate-500 space-y-1.5">
                                        <p>No courses added to {activeHoveredSubcategory.name} yet.</p>
                                        {isAdmin && (
                                          <button
                                            type="button"
                                            onClick={() => handleAdminTabSelect('courses')}
                                            className="text-[11px] font-bold text-[#245BFF] hover:underline cursor-pointer"
                                          >
                                            Add a course in Admin Panel →
                                          </button>
                                        )}
                                      </div>
                                    ) : (
                                      <div
                                        className={`grid gap-1.5 ${
                                          activeHoveredSubcategory.courses.length > 10
                                            ? 'grid-cols-1 xl:grid-cols-2 2xl:grid-cols-3'
                                            : activeHoveredSubcategory.courses.length > 5
                                            ? 'grid-cols-1 xl:grid-cols-2'
                                            : 'grid-cols-1'
                                        }`}
                                      >
                                        {activeHoveredSubcategory.courses.map((course) => (
                                          <button
                                            key={course.id}
                                            type="button"
                                            onClick={() => handleCourseSelectNav(course)}
                                            className={`w-full text-left px-2.5 ${
                                              activeHoveredSubcategory.courses.length > 7
                                                ? 'py-1.5'
                                                : 'py-2'
                                            } rounded-xl hover:bg-[#EEF2FF] border border-stone-200/60 hover:border-blue-200/80 transition-colors cursor-pointer group`}
                                          >
                                            <div className="text-xs font-bold text-slate-900 group-hover:text-[#245BFF] truncate">
                                              {course.title}
                                            </div>
                                            <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                              {course.level} · {course.duration}
                                              {course.isFree ? ' · Free' : ''}
                                            </div>
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* MOBILE HEADING ACCORDION (< md) */}
                <div
                  ref={exploreMobilePanelRef}
                  role="dialog"
                  aria-label="Explore Sportech Mobile Navigation Menu"
                  className="md:hidden pointer-events-auto bg-white border border-stone-200 rounded-2xl shadow-[0_24px_64px_-16px_rgba(15,23,42,0.22)] overflow-hidden"
                >
                  <div className="px-4 py-3 bg-[#faf8f5] border-b border-stone-200 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs min-w-0">
                      <span className="font-extrabold text-slate-950 font-['Space_Grotesk']">
                        Explore Sportech
                      </span>
                      <span className="text-stone-300" aria-hidden="true">·</span>
                      <span className="font-semibold text-[#245BFF] truncate">{activePlatformLabel}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => closeAllMenus()}
                      aria-label="Close explore menu"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-stone-200/70 transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Mobile Search Box */}
                  <div className="px-4 pt-3 pb-2 border-b border-stone-100 bg-white">
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                        <Search className="w-4 h-4" />
                      </div>
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={handleSearchKeyPress}
                        placeholder="Search courses, curricula, sports..."
                        className="w-full pl-9 pr-16 py-2 bg-[#faf8f5] border border-stone-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-[#245BFF] focus:bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          closeAllMenus();
                          onSearchSubmit(searchQuery);
                        }}
                        className="absolute inset-y-1 right-1 px-2.5 rounded-lg bg-[#245BFF] text-white text-xs font-semibold cursor-pointer"
                      >
                        Search
                      </button>
                    </div>
                  </div>

                  <div className="max-h-[calc(100dvh-13.5rem)] overflow-y-auto p-3 space-y-1.5 bg-white">
                    {exploreHeadings.map((heading) => {
                      const Icon = heading.icon;
                      const isExpanded = mobileExpandedHeading === heading.key;
                      return (
                        <div
                          key={heading.key}
                          className="border border-stone-200/80 rounded-xl overflow-hidden bg-[#faf8f5]/60"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setMobileExpandedHeading((prev) =>
                                prev === heading.key ? null : heading.key
                              )
                            }
                            aria-expanded={isExpanded}
                            className={`w-full text-left px-3.5 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                              isExpanded ? 'bg-[#EEF2FF] text-[#245BFF]' : 'text-slate-800 hover:bg-white'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon className={`w-4 h-4 shrink-0 ${isExpanded ? 'text-[#245BFF]' : 'text-slate-500'}`} />
                              <span className="min-w-0">
                                <span className="block text-xs font-bold truncate">{heading.label}</span>
                                <span className="block text-[11px] text-slate-500 truncate">{heading.countLabel}</span>
                              </span>
                            </span>
                            <ChevronDown
                              className={`w-4 h-4 shrink-0 transition-transform duration-200 ${
                                isExpanded ? 'rotate-180 text-[#245BFF]' : 'text-slate-400'
                              }`}
                            />
                          </button>

                          {isExpanded && (
                            <div className="p-3 bg-white border-t border-stone-100">
                              {renderHeadingItems(heading.key)}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </>
        );
      })()}
    </div>
  );
};
