import { pageKey } from './utils/appUse';
import { allowCounting, countPage, countStep } from './utils/useCounter';
import { useCallback, useState, useEffect, useMemo, useRef, lazy, Suspense } from 'react';
import { startTextMotion } from './utils/textMotion';
import { NOTIFICATION_NAVIGATE_EVENT } from './components/common/NotificationBell';
import SkipToContentLink from './components/common/SkipToContentLink';
import { AgeGate } from './components/common/AgeGate';
import { ParentConsentHost } from './components/common/ParentConsentHost';
import PaymentReturnNotice from './components/common/PaymentReturnNotice';
import { AuthProvider, useAuth } from './context/AuthContext';
import { CartProvider } from './context/CartContext';
import type { AdminTab } from './pages/AdminPage';
import { TopNavbar } from './components/TopNavbar';
import { Footer } from './components/Footer';
import { AuthModal } from './components/AuthModal';
import { EnquiryModal } from './components/EnquiryModal';
import { DocumentationModal } from './components/DocumentationModal';
import { AccountSettingsModal } from './components/AccountSettingsModal';
import { ScheduleModal } from './components/ScheduleModal';
import { BrandEditorModal } from './components/modals/BrandEditorModal';
import { HomePage } from './pages/HomePage';
import { AboutUsPage } from './pages/AboutUsPage';
import { ContactUsPage } from './pages/ContactUsPage';
import { CodeAcademyPage } from './pages/CodeAcademyPage';
import { AthleteEducationPage } from './pages/AthleteEducationPage';
import { CoachEducationPage } from './pages/CoachEducationPage';
import { RefereesAcademyPage } from './pages/RefereesAcademyPage';
import { SportechInnovationsPage } from './pages/SportechInnovationsPage';

const CoursesCataloguePage = lazy(() =>
  import('./pages/CoursesCataloguePage').then((m) => ({ default: m.CoursesCataloguePage }))
);
const CourseDetailPage = lazy(() =>
  import('./pages/CourseDetailPage').then((m) => ({ default: m.CourseDetailPage }))
);
const MyAccountPage = lazy(() =>
  import('./pages/MyAccountPage').then((m) => ({ default: m.MyAccountPage }))
);
const LearnerDashboardPage = lazy(() =>
  import('./pages/LearnerDashboardPage').then((m) => ({ default: m.LearnerDashboardPage }))
);
const AdminPage = lazy(() =>
  import('./pages/AdminPage').then((m) => ({ default: m.AdminPage }))
);
const SportechTalksPage = lazy(() =>
  import('./pages/SportechTalksPage').then((m) => ({ default: m.SportechTalksPage }))
);
const SportechFitnessPage = lazy(() =>
  import('./pages/SportechFitnessPage').then((m) => ({ default: m.SportechFitnessPage }))
);
const SportechShopPage = lazy(() =>
  import('./pages/SportechShopPage').then((m) => ({ default: m.SportechShopPage }))
);
import { educationService } from './services/educationService';
import { useCanOpenFitness } from './hooks/useCanOpenFitness';
import { FITNESS_PARAMS, FITNESS_PLACE_EVENT, OPEN_FITNESS_EVENT, addressOf, askAdminSection, bellTarget, type FitnessPlace } from './services/fitness/fitnessAddress';
import { errorReportService, subscribeErrorReportChanges } from './services/errorReportService';
import { Service, Sport, Course, CourseCategory, ServiceId } from './types';
import { INITIAL_SERVICES } from './firebase/seed';
import { ErrorBoundary } from './components/ErrorBoundary';
import { auth } from './backend/compat/instances';
import PasswordRecoveryModal from './components/PasswordRecoveryModal';
import {
  SIGNED_OUT_EVENT,
  clearSportechOfflineCaches,
  ensureCleanSlateCacheMigration,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from './utils/safeHelpers';
import {
  applyRemoteBrandingSnapshot,
  BrandingConfig,
  getPendingLocalMigrationEntries,
  hasCompletedCloudBrandingMigration,
  markCloudBrandingMigrated,
} from './utils/branding';
import {
  clearRuntimeAlerts,
  dismissRuntimeAlert,
  dismissRuntimeAlertsByKey,
  initRuntimeMonitoring,
  reportRuntimeAlert,
  reportRuntimeError,
  RuntimeAlert,
  subscribeRuntimeAlerts,
} from './utils/runtimeMonitor';
import {
  canAccessAdminConsole,
  canManageCompanyPortal,
  getAllowedAdminPlatforms,
  hasPlatformAdminAccess,
  RbacContext,
} from './utils/rbac';
import {
  ArrowLeft,
  ChevronDown,
  History,
  MailCheck,
  RefreshCw,
  Clock,
} from 'lucide-react';
import { HelpCentreHost } from './components/help/HelpCentreHost';
import { SurveyHost } from './components/surveys/SurveyHost';
import { CALM_VIEWS } from './utils/surveys';
import type { HelpAction } from './help/helpContent';
import { CertificateVerificationPage } from './components/education/CertificateVerificationPage';
import { normalizeCertificateId } from './utils/certificateConfig';
import { isTranscriptCredentialId, normalizeTranscriptId } from './utils/transcriptConfig';
import { AppAccessGateModal } from './components/modals/AppAccessGateModal';
import { RuntimeFeedbackModal } from './components/RuntimeFeedbackModal';
import { PopupMessageNotice } from './components/PopupMessageNotice';
import { useYouTubeLiveAutoStarter } from './hooks/useYouTubeLiveAutoStarter';
import { podcastTeamService, type PodcastTeamMember } from './services/podcastTeamService';

interface NavHistoryItem {
  label: string;
  subtitle?: string;
}

interface NavSnapshot {
  currentView: string;
  activePlatform: ServiceId | null;
  selectedCourse: Course | null;
  selectedSportId: string;
  selectedCategoryName: string;
  selectedSubcategoryName: string;
  adminActiveTab: AdminTab;
  searchQuery: string;
}

const getPlatformDisplayTitle = (serviceId: ServiceId | null) => {
  switch (serviceId) {
    case 'code-academy':
      return 'Code Academy';
    case 'athlete-education':
      return 'Athlete Academy';
    case 'coach-education':
      return 'Coaches Academy';
    case 'referees-academy':
      return 'Referees Academy';
    default:
      return 'Unified Gateway';
  }
};

const isSameNavSnapshot = (a: NavSnapshot, b: NavSnapshot): boolean =>
  a.currentView === b.currentView &&
  a.activePlatform === b.activePlatform &&
  (a.selectedCourse?.id || null) === (b.selectedCourse?.id || null) &&
  a.selectedSportId === b.selectedSportId &&
  a.selectedCategoryName === b.selectedCategoryName &&
  a.selectedSubcategoryName === b.selectedSubcategoryName &&
  (a.currentView !== 'admin' || a.adminActiveTab === b.adminActiveTab) &&
  a.searchQuery === b.searchQuery;

const formatNavHistoryItem = (snap: NavSnapshot): NavHistoryItem => {
  const platformTitle = getPlatformDisplayTitle(snap.activePlatform);
  switch (snap.currentView) {
    case 'innovations':
      return { label: 'Sportech Innovations', subtitle: 'Parent Corporate Portal' };
    case 'gateway':
    case 'home':
      return { label: 'Home & Gateway', subtitle: 'All Sportech academies' };
    case 'platform-home':
      return { label: `Sportech ${platformTitle}`, subtitle: 'Academy home' };
    case 'referees-academy':
      return { label: 'Sportech Referees Academy', subtitle: 'Academy home' };
    case 'courses': {
      const filters: string[] = [];
      if (snap.activePlatform) filters.push(platformTitle);
      if (snap.selectedCategoryName && snap.selectedCategoryName !== 'all') {
        filters.push(
          snap.selectedSubcategoryName && snap.selectedSubcategoryName !== 'all'
            ? `${snap.selectedCategoryName} · ${snap.selectedSubcategoryName}`
            : snap.selectedCategoryName
        );
      }
      if (snap.searchQuery.trim()) {
        filters.push(`"${snap.searchQuery.trim()}"`);
      }
      return {
        label: 'Courses Catalogue',
        subtitle: filters.length > 0 ? filters.join(' · ') : 'Browse all courses',
      };
    }
    case 'course-detail':
      return {
        label: snap.selectedCourse?.title || 'Course Details',
        subtitle: platformTitle,
      };
    case 'sportech-podcast':
    case 'sportech-talks':
      return { label: 'Sportech Podcast', subtitle: 'Broadcasts & Studio' };
    case 'sportech-shop':
      return { label: 'Sportech Shop', subtitle: 'Gear, Kits & Equipment' };
    case 'sportech-fitness':
      return { label: 'Sportech Fitness', subtitle: 'Training & Fitness Tests' };
    case 'learner-dashboard':
      return { label: 'Learner Dashboard', subtitle: platformTitle };
    case 'my-account':
      return { label: 'My account', subtitle: 'Courses, orders and Podcast' };
    case 'admin':
      return {
        label: 'Admin & Educator Console',
        subtitle: `${platformTitle} · ${snap.adminActiveTab.replace(/-/g, ' ')}`,
      };
    case 'about':
      return { label: 'About Us', subtitle: 'Mission & leadership' };
    case 'contact':
      return { label: 'Contact Us', subtitle: 'Desk & direct support' };
    case 'verify-certificate':
      return { label: 'Verify Certificate', subtitle: 'Is it real and still valid?' };
    default:
      return { label: snap.currentView, subtitle: platformTitle };
  }
};

/** Pages where people work: their text does not move (see src/utils/textMotion.ts). */
const WORKING_VIEWS = new Set(['admin', 'learner-dashboard', 'my-account', 'verify-certificate']);

function AppContent() {
  useEffect(() => {
    const root = document.getElementById('root');
    return root ? startTextMotion(root) : undefined;
  }, []);
  const {
    user,
    profile,
    isAdmin,
    isSuperAdmin,
    isEducator,
    requiresEmailVerification,
    activeAdminPlatform,
    setActiveAdminPlatform,
    resendVerificationEmail,
    checkEmailVerification,
    loading: authLoading,
    registerForApp,
    isRegisteredForApp,
    sessionWarningSecondsRemaining,
    extendSession,
    logoutReason,
    clearLogoutReason,
    logout: authLogout,
  } = useAuth();
  const rbacCtx: RbacContext = {
    uid: user?.uid,
    email: user?.email,
    emailVerified: user?.emailVerified,
    role: profile?.role,
    adminTier: profile?.adminTier,
    status: profile?.status,
    assignedPlatforms: profile?.assignedPlatforms,
    assignedServices: profile?.assignedServices,
    isAdminFlag: isAdmin,
    isSuperAdminFlag: isSuperAdmin,
    isEducatorFlag: isEducator,
  };
  const hasConsoleAccess = canAccessAdminConsole(rbacCtx);
  // Task 5.2a: only active Podcast team members (and Podcast admins) work on the Podcast.
  const [podcastTeamMember, setPodcastTeamMember] = useState<PodcastTeamMember | null>(null);
  useEffect(() => {
    let cancelled = false;
    if (!user?.uid || !isEducator) {
      setPodcastTeamMember(null);
      return;
    }
    podcastTeamService
      .getMembership(user.uid)
      .then((member) => {
        if (!cancelled) setPodcastTeamMember(member);
      })
      .catch(() => {
        if (!cancelled) setPodcastTeamMember(null);
      });
    return () => {
      cancelled = true;
    };
  }, [user?.uid, isEducator]);
  const isPodcastTeamMember = podcastTeamMember?.status === 'active';
  const canManageCompany = canManageCompanyPortal(rbacCtx);
  const hasEducationAdmin = hasPlatformAdminAccess(rbacCtx, 'sportech-education');
  const hasInnovationsAdmin = hasPlatformAdminAccess(rbacCtx, 'sportech-innovations');
  const hasPodcastAdmin = hasPlatformAdminAccess(rbacCtx, 'sportech-podcast');
  const hasShopAdmin = hasPlatformAdminAccess(rbacCtx, 'sportech-shop');
  const canOpenFitness = useCanOpenFitness();
  const canEditInnovations = isSuperAdmin || hasInnovationsAdmin;
  const [checkingEmailVerify, setCheckingEmailVerify] = useState(false);
  const [resendingEmailVerify, setResendingEmailVerify] = useState(false);

  const VALID_SERVICE_IDS: ServiceId[] = [
    'code-academy',
    'athlete-education',
    'coach-education',
    'referees-academy',
  ];

  // Active Platform Application State (null = Parent / Gateway; 'code-academy' | 'athlete-education' | 'coach-education' | 'referees-academy')
  const [activePlatform, setActivePlatform] = useState<ServiceId | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const svc = params.get('service') as ServiceId | null;
    if (params.get('section') === 'sportech-education' && svc && VALID_SERVICE_IDS.includes(svc)) {
      return svc;
    }
    return null;
  });

  const [verifyCertId, setVerifyCertId] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    const params = new URLSearchParams(window.location.search);
    const transcriptParam = params.get('verifyTranscript') || '';
    if (transcriptParam.trim()) {
      return normalizeTranscriptId(transcriptParam);
    }
    const verifyParam = params.get('verify') || '';
    if (isTranscriptCredentialId(verifyParam)) {
      return normalizeTranscriptId(verifyParam);
    }
    return normalizeCertificateId(verifyParam);
  });

  const [deepLinkTalkId, setDeepLinkTalkId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('section') === 'sportech-podcast' ? params.get('talk') : null;
  });

  const [deepLinkShowcaseId, setDeepLinkShowcaseId] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    return params.get('section') === 'sportech-podcast' ? params.get('showcase') : null;
  });

  const [deepLinkDivisionSlug, setDeepLinkDivisionSlug] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const div = params.get('division');
    return div ? div.trim().toLowerCase() : null;
  });

  const pendingDeepCourseIdRef = useRef<string | null>(
    typeof window !== 'undefined'
      ? (() => {
          const params = new URLSearchParams(window.location.search);
          return params.get('section') === 'sportech-education' ? params.get('course') : null;
        })()
      : null
  );

  // Universal Landing Page: Honor verification & share deep-links if provided in URL;
  // otherwise ALWAYS land on Sportech Innovations parent landing page.
  const [currentView, setCurrentView] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      if (params.get('verify') || params.get('verifyTranscript')) {
        return 'verify-certificate';
      }
      const section = params.get('section');
      if (section === 'sportech-shop') {
        return 'sportech-shop';
      }
      if (section === 'sportech-fitness') {
        return 'sportech-fitness';
      }
      if (section === 'sportech-podcast') {
        return 'sportech-podcast';
      }
      if (section === 'sportech-education') {
        const svc = params.get('service') as ServiceId | null;
        return svc && VALID_SERVICE_IDS.includes(svc) ? 'platform-home' : 'gateway';
      }
    }
    return 'innovations';
  });
  const [adminActiveTab, setAdminActiveTab] = useState<AdminTab>('materials');
  const [selectedEducatorCourseId, setSelectedEducatorCourseId] = useState<string>('');

  const [services, setServices] = useState<Service[]>(INITIAL_SERVICES);
  const [sports, setSports] = useState<Sport[]>([]);
  const [courses, setCourses] = useState<Course[]>([]);
  const [categories, setCategories] = useState<CourseCategory[]>([]);
  const [loading, setLoading] = useState(true);

  // Selected entities for drill-down views
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  const [selectedSportId, setSelectedSportId] = useState<string>('');
  const [selectedCategoryName, setSelectedCategoryName] = useState<string>('all');
  const [selectedSubcategoryName, setSelectedSubcategoryName] = useState<string>('all');

  // Modals state
  const [accountSettingsOpen, setAccountSettingsOpen] = useState(false);
  // Task 7.3: the Shop screen to open first when arriving from "My account".
  const [shopInitialScreen, setShopInitialScreen] = useState<'schedule' | undefined>(undefined);
  // Task 7.4: asks an already open Shop to switch to "My orders" (a new number each time).
  const [shopScreenRequest, setShopScreenRequest] = useState(0);
  useEffect(() => {
    // Only the next visit to the Shop opens on "My orders".
    if (currentView !== 'sportech-shop') setShopInitialScreen(undefined);
  }, [currentView]);
  const [shopProductId, setShopProductId] = useState<string | null>(null);
  const clearShopProduct = useCallback(() => setShopProductId(null), []);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [authModalService, setAuthModalService] = useState<ServiceId>('code-academy');
  const [authModalRole, setAuthModalRole] = useState<'learner' | 'educator' | 'admin'>('learner');
  const [authModalAdminPlatform, setAuthModalAdminPlatform] = useState<string>('sportech-education');
  const [authModalTargetPlatform, setAuthModalTargetPlatform] = useState<string>('sportech-education');

  const [enquiryModalOpen, setEnquiryModalOpen] = useState(false);
  const [docsModalOpen, setDocsModalOpen] = useState(false);
  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [brandModalOpen, setBrandModalOpen] = useState(false);
  const [accessGateModalOpen, setAccessGateModalOpen] = useState(false);
  const [pendingSwitchService, setPendingSwitchService] = useState<ServiceId | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [navHistory, setNavHistory] = useState<NavSnapshot[]>([]);
  const [backArrowMenuOpen, setBackArrowMenuOpen] = useState(false);
  const backArrowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideBackMenu = (event: PointerEvent) => {
      if (backArrowRef.current && !backArrowRef.current.contains(event.target as Node)) {
        setBackArrowMenuOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setBackArrowMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handleOutsideBackMenu);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideBackMenu);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const currentViewRef = useRef(currentView);
  currentViewRef.current = currentView;

  // Return cleanly to Sportech Innovations landing page whenever user signs out
  useEffect(() => {
    const handleSignedOut = () => {
      safeStorageRemove('sportech_active_service');
      setActivePlatform(null);
      setCurrentView('innovations');
      setSelectedCourse(null);
      setSelectedSportId('football');
      setSelectedCategoryName('all');
      setSelectedSubcategoryName('all');
      setAdminActiveTab('materials');
      setSelectedEducatorCourseId('');
      setSearchQuery('');
      setVerifyCertId('');
      setDeepLinkTalkId(null);
      setDeepLinkShowcaseId(null);
      setDeepLinkDivisionSlug(null);
      pendingDeepCourseIdRef.current = null;
      setNavHistory([]);
      setBackArrowMenuOpen(false);
      setAccountSettingsOpen(false);
      setBrandModalOpen(false);
      setAccessGateModalOpen(false);
      setPendingSwitchService(null);
      setAuthModalOpen(false);
      setAuthModalTargetPlatform('sportech-education');
      if (typeof window !== 'undefined') {
        const url = new URL(window.location.href);
        let changed = false;
        [
          'verify',
          'verifyTranscript',
          'division',
          'section',
          'talk',
          'showcase',
          'course',
          'service',
        ].forEach((paramKey) => {
          if (url.searchParams.has(paramKey)) {
            url.searchParams.delete(paramKey);
            changed = true;
          }
        });
        if (changed) {
          window.history.replaceState({}, '', url.toString());
        }
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };
    window.addEventListener(SIGNED_OUT_EVENT, handleSignedOut);
    return () => {
      window.removeEventListener(SIGNED_OUT_EVENT, handleSignedOut);
    };
  }, []);

  // Notification Toast & Runtime Error/Warning Popup Queue
  const [noticeBanner, setNoticeBanner] = useState<string | null>(null);
  const [runtimeAlerts, setRuntimeAlerts] = useState<RuntimeAlert[]>([]);

  const showErrorPopup = (message: string, title = 'Notice') => {
    reportRuntimeAlert({
      severity: 'warning',
      title,
      message,
      userTaskPrompt: 'Review the instructions above, complete the required step, and try again.',
      actionType: 'verify_email',
      actionLabel: 'Check Again',
      source: 'App',
      dedupeKey: 'email-verification-notice',
    });
  };

  const getCurrentSnapshot = (): NavSnapshot => ({
    currentView,
    activePlatform,
    selectedCourse,
    selectedSportId,
    selectedCategoryName,
    selectedSubcategoryName,
    adminActiveTab,
    searchQuery,
  });

  const pushHistoryBeforeChange = (nextSnap: NavSnapshot) => {
    const prevSnap = getCurrentSnapshot();
    if (isSameNavSnapshot(prevSnap, nextSnap)) return;
    setNavHistory((prev) =>
      prev[0] && isSameNavSnapshot(prev[0], prevSnap)
        ? prev
        : [prevSnap, ...prev].slice(0, 35)
    );
  };

  const restoreSnapshot = (snap: NavSnapshot) => {
    setActivePlatform(snap.activePlatform);
    if (snap.activePlatform) {
      safeStorageSet('sportech_active_service', snap.activePlatform);
    } else {
      safeStorageRemove('sportech_active_service');
    }
    setCurrentView(snap.currentView);
    setSelectedCourse(snap.selectedCourse);
    setSelectedSportId(snap.selectedSportId);
    setSelectedCategoryName(snap.selectedCategoryName);
    setSelectedSubcategoryName(snap.selectedSubcategoryName);
    setAdminActiveTab(snap.adminActiveTab);
    setSearchQuery(snap.searchQuery);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleGoBack = () => {
    if (navHistory.length === 0) return;
    const [target, ...rest] = navHistory;
    setNavHistory(rest);
    restoreSnapshot(target);
  };

  const handleJumpToHistory = (index: number) => {
    if (index < 0 || index >= navHistory.length) return;
    const target = navHistory[index];
    setNavHistory(navHistory.slice(index + 1));
    restoreSnapshot(target);
  };

  const backHistoryItems = useMemo(
    () => navHistory.map(formatNavHistoryItem),
    [navHistory]
  );

  const handleSetCurrentView = (view: string) => {
    const resolvedView =
      view === 'innovations-news' || view === 'innovations-company' ? 'innovations' : view;
    const nextCategory = resolvedView === 'courses' ? 'all' : selectedCategoryName;
    const nextSubcategory = resolvedView === 'courses' ? 'all' : selectedSubcategoryName;
    const nextCourse = resolvedView === 'course-detail' ? selectedCourse : null;
    pushHistoryBeforeChange({
      currentView: resolvedView,
      activePlatform,
      selectedCourse: nextCourse,
      selectedSportId,
      selectedCategoryName: nextCategory,
      selectedSubcategoryName: nextSubcategory,
      adminActiveTab,
      searchQuery,
    });
    if (view === 'innovations-news') {
      setDeepLinkDivisionSlug('news');
    } else if (view === 'innovations-company') {
      setDeepLinkDivisionSlug('company');
    } else if (view === 'innovations') {
      setDeepLinkDivisionSlug(null);
    }
    setCurrentView(resolvedView);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      let changed = false;
      if (resolvedView !== 'verify-certificate') {
        ['verify', 'verifyTranscript'].forEach((key) => {
          if (url.searchParams.has(key)) {
            url.searchParams.delete(key);
            changed = true;
          }
        });
      }
      if (view === 'innovations-news') {
        url.searchParams.set('section', 'sportech-innovations');
        url.searchParams.set('division', 'news');
        url.searchParams.delete('tab');
        changed = true;
      } else if (view === 'innovations-company') {
        url.searchParams.set('section', 'sportech-innovations');
        url.searchParams.set('division', 'company');
        url.searchParams.delete('story');
        changed = true;
      } else if (view === 'innovations') {
        if (url.searchParams.has('story')) {
          url.searchParams.delete('story');
          changed = true;
        }
        if (url.searchParams.has('tab')) {
          url.searchParams.delete('tab');
          changed = true;
        }
      } else if (resolvedView !== 'innovations') {
        ['division', 'story', 'tab'].forEach((key) => {
          if (url.searchParams.has(key)) {
            url.searchParams.delete(key);
            changed = true;
          }
        });
        setDeepLinkDivisionSlug(null);
      }
      if (resolvedView !== 'sportech-podcast' && resolvedView !== 'sportech-talks') {
        ['talk', 'showcase'].forEach((key) => {
          if (url.searchParams.has(key)) {
            url.searchParams.delete(key);
            changed = true;
          }
        });
        setDeepLinkTalkId(null);
        setDeepLinkShowcaseId(null);
      }
      if (view !== 'course-detail' && url.searchParams.has('course')) {
        url.searchParams.delete('course');
        changed = true;
      }
      if (view === 'sportech-shop' || view === 'sportech-fitness') {
        if (url.searchParams.get('section') !== view) {
          url.searchParams.set('section', view);
          changed = true;
        }
        if (url.searchParams.has('service')) {
          url.searchParams.delete('service');
          changed = true;
        }
      }
      if (view !== 'sportech-fitness' && FITNESS_PARAMS.some((p) => url.searchParams.has(p))) {
        FITNESS_PARAMS.forEach((p) => url.searchParams.delete(p));
        changed = true;
      }
      if (view !== 'sportech-fitness' && url.searchParams.get('section') === 'sportech-fitness') {
        url.searchParams.delete('section');
        changed = true;
      }
      if (
        view !== 'sportech-podcast' &&
        view !== 'sportech-talks' &&
        view !== 'sportech-shop' &&
        view !== 'sportech-fitness' &&
        view !== 'innovations' &&
        view !== 'gateway' &&
        view !== 'platform-home' &&
        view !== 'course-detail' &&
        url.searchParams.has('section')
      ) {
        url.searchParams.delete('section');
        url.searchParams.delete('service');
        changed = true;
      }
      if (changed) {
        window.history.replaceState({}, '', url.toString());
      }
    }
    if (view === 'courses') {
      setSelectedCategoryName('all');
      setSelectedSubcategoryName('all');
    }
    if (view !== 'course-detail') {
      setSelectedCourse(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const openVerifyCertificate = (certId: string) => {
    const cleaned = isTranscriptCredentialId(certId)
      ? normalizeTranscriptId(certId)
      : normalizeCertificateId(certId);
    pushHistoryBeforeChange({
      currentView: 'verify-certificate',
      activePlatform,
      selectedCourse: null,
      selectedSportId,
      selectedCategoryName,
      selectedSubcategoryName,
      adminActiveTab,
      searchQuery,
    });
    setVerifyCertId(cleaned);
    setSelectedCourse(null);
    setCurrentView('verify-certificate');
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.delete('verify');
      url.searchParams.delete('verifyTranscript');
      if (cleaned) {
        if (isTranscriptCredentialId(cleaned)) {
          url.searchParams.set('verifyTranscript', cleaned);
        } else {
          url.searchParams.set('verify', cleaned);
        }
      }
      window.history.replaceState({}, '', url.toString());
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSetAdminActiveTab = (tab: AdminTab) => {
    if (currentView === 'admin' && tab !== adminActiveTab) {
      pushHistoryBeforeChange({
        currentView: 'admin',
        activePlatform,
        selectedCourse: null,
        selectedSportId,
        selectedCategoryName,
        selectedSubcategoryName,
        adminActiveTab: tab,
        searchQuery,
      });
    }
    setAdminActiveTab(tab);
  };

  // Task 7.4: a notification in the bell asks to open a page.
  const notificationNavigateRef = useRef<(link: string) => void>(() => undefined);
  useEffect(() => {
    const onNavigate = (e: Event) => notificationNavigateRef.current(String((e as CustomEvent).detail || ''));
    window.addEventListener(NOTIFICATION_NAVIGATE_EVENT, onNavigate);
    return () => window.removeEventListener(NOTIFICATION_NAVIGATE_EVENT, onNavigate);
  }, []);

  const navigateToAdmin = (
    tab: AdminTab,
    serviceIdOverride?: ServiceId,
    adminPlatformOverride?: string
  ) => {
    if (!user || !hasConsoleAccess) {
      openAuth('signin', serviceIdOverride || activePlatform || 'code-academy', 'admin');
      return;
    }

    let safeTab: AdminTab = tab;
    if ((safeTab === 'admin-accounts' || safeTab === 'company-cms') && !canManageCompany) {
      safeTab = isAdmin ? 'courses' : 'educator-courses';
    }
    if (isEducator && !isAdmin) {
      const allowedEducatorTabs: AdminTab[] = [
        'educator-courses',
        'materials',
        'grading',
        'interactions',
        'suggestions',
        'progress-reports',
        'live-lectures',
        ...(isPodcastTeamMember ? (['sportech-talks'] as AdminTab[]) : []),
        'password-security',
      ];
      if (!allowedEducatorTabs.includes(safeTab)) {
        safeTab = 'educator-courses';
      }
    }

    const nextPlatform = serviceIdOverride || activePlatform;
    pushHistoryBeforeChange({
      currentView: 'admin',
      activePlatform: nextPlatform,
      selectedCourse: null,
      selectedSportId,
      selectedCategoryName,
      selectedSubcategoryName,
      adminActiveTab: safeTab,
      searchQuery,
    });

    const allowedPlats = getAllowedAdminPlatforms(rbacCtx);
    let targetPlatform = adminPlatformOverride;
    if (!targetPlatform) {
      if (safeTab === 'innovations-cms' || safeTab === 'company-cms') {
        targetPlatform = 'sportech-innovations';
      } else if (safeTab === 'podcast-cms' || (safeTab === 'sportech-talks' && isAdmin)) {
        targetPlatform = 'sportech-podcast';
      } else if (safeTab === 'shop-admin') {
        targetPlatform = 'sportech-shop';
      } else if (safeTab === 'fitness-admin') {
        targetPlatform = 'sportech-fitness';
      } else if (
        safeTab === 'educator-courses' ||
        safeTab === 'courses' ||
        safeTab === 'categories' ||
        safeTab === 'materials' ||
        safeTab === 'grading' ||
        safeTab === 'sports' ||
        safeTab === 'educators' ||
        safeTab === 'logos-slogans' ||
        safeTab === 'partner-logos' ||
        safeTab === 'sport-logos' ||
        safeTab === 'service-carousels' ||
        safeTab === 'news-cms' ||
        safeTab === 'page-editor' ||
        safeTab === 'certificates' ||
        safeTab === 'enrolments' ||
        safeTab === 'approvals' ||
        safeTab === 'live-lectures' ||
        safeTab === 'progress-reports'
      ) {
        targetPlatform = 'sportech-education';
      }
    }

    if (targetPlatform && (isSuperAdmin || allowedPlats.includes(targetPlatform))) {
      setActiveAdminPlatform(targetPlatform);
    } else if (allowedPlats.length > 0 && !allowedPlats.includes(activeAdminPlatform)) {
      setActiveAdminPlatform(allowedPlats[0]);
    }

    if (serviceIdOverride) {
      setActivePlatform(serviceIdOverride);
      safeStorageSet('sportech_active_service', serviceIdOverride);
    }
    setSelectedCourse(null);
    setAdminActiveTab(safeTab);
    setCurrentView('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  /** Opens one place of Fitness, from the bell or the Help Centre. */
  const openFitness = (place: FitnessPlace) => {
    if (!canOpenFitness) return;
    if (currentView === 'sportech-fitness') {
      window.dispatchEvent(new CustomEvent<FitnessPlace>(FITNESS_PLACE_EVENT, { detail: place }));
      return;
    }
    handleSetCurrentView('sportech-fitness');
    window.history.replaceState(window.history.state, '', addressOf(place, window.location.href));
  };
  // Back and forward between a programme and the product that was opened from it.
  const backToFitness = useRef<() => void>(() => undefined);
  backToFitness.current = () => {
    const section = new URLSearchParams(window.location.search).get('section');
    if (section === 'sportech-fitness' && currentView === 'sportech-shop' && canOpenFitness) setCurrentView('sportech-fitness');
    if (section === 'sportech-shop' && currentView === 'sportech-fitness') setCurrentView('sportech-shop');
  };
  useEffect(() => {
    const moved = () => backToFitness.current();
    window.addEventListener('popstate', moved);
    return () => window.removeEventListener('popstate', moved);
  }, []);
  // Menus and buttons of the other services ask for Fitness.
  const openFitnessRef = useRef(openFitness);
  openFitnessRef.current = openFitness;
  useEffect(() => {
    const asked = (e: Event) => openFitnessRef.current((e as CustomEvent<FitnessPlace>).detail);
    window.addEventListener(OPEN_FITNESS_EVENT, asked);
    return () => window.removeEventListener(OPEN_FITNESS_EVENT, asked);
  }, []);
  notificationNavigateRef.current = (link: string) => {
    const fitness = bellTarget(link);
    if (fitness) {
      if (!canOpenFitness) return;
      if ('admin' in fitness) {
        askAdminSection(fitness.admin);
        navigateToAdmin('fitness-admin', undefined, 'sportech-fitness');
      } else openFitness({ kind: 'programme', id: fitness.programme });
      return;
    }
    if (link === 'learner-dashboard') {
      handleSetCurrentView('learner-dashboard');
    } else if (link === 'shop-orders') {
      setShopInitialScreen('schedule');
      setShopScreenRequest((n) => n + 1);
      handleSetCurrentView('sportech-shop');
    } else if (link === 'podcast-studio') {
      navigateToAdmin('sportech-talks', undefined, hasPodcastAdmin ? 'sportech-podcast' : undefined);
    }
  };

  /** The buttons under the answers of the Help Centre (task 10.7a). */
  const handleHelpAction = (action: HelpAction) => {
    const service = activePlatform || 'code-academy';
    const target =
      currentView === 'sportech-shop' || currentView === 'sportech-podcast' || currentView === 'sportech-fitness'
        ? currentView
        : currentView === 'innovations'
        ? 'sportech-innovations'
        : 'sportech-education';
    const needsAccount = (open: () => void) => (user ? open() : openAuth('signin', service, 'learner', undefined, target));
    switch (action) {
      case 'sign-in': return user ? handleSetCurrentView('my-account') : openAuth('signin', service, 'learner', undefined, target);
      case 'sign-up': return user ? handleSetCurrentView('my-account') : openAuth('signup', service, 'learner', undefined, target);
      case 'reset-password': return openAuth('reset', service, 'learner', undefined, target);
      case 'settings': return needsAccount(() => setAccountSettingsOpen(true));
      case 'my-account': return needsAccount(() => handleSetCurrentView('my-account'));
      case 'courses': return activePlatform ? handleSetCurrentView('courses') : handleSelectPlatform(null, 'gateway');
      case 'my-courses': return handleSetCurrentView('learner-dashboard');
      case 'verify': return handleSetCurrentView('verify-certificate');
      case 'term-dates': return setScheduleModalOpen(true);
      case 'shop': return handleSetCurrentView('sportech-shop');
      case 'my-orders':
        setShopInitialScreen('schedule');
        setShopScreenRequest((n) => n + 1);
        return handleSetCurrentView('sportech-shop');
      case 'podcast': return handleSetCurrentView('sportech-podcast');
      case 'fitness': return openFitness({ kind: 'home' });
      case 'my-fitness': return needsAccount(() => openFitness({ kind: 'my' }));
      case 'fitness-tests': return needsAccount(() => openFitness({ kind: 'tests' }));
      case 'join-team':
        handleSetCurrentView('innovations');
        return setDeepLinkDivisionSlug('join-our-team');
      default: return handleSetCurrentView('innovations');
    }
  };

  const handleSearchSubmit = (q: string) => {
    pushHistoryBeforeChange({
      currentView: 'courses',
      activePlatform,
      selectedCourse: null,
      selectedSportId: '',
      selectedCategoryName: 'all',
      selectedSubcategoryName: 'all',
      adminActiveTab,
      searchQuery: q,
    });
    setSearchQuery(q);
    // A sport that was chosen before must not hide results.
    setSelectedSportId('');
    setSelectedCategoryName('all');
    setSelectedSubcategoryName('all');
    setSelectedCourse(null);
    setCurrentView('courses');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const [openErrorReportsCount, setOpenErrorReportsCount] = useState(0);

  // Subscribe to centralized runtime monitor and run one-time clean-slate cache migration
  useEffect(() => {
    ensureCleanSlateCacheMigration();
    initRuntimeMonitoring();
    const unsub = subscribeRuntimeAlerts(setRuntimeAlerts);
    return () => {
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!user || !isAdmin) {
      setOpenErrorReportsCount(0);
      return;
    }
    void errorReportService.getAllReports().then((reports) => {
      setOpenErrorReportsCount(reports.filter((r) => r.status !== 'done').length);
    });
    const unsub = subscribeErrorReportChanges(() => {
      const localMerged = errorReportService.getCachedAndQueuedReports();
      setOpenErrorReportsCount(localMerged.filter((r) => r.status !== 'done').length);
    });
    return () => unsub();
  }, [user, isAdmin]);

  useEffect(() => {
    if (!noticeBanner) return;
    const timer = setTimeout(() => setNoticeBanner(null), 5500);
    return () => clearTimeout(timer);
  }, [noticeBanner]);

  useYouTubeLiveAutoStarter({
    enabled: Boolean(user && (isAdmin || isEducator)),
    userId: user?.uid,
    isAdmin,
    onAutoStarted: (liveSession) => {
      setNoticeBanner(
        `YouTube Studio live broadcast detected! "${liveSession.title}" is now LIVE inside Sportech for learners.`
      );
    },
    onTalkAutoStarted: (talk) => {
      setNoticeBanner(
        `YouTube Studio live broadcast detected! Episode "${talk.title}" is now LIVE across Sportech Podcast.`
      );
    },
  });

  const loadData = async () => {
    try {
      const [s, sp, c, cats] = await Promise.all([
        educationService.getServices(),
        educationService.getSports(),
        educationService.getCourses(),
        educationService.getCategories(),
      ]);
      setServices(s);
      setSports(sp);
      setCourses(c);
      setCategories(cats);

      const deepCourseId = pendingDeepCourseIdRef.current;
      if (deepCourseId) {
        pendingDeepCourseIdRef.current = null;
        const matchedCourse = c.find((courseItem) => courseItem.id === deepCourseId);
        if (matchedCourse) {
          setActivePlatform(matchedCourse.serviceId);
          setSelectedCourse(matchedCourse);
          setCurrentView('course-detail');
        }
      }
    } catch (err) {
      console.warn('Initial data load error:', err);
      reportRuntimeError(
        err,
        'Some course catalog data could not be synced right now. Cached defaults remain visible.',
        'App.loadData'
      );
    } finally {
      setLoading(false);
    }
  };

  const latestRemoteBrandingRef = useRef<Partial<BrandingConfig>>({});
  const [brandingSnapshotReady, setBrandingSnapshotReady] = useState(false);

  // Authoritative Cloud Branding Sync: Hydrate global & academy logos/slogans from Firestore across all runtimes
  useEffect(() => {
    let active = true;
    void educationService.getSiteBranding().then((remote) => {
      if (!active) return;
      latestRemoteBrandingRef.current = remote;
      setBrandingSnapshotReady(true);
    });
    const unsub = educationService.subscribeSiteBranding((remote) => {
      if (!active) return;
      latestRemoteBrandingRef.current = remote;
      setBrandingSnapshotReady(true);
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // One-time Admin migration: promote any pre-existing localStorage branding uploads to Firestore permanently
  useEffect(() => {
    if (!brandingSnapshotReady || !user || !isAdmin) return;
    if (hasCompletedCloudBrandingMigration()) return;

    const pending = getPendingLocalMigrationEntries(latestRemoteBrandingRef.current);
    if (pending.length === 0) {
      markCloudBrandingMigrated();
      applyRemoteBrandingSnapshot(latestRemoteBrandingRef.current);
      return;
    }

    let cancelled = false;
    void Promise.all(
      pending.map((item) =>
        educationService.saveSiteBrandingEntry(item.key, item.entry, user.uid).catch(() => null)
      )
    ).then(() => {
      if (cancelled) return;
      markCloudBrandingMigrated();
      void educationService.getSiteBranding();
    });

    return () => {
      cancelled = true;
    };
  }, [brandingSnapshotReady, user, isAdmin]);

  useEffect(() => {
    loadData();
    const handleCoursesChanged = () => {
      loadData();
    };
    window.addEventListener('sportech_courses_changed', handleCoursesChanged);
    return () => {
      window.removeEventListener('sportech_courses_changed', handleCoursesChanged);
    };
    // Loaded again after signing in or out: draft courses are only sent to staff and to learners in them.
  }, [user?.uid]);

  useEffect(() => {
    if (user && isEducator && !isAdmin) {
      const allowedEducatorTabs: AdminTab[] = ['educator-courses', 'materials', 'grading', 'interactions', 'suggestions', 'progress-reports', 'live-lectures', ...(isPodcastTeamMember ? (['sportech-talks'] as AdminTab[]) : []), 'password-security'];
      if (!allowedEducatorTabs.includes(adminActiveTab)) {
        setAdminActiveTab('educator-courses');
      }
    } else if (
      user &&
      (adminActiveTab === 'admin-accounts' || adminActiveTab === 'company-cms') &&
      !isSuperAdmin
    ) {
      setAdminActiveTab(isAdmin ? 'courses' : 'educator-courses');
    }
  }, [user, isEducator, isAdmin, isSuperAdmin, adminActiveTab, isPodcastTeamMember]);

  // Dynamic Branded Browser Title & OpenGraph Meta Sync for Shared Links
  useEffect(() => {
    if (typeof document === 'undefined') return;
    let nextTitle = 'Sportech Innovations | Sports Tech, Education & Podcast';
    let nextDesc =
      'Uniting sports technology, Sportech Education academies, and Sportech Podcast broadcasts.';

    if (currentView === 'sportech-podcast' || currentView === 'sportech-talks') {
      nextTitle = 'Sportech Podcast | Video Episodes, Reels & Studio Audio';
      nextDesc =
        'Stream live YouTube broadcasts, 9:16 creator shorts, and audio episodes with Hosts, athletes, coaches, and sports engineers.';
    } else if (currentView === 'sportech-shop') {
      nextTitle = 'Sportech Shop | Sports Gear, Kits & Club Equipment';
      nextDesc =
        'Shop elite sports footwear, match balls, wearable tech, recovery tools, and custom club kits across Uganda & East Africa.';
    } else if (currentView === 'sportech-fitness' && canOpenFitness) {
      nextTitle = 'Sportech Fitness | Training Programmes & Fitness Tests';
      nextDesc = 'Training programmes with videos, checked by trainers, and fitness tests to follow your progress.';
    } else if (currentView === 'course-detail' && selectedCourse) {
      nextTitle = `${selectedCourse.title} | ${getPlatformDisplayTitle(selectedCourse.serviceId)}`;
      nextDesc =
        selectedCourse.description ||
        `Explore ${selectedCourse.title} inside Sportech Education.`;
    } else if (currentView === 'verify-certificate') {
      nextTitle = verifyCertId
        ? `Check ${verifyCertId} | Sportech Education`
        : 'Check a certificate or transcript | Sportech Education';
      nextDesc =
        'Check whether a certificate or transcript of Sportech Education is real and still valid.';
    } else if (
      currentView === 'platform-home' ||
      currentView === 'courses' ||
      currentView === 'gateway' ||
      currentView === 'referees-academy'
    ) {
      nextTitle = activePlatform
        ? `Sportech ${getPlatformDisplayTitle(activePlatform)} | Sportech Education`
        : 'Sportech Education | Digital Skills, Athlete, Coach & Referees Academies';
    }

    document.title = nextTitle;
    const setMeta = (selector: string, val: string) => {
      const el = document.querySelector(selector);
      if (el) el.setAttribute('content', val);
    };
    setMeta('meta[name="description"]', nextDesc);
    setMeta('meta[property="og:title"]', nextTitle);
    setMeta('meta[property="og:description"]', nextDesc);
  }, [currentView, selectedCourse, activePlatform, verifyCertId, canOpenFitness]);

  // How the application is used, in numbers only (src/utils/useCounter.ts). The staff is not counted.
  useEffect(() => allowCounting(authLoading ? null : !isAdmin && !isEducator), [authLoading, isAdmin, isEducator]);
  const countedPage = pageKey(currentView, activePlatform, selectedCourse?.id);
  useEffect(() => {
    if (!countedPage) return;
    countPage(countedPage);
    if (countedPage.startsWith('course:')) countStep('course_open');
  }, [countedPage]);
  useEffect(() => { if (authModalOpen) countStep('join_open'); }, [authModalOpen]);

  // Anyone without the right to open Fitness lands on the start page instead.
  useEffect(() => {
    if (currentView !== 'sportech-fitness' || authLoading || canOpenFitness) return;
    const url = new URL(window.location.href);
    url.searchParams.delete('section');
    FITNESS_PARAMS.forEach((p) => url.searchParams.delete(p));
    window.history.replaceState({}, '', url.toString());
    setCurrentView('innovations');
  }, [currentView, authLoading, canOpenFitness]);

  const openAuth = (
    mode: 'signin' | 'signup' | 'reset' = 'signin',
    service?: ServiceId,
    role?: 'learner' | 'educator' | 'admin',
    adminPlatform?: string,
    targetPlatform?: string
  ) => {
    setAuthModalMode(mode);
    if (service) {
      setAuthModalService(service);
    } else if (activePlatform) {
      setAuthModalService(activePlatform);
    } else {
      setAuthModalService('code-academy');
    }
    if (role) {
      setAuthModalRole(role);
    } else {
      setAuthModalRole('learner');
    }
    setAuthModalAdminPlatform(adminPlatform || activeAdminPlatform || 'sportech-education');
    setAuthModalTargetPlatform(
      targetPlatform ||
        (adminPlatform === 'sportech-podcast'
          ? 'sportech-podcast'
          : adminPlatform === 'sportech-shop'
          ? 'sportech-shop'
          : 'sportech-education')
    );
    setAuthModalOpen(true);
  };

  const handleSelectPlatform = (serviceId: ServiceId | null, targetView: string = 'platform-home') => {
    // Requirement 2:
    // Once you click on the links of different apps with in a given app, the platform should not take the user to another app before signing up or signing in for that platform or app
    if (activePlatform && serviceId && serviceId !== activePlatform && !isAdmin) {
      if (!user) {
        // Visitor / Guest: must sign up or sign in for target platform before entering
        setPendingSwitchService(serviceId);
        setAccessGateModalOpen(true);
        return;
      }

      // Authenticated user: check if registered or assigned to this specific academy
      const hasAppAccess = isRegisteredForApp(serviceId);
      if (!hasAppAccess) {
        setPendingSwitchService(serviceId);
        setAccessGateModalOpen(true);
        return;
      }
    }

    doSwitchPlatform(serviceId, targetView);
  };

  const doSwitchPlatform = (serviceId: ServiceId | null, targetView: string = 'platform-home') => {
    const nextView = serviceId ? targetView : 'gateway';
    pushHistoryBeforeChange({
      currentView: nextView,
      activePlatform: serviceId,
      selectedCourse: null,
      selectedSportId,
      selectedCategoryName,
      selectedSubcategoryName,
      adminActiveTab,
      searchQuery,
    });
    setActivePlatform(serviceId);
    if (serviceId) {
      safeStorageSet('sportech_active_service', serviceId);
      setCurrentView(targetView);
    } else {
      safeStorageRemove('sportech_active_service');
      setCurrentView('gateway');
    }
    setSelectedCourse(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleConfirmRegisterAndSwitch = async (target: ServiceId) => {
    if (user) {
      await registerForApp(target);
    }
    doSwitchPlatform(target, 'platform-home');
  };

  const handleAuthSuccess = (
    service: ServiceId,
    role: 'learner' | 'educator' | 'admin',
    adminPlatform?: string,
    targetPlatform?: string
  ) => {
    const isPodcastLogin = targetPlatform === 'sportech-podcast';
    const isShopLogin = targetPlatform === 'sportech-shop';
    const isFitnessLogin = targetPlatform === 'sportech-fitness' && canOpenFitness;
    const resolvedAdminPlatform =
      role === 'admin'
        ? adminPlatform || activeAdminPlatform || 'sportech-education'
        : activeAdminPlatform;
    const defaultAdminTab: AdminTab =
      role === 'educator'
        ? isPodcastLogin
          ? 'sportech-talks'
          : 'educator-courses'
        : resolvedAdminPlatform === 'sportech-innovations'
        ? 'innovations-cms'
        : resolvedAdminPlatform === 'sportech-education'
        ? 'courses'
        : resolvedAdminPlatform === 'sportech-podcast'
        ? 'sportech-talks'
        : resolvedAdminPlatform === 'sportech-shop'
        ? 'shop-admin'
        : resolvedAdminPlatform === 'sportech-fitness'
        ? 'fitness-admin'
        : resolvedAdminPlatform === 'sportech-monitoring'
        ? 'monitoring'
        : 'platform-service-admin';

    const currentAuthUser = auth.currentUser;
    const isGoogle = Boolean(currentAuthUser?.providerData?.some((p) => p.providerId === 'google.com'));
    const stillNeedsEmailVerification = Boolean(
      role === 'learner' &&
        currentAuthUser &&
        !currentAuthUser.emailVerified &&
        !isGoogle
    );

    const nextView =
      role === 'admin' || role === 'educator'
        ? 'admin'
        : isPodcastLogin
        ? 'sportech-podcast'
        : isShopLogin
        ? 'sportech-shop'
        : isFitnessLogin
        ? 'sportech-fitness'
        : !stillNeedsEmailVerification
        ? 'learner-dashboard'
        : 'gateway';

    if (role === 'admin') {
      setActiveAdminPlatform(resolvedAdminPlatform);
      setAdminActiveTab(defaultAdminTab);
    } else if (role === 'educator') {
      setSelectedEducatorCourseId('');
      setAdminActiveTab(isPodcastLogin ? 'sportech-talks' : 'educator-courses');
    }

    const skipEducationOverwrite = (isPodcastLogin || isShopLogin || isFitnessLogin) && role === 'learner';
    const nextActivePlatform = skipEducationOverwrite ? activePlatform : service;
    pushHistoryBeforeChange({
      currentView: nextView,
      activePlatform: nextActivePlatform,
      selectedCourse: null,
      selectedSportId,
      selectedCategoryName,
      selectedSubcategoryName,
      adminActiveTab: role === 'admin' || role === 'educator' ? defaultAdminTab : adminActiveTab,
      searchQuery,
    });
    if (!skipEducationOverwrite) {
      setActivePlatform(service);
      safeStorageSet('sportech_active_service', service);
    }
    setSelectedCourse(null);
    setCurrentView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenEducatorCourseAction = (tab: AdminTab, course: Course) => {
    setSelectedEducatorCourseId(course.id);
    navigateToAdmin(tab, course.serviceId, 'sportech-education');
  };

  const handleSelectCourse = (course: Course) => {
    pushHistoryBeforeChange({
      currentView: 'course-detail',
      activePlatform,
      selectedCourse: course,
      selectedSportId,
      selectedCategoryName,
      selectedSubcategoryName,
      adminActiveTab,
      searchQuery,
    });
    setSelectedCourse(course);
    setCurrentView('course-detail');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectSport = (sportId: string) => {
    const targetPlatform = activePlatform || 'coach-education';
    pushHistoryBeforeChange({
      currentView: 'courses',
      activePlatform: targetPlatform,
      selectedCourse: null,
      selectedSportId: sportId,
      selectedCategoryName: 'all',
      selectedSubcategoryName: 'all',
      adminActiveTab,
      searchQuery,
    });
    setSelectedSportId(sportId);
    setSelectedCategoryName('all');
    setSelectedSubcategoryName('all');
    setSelectedCourse(null);
    // Keep user's active platform if they are in one, or default to coach-education
    setActivePlatform(targetPlatform);
    safeStorageSet('sportech_active_service', targetPlatform);
    setCurrentView('courses');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectCategory = (categoryName: string, subcategoryName?: string) => {
    const nextCat = categoryName || 'all';
    const nextSub = subcategoryName || 'all';
    pushHistoryBeforeChange({
      currentView: 'courses',
      activePlatform,
      selectedCourse: null,
      selectedSportId: 'all',
      selectedCategoryName: nextCat,
      selectedSubcategoryName: nextSub,
      adminActiveTab,
      searchQuery: '',
    });
    setSelectedCategoryName(nextCat);
    setSelectedSubcategoryName(nextSub);
    setSelectedSportId('all');
    setSearchQuery('');
    setSelectedCourse(null);
    setCurrentView('courses');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRuntimeAlertAction = async (alertItem: RuntimeAlert) => {
    if (alertItem.actionType === 'retry') {
      dismissRuntimeAlert(alertItem.id);
      await loadData();
      setNoticeBanner('Connection and catalog refreshed.');
      return;
    }
    if (alertItem.actionType === 'signin') {
      dismissRuntimeAlert(alertItem.id);
      openAuth('signin');
      return;
    }
    if (alertItem.actionType === 'verify_email') {
      dismissRuntimeAlert(alertItem.id);
      try {
        const ok = await checkEmailVerification();
        if (ok) {
          setNoticeBanner('Email verified successfully!');
        } else {
          showErrorPopup(
            'Your email is still unverified. Click the link in your inbox or use Resend Link below.',
            'Email Verification Pending'
          );
        }
      } catch (err) {
        reportRuntimeError(err, 'Unable to check email verification right now.', 'App.verify_email');
      }
      return;
    }
    if (alertItem.actionType === 'clear_cache') {
      const removed = clearSportechOfflineCaches();
      dismissRuntimeAlert(alertItem.id);
      setNoticeBanner(`Cleared ${removed} offline cache item(s) safely. Cloud records remain intact.`);
      return;
    }
    if (alertItem.actionType === 'reload') {
      window.location.reload();
    }
  };

  const isEducationHeroView =
    currentView === 'home' ||
    currentView === 'gateway' ||
    currentView === 'about' ||
    currentView === 'contact' ||
    currentView === 'referees-academy' ||
    (currentView === 'platform-home' &&
      (activePlatform === 'code-academy' ||
        activePlatform === 'athlete-education' ||
        activePlatform === 'coach-education' ||
        activePlatform === 'referees-academy' ||
        !activePlatform)) ||
    (!activePlatform &&
      currentView !== 'innovations' &&
      currentView !== 'courses' &&
      currentView !== 'course-detail' &&
      currentView !== 'learner-dashboard' &&
      currentView !== 'admin' &&
      currentView !== 'sportech-podcast' &&
      currentView !== 'sportech-talks' &&
      currentView !== 'sportech-shop' &&
          currentView !== 'sportech-fitness' &&
      currentView !== 'verify-certificate');

  const showEmailVerificationBanner = Boolean(
    requiresEmailVerification &&
      user &&
      currentView !== 'sportech-podcast' &&
      currentView !== 'sportech-talks' &&
      currentView !== 'sportech-shop' &&
          currentView !== 'sportech-fitness'
  );

  const shouldOverlayEducationHero = isEducationHeroView && !showEmailVerificationBanner;

  return (
    <div className="min-h-[100dvh] flex flex-col bg-white text-slate-900 font-sans selection:bg-blue-600 selection:text-white overflow-x-clip">
      <SkipToContentLink />
      <PaymentReturnNotice />
      <AgeGate />
      <ParentConsentHost
        onSignIn={() => openAuth('signin')}
        onAdminSignIn={() => openAuth('signin', undefined, 'admin', 'sportech-education')}
        onSignUp={() => openAuth('signup')}
      />
      {/* FULL-WIDTH MAIN APP SHELL (Navigation organized cleanly inside TopNavbar Explore Menu when inside Sportech Education) */}
      <div className="flex-1 flex flex-col min-w-0 w-full max-w-full bg-[#faf8f5]">
        {/* TOP NAVIGATION BAR (Hidden on standalone Sportech Innovations, Podcast & Shop portals which render their own dedicated headers) */}
        {currentView !== 'innovations' &&
          currentView !== 'sportech-podcast' &&
          currentView !== 'sportech-talks' &&
          currentView !== 'sportech-shop' &&
          currentView !== 'sportech-fitness' && (
          <TopNavbar
            currentView={currentView}
            setCurrentView={handleSetCurrentView}
            activePlatform={activePlatform}
            onSelectPlatform={handleSelectPlatform}
            sports={sports}
            onSelectSport={handleSelectSport}
            categories={categories}
            courses={courses}
            onSelectCourse={handleSelectCourse}
            onSelectCategory={handleSelectCategory}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            onSearchSubmit={handleSearchSubmit}
            openAuthModal={openAuth}
            openEnquiryModal={() => setEnquiryModalOpen(true)}
            openDocsModal={() => setDocsModalOpen(true)}
            openScheduleModal={() => setScheduleModalOpen(true)}
            openAccountSettings={() => setAccountSettingsOpen(true)}
            openBrandModal={hasEducationAdmin ? () => setBrandModalOpen(true) : undefined}
            adminActiveTab={adminActiveTab}
            setAdminActiveTab={handleSetAdminActiveTab}
            openErrorReportsCount={openErrorReportsCount}
            overlayHero={shouldOverlayEducationHero}
          />
        )}

        {/* Session Inactivity Warning Banner */}
        {user && sessionWarningSecondsRemaining !== null && (
          <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[110] w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-slate-900 text-white border border-slate-700 shadow-2xl px-4 py-3 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start sm:items-center gap-2.5 min-w-0">
              <Clock className="w-4 h-4 text-amber-400 shrink-0 mt-0.5 sm:mt-0" />
              <span>
                Your session will sign out due to inactivity in{' '}
                <strong className="font-mono text-amber-300">{sessionWarningSecondsRemaining}s</strong>.
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={extendSession}
                className="px-3 py-1.5 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-white font-bold cursor-pointer"
              >
                Stay Signed In
              </button>
              <button
                type="button"
                onClick={() => void authLogout()}
                className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-200 font-semibold cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          </div>
        )}

        {/* Automatic Logout Reason Notice */}
        {!user && logoutReason && (
          <div className="fixed bottom-5 right-5 z-[106] w-[calc(100%-2.5rem)] max-w-md shadow-[0_20px_48px_-12px_rgba(15,23,42,0.22)] rounded-xl bg-white">
            <PopupMessageNotice
              variant="warning"
              title="Session Ended"
              message={logoutReason}
              onDismiss={clearLogoutReason}
            />
          </div>
        )}

        {/* Floating Success Toast Popup (consistent across app, never shifts layout) */}
        {noticeBanner && (
          <div className="fixed bottom-5 right-5 z-[105] w-[calc(100%-2.5rem)] max-w-md shadow-[0_20px_48px_-12px_rgba(15,23,42,0.22)] rounded-xl bg-white">
            <PopupMessageNotice
              variant="success"
              title="Sportech Education"
              message={noticeBanner}
              onDismiss={() => setNoticeBanner(null)}
            />
          </div>
        )}

        {/* Email Verification Pending Banner for Newly Signed Up Learners */}
        {requiresEmailVerification &&
          user &&
          currentView !== 'sportech-podcast' &&
          currentView !== 'sportech-talks' &&
          currentView !== 'sportech-shop' &&
          currentView !== 'sportech-fitness' && (
          <div className="bg-[#F5F5F0] border-b border-[#E2E2DC] text-black px-3 sm:px-4 py-2.5 text-[13px] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5 sm:gap-3 z-40">
            <div className="flex items-center gap-2.5 min-w-0 w-full sm:w-auto">
              <span className="w-7 h-7 shrink-0 rounded-full bg-[#245BFF] text-white flex items-center justify-center">
                <MailCheck className="w-4 h-4" aria-hidden="true" />
              </span>
              <span className="min-w-0 wrap-break-word">
                <span className="font-semibold">Confirm your email</span>{' '}
                <span className="text-[#3A3B40]">to unlock your dashboard. We sent a link to {user.email}.</span>
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={checkingEmailVerify}
                onClick={async () => {
                  setCheckingEmailVerify(true);
                  dismissRuntimeAlertsByKey('email-verification-notice');
                  try {
                    const ok = await checkEmailVerification();
                    if (ok) {
                      setNoticeBanner('Email confirmed. Your account is ready.');
                    } else {
                      showErrorPopup(
                        'Your email isn\'t confirmed yet. Open the link we sent you, then try again.',
                        'Email not confirmed'
                      );
                    }
                  } catch (err: any) {
                    reportRuntimeError(
                      err,
                      'Unable to check verification status right now. Please try again.',
                      'App.checkEmailVerification'
                    );
                  } finally {
                    setCheckingEmailVerify(false);
                  }
                }}
                className="px-3.5 min-h-[36px] rounded-[10px] bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
              >
                {checkingEmailVerify && <RefreshCw className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
                <span>{checkingEmailVerify ? 'Checking…' : "I've confirmed my email"}</span>
              </button>
              <button
                type="button"
                disabled={resendingEmailVerify}
                onClick={async () => {
                  setResendingEmailVerify(true);
                  dismissRuntimeAlertsByKey('email-verification-notice');
                  try {
                    const already = await resendVerificationEmail();
                    if (already) {
                      setNoticeBanner('Email verified successfully!');
                    } else {
                      setNoticeBanner(`New link sent to ${user.email}. Check your spam folder if it doesn't arrive.`);
                    }
                  } catch (err: any) {
                    reportRuntimeError(
                      err,
                      'Could not resend verification email. Please wait a few moments and try again.',
                      'App.resendVerificationEmail'
                    );
                  } finally {
                    setResendingEmailVerify(false);
                  }
                }}
                className="px-3.5 min-h-[36px] rounded-[10px] bg-white border border-[#C9CAC4] hover:bg-[#F7F7F2] text-black font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
              >
                <span>{resendingEmailVerify ? 'Sending…' : 'Resend email'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Main Content Area */}
        <main id="main-content" tabIndex={-1} data-text-motion={WORKING_VIEWS.has(currentView) ? undefined : ''} className="flex-1 min-w-0 w-full max-w-full relative focus:outline-none">
          {/* Top-Most Left Corner Back Arrow Control (Floats cleanly beneath the floating pill navbar on hero pages) */}
          {currentView !== 'innovations' &&
            currentView !== 'sportech-podcast' &&
            currentView !== 'sportech-talks' &&
            currentView !== 'sportech-shop' &&
          currentView !== 'sportech-fitness' && (
          <div
            className={
              shouldOverlayEducationHero
                ? 'absolute inset-x-0 top-[62px] sm:top-[76px] lg:top-[82px] 3xl:top-[88px] z-30 pointer-events-none'
                : 'w-full'
            }
          >
            <div
              className={`max-w-[1680px] 3xl:max-w-[2040px] 4xl:max-w-[2400px] mx-auto px-2.5 sm:px-6 lg:px-8 2xl:px-10 3xl:px-14 4xl:px-20 ${
                shouldOverlayEducationHero ? 'py-0' : 'pt-2.5 sm:pt-3 pb-0'
              } flex items-center`}
            >
              <div
                ref={backArrowRef}
                className={`relative inline-flex items-center${
                  shouldOverlayEducationHero ? ' pointer-events-auto' : ''
                }`}
              >
                <div
                  className={`inline-flex items-center rounded-xl border ${
                    shouldOverlayEducationHero
                      ? 'border-white/80 bg-white/95 backdrop-blur-md shadow-md'
                      : 'border-stone-200 bg-white shadow-2xs'
                  }`}
                >
                <button
                  type="button"
                  disabled={navHistory.length === 0}
                  onClick={() => {
                    setBackArrowMenuOpen(false);
                    if (navHistory.length > 0) {
                      handleGoBack();
                    }
                  }}
                  title={
                    navHistory.length > 0 && backHistoryItems[0]
                      ? `Go back to ${backHistoryItems[0].label}`
                      : 'No previous page yet'
                  }
                  aria-label={
                    navHistory.length > 0 && backHistoryItems[0]
                      ? `Back to ${backHistoryItems[0].label}`
                      : 'Go back'
                  }
                  className={`p-2 sm:p-2.5 rounded-l-xl flex items-center justify-center transition-colors ${
                    navHistory.length > 0
                      ? 'text-slate-800 hover:text-[#245BFF] hover:bg-blue-50/80 cursor-pointer'
                      : 'text-slate-300 cursor-not-allowed'
                  } ${navHistory.length > 0 ? '' : 'rounded-r-xl'}`}
                >
                  <ArrowLeft className="w-4 h-4 sm:w-4.5 sm:h-4.5 shrink-0" />
                </button>

                {navHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setBackArrowMenuOpen((prev) => !prev)}
                    aria-expanded={backArrowMenuOpen}
                    aria-haspopup="true"
                    aria-label="Choose a previous page to go back to"
                    title="Previous pages"
                    className={`px-1.5 py-2 sm:py-2.5 border-l border-stone-200 rounded-r-xl text-slate-500 hover:text-[#245BFF] hover:bg-blue-50/80 transition-colors cursor-pointer ${
                      backArrowMenuOpen ? 'bg-[#EEF2FF] text-[#245BFF]' : ''
                    }`}
                  >
                    <ChevronDown
                      className={`w-3.5 h-3.5 transition-transform duration-150 ${
                        backArrowMenuOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                )}
              </div>

              {backArrowMenuOpen && navHistory.length > 0 && (
                <div className="absolute left-0 top-full mt-2 w-[min(90vw,19.5rem)] max-h-[70dvh] overflow-y-auto bg-white border border-stone-200 rounded-2xl shadow-2xl p-2 z-40 text-slate-800 space-y-1">
                  <div className="px-3 py-1.5 border-b border-stone-100 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-bold text-slate-900 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5 text-[#245BFF]" />
                      <span>Previous Pages</span>
                    </span>
                    <span className="text-[10px] font-semibold text-slate-400 tabular-nums">
                      {backHistoryItems.length} visited
                    </span>
                  </div>
                  <div className="space-y-0.5 pt-0.5">
                    {backHistoryItems.map((item, idx) => (
                      <button
                        key={`${item.label}-${idx}`}
                        type="button"
                        onClick={() => {
                          setBackArrowMenuOpen(false);
                          handleJumpToHistory(idx);
                        }}
                        className={`w-full text-left px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          idx === 0
                            ? 'bg-[#EEF2FF]/70 hover:bg-[#EEF2FF] text-[#245BFF]'
                            : 'hover:bg-slate-50 text-slate-700'
                        }`}
                      >
                        <span className="flex items-center gap-2 min-w-0">
                          <ArrowLeft className="w-3.5 h-3.5 shrink-0 opacity-75" />
                          <span className="min-w-0">
                            <span className="block font-bold min-w-0 wrap-break-word">{item.label}</span>
                            {item.subtitle && (
                              <span className="block text-[10px] text-slate-500 min-w-0 wrap-break-word">
                                {item.subtitle}
                              </span>
                            )}
                          </span>
                        </span>
                        {idx === 0 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-white text-[#245BFF] border border-blue-200 shrink-0">
                            Prev
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              </div>
            </div>
          </div>
          )}

          <ErrorBoundary resetKey={`${currentView}:${activePlatform || 'gateway'}:${selectedCourse?.id || ''}`}>
          <Suspense fallback={<div className="py-16 flex justify-center"><div className="w-8 h-8 border-2 border-[#245BFF] border-t-transparent rounded-full animate-spin" /></div>}>
          {/* Sportech Innovations Parent Corporate Landing Page */}
          {currentView === 'innovations' && (
            <SportechInnovationsPage
              initialDivisionSlug={deepLinkDivisionSlug}
              onEnterEducation={() => handleSelectPlatform(null, 'gateway')}
              onEnterPodcast={() => handleSetCurrentView('sportech-podcast')}
              onEnterShop={() => handleSetCurrentView('sportech-shop')}
              openAuthModal={openAuth}
              onOpenAdminEditor={
                canEditInnovations
                  ? () => navigateToAdmin('innovations-cms', undefined, 'sportech-innovations')
                  : undefined
              }
              onManageNews={
                canEditInnovations
                  ? () => navigateToAdmin('news-cms', undefined, 'sportech-innovations')
                  : undefined
              }
              onManageCompany={
                canManageCompany
                  ? () => navigateToAdmin('company-cms', undefined, 'sportech-innovations')
                  : undefined
              }
              onSelectEducationTarget={(target) => {
                if (target === 'verify-certificate') {
                  handleSetCurrentView('verify-certificate');
                } else if (target) {
                  handleSelectPlatform(target, 'platform-home');
                } else {
                  handleSelectPlatform(null, 'gateway');
                }
              }}
              onManageServiceCarousels={
                hasEducationAdmin || hasInnovationsAdmin
                  ? () => navigateToAdmin('service-carousels', undefined, 'sportech-education')
                  : undefined
              }
              onManagePartnerLogos={
                canEditInnovations
                  ? () => navigateToAdmin('partner-logos', undefined, 'sportech-innovations')
                  : undefined
              }
              onManageSportLogos={
                canEditInnovations
                  ? () => navigateToAdmin('sport-logos', undefined, 'sportech-innovations')
                  : undefined
              }
              onOpenEnquiryModal={() => setEnquiryModalOpen(true)}
              onOpenMyAccount={() => handleSetCurrentView('my-account')}
              onOpenAccountSettings={() => setAccountSettingsOpen(true)}
              onOpenDashboard={() => {
                if (hasConsoleAccess) {
                  handleSetCurrentView('admin');
                } else {
                  handleSetCurrentView('learner-dashboard');
                }
              }}
            />
          )}

          {/* Welcome Gateway & Home (Sportech Education) */}
          {(currentView === 'gateway' || currentView === 'home' || !activePlatform) &&
            currentView !== 'innovations' &&
            currentView !== 'courses' &&
            currentView !== 'course-detail' &&
            currentView !== 'learner-dashboard' &&
            currentView !== 'my-account' &&
            currentView !== 'admin' &&
            currentView !== 'about' &&
            currentView !== 'contact' &&
            currentView !== 'sportech-podcast' &&
            currentView !== 'sportech-talks' &&
            currentView !== 'sportech-shop' &&
          currentView !== 'sportech-fitness' &&
            currentView !== 'verify-certificate' && (
              <HomePage
                services={services}
                sports={sports}
                featuredCourses={courses}
                categories={categories}
                setCurrentView={handleSetCurrentView}
                onSelectPlatform={(service) => handleSelectPlatform(service, 'platform-home')}
                onSelectCategory={handleSelectCategory}
                setSelectedSport={handleSelectSport}
                setSelectedCourse={handleSelectCourse}
                openEnquiryModal={() => setEnquiryModalOpen(true)}
                openAuthModal={openAuth}
                activePlatform={activePlatform}
                loadingCourses={loading}
                onAddCourseForService={(serviceId) => {
                  if (!hasEducationAdmin) return;
                  navigateToAdmin('courses', serviceId);
                }}
                onSearchCourses={handleSearchSubmit}
                onManageCategories={hasEducationAdmin ? () => {
                  navigateToAdmin('categories');
                } : undefined}
                onManagePartnerLogos={() => {
                  if (!hasEducationAdmin && !hasInnovationsAdmin) return;
                  navigateToAdmin('partner-logos');
                }}
                onManageSportLogos={() => {
                  if (!hasEducationAdmin && !hasInnovationsAdmin) return;
                  navigateToAdmin('sport-logos');
                }}
              />
            )}

          {/* About Us View */}
          {currentView === 'about' && (
            <AboutUsPage
              setCurrentView={handleSetCurrentView}
              openEnquiryModal={() => setEnquiryModalOpen(true)}
              openAuthModal={openAuth}
            />
          )}

          {/* Contact Us View */}
          {currentView === 'contact' && (
            <ContactUsPage
              setCurrentView={handleSetCurrentView}
              openEnquiryModal={() => setEnquiryModalOpen(true)}
            />
          )}

          {/* Public QR & ID Certificate Verification Portal */}
          {currentView === 'verify-certificate' && (
            <CertificateVerificationPage
              initialCertificateId={verifyCertId}
              onBackHome={() => handleSetCurrentView(activePlatform ? 'gateway' : 'innovations')}
            />
          )}

          {/* Dedicated App Home Views */}
          {currentView === 'platform-home' && activePlatform === 'code-academy' && (
            <div className="space-y-6">
              <CodeAcademyPage
                courses={courses}
                setSelectedCourse={handleSelectCourse}
                openEnquiryModal={() => setEnquiryModalOpen(true)}
              />
            </div>
          )}

          {currentView === 'platform-home' && activePlatform === 'athlete-education' && (
            <div className="space-y-6">
              <AthleteEducationPage
                courses={courses}
                setSelectedCourse={handleSelectCourse}
                openEnquiryModal={() => setEnquiryModalOpen(true)}
              />
            </div>
          )}

          {currentView === 'platform-home' && activePlatform === 'coach-education' && (
            <div className="space-y-6">
              <CoachEducationPage
                loading={loading}
                sports={sports}
                courses={courses}
                selectedSportId={selectedSportId}
                setSelectedCourse={handleSelectCourse}
                openEnquiryModal={() => setEnquiryModalOpen(true)}
              />
            </div>
          )}

          {((currentView === 'platform-home' && activePlatform === 'referees-academy') || currentView === 'referees-academy') && (
            <div className="space-y-6">
              <RefereesAcademyPage
                courses={courses}
                setSelectedCourse={handleSelectCourse}
                openEnquiryModal={() => setEnquiryModalOpen(true)}
              />
            </div>
          )}

          {/* Sportech Podcast Standalone Portal */}
          {(currentView === 'sportech-podcast' || currentView === 'sportech-talks') && (() => {
            const hasDualPlatformAccess = Boolean(
              user &&
                !requiresEmailVerification &&
                (isSuperAdmin ||
                  (isAdmin &&
                    (!profile?.assignedPlatforms?.length ||
                      profile.assignedPlatforms.includes('all') ||
                      profile.assignedPlatforms.includes('sportech-education'))) ||
                  ((isEducator || isRegisteredForApp('code-academy', 'sportech-podcast')) &&
                    (['code-academy', 'athlete-education', 'coach-education', 'referees-academy'] as ServiceId[]).some(
                      (sid) => isRegisteredForApp(sid, 'sportech-education')
                    )))
            );

            return (
              <SportechTalksPage
                activePlatform={activePlatform}
                initialTalkId={deepLinkTalkId}
                initialShowcaseId={deepLinkShowcaseId}
                onBackToInnovations={() => handleSetCurrentView('innovations')}
                onEnterEducation={
                  hasDualPlatformAccess ? () => handleSelectPlatform(null, 'gateway') : undefined
                }
                onEnterShop={() => handleSetCurrentView('sportech-shop')}
                onOpenDashboard={
                  hasDualPlatformAccess
                    ? () => {
                        if (isAdmin || isEducator) {
                          handleSetCurrentView('admin');
                        } else {
                          handleSetCurrentView('learner-dashboard');
                        }
                      }
                    : undefined
                }
                onOpenEnquiryModal={() => setEnquiryModalOpen(true)}
                onOpenDocsModal={() => setDocsModalOpen(true)}
                onOpenMyAccount={() => handleSetCurrentView('my-account')}
                onOpenAccountSettings={() => setAccountSettingsOpen(true)}
                canManagePodcast={hasPodcastAdmin || isPodcastTeamMember}
                onOpenTalkStudio={(hasPodcastAdmin || isPodcastTeamMember) ? () => {
                  navigateToAdmin('sportech-talks', undefined, hasPodcastAdmin ? 'sportech-podcast' : undefined);
                } : undefined}
                onOpenAdminConsole={hasPodcastAdmin ? () => {
                  navigateToAdmin('sportech-talks', undefined, 'sportech-podcast');
                } : undefined}
                onOpenAuthModal={(mode = 'signup', role = 'learner') =>
                  openAuth(
                    mode,
                    activePlatform || 'code-academy',
                    role,
                    role === 'admin' ? 'sportech-podcast' : undefined,
                    'sportech-podcast'
                  )
                }
              />
            );
          })()}

          {/* Sportech Shop Standalone Portal */}
          {currentView === 'sportech-shop' && (
            <SportechShopPage
              onBackToInnovations={() => handleSetCurrentView('innovations')}
              onSwitchApp={(targetView) => {
                if (targetView === 'education') {
                  handleSelectPlatform(null, 'gateway');
                } else if (targetView === 'podcast') {
                  handleSetCurrentView('sportech-podcast');
                } else {
                  handleSetCurrentView('innovations');
                }
              }}
              onOpenAuthModal={() =>
                openAuth('signin', activePlatform || 'code-academy', 'learner', undefined, 'sportech-shop')
              }
              onOpenMyAccount={() => handleSetCurrentView('my-account')}
              onOpenAccountSettings={() => setAccountSettingsOpen(true)}
              initialScreen={shopInitialScreen}
              screenRequestId={shopScreenRequest}
              openProductId={shopProductId}
              onProductOpened={clearShopProduct}
            />
          )}

          {/* Sportech Fitness: open for everyone; useCanOpenFitness can hide it */}
          {currentView === 'sportech-fitness' && canOpenFitness && (
            <SportechFitnessPage
              nav={{
                onInnovations: () => handleSetCurrentView('innovations'),
                onEducation: () => handleSelectPlatform(null, 'gateway'),
                onPodcast: () => handleSetCurrentView('sportech-podcast'),
                onShop: () => handleSetCurrentView('sportech-shop'),
                onJoin: (mode) => openAuth(mode, activePlatform || 'code-academy', 'learner', undefined, 'sportech-fitness'),
                onShopProduct: (id) => {
                  setShopProductId(id);
                  // A step of its own, so the Back button of the phone returns to the programme.
                  window.history.pushState(null, '', window.location.href);
                  handleSetCurrentView('sportech-shop');
                },
                onMyAccount: () => handleSetCurrentView('my-account'),
                onSettings: () => setAccountSettingsOpen(true),
                onAdmin: () => navigateToAdmin('fitness-admin', undefined, 'sportech-fitness'),
              }}
            />
          )}

          {/* Courses Catalogue (supports search query & category/subcategory filters from top navbar) */}
          {currentView === 'courses' && (
            <CoursesCataloguePage
              courses={courses}
              sports={sports}
              categories={categories}
              activePlatform={activePlatform}
              selectedSportId={selectedSportId}
              setSelectedSportId={setSelectedSportId}
              setSelectedCourse={handleSelectCourse}
              onManageCourse={
                user && (isAdmin || isEducator)
                  ? (course) =>
                      handleOpenEducatorCourseAction(
                        isAdmin ? 'courses' : 'educator-courses',
                        course
                      )
                  : undefined
              }
              openEnquiryModal={() => setEnquiryModalOpen(true)}
              openAuthModal={(mode, s, r) => openAuth(mode, s || activePlatform || 'code-academy', r || 'learner')}
              onSwitchPlatform={() => handleSelectPlatform(null, 'gateway')}
              initialSearchTerm={searchQuery}
              onSearchTermChange={setSearchQuery}
              initialCategory={selectedCategoryName}
              initialSubcategory={selectedSubcategoryName}
            />
          )}

          {/* Course Detail View */}
          {currentView === 'course-detail' && selectedCourse && (
            <CourseDetailPage
              course={selectedCourse}
              onBack={() => (navHistory.length > 0 ? handleGoBack() : handleSetCurrentView('courses'))}
              onEnrolSuccess={() => {
                loadData();
              }}
              openAuthModal={() => openAuth('signin', selectedCourse.serviceId, 'learner')}
              setCurrentView={handleSetCurrentView}
              onOpenEducatorAction={(tab, targetCourse) =>
                handleOpenEducatorCourseAction(tab, targetCourse)
              }
            />
          )}

          {/* Learner Dashboard (Strictly scoped to authenticated & verified learners; Staff use Educator/Admin Console) */}
          {/* "My account" hub across services (task 7.3) */}
          {currentView === 'my-account' && (
            <MyAccountPage
              onOpenCourses={() => handleSetCurrentView('learner-dashboard')}
              onFindCourses={() => handleSelectPlatform(null, 'gateway')}
              onOpenOrders={() => {
                setShopInitialScreen('schedule');
                handleSetCurrentView('sportech-shop');
              }}
              onOpenShop={() => {
                setShopInitialScreen(undefined);
                handleSetCurrentView('sportech-shop');
              }}
              onOpenPodcast={() => handleSetCurrentView('sportech-podcast')}
              onOpenSettings={() => setAccountSettingsOpen(true)}
            />
          )}

          {currentView === 'learner-dashboard' && (
            !user ? (
              <div className="max-w-lg mx-auto my-12 p-8 rounded-3xl bg-white border border-slate-200 shadow-lg text-center space-y-4">
                <h2 className="text-xl font-bold text-slate-900">
                  Sign In Required
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Your Learner Dashboard, enrolments, submissions, and certificates are protected. Sign in to view your learning records.
                </p>
                <button
                  type="button"
                  onClick={() => openAuth('signin', activePlatform || 'code-academy', 'learner')}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs cursor-pointer"
                >
                  Sign In to Learner Dashboard
                </button>
              </div>
            ) : (isAdmin || isEducator) ? (
              <div className="max-w-xl mx-auto my-12 p-8 rounded-3xl bg-white border border-slate-200 shadow-lg text-center space-y-4">
                <h2 className="text-xl font-bold text-slate-900">
                  {isAdmin ? 'Administrator Console Active' : 'Educator Teaching Workspace'}
                </h2>
                <p className="text-xs text-slate-600 leading-relaxed">
                  The Learner Dashboard is reserved for student enrolments and coursework. Use your {isAdmin ? 'Admin Console' : 'Educator Workspace'} to select existing courses, upload lecture materials, host live streams, grade learners, and reply to questions.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      navigateToAdmin(
                        isAdmin ? 'courses' : 'educator-courses',
                        activePlatform || undefined,
                        isAdmin ? activeAdminPlatform : 'sportech-education'
                      )
                    }
                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs cursor-pointer"
                  >
                    {isAdmin ? 'Open Admin Console' : 'Open Educator Workspace'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSetCurrentView('courses')}
                    className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs cursor-pointer"
                  >
                    Browse Courses
                  </button>
                </div>
              </div>
            ) : requiresEmailVerification ? (
              <div className="max-w-lg mx-4 sm:mx-auto my-12 p-6 sm:p-8 rounded-2xl bg-white border border-[#E2E2DC] shadow-[0_8px_30px_rgba(0,0,0,0.06)] text-center space-y-5">
                <span className="w-12 h-12 rounded-full bg-[#245BFF] text-white flex items-center justify-center mx-auto"><MailCheck className="w-6 h-6" aria-hidden="true" /></span>
                <div>
                  <h2 className="text-[24px] font-bold text-black tracking-tight">Verify your email</h2>
                  <p className="text-[14px] text-[#5E6168] mt-1.5 leading-relaxed">
                    Open the link we sent to <span className="font-semibold text-black break-all">{user.email}</span>, then continue here.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={checkingEmailVerify}
                    onClick={async () => {
                      setCheckingEmailVerify(true);
                      dismissRuntimeAlertsByKey('email-verification-notice');
                      try {
                        const ok = await checkEmailVerification();
                        if (ok) {
                          setNoticeBanner('Email confirmed. Welcome to your dashboard.');
                        } else {
                          showErrorPopup(
                            'Your email isn\'t confirmed yet. Open the link we sent you, then try again.',
                            'Email not confirmed'
                          );
                        }
                      } catch (err: any) {
                        reportRuntimeError(
                          err,
                          'Unable to verify email status right now. Please try again.',
                          'App.dashboardCheckVerification'
                        );
                      } finally {
                        setCheckingEmailVerify(false);
                      }
                    }}
                    className="bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold text-[14px] rounded-[12px] min-h-[44px] px-5 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
                  >
                    {checkingEmailVerify && <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />}
                    <span>{checkingEmailVerify ? 'Checking…' : "I've confirmed my email"}</span>
                  </button>
                  <button
                    type="button"
                    disabled={resendingEmailVerify}
                    onClick={async () => {
                      setResendingEmailVerify(true);
                      dismissRuntimeAlertsByKey('email-verification-notice');
                      try {
                        const already = await resendVerificationEmail();
                        if (!already) {
                          setNoticeBanner(`New link sent to ${user.email}.`);
                        }
                      } catch (err: any) {
                        reportRuntimeError(
                          err,
                          'Unable to resend email right now.',
                          'App.dashboardResendVerification'
                        );
                      } finally {
                        setResendingEmailVerify(false);
                      }
                    }}
                    className="bg-white hover:bg-[#F7F7F2] border border-[#C9CAC4] text-black font-semibold text-[14px] rounded-[12px] min-h-[44px] px-5 flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF]"
                  >
                    <span>{resendingEmailVerify ? 'Sending…' : 'Resend email'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => authLogout()}
                    className="text-[14px] font-semibold text-[#245BFF] hover:underline cursor-pointer min-h-[44px] px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#245BFF] rounded"
                  >
                    <span>Sign out</span>
                  </button>
                </div>
              </div>
            ) : (
            <LearnerDashboardPage
              setCurrentView={handleSetCurrentView}
              setSelectedCourse={handleSelectCourse}
              activePlatform={activePlatform}
              openAuthModal={() => openAuth('signin', activePlatform || 'code-academy', 'learner')}
              onSwitchPlatform={() => handleSelectPlatform(null, 'gateway')}
              onVerifyCertificate={openVerifyCertificate}
            />
            )
          )}

          {/* Admin Page (Strictly scoped to activePlatform with workspace switcher for Admin) */}
          {currentView === 'admin' && (
            <AdminPage
              setCurrentView={handleSetCurrentView}
              openAuthModal={() => openAuth('signin', activePlatform || 'code-academy', 'admin')}
              openEnquiryModal={() => setEnquiryModalOpen(true)}
              activePlatform={activePlatform}
              setActivePlatform={(service) => handleSelectPlatform(service, 'admin')}
              activeTab={adminActiveTab}
              setActiveTab={handleSetAdminActiveTab}
              openBrandModal={
                hasEducationAdmin && activeAdminPlatform === 'sportech-education'
                  ? () => setBrandModalOpen(true)
                  : undefined
              }
              onVerifyCertificate={openVerifyCertificate}
              selectedCourseId={selectedEducatorCourseId}
              onSelectCourseId={setSelectedEducatorCourseId}
            />
          )}
          </Suspense>
          </ErrorBoundary>
        </main>

        {/* Footer (Hidden on standalone Sportech Innovations, Podcast & Shop portals which render their own corporate footers) */}
        {currentView !== 'innovations' &&
          currentView !== 'sportech-podcast' &&
          currentView !== 'sportech-talks' &&
          currentView !== 'sportech-shop' &&
          currentView !== 'sportech-fitness' && (
          <Footer
            sports={sports}
            setCurrentView={(view) => {
              if (view === 'code-academy' || view === 'athlete-education' || view === 'coach-education' || view === 'referees-academy') {
                handleSelectPlatform(view, 'platform-home');
              } else {
                handleSetCurrentView(view);
              }
            }}
            openEnquiryModal={() => setEnquiryModalOpen(true)}
            openDocsModal={() => setDocsModalOpen(true)}
            onOpenAdminAuth={() => {
              if (user && isAdmin && hasConsoleAccess) {
                const allowed = getAllowedAdminPlatforms(rbacCtx);
                const preferred =
                  currentView === 'admin' && activeAdminPlatform && allowed.includes(activeAdminPlatform)
                    ? activeAdminPlatform
                    : allowed[0] || 'sportech-education';
                const targetTab: AdminTab =
                  preferred === 'sportech-innovations'
                    ? 'innovations-cms'
                    : preferred === 'sportech-podcast'
                    ? 'sportech-talks'
                    : preferred === 'sportech-shop'
                    ? 'shop-admin'
                    : preferred === 'sportech-fitness'
                    ? 'fitness-admin'
                    : 'courses';
                navigateToAdmin(targetTab, activePlatform || undefined, preferred);
              } else {
                openAuth(
                  'signin',
                  activePlatform || 'code-academy',
                  'admin',
                  'sportech-education',
                  'sportech-education'
                );
              }
            }}
          />
        )}
      </div>

      {/* Modals */}
      {hasEducationAdmin && activeAdminPlatform === 'sportech-education' && (
        <BrandEditorModal
          isOpen={brandModalOpen}
          onClose={() => setBrandModalOpen(false)}
          initialService={activePlatform || 'global'}
        />
      )}

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authModalMode}
        initialService={authModalService}
        initialRole={authModalRole}
        initialAdminPlatform={authModalAdminPlatform}
        initialPlatform={authModalTargetPlatform}
        onAuthSuccess={handleAuthSuccess}
      />

      <EnquiryModal
        isOpen={enquiryModalOpen}
        onClose={() => setEnquiryModalOpen(false)}
        defaultServiceId={
          currentView === 'innovations'
            ? 'sportech-innovations'
            : currentView === 'sportech-podcast' || currentView === 'sportech-talks'
            ? 'sportech-podcast'
            : currentView === 'sportech-shop'
            ? 'sportech-shop'
            : currentView === 'sportech-fitness'
            ? 'sportech-fitness'
            : activePlatform || 'general'
        }
      />

      <DocumentationModal
        isOpen={docsModalOpen}
        onClose={() => setDocsModalOpen(false)}
      />

      <AccountSettingsModal
        isOpen={accountSettingsOpen}
        onClose={() => setAccountSettingsOpen(false)}
      />

      <ScheduleModal
        isOpen={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        setCurrentView={handleSetCurrentView}
        openAuthModal={() => openAuth('signin', activePlatform || 'code-academy', 'learner')}
      />

      <HelpCentreHost
        service={
          currentView === 'innovations'
            ? 'innovations'
            : currentView === 'sportech-fitness'
            ? 'fitness'
            : currentView === 'sportech-podcast' || currentView === 'sportech-talks'
            ? 'podcast'
            : currentView === 'sportech-shop'
            ? 'shop'
            : 'education'
        }
        showFitness={canOpenFitness}
        onAction={handleHelpAction}
      />

      <SurveyHost userId={user?.uid} calm={CALM_VIEWS.includes(currentView)} />

      <AppAccessGateModal
        isOpen={accessGateModalOpen}
        onClose={() => setAccessGateModalOpen(false)}
        currentService={activePlatform}
        targetService={pendingSwitchService}
        onConfirmRegisterAndSwitch={handleConfirmRegisterAndSwitch}
        onOpenAuth={(mode, service) => openAuth(mode, service, 'learner')}
        user={user}
        profile={profile}
        isEducator={isEducator}
      />

      <RuntimeFeedbackModal
        alerts={runtimeAlerts}
        onAction={handleRuntimeAlertAction}
        onDismiss={dismissRuntimeAlert}
        onDismissAll={clearRuntimeAlerts}
      />

    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CartProvider>
          <AppContent />
          <PasswordRecoveryModal />
        </CartProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
