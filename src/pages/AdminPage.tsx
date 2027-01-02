import { isComingSoon } from '../utils/comingSoon';
import { ModulePricesDialog } from '../components/admin/ModulePricesDialog';
import { ReadMore } from '../components/common/ReadMore';
import { ConfirmPaymentDialog } from '../components/admin/ConfirmPaymentDialog';
import { checkRequest, moduleFee, payableModuleOf, payableModules, waitingRequest } from '../utils/modulePayment';
import { ModuleHeading } from '../components/courses/ModuleHeading';
import { CourseModuleDialog } from '../components/admin/CourseModuleDialog';
import { ModuleActions, MoveButtons } from '../components/admin/ModuleActions';
import type { CourseModule } from '../types';
import {
  courseCategories, courseInCategory, courseInSubcategory, coursePlacements, courseSubcategories, coursesToRename, coursesUsing, isInformal, levelTabs, placementFields, placementLines,
  renamePlacements,
} from '../utils/educationLevels';
import { LevelButtons } from '../components/courses/LevelButtons';
import { CoursePlacementFields } from '../components/admin/CoursePlacementFields';
import { StandardLevelsPicker } from '../components/admin/StandardLevelsPicker';
import { courseSportLabel, NO_SPORT_ID, NO_SPORT_NAME } from '../utils/catalogueView';
import { AcademyPicker, academyLabel } from '../components/admin/AcademyPicker';
import { academyScope, categoryAcademies, categoryInAcademy } from '../utils/categoryAcademies';
import React, { useEffect, useState, useMemo } from 'react';
import { ParentRequestsPanel } from '../components/admin/ParentRequestsPanel';
import { UpdatesSignupsPanel } from '../components/admin/UpdatesSignupsPanel';
import { AdminPaymentsPanel } from '../components/admin/AdminPaymentsPanel';
import { updatesServiceForPlatform } from '../services/updatesSignupsService';
import {
  ShieldAlert,
  Database,
  BookOpen,
  Trophy,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  RefreshCw,
  Sparkles,
  Check,
  X,
  GraduationCap,
  Copy,
  Shield,
  Lock,
  Award,
  FileText,
  Layers,
  ChevronDown,
  ChevronUp,
  ChevronRight,
  Sigma,
  Atom,
  Palette,
  BarChart3,
  Coins,
  FolderPlus,
  ListPlus,
  Cpu,
  MessageSquare,
  Briefcase,
  Building2,
  Radio,
  LayoutTemplate,
  KeyRound,
  Mic,
  Newspaper,
  QrCode,
  Mail,
  Dumbbell,
  ShoppingBag,
  Ban,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { educationService } from '../services/educationService';
import { errorReportService, subscribeErrorReportChanges } from '../services/errorReportService';
import { seedFirestoreDatabase, purgeAllSeededDataFromFirestore } from '../firebase/seed';
import { AdminAccount, Course, CourseCategory, CoursePlacement, CourseSubcategory, CourseInteraction, CourseSuggestion, CurriculumQualitySpec, ErrorReportStatus, InnovationsServiceItem, Lesson, LiveLectureSession, PartnerLogo, Progress, Sport, SportLogo, SystemErrorReport, Enquiry, Enrolment, ServiceId, EducatorAccount, LearningMaterial, Submission, UnitTopic, UserProfile } from '../types';
import { CurriculumQualitySpecEditor } from '../components/education/CurriculumQualitySpecEditor';
import { extractNormalizedQualitySpec, normalizeSpecLines } from '../utils/curriculumQuality';
import { generateCryptographicPassword, PASSWORD_MIN_LENGTH, validateStrongPassword } from '../utils/authSecurity';
import {
  canAccessAdminConsole,
  canManageAdminAccounts,
  canManageCompanyPortal,
  canManageSystemPurge,
  EducatorAssignmentIdentity,
  getAllowedAdminPlatforms,
  getAllowedEducationAcademies,
  hasAcademyAdminAccess,
  hasPlatformAdminAccess,
  isAccountSuspended,
  isCourseAssignedToEducator,
  RbacContext,
} from '../utils/rbac';
import { getActiveEducators, resolveActiveInstructor } from '../utils/instructorResolver';
import { SportIcon } from '../components/SportIcon';
import { EducatorSectionNav } from '../components/educator/EducatorSectionNav';
import { EducatorCoursesWorkspaceTab } from '../components/educator/EducatorCoursesWorkspaceTab';
import { LearningMaterialsTab } from '../components/educator/LearningMaterialsTab';
import { GradingConsoleTab } from '../components/educator/GradingConsoleTab';
import { CourseSuggestionsTab } from '../components/educator/CourseSuggestionsTab';
import { CourseUnitContentModal } from '../components/admin/CourseUnitContentModal';
import { CourseInteractionsTab } from '../components/admin/CourseInteractionsTab';
import { AdminApprovalsTab } from '../components/admin/AdminApprovalsTab';
import { AdminAccountsTab } from '../components/admin/AdminAccountsTab';
import { AdminDocumentationTab } from '../components/admin/AdminDocumentationTab';
import { LearnerProgressReportingTab } from '../components/admin/LearnerProgressReportingTab';
import { LiveLecturesTab } from '../components/admin/LiveLecturesTab';
import { SportechTalksAdminTab } from '../components/admin/SportechTalksAdminTab';
import { ErrorReportsTab } from '../components/admin/ErrorReportsTab';
import { SendEducatorCredentialsModal } from '../components/admin/SendEducatorCredentialsModal';
import { CoursePricingForexField } from '../components/admin/CoursePricingForexField';
import { ConfirmDialogModal } from '../components/ConfirmDialogModal';
import { PopupMessageNotice } from '../components/PopupMessageNotice';
import { getReadableErrorMessage } from '../firebase/errors';
import { dispatchRuntimeNotice, notifyPopupError, safeFiniteNumber, safeFormatDate, safeFormatDateTime } from '../utils/safeHelpers';
import { reportRuntimeError } from '../utils/runtimeMonitor';
import { convertUgxToUsd, formatUgx, formatUsd, resolveCoursePricing, useForexRate } from '../utils/forex';
import { clampPercentage, computeEqualPercentages, resolveUnitFeeAllocations, typedModulePrices } from '../utils/unitPricing';
import { SPORT_COVER_PRESETS, getCourseCoverImage } from '../utils/courseImages';
import { SportechLogo } from '../components/SportechLogo';
import { SportechInnovationsLogo } from '../components/SportechInnovationsLogo';
import { SportechPodcastLogo } from '../components/SportechPodcastLogo';
import { SportechShopLogo } from '../components/SportechShopLogo';
import { ShopAdminWorkspace } from '../components/shop/ShopAdminWorkspace';
import { readAndCompressImage } from '../utils/fileUpload';
import { UploadCloud, ExternalLink, Globe, FileCheck, Link as LinkIcon, Send, Percent } from 'lucide-react';
import { getCustomBranding, subscribeToBrandingChanges } from '../utils/branding';
import {
  DEFAULT_INNOVATIONS_PAGE_CONTENT,
  getCachedSiteContent,
  resolveInnovationsImage,
} from '../utils/siteContent';
import { MonitoringCentre } from '../components/monitoring/MonitoringCentre';
import { canOpenMonitoring, MONITORING_NAME, MONITORING_PLATFORM } from '../utils/monitoring';
import { FitnessAdminTab } from '../components/admin/FitnessAdminTab';
import { SportechFitnessLogo } from '../components/fitness/SportechFitnessLogo';
import { LogosSlogansAdminTab } from '../components/admin/LogosSlogansAdminTab';
import { PartnerLogosAdminTab } from '../components/admin/PartnerLogosAdminTab';
import { SportLogosAdminTab } from '../components/admin/SportLogosAdminTab';
import { SitePagesEditorTab } from '../components/admin/SitePagesEditorTab';
import { CertificateRegistryAdminTab } from '../components/admin/CertificateRegistryAdminTab';
import { CategoriesAdminTab } from '../components/admin/CategoriesAdminTab';
import { InnovationsAdminTab } from '../components/admin/InnovationsAdminTab';
import { PlatformServiceAdminTab } from '../components/admin/PlatformServiceAdminTab';
import { PodcastAdminTab } from '../components/admin/PodcastAdminTab';
import { PodcastTeamGate } from '../components/talks/PodcastTeamGate';
import { PodcastMemberStudio } from '../components/talks/PodcastMemberStudio';
import { ServiceCarouselsAdminTab } from '../components/admin/ServiceCarouselsAdminTab';
import { NewsAdminTab } from '../components/admin/NewsAdminTab';
import { CompanyAdminTab } from '../components/admin/CompanyAdminTab';
import {
  groupUnitsByYearAndSemester,
  moveModule,
  moveUnit,
  countModules,
  courseTerms,
  modulesLabel,
  moduleTitle,
  partWord,
  orderedModules,
  unitsInOrder,
  type ModuleUnitGroup,
  STANDARD_ACADEMIC_YEARS,
  STANDARD_SEMESTERS,
} from '../utils/academicStructure';

export type AdminTab = 'approvals' | 'admin-accounts' | 'educator-courses' | 'materials' | 'grading' | 'courses' | 'categories' | 'sports' | 'educators' | 'password-security' | 'logos-slogans' | 'partner-logos' | 'sport-logos' | 'service-carousels' | 'page-editor' | 'innovations-cms' | 'company-cms' | 'news-cms' | 'podcast-cms' | 'shop-admin' | 'fitness-admin' | 'monitoring' | 'platform-service-admin' | 'enquiries' | 'interactions' | 'suggestions' | 'enrolments' | 'certificates' | 'progress-reports' | 'live-lectures' | 'sportech-talks' | 'error-reports' | 'documentation' | 'overview';

export const LEAD_INSTRUCTOR_ROLES = [
  'Course Lead Instructor',
  'Head Lecturer & Curriculum Director',
  'Lead Practical & Field Instructor',
  'Technical Lead Instructor',
  'Chief Assessor & Evaluation Lead',
  'Masterclass Guest Lecturer',
  'Senior Faculty Mentor',
];

export const UNIT_INSTRUCTOR_ROLES = [
  'Module Instructor',
  'Lead Lecturer',
  'Assistant Instructor',
  'Practicum & Drill Instructor',
  'Assessment & Grading Evaluator',
  'Technical Lab Instructor',
  'Field & Tactics Instructor',
  'Guest Specialist / Industry Expert',
  'Tutor / Academic Mentor',
];

interface AdminPageProps {
  setCurrentView: (view: string) => void;
  openAuthModal: () => void;
  openEnquiryModal?: () => void;
  activePlatform?: ServiceId | null;
  setActivePlatform?: (service: ServiceId | null) => void;
  activeTab?: AdminTab;
  setActiveTab?: (tab: AdminTab) => void;
  openBrandModal?: () => void;
  onVerifyCertificate?: (certId: string) => void;
  selectedCourseId?: string;
  onSelectCourseId?: (courseId: string) => void;
}

export const AdminPage: React.FC<AdminPageProps> = ({
  setCurrentView,
  openAuthModal,
  activePlatform,
  setActivePlatform,
  activeTab: propActiveTab,
  setActiveTab: propSetActiveTab,
  openBrandModal,
  onVerifyCertificate,
  selectedCourseId: propSelectedCourseId,
  onSelectCourseId: propOnSelectCourseId,
}) => {
  const {
    user,
    profile,
    isAdmin,
    isSuperAdmin,
    isEducator,
    activeAdminPlatform,
    setActiveAdminPlatform,
    getPlatformDisplayName,
    createEducatorAccount,
    changePassword,
    loading: authLoading,
  } = useAuth();

  const rbacCtx = useMemo<RbacContext>(
    () => ({
      uid: user?.uid || null,
      email: user?.email || profile?.email || null,
      emailVerified: user?.emailVerified ?? profile?.emailVerified ?? true,
      role: profile?.role || null,
      adminTier: profile?.adminTier || null,
      status: profile?.status || null,
      assignedPlatforms: profile?.assignedPlatforms || null,
      assignedServices: profile?.assignedServices || null,
      isAdminFlag: isAdmin,
      isSuperAdminFlag: isSuperAdmin,
      isEducatorFlag: isEducator,
    }),
    [user, profile, isAdmin, isSuperAdmin, isEducator]
  );

  const accountSuspended = isAccountSuspended(rbacCtx);
  const canAccessConsole = canAccessAdminConsole(rbacCtx);
  const canManageAdmins = canManageAdminAccounts(rbacCtx);
  const canManageCompany = canManageCompanyPortal(rbacCtx);
  const canPurgeDb = canManageSystemPurge(rbacCtx);
  const canAccessEducationAdmin = isEducator || hasPlatformAdminAccess(rbacCtx, 'sportech-education');
  const canAccessInnovationsAdmin = hasPlatformAdminAccess(rbacCtx, 'sportech-innovations');
  const mayMonitor = canOpenMonitoring(rbacCtx);

  // Active Admin Service Workspace (Code Academy, Athlete Education, Coach Education, or All)
  const [selectedAdminService, setSelectedAdminService] = useState<ServiceId | 'all'>(() => {
    return isEducator && !isAdmin ? 'all' : (activePlatform || 'code-academy');
  });

  const [localActiveTab, setLocalActiveTab] = useState<AdminTab>(() => {
    return isEducator && !isAdmin ? 'educator-courses' : 'courses';
  });
  const [localSelectedCourseId, setLocalSelectedCourseId] = useState<string>('');
  const selectedEducatorCourseId =
    propSelectedCourseId !== undefined ? propSelectedCourseId : localSelectedCourseId;
  const setSelectedEducatorCourseId = (cid: string) => {
    if (propOnSelectCourseId) propOnSelectCourseId(cid);
    setLocalSelectedCourseId(cid);
  };

  const activeTab = propActiveTab || localActiveTab;
  const setActiveTab = propSetActiveTab || setLocalActiveTab;

  const [courses, setCourses] = useState<Course[]>([]);
  const [sports, setSports] = useState<Sport[]>([]);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [enrolments, setEnrolments] = useState<Enrolment[]>([]);
  const [educators, setEducators] = useState<EducatorAccount[]>([]);
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [innovationsServices, setInnovationsServices] = useState<InnovationsServiceItem[]>([]);
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [interactions, setInteractions] = useState<CourseInteraction[]>([]);
  const [courseSuggestions, setCourseSuggestions] = useState<CourseSuggestion[]>([]);
  const [liveSessions, setLiveSessions] = useState<LiveLectureSession[]>([]);
  const [partnerLogos, setPartnerLogos] = useState<PartnerLogo[]>([]);
  const [sportLogos, setSportLogos] = useState<SportLogo[]>([]);
  const [allUsers, setAllUsers] = useState<UserProfile[]>([]);
  const [allProgressRecords, setAllProgressRecords] = useState<Progress[]>([]);
  const [errorReports, setErrorReports] = useState<SystemErrorReport[]>([]);
  const [queuedErrorCount, setQueuedErrorCount] = useState<number>(0);
  const [brandingConfig, setBrandingConfig] = useState(() => getCustomBranding());
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!canAccessConsole || accountSuspended || !canAccessEducationAdmin) return;
    const unsub = educationService.subscribeLiveLectureSessions((list) => {
      setLiveSessions(list);
    });
    return () => unsub();
  }, [canAccessConsole, accountSuspended, canAccessEducationAdmin]);

  useEffect(() => {
    return subscribeToBrandingChanges((updated) => {
      setBrandingConfig(updated);
    });
  }, []);

  useEffect(() => {
    return educationService.subscribeInnovationsServices((list) => {
      setInnovationsServices(list);
    });
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    return subscribeErrorReportChanges(() => {
      setQueuedErrorCount(errorReportService.getQueuedCount());
      setErrorReports(errorReportService.getCachedAndQueuedReports());
    });
  }, [isAdmin]);

  // Educator Account Provisioning State (Administrator)
  const [educatorForm, setEducatorForm] = useState({
    displayName: '',
    username: '',
    email: '',
    password: '',
    title: 'Lead Curriculum & Course Educator',
    assignedServices: ['code-academy'] as ServiceId[],
  });
  const [creatingEducator, setCreatingEducator] = useState(false);
  const [educatorSuccess, setEducatorSuccess] = useState<string | null>(null);
  const [educatorError, setEducatorError] = useState<string | null>(null);
  const [lastCreatedEducator, setLastCreatedEducator] = useState<EducatorAccount | null>(null);
  const [sendCredsEducator, setSendCredsEducator] = useState<EducatorAccount | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Admin Edit Educator Profile Modal State
  const [editingEducator, setEditingEducator] = useState<EducatorAccount | null>(null);
  const [editEducatorForm, setEditEducatorForm] = useState({
    displayName: '',
    username: '',
    email: '',
    title: '',
    assignedServices: ['code-academy'] as ServiceId[],
  });
  const [savingEditEducator, setSavingEditEducator] = useState(false);
  const [editEducatorError, setEditEducatorError] = useState<string | null>(null);

  // Quick Inline Instructor Reassignment State (Courses & Units)
  const [assigningInstructorKey, setAssigningInstructorKey] = useState<string | null>(null);

  // Educator In-Dashboard Password Update State
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmNewPasswordInput, setConfirmNewPasswordInput] = useState('');
  const [showPasswordFields, setShowPasswordFields] = useState(false);
  const [updatingOwnPassword, setUpdatingOwnPassword] = useState(false);
  const [passwordUpdateError, setPasswordUpdateError] = useState<string | null>(null);
  const [passwordUpdateSuccess, setPasswordUpdateSuccess] = useState<string | null>(null);

  // Sync with activePlatform when it changes
  useEffect(() => {
    if (activePlatform) {
      setSelectedAdminService(activePlatform);
    }
  }, [activePlatform]);

  // Seeding & purge feedback
  const [seeding, setSeeding] = useState(false);
  const [seedResult, setSeedResult] = useState<{ success: boolean; message: string } | null>(null);
  const [purging, setPurging] = useState(false);
  const [purgeResult, setPurgeResult] = useState<{ success: boolean; message: string } | null>(null);

  // User-facing error and feedback states for actions & exceptions
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  useEffect(() => {
    if (!actionError) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'System Operation Issue',
      message: actionError,
      userTaskPrompt: 'Review the error details above, check your form inputs or connection, and retry your action.',
      source: 'AdminPage',
      dedupeKey: 'admin-action-error',
    });
    setActionError(null);
  }, [actionError]);

  useEffect(() => {
    if (!educatorError) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Educator Account Creation Issue',
      message: educatorError,
      userTaskPrompt: 'Verify the educator details (unique email, valid password, assigned academies) and try again.',
      source: 'AdminPage',
      dedupeKey: 'admin-educator-error',
    });
    setEducatorError(null);
  }, [educatorError]);

  useEffect(() => {
    if (!seedResult || seedResult.success) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Starter Content Setup Failed',
      message: seedResult.message,
      userTaskPrompt: 'Confirm your Administrator permissions and network connectivity before running the starter content setup again.',
      source: 'AdminPage',
      dedupeKey: 'admin-seed-error',
    });
    setSeedResult(null);
  }, [seedResult]);

  const { rateData: forexRateData } = useForexRate();

  // Create / Edit Course Modal State
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<Course | null>(null);
  const [courseModalError, setCourseModalErrorState] = useState<string | null>(null);
  const setCourseModalError = (msg: string | null) => {
    setCourseModalErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Course Editor Error',
        where: 'Admin Dashboard · Course Modal',
        message: msg,
        source: 'AdminPage.courseModal',
      });
    }
  };
  const [savingCourse, setSavingCourse] = useState(false);
  const [courseForm, setCourseForm] = useState<Partial<Course>>({
    title: '',
    serviceId: selectedAdminService !== 'all' ? selectedAdminService : 'code-academy',
    sportId: 'all-sports',
    category: '',
    subcategory: '',
    subcategoryId: '',
    year: 'Year 1',
    semester: 'Semester 1',
    description: '',
    level: 'Beginner',
    duration: '',
    deliveryMode: 'Online Self-Paced',
    thumbnail: '',
    publicationStatus: 'published',
    isFree: true,
    priceUgx: 0,
    priceUsd: 0,
    learningObjectives: [],
    learningOutcomes: [],
    competences: [],
    learningTools: [],
    pedagogicalMethods: [],
    assessmentCriteria: [],
    qualityWatchpoints: [],
  });

  // Course Cover Image Upload & Sources State
  const [courseCoverUploadTab, setCourseCoverUploadTab] = useState<'upload' | 'presets' | 'sources' | 'url'>('upload');
  const [uploadingCoverImage, setUploadingCoverImage] = useState(false);
  const [uploadedCoverMeta, setUploadedCoverMeta] = useState<{ name: string; size: string } | null>(null);
  const [coverUploadError, setCoverUploadErrorState] = useState<string | null>(null);
  const setCoverUploadError = (msg: string | null) => {
    setCoverUploadErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Cover Image Upload Issue',
        where: 'Course Editor · Cover Image Upload',
        message: msg,
        source: 'AdminPage.coverUpload',
      });
    }
  };

  const handleCoverFileUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setCoverUploadError('Please select a valid image file (PNG, JPG, WEBP, or SVG).');
      return;
    }
    setCoverUploadError(null);
    setUploadingCoverImage(true);
    try {
      const res = await readAndCompressImage(file);
      setCourseForm((prev) => ({ ...prev, thumbnail: res.dataUrl }));
      setUploadedCoverMeta({ name: res.fileName, size: res.sizeFormatted });
    } catch (err: any) {
      console.info('Failed to upload cover image:', err);
      setCoverUploadError(getReadableErrorMessage(err, 'Failed to read image from local computer.'));
    } finally {
      setUploadingCoverImage(false);
    }
  };

  const [selectedSportFilter, setSelectedSportFilter] = useState<string>('all');

  // Categories State & Management
  const [categoryModalError, setCategoryModalErrorState] = useState<string | null>(null);
  const setCategoryModalError = (msg: string | null) => {
    setCategoryModalErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Category Editor Error',
        where: 'Admin Dashboard · Category Modal',
        message: msg,
        source: 'AdminPage.categoryModal',
      });
    }
  };
  const [savingCategory, setSavingCategory] = useState(false);
  const [sportModalError, setSportModalErrorState] = useState<string | null>(null);
  const setSportModalError = (msg: string | null) => {
    setSportModalErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Sport Editor Error',
        where: 'Admin Dashboard · Sport Modal',
        message: msg,
        source: 'AdminPage.sportModal',
      });
    }
  };
  const [savingSport, setSavingSport] = useState(false);

  // Categories & Subcategories State & Management
  const [categories, setCategories] = useState<CourseCategory[]>([]);
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('all');
  const [selectedSubcategoryFilter, setSelectedSubcategoryFilter] = useState<string>('all');
  /** The level button that is pressed in each category of the grouped list. */
  const [adminLevelOf, setAdminLevelOf] = useState<Record<string, string>>({});
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<CourseCategory | null>(null);
  const [newSubcategoryName, setNewSubcategoryName] = useState('');
  const [newSubcategoryDesc, setNewSubcategoryDesc] = useState('');
  const [selectedModalSubPreview, setSelectedModalSubPreview] = useState('');
  const [categoryForm, setCategoryForm] = useState<Partial<CourseCategory>>({
    name: '',
    description: '',
    icon: 'BookOpen',
    color: 'teal',
    serviceId: 'all',
    subcategories: [],
  });

  // Course Units (Lessons) State
  const [courseLessonsMap, setCourseLessonsMap] = useState<Record<string, Lesson[]>>({});
  const [expandedCourseLessons, setExpandedCourseLessons] = useState<Record<string, boolean>>({});
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [targetCourseForUnit, setTargetCourseForUnit] = useState<Course | null>(null);
  const [editingUnit, setEditingUnit] = useState<Lesson | null>(null);
  const [newUnitModuleId, setNewUnitModuleId] = useState<string | undefined>(undefined);
  const [moduleDialog, setModuleDialog] = useState<{ course: Course; module: CourseModule | null } | null>(null);
  const [pricesFor, setPricesFor] = useState<Course | null>(null);
  const [savingStructure, setSavingStructure] = useState(false);

  // Course Creation: Units Builder & Inline Category/Subcategory creation
  const [courseUnitsToCreate, setCourseUnitsToCreate] = useState<Array<{
    title: string;
    duration: string;
    year: string;
    semester: string;
    contentType: 'article' | 'video_summary' | 'exercise' | 'case_study';
    content: string;
    keyTakeaways: string[];
    feePercentage?: number;
    instructorId?: string;
    instructorName?: string;
    instructorRole?: string;
    instructorEmail?: string;
    topics?: UnitTopic[];
    learningOutcomes?: string[];
    competences?: string[];
    learningTools?: string[];
    pedagogicalMethods?: string[];
    assessmentCriteria?: string[];
    prerequisites?: string[];
    qualityWatchpoints?: string[];
  }>>([]);
  const [coursesViewMode, setCoursesViewMode] = useState<'grouped' | 'table'>('grouped');

  // Edit Sport Modal State
  const [sportModalOpen, setSportModalOpen] = useState(false);
  const [editingSport, setEditingSport] = useState<Sport | null>(null);

  // In-App Confirm Dialog State (Replaces blocked window.confirm in iframe)
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    onConfirm: () => Promise<void> | void;
  }>({
    isOpen: false,
    title: '',
    message: '',
    onConfirm: () => {},
  });
  const [confirmProcessing, setConfirmProcessing] = useState(false);

  const loadAllAdminData = async () => {
    setLoading(true);
    const failedSections: string[] = [];
    const safeFetch = <T,>(label: string, promise: Promise<T>, fallback: T): Promise<T> => {
      let timerId: ReturnType<typeof setTimeout> | undefined;
      const timeoutPromise = new Promise<T>((_, reject) => {
        timerId = setTimeout(() => {
          const timeoutErr = new Error(`${label} timed out while loading.`);
          (timeoutErr as { code?: string }).code = 'firestore/timeout';
          reject(timeoutErr);
        }, 12000);
      });
      return Promise.race([promise, timeoutPromise])
        .catch((err) => {
          failedSections.push(label);
          reportRuntimeError(
            err,
            `Failed to load ${label}.`,
            `AdminPage.${label}`
          );
          return fallback;
        })
        .finally(() => {
          if (timerId !== undefined) clearTimeout(timerId);
        });
    };

    try {
      const [c, s, enq, enr, edu, mats, subs, cats, ints, sugs, pLogos, sLogos, usrs, progs, errReps, admList, innServices] = await Promise.all([
        canAccessEducationAdmin ? safeFetch('courses', educationService.getCourses(), [] as Course[]) : Promise.resolve([] as Course[]),
        canAccessEducationAdmin ? safeFetch('sports', educationService.getSports(), [] as Sport[]) : Promise.resolve([] as Sport[]),
        isAdmin ? safeFetch('enquiries', educationService.getAllEnquiries(), [] as Enquiry[]) : Promise.resolve([] as Enquiry[]),
        canAccessEducationAdmin
          ? safeFetch(
              'enrolments',
              educationService.getAllEnrolments(isAdmin ? undefined : educatorAssignedServices),
              [] as Enrolment[]
            )
          : Promise.resolve([] as Enrolment[]),
        canAccessEducationAdmin ? safeFetch('educators', educationService.getEducators(), [] as EducatorAccount[]) : Promise.resolve([] as EducatorAccount[]),
        canAccessEducationAdmin
          ? safeFetch('learning materials', educationService.getLearningMaterials(undefined, { includeDraftsForStaff: true, isAdmin }), [] as LearningMaterial[])
          : Promise.resolve([] as LearningMaterial[]),
        canAccessEducationAdmin
          ? safeFetch(
              'submissions',
              educationService.getSubmissions(isAdmin ? undefined : { serviceIds: educatorAssignedServices }),
              [] as Submission[]
            )
          : Promise.resolve([] as Submission[]),
        canAccessEducationAdmin ? safeFetch('categories', educationService.getCategories(), [] as CourseCategory[]) : Promise.resolve([] as CourseCategory[]),
        (isAdmin && canAccessEducationAdmin
          ? safeFetch('course interactions', educationService.getCourseInteractions(), [] as CourseInteraction[])
          : isEducator && user
          ? safeFetch(
              'course interactions',
              educationService.getCourseInteractions({
                instructorId: user.uid,
                instructorEmail: user.email || undefined,
              }),
              [] as CourseInteraction[]
            )
          : Promise.resolve([] as CourseInteraction[])
        ),
        (isAdmin && canAccessEducationAdmin
          ? safeFetch('course suggestions', educationService.getCourseSuggestions(), [] as CourseSuggestion[])
          : isEducator && user
          ? safeFetch('course suggestions', educationService.getCourseSuggestions({ educatorId: user.uid }), [] as CourseSuggestion[])
          : Promise.resolve([] as CourseSuggestion[])
        ),
        (isAdmin && (canAccessEducationAdmin || canAccessInnovationsAdmin))
          ? safeFetch('partner logos', educationService.getPartnerLogos(), [] as PartnerLogo[])
          : Promise.resolve([] as PartnerLogo[]),
        (isAdmin && (canAccessEducationAdmin || canAccessInnovationsAdmin))
          ? safeFetch('sport logos', educationService.getSportLogos(), [] as SportLogo[])
          : Promise.resolve([] as SportLogo[]),
        canAccessEducationAdmin
          ? safeFetch('users', educationService.getAllUsers({ learnersOnly: !isAdmin }), [] as UserProfile[])
          : Promise.resolve([] as UserProfile[]),
        canAccessEducationAdmin ? safeFetch('progress records', educationService.getAllProgress(), [] as Progress[]) : Promise.resolve([] as Progress[]),
        isAdmin ? safeFetch('error reports', errorReportService.getAllReports(), [] as SystemErrorReport[]) : Promise.resolve([] as SystemErrorReport[]),
        canManageAdmins ? safeFetch('admin accounts', educationService.getAdmins(), [] as AdminAccount[]) : Promise.resolve([] as AdminAccount[]),
        isAdmin ? safeFetch('innovations services', educationService.getInnovationsServices(), [] as InnovationsServiceItem[]) : Promise.resolve([] as InnovationsServiceItem[]),
      ]);
      setCourses(c);
      setSports(s);
      setEnquiries(enq);
      setEnrolments(enr);
      setEducators(edu);
      if (isAdmin && edu.length > 0) {
        void educationService.syncEducatorUsernamesIndex(edu);
      }
      setAdmins(admList);
      setInnovationsServices(innServices);
      setMaterials(mats);
      setSubmissions(subs);
      setCategories(cats);
      setInteractions(ints);
      setCourseSuggestions(sugs);
      setPartnerLogos(pLogos);
      setSportLogos(sLogos);
      setAllUsers(usrs);
      setAllProgressRecords(progs);
      setErrorReports(errReps);
      setQueuedErrorCount(errorReportService.getQueuedCount());

      // Load lessons for all courses so units can be previewed/edited
      try {
        const lEntries = await Promise.all(
          c.map(async (course) => {
            const lessons = await safeFetch(
              `lessons (${course.title})`,
              educationService.getCourseLessons(course.id),
              [] as Lesson[]
            );
            return [course.id, lessons] as [string, Lesson[]];
          })
        );
        const lMap: Record<string, Lesson[]> = {};
        lEntries.forEach(([cid, lessons]) => {
          lMap[cid] = lessons;
        });
        setCourseLessonsMap(lMap);
      } catch (err) {
        console.warn('Could not load course lessons map:', err);
      }
    } catch (err) {
      console.info('Error loading admin data:', err);
      setActionError(getReadableErrorMessage(err, 'Failed to synchronize data. Please check your connection.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authLoading && user && canAccessConsole && !accountSuspended) {
      loadAllAdminData();
    }
  }, [authLoading, user?.uid, canAccessConsole, accountSuspended, canManageAdmins, canAccessEducationAdmin, canAccessInnovationsAdmin]);

  // All registered Sportech admin platforms (Innovations parent + Education + dynamic future services)
  const adminPlatformOptions = useMemo(() => {
    const base: Array<{
      id: string;
      label: string;
      subtitle: string;
      serviceItem?: InnovationsServiceItem;
    }> = [
      {
        id: 'sportech-innovations',
        label: 'Sportech Innovations',
        subtitle: 'Parent Corporate Landing, 3-Line Menu, Sub-Items & Services CMS',
      },
      {
        id: 'sportech-education',
        label: 'Sportech Education',
        subtitle: '4 Academies, Courses, Educators, Certificates, Materials & Grading',
      },
      {
        id: 'sportech-podcast',
        label: 'Sportech Podcast',
        subtitle: 'Episodes, Broadcasts, Highlights, Posters, Logo CRUD & Page CMS',
      },
      {
        id: 'sportech-shop',
        label: 'Sportech Shop',
        subtitle: 'Products, Orders, Pickup Locations & Shop CMS',
      },
      {
        id: 'sportech-fitness',
        label: 'Sportech Fitness',
        subtitle: 'Home page, exercises, programmes, tests, logo and enquiries.',
      },
    ];
    innovationsServices
      .filter(
        (svc) =>
          svc.isActive !== false &&
          svc.id !== 'svc-sportech-education' &&
          svc.actionType !== 'enter_education' &&
          svc.id !== 'svc-sportech-podcast' &&
          svc.actionType !== 'enter_podcast' &&
          svc.id !== 'svc-sportech-shop' &&
          svc.actionType !== 'enter_shop'
      )
      .forEach((svc) => {
        base.push({
          id: svc.id,
          label: svc.title,
          subtitle: svc.tagline || 'Platform Service Operations',
          serviceItem: svc,
        });
      });
    if (mayMonitor) base.push({ id: MONITORING_PLATFORM, label: MONITORING_NAME, subtitle: 'Health, people and errors of the whole application' });
    return base;
  }, [innovationsServices, mayMonitor]);

  const allowedAdminPlatforms = useMemo(() => {
    return getAllowedAdminPlatforms(
      rbacCtx,
      adminPlatformOptions.map((p) => p.id)
    );
  }, [rbacCtx, adminPlatformOptions]);

  const effectiveAdminPlatform = useMemo(() => {
    if (!isAdmin) return 'sportech-education';
    if (allowedAdminPlatforms.includes(activeAdminPlatform)) {
      return activeAdminPlatform;
    }
    return allowedAdminPlatforms[0] || 'sportech-education';
  }, [isAdmin, allowedAdminPlatforms, activeAdminPlatform]);

  const activePlatformMeta = useMemo(
    () =>
      adminPlatformOptions.find((p) => p.id === effectiveAdminPlatform) || {
        id: effectiveAdminPlatform,
        label: getPlatformDisplayName(effectiveAdminPlatform),
        subtitle: 'Platform Administration Workspace',
      },
    [adminPlatformOptions, effectiveAdminPlatform, getPlatformDisplayName]
  );

  // Sync out-of-scope platform back into context cleanly
  useEffect(() => {
    if (isAdmin && effectiveAdminPlatform && effectiveAdminPlatform !== activeAdminPlatform) {
      setActiveAdminPlatform(effectiveAdminPlatform);
    }
  }, [isAdmin, effectiveAdminPlatform, activeAdminPlatform, setActiveAdminPlatform]);

  // Academies permitted under Sportech Education for sub-admins
  const adminEducationAllowedAcademies = useMemo<ServiceId[]>(() => {
    if (!isAdmin) return ['code-academy', 'athlete-education', 'coach-education', 'referees-academy'];
    return getAllowedEducationAcademies(rbacCtx);
  }, [isAdmin, rbacCtx]);

  useEffect(() => {
    if (isAdmin && effectiveAdminPlatform === 'sportech-education' && adminEducationAllowedAcademies.length > 0 && adminEducationAllowedAcademies.length < 4) {
      if (
        selectedAdminService === 'all' ||
        !adminEducationAllowedAcademies.includes(selectedAdminService as ServiceId)
      ) {
        setSelectedAdminService(adminEducationAllowedAcademies[0]);
      }
    }
  }, [isAdmin, effectiveAdminPlatform, adminEducationAllowedAcademies, selectedAdminService]);

  const handleSwitchAdminPlatform = (platformId: string) => {
    if (!allowedAdminPlatforms.includes(platformId)) {
      setActionError('Access denied: you are not assigned to this platform console.');
      return;
    }
    setActiveAdminPlatform(platformId);
    if (platformId === 'sportech-innovations') {
      setActiveTab('innovations-cms');
    } else if (platformId === 'sportech-education') {
      setActiveTab('courses');
    } else if (platformId === 'sportech-podcast') {
      setActiveTab('sportech-talks');
    } else if (platformId === 'sportech-shop') {
      setActiveTab('shop-admin');
    } else if (platformId === 'sportech-fitness') {
      setActiveTab('fitness-admin');
    } else if (platformId === MONITORING_PLATFORM) {
      setActiveTab('monitoring');
    } else {
      setActiveTab('platform-service-admin');
    }
  };

  // Strictly clamp non-admin educators AND clamp Admin tabs cleanly to their active platform
  useEffect(() => {
    if (isEducator && !isAdmin) {
      const allowedEducatorTabs: AdminTab[] = ['educator-courses', 'materials', 'grading', 'interactions', 'suggestions', 'progress-reports', 'live-lectures', 'sportech-talks', 'password-security'];
      if (!allowedEducatorTabs.includes(activeTab)) {
        setActiveTab('educator-courses');
      }
      return;
    }
    if ((activeTab === 'admin-accounts' && !canManageAdmins) || (activeTab === 'company-cms' && !canManageCompany)) {
      setActiveTab(
        effectiveAdminPlatform === 'sportech-innovations'
          ? 'innovations-cms'
          : effectiveAdminPlatform === 'sportech-education'
          ? 'courses'
          : effectiveAdminPlatform === 'sportech-podcast'
          ? 'sportech-talks'
          : effectiveAdminPlatform === 'sportech-shop'
          ? 'shop-admin'
          : effectiveAdminPlatform === 'sportech-fitness'
          ? 'fitness-admin'
          : effectiveAdminPlatform === MONITORING_PLATFORM
          ? 'monitoring'
          : 'platform-service-admin'
      );
      return;
    }
    if (!isAdmin) return;

    // Super Admin viewing Admin Passwords vault stays allowed from any platform
    if (activeTab === 'admin-accounts' && canManageAdmins) return;

    if (effectiveAdminPlatform === 'sportech-innovations') {
      const allowedInnovationsTabs: AdminTab[] = [
        'innovations-cms',
        ...(isSuperAdmin ? (['company-cms'] as AdminTab[]) : []),
        'news-cms',
        'service-carousels',
        'partner-logos',
        'sport-logos',
        'enquiries',
      ];
      if (!allowedInnovationsTabs.includes(activeTab)) {
        setActiveTab('innovations-cms');
      }
    } else if (effectiveAdminPlatform === 'sportech-podcast') {
      const allowedPodcastTabs: AdminTab[] = [
        'sportech-talks',
        'podcast-cms',
        'enquiries',
      ];
      if (!allowedPodcastTabs.includes(activeTab)) {
        setActiveTab('sportech-talks');
      }
    } else if (effectiveAdminPlatform === 'sportech-shop') {
      const allowedShopTabs: AdminTab[] = [
        'shop-admin',
        'enquiries',
      ];
      if (!allowedShopTabs.includes(activeTab)) {
        setActiveTab('shop-admin');
      }
    } else if (effectiveAdminPlatform === 'sportech-fitness') {
      if (activeTab !== 'fitness-admin' && activeTab !== 'enquiries') {
        setActiveTab('fitness-admin');
      }
    } else if (effectiveAdminPlatform === MONITORING_PLATFORM) {
      if (activeTab !== 'monitoring') setActiveTab('monitoring');
    } else if (effectiveAdminPlatform === 'sportech-education') {
      if (
        activeTab === 'monitoring' ||
        activeTab === 'innovations-cms' ||
        activeTab === 'company-cms' ||
        activeTab === 'platform-service-admin' ||
        activeTab === 'podcast-cms' ||
        activeTab === 'shop-admin' ||
        activeTab === 'fitness-admin' ||
        activeTab === 'sportech-talks'
      ) {
        setActiveTab('courses');
      }
    } else {
      const allowedCustomTabs: AdminTab[] = [
        'platform-service-admin',
        'enquiries',
      ];
      if (!allowedCustomTabs.includes(activeTab)) {
        setActiveTab('platform-service-admin');
      }
    }
  }, [isEducator, isAdmin, isSuperAdmin, effectiveAdminPlatform, activeTab, setActiveTab]);

  // Generate a strong CSPRNG password for Educator account
  const generateEducatorPassword = () => {
    setEducatorForm((prev) => ({ ...prev, password: generateCryptographicPassword(16) }));
  };

  // Handle Educator Creation by Administrator
  const handleCreateEducator = async (e: React.FormEvent) => {
    e.preventDefault();
    setEducatorError(null);
    setEducatorSuccess(null);

    if (!isAdmin || accountSuspended || !hasPlatformAdminAccess(rbacCtx, 'sportech-education')) {
      setEducatorError('Access denied: only active Sportech Education Administrators can provision educator accounts.');
      return;
    }

    if (!educatorForm.displayName.trim() || !educatorForm.username.trim() || !educatorForm.email.trim() || !educatorForm.password) {
      setEducatorError('Please fill in all required fields (Name, Username, Email, Password).');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(educatorForm.email.trim())) {
      setEducatorError('Please enter a valid educator email address (e.g. name@domain.com).');
      return;
    }

    const passwordCheck = validateStrongPassword(educatorForm.password, [
      educatorForm.email,
      educatorForm.displayName,
      educatorForm.username,
    ]);
    if (!passwordCheck.valid) {
      setEducatorError(passwordCheck.errors[0] || `Password must be at least ${PASSWORD_MIN_LENGTH} characters with mixed complexity.`);
      return;
    }

    if (educatorForm.assignedServices.length === 0) {
      setEducatorError('Please select at least one academy for this educator (Code Academy, Athlete Academy, Coaches Academy, or Referees Academy).');
      return;
    }

    const allowedAcads = getAllowedEducationAcademies(rbacCtx);
    if (educatorForm.assignedServices.some((svc) => !allowedAcads.includes(svc))) {
      setEducatorError('Access denied: you may only assign educators to academies within your Admin scope.');
      return;
    }

    setCreatingEducator(true);
    try {
      const result = await createEducatorAccount({
        email: educatorForm.email.trim(),
        password: educatorForm.password,
        displayName: educatorForm.displayName.trim(),
        username: educatorForm.username.trim().toLowerCase(),
        title: educatorForm.title.trim() || 'Lead Curriculum Educator',
        assignedServices: educatorForm.assignedServices,
      });

      if (result.success) {
        setLastCreatedEducator(result.educator || null);
        setEducatorSuccess('Educator account created securely! Click "Send Onboarding Guide" below to dispatch their password setup link and 2FA instructions.');
        setEducatorForm({
          displayName: '',
          username: '',
          email: '',
          password: '',
          title: 'Lead Curriculum & Course Educator',
          assignedServices: [allowedAcads[0] || 'code-academy'],
        });
        await loadAllAdminData();
      } else {
        setEducatorError(result.error || 'Failed to provision educator account.');
      }
    } catch (err: any) {
      console.info('Error in handleCreateEducator:', err);
      setEducatorError(getReadableErrorMessage(err, 'Failed to provision educator account.'));
    } finally {
      setCreatingEducator(false);
    }
  };

  // Handle Educator Suspension / Reactivation
  const handleToggleSuspendEducator = (edu: EducatorAccount) => {
    if (!isAdmin || accountSuspended || !hasPlatformAdminAccess(rbacCtx, 'sportech-education')) {
      setActionError('Access denied: Education Administrator privileges are required to modify educator access.');
      return;
    }
    const targetServices = edu.assignedServices || [];
    const hasScope =
      canManageAdmins ||
      (targetServices.length > 0 &&
        !targetServices.includes('all') &&
        targetServices.some((svc) => hasAcademyAdminAccess(rbacCtx, svc as ServiceId)));
    if (!hasScope) {
      setActionError('Access denied: this educator manages academies outside your assigned Admin scope.');
      return;
    }
    const nextStatus = edu.status === 'suspended' ? 'active' : 'suspended';
    setConfirmDialog({
      isOpen: true,
      title: nextStatus === 'suspended' ? 'Suspend Educator Access' : 'Reactivate Educator Access',
      message:
        nextStatus === 'suspended'
          ? `Suspend educator access for "${edu.displayName || edu.email}"? Active sessions will be blocked immediately until reactivated.`
          : `Restore active educator portal access for "${edu.displayName || edu.email}"?`,
      confirmLabel: nextStatus === 'suspended' ? 'Suspend Educator' : 'Reactivate Educator',
      onConfirm: async () => {
        setConfirmProcessing(true);
        setActionError(null);
        try {
          await educationService.updateEducatorStatus(edu.id, nextStatus);
          setActionSuccess(
            nextStatus === 'suspended'
              ? `Educator "${edu.displayName}" suspended.`
              : `Educator "${edu.displayName}" reactivated.`
          );
          setTimeout(() => setActionSuccess(null), 4000);
          await loadAllAdminData();
          setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        } catch (err) {
          console.info('Error updating educator status:', err);
          setActionError(getReadableErrorMessage(err, 'Failed to update educator account status.'));
        } finally {
          setConfirmProcessing(false);
        }
      },
    });
  };

  // Handle Educator Deletion / Revocation
  const handleDeleteEducator = (id: string) => {
    if (!isAdmin || accountSuspended || !hasPlatformAdminAccess(rbacCtx, 'sportech-education')) {
      setActionError('Access denied: Education Administrator privileges are required to revoke educator accounts.');
      return;
    }
    const educator = educators.find(e => e.id === id);
    const targetServices = educator?.assignedServices || [];
    const hasScope =
      canManageAdmins ||
      (targetServices.length > 0 &&
        !targetServices.includes('all') &&
        targetServices.some((svc) => hasAcademyAdminAccess(rbacCtx, svc as ServiceId)));
    if (!hasScope) {
      setActionError('Access denied: this educator belongs to academies outside your assigned Admin scope.');
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: 'Revoke Educator Account',
      message: `Are you sure you want to permanently delete "${educator?.displayName || educator?.email || 'this educator'}"? They will immediately lose all login access across the platform and be removed from all assigned courses, modules, and live sessions so replacement educators can be assigned.`,
      confirmLabel: 'Revoke & Delete Educator',
      onConfirm: async () => {
        setConfirmProcessing(true);
        setActionError(null);
        try {
          await educationService.deleteEducator(id);
          setActionSuccess('Educator deleted, login access revoked, and courses/modules cleared for reassignment.');
          setTimeout(() => setActionSuccess(null), 5000);
          await loadAllAdminData();
          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
          console.info('Error deleting educator:', err);
          setActionError(getReadableErrorMessage(err, 'Failed to delete educator account.'));
        } finally {
          setConfirmProcessing(false);
        }
      },
    });
  };

  // Open Edit Educator Profile Modal (Administrator)
  const openEditEducatorModal = (edu: EducatorAccount) => {
    if (!isAdmin || accountSuspended || !hasPlatformAdminAccess(rbacCtx, 'sportech-education')) {
      setActionError('Access denied: Education Administrator privileges are required to edit educator profiles.');
      return;
    }
    const targetServices = edu.assignedServices || [];
    const hasScope =
      canManageAdmins ||
      (targetServices.length > 0 &&
        !targetServices.includes('all') &&
        targetServices.some((svc) => hasAcademyAdminAccess(rbacCtx, svc as ServiceId)));
    if (!hasScope) {
      setActionError('Access denied: this educator manages academies outside your assigned Admin scope.');
      return;
    }
    const initialServices: ServiceId[] =
      !edu.assignedServices || edu.assignedServices.includes('all')
        ? [...adminEducationAllowedAcademies]
        : (edu.assignedServices.filter((svc): svc is ServiceId =>
            adminEducationAllowedAcademies.includes(svc as ServiceId)
          ) as ServiceId[]);
    setEditEducatorError(null);
    setEditEducatorForm({
      displayName: edu.displayName || '',
      username: edu.username || '',
      email: edu.email || '',
      title: edu.title || 'Lead Curriculum & Course Educator',
      assignedServices: initialServices.length > 0 ? initialServices : [adminEducationAllowedAcademies[0] || 'code-academy'],
    });
    setEditingEducator(edu);
  };

  const handleSaveEditedEducator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEducator) return;
    setEditEducatorError(null);

    if (!isAdmin || accountSuspended || !hasPlatformAdminAccess(rbacCtx, 'sportech-education')) {
      setEditEducatorError('Access denied: Education Administrator privileges are required.');
      return;
    }
    if (!editEducatorForm.displayName.trim() || !editEducatorForm.username.trim() || !editEducatorForm.email.trim()) {
      setEditEducatorError('Full Name, Username, and Email Address are required.');
      return;
    }
    if (editEducatorForm.assignedServices.length === 0) {
      setEditEducatorError('Select at least one assigned academy for this educator.');
      return;
    }
    if (editEducatorForm.assignedServices.some((svc) => !adminEducationAllowedAcademies.includes(svc))) {
      setEditEducatorError('Access denied: you may only assign academies within your Admin scope.');
      return;
    }

    setSavingEditEducator(true);
    try {
      const updated = await educationService.updateEducatorProfile(editingEducator.id, {
        displayName: editEducatorForm.displayName.trim(),
        username: editEducatorForm.username.trim().toLowerCase(),
        email: editEducatorForm.email.trim().toLowerCase(),
        title: editEducatorForm.title.trim() || 'Curriculum & Course Educator',
        assignedServices: editEducatorForm.assignedServices,
      });
      setEducators((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditingEducator(null);
      setActionSuccess(`Educator profile for "${updated.displayName}" updated and synced across assigned courses.`);
      setTimeout(() => setActionSuccess(null), 5000);
      await loadAllAdminData();
    } catch (err: any) {
      setEditEducatorError(getReadableErrorMessage(err, 'Failed to update educator profile.'));
    } finally {
      setSavingEditEducator(false);
    }
  };

  const handleQuickAssignCourseInstructor = async (course: Course, selectedEducatorId: string) => {
    if (!selectedEducatorId) return;
    if (!isAdmin || accountSuspended || !hasAcademyAdminAccess(rbacCtx, course.serviceId)) {
      setActionError('Access denied: insufficient Administrator permissions to assign instructors for this course.');
      return;
    }
    const edu = activeEducators.find((item) => (item.id || item.uid) === selectedEducatorId);
    if (!edu) {
      setActionError('Selected educator is no longer active. Please pick an active educator.');
      return;
    }
    const key = `course_${course.id}`;
    setAssigningInstructorKey(key);
    try {
      await educationService.assignInstructorToCourse(course.id, {
        instructorId: edu.id || edu.uid || '',
        instructorName: edu.displayName,
        instructorRole: course.instructorRole || 'Course Lead Instructor',
        instructorEmail: edu.email,
      });
      setCourses((prev) =>
        prev.map((c) =>
          c.id === course.id
            ? {
                ...c,
                instructorId: edu.id || edu.uid || '',
                instructorName: edu.displayName,
                instructorRole: c.instructorRole || 'Course Lead Instructor',
                instructorEmail: edu.email,
              }
            : c
        )
      );
      setActionSuccess(`Assigned "${edu.displayName}" as Lead Instructor for "${course.title}".`);
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setActionError(getReadableErrorMessage(err, 'Failed to assign instructor to course.'));
    } finally {
      setAssigningInstructorKey(null);
    }
  };

  const handleQuickAssignUnitInstructor = async (course: Course, unit: Lesson, selectedEducatorId: string) => {
    if (!selectedEducatorId) return;
    if (!isAdmin || accountSuspended || !hasAcademyAdminAccess(rbacCtx, course.serviceId)) {
      setActionError('Access denied: insufficient Administrator permissions to assign module instructors.');
      return;
    }
    const edu = activeEducators.find((item) => (item.id || item.uid) === selectedEducatorId);
    if (!edu) {
      setActionError('Selected educator is no longer active. Please pick an active educator.');
      return;
    }
    const key = `lesson_${course.id}_${unit.id}`;
    setAssigningInstructorKey(key);
    try {
      await educationService.assignInstructorToLesson(course.id, unit.id, {
        instructorId: edu.id || edu.uid || '',
        instructorName: edu.displayName,
        instructorRole: unit.instructorRole || 'Module Instructor',
        instructorEmail: edu.email,
      });
      setCourseLessonsMap((prev) => ({
        ...prev,
        [course.id]: (prev[course.id] || []).map((u) =>
          u.id === unit.id
            ? {
                ...u,
                instructorId: edu.id || edu.uid || '',
                instructorName: edu.displayName,
                instructorRole: u.instructorRole || 'Module Instructor',
                instructorEmail: edu.email,
              }
            : u
        ),
      }));
      setActionSuccess(`Assigned "${edu.displayName}" to module "${unit.title}".`);
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err: any) {
      setActionError(getReadableErrorMessage(err, 'Failed to assign instructor to module.'));
    } finally {
      setAssigningInstructorKey(null);
    }
  };

  const handleEducatorPasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordUpdateError(null);
    setPasswordUpdateSuccess(null);

    if (!currentPasswordInput) {
      setPasswordUpdateError('Please enter your current password.');
      return;
    }
    const strength = validateStrongPassword(newPasswordInput, [
      user?.email || '',
      profile?.username || '',
      profile?.displayName || '',
    ]);
    if (!strength.valid) {
      setPasswordUpdateError(
        strength.errors[0] ||
          `New password must be at least ${PASSWORD_MIN_LENGTH} characters with mixed uppercase, lowercase, numbers, and symbols.`
      );
      return;
    }
    if (newPasswordInput !== confirmNewPasswordInput) {
      setPasswordUpdateError('New password and confirmation password do not match.');
      return;
    }

    setUpdatingOwnPassword(true);
    try {
      await changePassword(currentPasswordInput, newPasswordInput);
      setCurrentPasswordInput('');
      setNewPasswordInput('');
      setConfirmNewPasswordInput('');
      setPasswordUpdateSuccess('Your educator password has been updated securely.');
    } catch (err: any) {
      setPasswordUpdateError(
        getReadableErrorMessage(err, 'Unable to update password. Verify your current password and try again.')
      );
    } finally {
      setUpdatingOwnPassword(false);
    }
  };

  const renderCategoryIcon = (categoryName: string, className: string = "w-4 h-4") => {
    const lower = categoryName.toLowerCase();
    if (lower.includes('math')) return <Sigma className={className} />;
    if (lower.includes('technology') || lower.includes('engineering') || lower.includes('software') || lower.includes('code')) return <Cpu className={className} />;
    if (lower.includes('sport')) return <Trophy className={className} />;
    if (lower.includes('science') || lower.includes('chem') || lower.includes('bio') || lower.includes('physic')) return <Atom className={className} />;
    if (lower.includes('business') || lower.includes('financ') || lower.includes('commerce')) return <Coins className={className} />;
    if (lower.includes('management') || lower.includes('leader') || lower.includes('admin')) return <Briefcase className={className} />;
    if (lower.includes('humanities') || lower.includes('arts') || lower.includes('graphic') || lower.includes('design')) return <Palette className={className} />;
    return <BookOpen className={className} />;
  };

  const getCategoryColorClass = (categoryName: string) => {
    const lower = categoryName.toLowerCase();
    if (lower.includes('math')) return 'bg-purple-50 text-purple-800 border-purple-200';
    if (lower.includes('technology') || lower.includes('engineering') || lower.includes('software') || lower.includes('code')) return 'bg-blue-50 text-blue-800 border-blue-200';
    if (lower.includes('sport')) return 'bg-amber-50 text-amber-800 border-amber-200';
    if (lower.includes('science') || lower.includes('chem') || lower.includes('bio') || lower.includes('physic')) return 'bg-cyan-50 text-cyan-800 border-cyan-200';
    if (lower.includes('business') || lower.includes('financ')) return 'bg-emerald-50 text-emerald-800 border-emerald-200';
    if (lower.includes('management') || lower.includes('leader')) return 'bg-indigo-50 text-indigo-800 border-indigo-200';
    if (lower.includes('humanities') || lower.includes('arts') || lower.includes('graphic')) return 'bg-rose-50 text-rose-800 border-rose-200';
    return 'bg-slate-50 text-slate-800 border-slate-200';
  };

  const copyEducatorCredentials = (edu: EducatorAccount) => {
    const scopeLabel =
      !edu.assignedServices || edu.assignedServices.includes('all')
        ? 'All 4 Academies (Code, Athlete, Coaches, Referees)'
        : edu.assignedServices.join(', ');
    const text =
      `Sportech Education Educator Onboarding Guide\n` +
      `----------------------------------------\n` +
      `Name: ${edu.displayName}\n` +
      `Username: ${edu.username}\n` +
      `Email: ${edu.email}\n` +
      `Password Setup: Use the official single-use password setup link sent to your inbox.\n` +
      `Security Requirement: Enable Two-Factor Authentication (2FA) under Account Settings -> Security & 2FA after sign-in.\n` +
      `Scope: ${scopeLabel}\n` +
      `Portal: Sign in at Sportech Education Gateway`;

    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedId(edu.id);
    setTimeout(() => setCopiedId(null), 3000);
  };

  // Helper to resolve which app (or 'all') a category belongs to
  const resolveCategoryApp = (cat: CourseCategory): ServiceId | 'all' => {
    if (cat.serviceId === 'all') return 'all';
    if (cat.serviceId) return cat.serviceId;
    return 'all';
  };

  const activeEducators = useMemo(() => getActiveEducators(educators), [educators]);

  // Identify currently logged-in educator record and their authorized app(s)
  // The name recorded on grades: the person's real name, not a placeholder.
  const graderDisplayName =
    profile?.displayName?.trim() ||
    user?.displayName?.trim() ||
    user?.email ||
    'Sportech Educator';

  const currentEducatorRecord = useMemo(() => {
    if (!user) return undefined;
    return activeEducators.find(
      (e) => (e.id || e.uid) === user.uid || (e.email && user.email && e.email.toLowerCase() === user.email.toLowerCase())
    );
  }, [activeEducators, user]);

  const educatorAssignedServices = useMemo<ServiceId[]>(() => {
    if (isAdmin) return ['code-academy', 'athlete-education', 'coach-education', 'referees-academy'];
    const assigned = currentEducatorRecord?.assignedServices || profile?.assignedServices;
    if (assigned && assigned.length > 0) {
      if (assigned.includes('all')) return ['code-academy', 'athlete-education', 'coach-education', 'referees-academy'];
      return assigned as ServiceId[];
    }
    if (profile?.targetService && profile.targetService !== 'all') {
      return [profile.targetService as ServiceId];
    }
    return ['code-academy'];
  }, [isAdmin, currentEducatorRecord, profile]);

  // Lock single-academy educators to their academy, and allow multi-academy educators to default to 'all'
  useEffect(() => {
    if (isEducator && !isAdmin) {
      if (educatorAssignedServices.length === 1) {
        if (selectedAdminService !== educatorAssignedServices[0]) {
          setSelectedAdminService(educatorAssignedServices[0]);
        }
      } else if (selectedAdminService !== 'all' && !educatorAssignedServices.includes(selectedAdminService as ServiceId)) {
        setSelectedAdminService('all');
      }
    }
  }, [isEducator, isAdmin, educatorAssignedServices, selectedAdminService]);

  const educatorIdentity = useMemo<EducatorAssignmentIdentity>(
    () => ({
      uid: user?.uid,
      educatorRecordId: currentEducatorRecord?.id,
      email: user?.email,
      displayName: currentEducatorRecord?.displayName || profile?.displayName || user?.displayName,
    }),
    [user?.uid, user?.email, user?.displayName, currentEducatorRecord?.id, currentEducatorRecord?.displayName, profile?.displayName]
  );

  // Filtered views: Educators strictly see ONLY courses assigned to them (Lead Instructor or Unit Instructor)
  const filteredCourses = useMemo(() => {
    return courses.filter((c) => {
      if (isEducator && !isAdmin) {
        const units = courseLessonsMap[c.id] || [];
        if (!isCourseAssignedToEducator(educatorIdentity, c, units)) {
          return false;
        }
        if (
          educatorAssignedServices.length > 1 &&
          selectedAdminService !== 'all' &&
          c.serviceId !== selectedAdminService
        ) {
          return false;
        }
      } else {
        if (!adminEducationAllowedAcademies.includes(c.serviceId)) return false;
        const matchesService = selectedAdminService === 'all' || c.serviceId === selectedAdminService;
        if (!matchesService) return false;
      }

      const matchesSport = selectedSportFilter === 'all' || c.sportId === selectedSportFilter;
      return matchesSport;
    });
  }, [courses, isEducator, isAdmin, educatorIdentity, educatorAssignedServices, adminEducationAllowedAcademies, selectedAdminService, selectedSportFilter, courseLessonsMap]);

  const activeSelectedEducatorCourse = useMemo(() => {
    if (!selectedEducatorCourseId) return null;
    return filteredCourses.find((c) => c.id === selectedEducatorCourseId) || null;
  }, [filteredCourses, selectedEducatorCourseId]);
  const activeSelectedCourseId = activeSelectedEducatorCourse?.id || '';

  const educatorEffectiveServiceFilter: ServiceId | 'all' =
    !isAdmin && isEducator && educatorAssignedServices.length <= 1 ? 'all' : selectedAdminService;

  // Restrict materials, submissions, interactions, live sessions, enrolments & suggestions to permitted courses
  const adminAcademyCourseIds = useMemo(
    () => new Set(courses.filter((c) => adminEducationAllowedAcademies.includes(c.serviceId)).map((c) => c.id)),
    [courses, adminEducationAllowedAcademies]
  );
  const allowedCourseIds = useMemo(() => new Set(filteredCourses.map((c: Course) => c.id)), [filteredCourses]);

  const permittedMaterials = useMemo(() => {
    if (isAdmin) return materials.filter((m) => adminAcademyCourseIds.has(m.courseId) || m.submittedById === user?.uid);
    return materials.filter((m) => allowedCourseIds.has(m.courseId));
  }, [isAdmin, materials, adminAcademyCourseIds, allowedCourseIds, user?.uid]);

  const permittedSubmissions = useMemo(() => {
    if (isAdmin) return submissions.filter((s) => adminAcademyCourseIds.has(s.courseId));
    return submissions.filter((s) => allowedCourseIds.has(s.courseId));
  }, [isAdmin, submissions, adminAcademyCourseIds, allowedCourseIds]);

  const permittedInteractions = useMemo(() => {
    if (isAdmin) return interactions;
    return interactions.filter((i) => allowedCourseIds.has(i.courseId));
  }, [isAdmin, interactions, allowedCourseIds]);

  const permittedLiveSessions = useMemo(() => {
    if (isAdmin) return liveSessions;
    return liveSessions.filter((s) => allowedCourseIds.has(s.courseId));
  }, [isAdmin, liveSessions, allowedCourseIds]);

  const permittedEnrolments = useMemo(() => {
    if (isAdmin) return enrolments;
    return enrolments.filter((e) => allowedCourseIds.has(e.courseId));
  }, [isAdmin, enrolments, allowedCourseIds]);

  const permittedSuggestions = useMemo(() => {
    if (isAdmin) return courseSuggestions;
    return courseSuggestions.filter((s) => allowedCourseIds.has(s.courseId));
  }, [isAdmin, courseSuggestions, allowedCourseIds]);

  // Admin-scoped academy courses vs Educator strictly assigned courses
  const academyCourses = useMemo(() => {
    if (!isAdmin) return filteredCourses;
    return courses.filter((c) => {
      if (!adminEducationAllowedAcademies.includes(c.serviceId)) return false;
      if (selectedAdminService !== 'all' && c.serviceId !== selectedAdminService) return false;
      return true;
    });
  }, [courses, isAdmin, filteredCourses, adminEducationAllowedAcademies, selectedAdminService]);

  const academyMaterials = useMemo(() => {
    if (!isAdmin) return permittedMaterials;
    const academyCourseIds = new Set(academyCourses.map((c) => c.id));
    return materials.filter((m) => academyCourseIds.has(m.courseId));
  }, [isAdmin, permittedMaterials, materials, academyCourses]);

  // Courses for CourseInteractionsTab (for educators, strictly assigned courses only)
  const educatorInteractionCourses = useMemo(() => {
    return filteredCourses;
  }, [filteredCourses]);

  const pendingApprovalsCount = useMemo(() => {
    const mCount = materials.filter((m) => m.approvalStatus === 'pending_approval').length;
    const gCount = submissions.filter((s) => s.gradeApprovalStatus === 'pending_approval').length;
    const rCount = interactions.filter((i) => i.replyApprovalStatus === 'pending_approval').length;
    const sCount = courseSuggestions.filter((s) => s.status === 'pending_approval').length;
    return mCount + gCount + rCount + sCount;
  }, [materials, submissions, interactions, courseSuggestions]);

  // Every hook must run before the early returns below, on every render (task 9.11).
  const [confirmingEnrolment, setConfirmingEnrolment] = useState<Enrolment | null>(null);

  if (authLoading) {
    return (
      <div className="py-24 text-center text-xs text-slate-500">
        <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2" />
        Checking management privileges...
      </div>
    );
  }

  if (!user || !canAccessConsole || accountSuspended) {
    return (
      <div className="py-24 max-w-md mx-auto px-4 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mx-auto border border-red-200">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">
          {accountSuspended ? 'Account Access Suspended' : 'Management Access Restricted'}
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          {accountSuspended
            ? 'Your staff management account is currently suspended and cannot access administrative workspaces. Contact the Overall Super Admin for reactivation.'
            : 'The Management Console is strictly reserved for authorized Sportech Education administrators and course educators.'}{' '}
          Account: <span className="text-slate-800 font-mono font-medium">{user?.email || 'Not logged in'}</span>
        </p>
        {!user ? (
          <button
            onClick={openAuthModal}
            className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider transition-all shadow-xs"
          >
            Sign In (Admin / Educator)
          </button>
        ) : (
          <button
            onClick={() => setCurrentView('home')}
            className="px-6 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs transition-colors"
          >
            Return to Homepage
          </button>
        )}
      </div>
    );
  }

  // Handle Seeding
  const handleSeedDatabase = async (force: boolean = false) => {
    if (!canPurgeDb && !hasPlatformAdminAccess(rbacCtx, 'sportech-education')) {
      setActionError('Access denied: Education Administrator privileges are required to synchronize core academies.');
      return;
    }
    setSeeding(true);
    setSeedResult(null);
    try {
      const res = await seedFirestoreDatabase(force);
      setSeedResult(res);
      await loadAllAdminData();
    } catch (err: any) {
      console.info('Seeding error:', err);
      setSeedResult({ success: false, message: getReadableErrorMessage(err, 'Starter content setup failed.') });
    } finally {
      setSeeding(false);
    }
  };

  // Handle Super Admin Database Purge
  const handlePurgeSeededData = () => {
    if (!canPurgeDb) {
      setActionError('Access denied: only the Overall Super Admin may purge pre-seeded data.');
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: 'Purge All Pre-Seeded & AI-Generated Content',
      message:
        'This removes all legacy demo profiles, sample articles, mock shop products, and pre-seeded marketing content and clears browser caches. Real content you added manually in Admin panels is preserved. Continue?',
      confirmLabel: 'Purge All Legacy Content',
      onConfirm: async () => {
        setConfirmProcessing(true);
        setPurging(true);
        setPurgeResult(null);
        try {
          const res = await purgeAllSeededDataFromFirestore();
          setPurgeResult(res);
          await loadAllAdminData();
        } catch (err: any) {
          console.info('Purge error:', err);
          setPurgeResult({
            success: false,
            message: getReadableErrorMessage(err, 'Failed to purge legacy seeded records.'),
          });
        } finally {
          setPurging(false);
          setConfirmProcessing(false);
          setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
        }
      },
    });
  };

  // Handle Course Form Submit
  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setCourseModalError(null);
    setActionError(null);
    setActionSuccess(null);

    const targetServiceId = (courseForm.serviceId as ServiceId) || 'code-academy';
    if (!isAdmin || accountSuspended || !hasAcademyAdminAccess(rbacCtx, targetServiceId)) {
      setCourseModalError('Access denied: you do not have Administrator permission to create or modify courses in this academy.');
      return;
    }

    if (!courseForm.title?.trim()) {
      setCourseModalError('Please enter a course title before saving.');
      return;
    }
    const chosenRows = formPlacements;
    if (chosenRows.length === 0 || chosenRows.some((row) => !row.category)) {
      setCourseModalError(chosenRows.length > 1 ? 'Please choose a category in every box, or press "Take off".' : 'Please choose a category for this course.');
      return;
    }
    const withoutSub = chosenRows.find((row) => row.subcategories.length === 0 && categories.find((c) => (c.name || '').toLowerCase() === row.category.toLowerCase())?.subcategories?.length);
    if (withoutSub) {
      setCourseModalError(`Please choose a subcategory in ${withoutSub.category}: who is this course for? Choose "All Education Levels" when it is for everyone.`);
      return;
    }

    setSavingCourse(true);
    try {
      const id = editingCourse ? editingCourse.id : `course_${Date.now()}`;
      const placed = placementFields(chosenRows);
      const finalCategory = placed.category;
      const finalSubcategoryName = placed.subcategory;
      const resolvedSubcategoryId = placed.subcategoryId;

      const courseYear = (courseForm.year || 'Year 1').trim() || 'Year 1';
      const courseSemester = (courseForm.semester || 'Semester 1').trim() || 'Semester 1';

      const existingUnits = courseLessonsMap[id] || [];
      const computedLessonCount = editingCourse
        ? (courseForm.lessonCount ?? existingUnits.length)
        : courseUnitsToCreate.length;

      const typedPrices = editingCourse && typedModulePrices(editingCourse);
      const normalizedUgx = courseForm.isFree
        ? 0
        : typedPrices
        ? [...typedPrices.values()].reduce((a, b) => a + b, 0)
        : Math.max(0, Math.round(Number(courseForm.priceUgx) || 0));
      const normalizedIsFree = Boolean(courseForm.isFree) || normalizedUgx === 0;
      const activeRate = courseForm.exchangeRateUgxPerUsd || forexRateData.ugxPerUsd;
      const normalizedUsd = normalizedIsFree
        ? 0
        : convertUgxToUsd(normalizedUgx, activeRate);

      const normalizedCourseOutcomes = normalizeSpecLines(
        courseForm.learningOutcomes?.length
          ? courseForm.learningOutcomes
          : courseForm.learningObjectives
      );
      const courseToSave: Course = {
        id,
        title: courseForm.title.trim(),
        slug: courseForm.title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        serviceId: (courseForm.serviceId as ServiceId) || 'code-academy',
        ...placed,
        year: courseYear,
        semester: courseSemester,
        description: courseForm.description || '',
        learningObjectives: normalizedCourseOutcomes,
        learningOutcomes: normalizedCourseOutcomes,
        competences: normalizeSpecLines(courseForm.competences),
        learningTools: normalizeSpecLines(courseForm.learningTools),
        pedagogicalMethods: normalizeSpecLines(courseForm.pedagogicalMethods),
        assessmentCriteria: normalizeSpecLines(courseForm.assessmentCriteria),
        qualityWatchpoints: normalizeSpecLines(courseForm.qualityWatchpoints),
        level: isInformal(placed) && courseForm.level === 'All Levels' ? 'Beginner' : courseForm.level || 'Beginner',
        duration: courseForm.duration || '',
        prerequisites:
          courseForm.prerequisites ||
          normalizeSpecLines((courseForm as any).prerequisitesList).join('; ') ||
          '',
        deliveryMode: courseForm.deliveryMode || 'Online Self-Paced',
        thumbnail: (courseForm.thumbnail && courseForm.thumbnail.trim()) || '',
        publicationStatus: courseForm.publicationStatus || 'published',
        instructorId: courseForm.instructorId,
        instructorName: courseForm.instructorName || '',
        instructorRole: courseForm.instructorRole || 'Course Lead Instructor',
        instructorEmail: courseForm.instructorEmail,
        lessonCount: computedLessonCount,
        isFree: normalizedIsFree,
        includedInTrial: normalizedIsFree ? false : Boolean(courseForm.includedInTrial),
        priceUgx: normalizedUgx,
        priceUsd: normalizedUsd,
        exchangeRateUgxPerUsd: activeRate,
        exchangeRateUpdatedAt: courseForm.exchangeRateUpdatedAt || forexRateData.updatedAt,
      };

      courseToSave.sportId = (courseForm.sportId && typeof courseForm.sportId === 'string' && courseForm.sportId.trim() !== '')
        ? courseForm.sportId.trim()
        : 'all-sports';

      await educationService.saveCourse(courseToSave);

      // Sync category/subcategory onto existing units and materials if editing a course
      if (editingCourse) {
        const unitsToSync = courseLessonsMap[id] || [];
        if (unitsToSync.length > 0) {
          await Promise.all(
            unitsToSync.map((u) =>
              educationService.saveLesson(id, {
                ...u,
                category: finalCategory,
                subcategory: finalSubcategoryName || undefined,
                subcategoryId: resolvedSubcategoryId || undefined,
                year: u.year || courseYear,
                semester: u.semester || courseSemester,
              })
            )
          );
        }
        const matsToSync = materials.filter((m) => m.courseId === id);
        if (matsToSync.length > 0) {
          await Promise.all(
            matsToSync.map((m) =>
              educationService.saveLearningMaterial({
                ...m,
                category: finalCategory,
                subcategory: finalSubcategoryName || undefined,
                subcategoryId: resolvedSubcategoryId || undefined,
                year: m.year || courseYear,
                semester: m.semester || courseSemester,
              })
            )
          );
        }
      }

      // If new course and units were specified in the units builder, save them to Firestore with their Year & Semester!
      if (!editingCourse && courseUnitsToCreate.length > 0) {
        const defaultSplits = computeEqualPercentages(courseUnitsToCreate.length);
        const newModules: CourseModule[] = [];
        for (let i = 0; i < courseUnitsToCreate.length; i++) {
          const u = courseUnitsToCreate[i];
          const unitId = `lesson_${id}_${i + 1}`;
          const lesson: Lesson = {
            id: unitId,
            courseId: id,
            category: finalCategory,
            subcategory: finalSubcategoryName || undefined,
            subcategoryId: resolvedSubcategoryId || undefined,
            year: (u.year || courseYear).trim() || 'Year 1',
            semester: (u.semester || courseSemester).trim() || 'Semester 1',
            title: u.title || `Module ${i + 1}`,
            description: '',
            content: u.content || '',
            contentType: u.contentType || 'article',
            sortOrder: i + 1,
            estimatedDuration: u.duration || '',
            keyTakeaways: u.keyTakeaways || [],
            learningOutcomes: normalizeSpecLines(u.learningOutcomes),
            competences: normalizeSpecLines(u.competences),
            learningTools: normalizeSpecLines(u.learningTools),
            pedagogicalMethods: normalizeSpecLines(u.pedagogicalMethods),
            assessmentCriteria: normalizeSpecLines(u.assessmentCriteria),
            prerequisites: normalizeSpecLines(u.prerequisites),
            qualityWatchpoints: normalizeSpecLines(u.qualityWatchpoints),
            feePercentage: typeof u.feePercentage === 'number'
              ? clampPercentage(u.feePercentage)
              : defaultSplits[i],
            publicationStatus: 'published',
            instructorId: u.instructorId || courseForm.instructorId,
            instructorName: u.instructorName || courseForm.instructorName || '',
            instructorRole: u.instructorRole || courseForm.instructorRole || 'Module Instructor',
            instructorEmail: u.instructorEmail || courseForm.instructorEmail,
            topics: u.topics || [],
          };
          await educationService.saveLesson(id, lesson);
          newModules.push({ id: `m${i + 1}`, title: lesson.title, year: lesson.year!, semester: lesson.semester!, direct: true });
        }
        // Each of them is a module with topics. The owner can give it sub-modules later.
        const newUnits = newModules.map((m, i) => ({ id: `lesson_${id}_${i + 1}`, moduleId: m.id }) as Lesson);
        const withModules = { modules: newModules };
        await educationService.saveCourseStructure(id, orderedModules(withModules), unitsInOrder(newUnits, withModules));
      }

      setCourseModalOpen(false);
      setEditingCourse(null);
      setCourseUnitsToCreate([]);
      setExpandedCourseLessons((prev) => ({ ...prev, [id]: true }));
      setActionSuccess(`Course "${courseToSave.title}" saved successfully!`);
      setTimeout(() => setActionSuccess(null), 5000);
      await loadAllAdminData();
    } catch (err) {
      console.info('Error saving course:', err);
      const friendlyMsg = getReadableErrorMessage(err, 'Failed to save course. Please verify required fields and try again.');
      setCourseModalError(friendlyMsg);
      setActionError(friendlyMsg);
    } finally {
      setSavingCourse(false);
    }
  };

  // Handle Course Delete
  const handleDeleteCourse = (courseId: string) => {
    const targetCourse = courses.find(c => c.id === courseId);
    if (!isAdmin || accountSuspended || (targetCourse && !hasAcademyAdminAccess(rbacCtx, targetCourse.serviceId)) || !hasPlatformAdminAccess(rbacCtx, 'sportech-education')) {
      setActionError('Access denied: insufficient Administrator permissions to delete this course.');
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Course',
      message: `Are you sure you want to delete "${targetCourse?.title || 'this course'}"? This will permanently remove the course and its syllabus modules.`,
      confirmLabel: 'Delete Course',
      onConfirm: async () => {
        setConfirmProcessing(true);
        setActionError(null);
        try {
          await educationService.deleteCourse(courseId);
          setActionSuccess('Course deleted successfully.');
          setTimeout(() => setActionSuccess(null), 4000);
          await loadAllAdminData();
          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
          console.info('Error deleting course:', err);
          setActionError(getReadableErrorMessage(err, 'Failed to delete the course.'));
        } finally {
          setConfirmProcessing(false);
        }
      },
    });
  };

  // Category & Subcategory Helpers & CRUD
  const openCreateCategoryModal = (preselectCat?: CourseCategory | null) => {
    setCategoryModalError(null);
    setNewSubcategoryName('');
    setNewSubcategoryDesc('');
    if (preselectCat) {
      setEditingCategory(preselectCat);
      setSelectedModalSubPreview(preselectCat.subcategories?.[0]?.name || '');
      setCategoryForm({
        ...preselectCat,
        serviceId: resolveCategoryApp(preselectCat),
        subcategories: Array.isArray(preselectCat.subcategories) ? [...preselectCat.subcategories] : [],
      });
    } else {
      setEditingCategory(null);
      setSelectedModalSubPreview('');
      setCategoryForm({
        name: '',
        description: '',
        icon: 'BookOpen',
        color: 'teal',
        serviceId: 'all',
        subcategories: [],
      });
    }
    setCategoryModalOpen(true);
  };

  const openEditCategoryModal = (cat: CourseCategory) => {
    setEditingCategory(cat);
    setCategoryModalError(null);
    setNewSubcategoryName('');
    setNewSubcategoryDesc('');
    setSelectedModalSubPreview(cat.subcategories?.[0]?.name || '');
    setCategoryForm({
      ...cat,
      serviceId: resolveCategoryApp(cat),
      subcategories: Array.isArray(cat.subcategories) ? [...cat.subcategories] : [],
    });
    setCategoryModalOpen(true);
  };

  const handleAddSubcategoryDraft = () => {
    const trimmed = newSubcategoryName.trim();
    if (!trimmed) return;
    const currentSubs = categoryForm.subcategories || [];
    if (currentSubs.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) {
      setCategoryModalError(`Subcategory "${trimmed}" is already in the dropdown list.`);
      return;
    }
    setCategoryModalError(null);
    const newSub: CourseSubcategory = {
      id: `sub_${Date.now().toString(36)}_${trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 18)}`,
      name: trimmed,
      slug: trimmed.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      description: newSubcategoryDesc.trim() || undefined,
      sortOrder: currentSubs.length + 1,
    };
    setCategoryForm((prev) => ({
      ...prev,
      subcategories: [...(prev.subcategories || []), newSub],
    }));
    setSelectedModalSubPreview(newSub.name);
    setNewSubcategoryName('');
    setNewSubcategoryDesc('');
  };

  /** The categories chosen in the course form. Rows without a category are kept while the form is open. */
  const formPlacements = courseForm.placements ?? coursePlacements(courseForm);
  const setFormPlacements = (placements: CoursePlacement[]) => setCourseForm((prev) => ({ ...prev, placements }));

  // From the course form: a new subcategory joins the list of its category right away
  const addSubcategoryFromCourseForm = async (cat: CourseCategory, name: string): Promise<CourseSubcategory | null> => {
    const newSub: CourseSubcategory = {
      id: `sub_${Date.now().toString(36)}_${name.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 18)}`,
      name,
      slug: name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || `sub-${Date.now().toString(36)}`,
      sortOrder: (cat.subcategories || []).length + 1,
    };
    try {
      const updatedCat: CourseCategory = { ...cat, subcategories: [...(cat.subcategories || []), newSub] };
      await educationService.saveCategory(updatedCat);
      setCategories((prev) => prev.map((c) => (c.id === cat.id ? updatedCat : c)));
      return newSub;
    } catch (err) {
      setCourseModalError(getReadableErrorMessage(err, 'The subcategory was not added. Please try again.'));
      return null;
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || accountSuspended || !hasPlatformAdminAccess(rbacCtx, 'sportech-education')) {
      setCategoryModalError('Access denied: Education Administrator privileges are required to modify categories.');
      return;
    }
    const trimmedName = (categoryForm.name || '').trim();
    if (!trimmedName) {
      setCategoryModalError('Please enter a major category name.');
      return;
    }

    const duplicateCat = categories.find(
      (c) =>
        (c.name || '').trim().toLowerCase() === trimmedName.toLowerCase() &&
        c.id !== editingCategory?.id
    );
    if (duplicateCat) {
      setCategoryModalError(`A category named "${duplicateCat.name}" already exists. Edit it instead.`);
      return;
    }

    setCategoryModalError(null);
    setSavingCategory(true);
    try {
      const slugBase = trimmedName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '');
      let catId =
        editingCategory?.id ||
        (slugBase ? `cat-${slugBase}` : `cat-${Date.now().toString(36)}`);
      if (!editingCategory && categories.some((c) => c.id === catId)) {
        catId = `${catId}-${Date.now().toString(36)}`;
      }

      // Include any pending typed subcategory that wasn't clicked with "+ Add" yet
      const draftSubs = [...(categoryForm.subcategories || [])];
      if (newSubcategoryName.trim() && !draftSubs.some((s) => s.name.toLowerCase() === newSubcategoryName.trim().toLowerCase())) {
        const pendingName = newSubcategoryName.trim();
        draftSubs.push({
          id: `sub_${Date.now().toString(36)}_${pendingName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 18)}`,
          name: pendingName,
          slug: pendingName.toLowerCase().replace(/[^a-z0-9]+/g, '-') || `sub-${Date.now().toString(36)}`,
          description: newSubcategoryDesc.trim() || undefined,
          sortOrder: draftSubs.length + 1,
        });
      }

      const normalizedSubs: CourseSubcategory[] = draftSubs.map((s, idx) => ({
        ...s,
        name: s.name.trim(),
        slug: (s.name.trim()).toLowerCase().replace(/[^a-z0-9]+/g, '-') || `sub-${idx + 1}`,
        sortOrder: idx + 1,
      }));

      const savedCat: CourseCategory = {
        id: catId,
        name: trimmedName,
        slug: slugBase || catId,
        description: categoryForm.description?.trim() || `Specialized educational curriculum track in ${trimmedName}.`,
        ...academyScope(categoryAcademies(categoryForm)),
        icon: categoryForm.icon || 'BookOpen',
        color: categoryForm.color || 'teal',
        sortOrder: editingCategory?.sortOrder ?? categories.length + 1,
        subcategories: normalizedSubs,
      };
      await educationService.saveCategory(savedCat);

      // Courses follow a new name of the category or of a subcategory
      if (editingCategory) {
        await Promise.all(coursesToRename(editingCategory, savedCat, courses).map((c) => educationService.saveCourse(c)));
      }
      // Opened from the course form: the form follows too
      if (courseModalOpen) {
        setCourseForm((prev) => {
          const rows = prev.placements ?? coursePlacements(prev);
          if (editingCategory) return { ...prev, placements: renamePlacements(rows, editingCategory, savedCat) ?? rows };
          if (prev.serviceId && !categoryInAcademy(savedCat, prev.serviceId)) return prev;
          const added = { category: savedCat.name, subcategories: [] };
          const empty = rows.findIndex((row) => !row.category);
          return { ...prev, placements: empty >= 0 ? rows.map((row, i) => (i === empty ? added : row)) : [...rows, added] };
        });
      }

      setCategoryModalOpen(false);
      setEditingCategory(null);
      setNewSubcategoryName('');
      setNewSubcategoryDesc('');
      setSelectedModalSubPreview('');
      setCategoryForm({
        name: '',
        description: '',
        icon: 'BookOpen',
        color: 'teal',
        serviceId: 'all',
        subcategories: [],
      });
      setActionSuccess(
        normalizedSubs.length > 0
          ? `Category "${savedCat.name}" saved with ${normalizedSubs.length} subcategories in its dropdown list!`
          : `Category "${savedCat.name}" saved successfully!`
      );
      setTimeout(() => setActionSuccess(null), 4000);
      await loadAllAdminData();
    } catch (err) {
      console.info('Error saving category:', err);
      setCategoryModalError(getReadableErrorMessage(err, 'Failed to save category.'));
    } finally {
      setSavingCategory(false);
    }
  };

  const handleDeleteCategory = (catId: string) => {
    if (!isAdmin || accountSuspended || !hasPlatformAdminAccess(rbacCtx, 'sportech-education')) {
      setActionError('Access denied: Education Administrator privileges are required to delete categories.');
      return;
    }
    const cat = categories.find(c => c.id === catId);
    const linkedCount = cat
      ? courses.filter((c) => courseInCategory(c, cat.name)).length
      : 0;
    setConfirmDialog({
      isOpen: true,
      title: 'Delete Category',
      message:
        linkedCount > 0
          ? `Are you sure you want to delete the category "${cat?.name || catId}"? ${linkedCount} existing ${
              linkedCount === 1 ? 'course currently references' : 'courses currently reference'
            } this category — those courses will remain intact.`
          : `Are you sure you want to delete the category "${cat?.name || catId}"? Existing courses will remain intact.`,
      confirmLabel: 'Delete Category',
      onConfirm: async () => {
        setConfirmProcessing(true);
        setActionError(null);
        try {
          await educationService.deleteCategory(catId);
          if (editingCategory?.id === catId) {
            setCategoryModalOpen(false);
            setEditingCategory(null);
          }
          if (cat && !editingCourse) {
            setCourseForm((prev) => ({ ...prev, placements: (prev.placements ?? coursePlacements(prev)).filter((row) => row.category.toLowerCase() !== cat.name.toLowerCase()) }));
          }
          setActionSuccess('Category deleted successfully.');
          setTimeout(() => setActionSuccess(null), 4000);
          await loadAllAdminData();
          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
          console.info('Error deleting category:', err);
          setActionError(getReadableErrorMessage(err, 'Failed to delete category.'));
        } finally {
          setConfirmProcessing(false);
        }
      },
    });
  };

  // Course Units CRUD with Senior Educational Content Developer capabilities
  /** Saves modules and order, and shows the result at once. Throws when it could not be saved. */
  const storeStructure = async (course: Course, modules: CourseModule[], units: Lesson[]) => {
    if (!isAdmin || accountSuspended || !hasAcademyAdminAccess(rbacCtx, course.serviceId)) {
      throw new Error('You cannot change courses of this academy.');
    }
    const prices = typedModulePrices({ modules });
    const next: Course = { ...course, modules, ...(prices && !course.isFree ? { priceUgx: [...prices.values()].reduce((a, b) => a + b, 0) } : {}) };
    const placed = units.map((u) => {
      const m = modules.find((x) => x.id === u.moduleId);
      return m ? { ...u, year: m.year, semester: m.semester } : { ...u, moduleId: undefined };
    });
    const inOrder = unitsInOrder(placed, next).map((u, i) => ({ ...u, sortOrder: i + 1 }));
    await educationService.saveCourseStructure(course.id, orderedModules(next), inOrder);
    setCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, modules: orderedModules(next), priceUgx: next.priceUgx } : c)));
    setCourseLessonsMap((prev) => ({ ...prev, [course.id]: inOrder }));
    return { ...next, modules: orderedModules(next) };
  };

  /** Adds or changes a module. A new module with topics only opens at once, ready for its topics. */
  const saveModule = async (course: Course, module: CourseModule) => {
    const list = orderedModules(course);
    const isNew = !list.some((m) => m.id === module.id);
    let units = courseLessonsMap[course.id] || [];
    const own = units.filter((u) => u.moduleId === module.id);
    if (module.direct && own.length > 1) throw new Error('This module has more than one sub-module.');
    if (module.direct && own[0] && own[0].title !== module.title) {
      const renamed = { ...own[0], title: module.title };
      await educationService.saveLesson(course.id, renamed);
      units = units.map((u) => (u.id === renamed.id ? renamed : u));
    }
    const saved = await storeStructure(course, isNew ? [...list, module] : list.map((m) => (m.id === module.id ? module : m)), units);
    if (isNew && module.direct) handleOpenAddUnit(saved, module.id);
  };

  const saveModulePrices = async (course: Course, prices: Record<string, number>) => {
    if (!isAdmin || accountSuspended || !hasAcademyAdminAccess(rbacCtx, course.serviceId)) {
      throw new Error('You cannot change courses of this academy.');
    }
    const priceUgx = await educationService.saveModulePrices(course.id, prices);
    setCourses((prev) => prev.map((c) => (c.id === course.id ? { ...c, isFree: false, priceUgx, modules: (c.modules || []).map((m) => ({ ...m, priceUgx: prices[m.id] })) } : c)));
    setActionSuccess(`Prices saved. The whole course "${course.title}" costs ${formatUgx(priceUgx)}.`);
    setTimeout(() => setActionSuccess(null), 5000);
  };

  const saveStructure = async (course: Course, modules: CourseModule[], units: Lesson[]) => {
    setSavingStructure(true);
    setActionError(null);
    try {
      await storeStructure(course, modules, units);
    } catch (err) {
      setActionError(getReadableErrorMessage(err, 'The new order could not be saved. Please try again.'));
    } finally {
      setSavingStructure(false);
    }
  };

  const handleDeleteModule = (course: Course, group: ModuleUnitGroup) => {
    const module = group.module;
    if (!module) return;
    const count = group.units.length;
    if (group.direct && count > 0) {
      const unit = group.units[0].unit;
      const topics = unit.topics?.length || 0;
      setConfirmDialog({
        isOpen: true,
        title: `Delete Module ${group.number}`,
        message: `Delete the module "${module.title}" with everything in it (${topics} ${topics === 1 ? 'topic' : 'topics'})? This cannot be undone.`,
        confirmLabel: 'Delete Module',
        onConfirm: async () => {
          setConfirmProcessing(true);
          setActionError(null);
          try {
            await educationService.deleteLesson(course.id, unit.id);
            const left = (courseLessonsMap[course.id] || []).filter((u) => u.id !== unit.id);
            const saved = await storeStructure(course, orderedModules(course).filter((m) => m.id !== module.id), left);
            await educationService.saveCourse({ ...saved, lessonCount: left.length });
          } catch (err) {
            setActionError(getReadableErrorMessage(err, 'The module could not be deleted. Please try again.'));
          } finally {
            setConfirmProcessing(false);
            setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
          }
        },
      });
      return;
    }
    setConfirmDialog({
      isOpen: true,
      title: `Delete Module ${group.number}`,
      message:
        count > 0
          ? `Delete the module "${module.title}"? Its ${count} ${count === 1 ? 'sub-module is' : 'sub-modules are'} not deleted. You find ${count === 1 ? 'it' : 'them'} under "Not in a module" and can put ${count === 1 ? 'it' : 'them'} in another module.`
          : `Delete the module "${module.title}"? It has no sub-modules.`,
      confirmLabel: 'Delete Module',
      onConfirm: async () => {
        setConfirmProcessing(true);
        await saveStructure(course, orderedModules(course).filter((m) => m.id !== module.id), courseLessonsMap[course.id] || []);
        setConfirmProcessing(false);
        setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
      },
    });
  };

  const handleOpenAddUnit = (course: Course, moduleId?: string) => {
    if (!isAdmin || !hasAcademyAdminAccess(rbacCtx, course.serviceId)) {
      setActionError('Access denied: insufficient academy privileges to add modules to this course.');
      return;
    }
    setNewUnitModuleId(moduleId);
    setTargetCourseForUnit(course);
    setEditingUnit(null);
    setUnitModalOpen(true);
  };

  const handleOpenEditUnit = (course: Course, unit: Lesson) => {
    if (!isAdmin || !hasAcademyAdminAccess(rbacCtx, course.serviceId)) {
      setActionError('Access denied: insufficient academy privileges to edit modules in this course.');
      return;
    }
    setTargetCourseForUnit(course);
    setEditingUnit(unit);
    setUnitModalOpen(true);
  };

  const handleSaveUnitFromModal = async (updatedLesson: Lesson) => {
    if (!targetCourseForUnit) return;
    if (!isAdmin || accountSuspended || !hasAcademyAdminAccess(rbacCtx, targetCourseForUnit.serviceId)) {
      throw new Error('You cannot edit modules of this academy.');
    }
    setActionError(null);
    try {
      const enrichedLesson: Lesson = {
        ...updatedLesson,
        category: updatedLesson.category || targetCourseForUnit.category,
        subcategory: updatedLesson.subcategory || targetCourseForUnit.subcategory,
        subcategoryId: updatedLesson.subcategoryId || targetCourseForUnit.subcategoryId,
      };
      await educationService.saveLesson(targetCourseForUnit.id, enrichedLesson);

      const existingUnits = courseLessonsMap[targetCourseForUnit.id] || [];
      const isExisting = existingUnits.some(u => u.id === enrichedLesson.id);
      const updatedUnits = isExisting
        ? existingUnits.map(u => u.id === enrichedLesson.id ? enrichedLesson : u)
        : [...existingUnits, enrichedLesson];

      // Keeps the order and the numbers right: a new sub-module goes last in its module.
      const saved = await storeStructure(
        targetCourseForUnit,
        orderedModules(targetCourseForUnit).map((m) => (m.direct && m.id === enrichedLesson.moduleId ? { ...m, title: enrichedLesson.title } : m)),
        updatedUnits
      );

      // Update course lesson count if new unit added
      if (!isExisting) {
        await educationService.saveCourse({
          ...saved,
          lessonCount: updatedUnits.length,
        });
      }

      setUnitModalOpen(false);
      setEditingUnit(null);
      setTargetCourseForUnit(null);
      setActionSuccess(`"${updatedLesson.title}" is saved.`);
      setTimeout(() => setActionSuccess(null), 4000);
      await loadAllAdminData();
    } catch (err) {
      console.info('Error saving unit content:', err);
      // The window stays open and shows the problem, so nothing that was typed is lost.
      throw err;
    }
  };

  const handleDeleteUnit = (courseId: string, unitId: string) => {
    const targetCourse = courses.find(c => c.id === courseId);
    if (!isAdmin || accountSuspended || (targetCourse && !hasAcademyAdminAccess(rbacCtx, targetCourse.serviceId)) || !hasPlatformAdminAccess(rbacCtx, 'sportech-education')) {
      setActionError('Access denied: insufficient academy privileges to delete this module.');
      return;
    }
    const word = partWord(targetCourse);
    setConfirmDialog({
      isOpen: true,
      title: `Delete ${word}`,
      message: `Are you sure you want to delete this ${word}? This action cannot be undone.`,
      confirmLabel: `Delete ${word}`,
      onConfirm: async () => {
        setConfirmProcessing(true);
        setActionError(null);
        try {
          await educationService.deleteLesson(courseId, unitId);
          if (targetCourse) {
            const remaining = (courseLessonsMap[courseId] || []).filter(u => u.id !== unitId);
            await educationService.saveCourse({
              ...targetCourse,
              lessonCount: remaining.length,
            });
          }
          setActionSuccess(`The ${word} is deleted.`);
          setTimeout(() => setActionSuccess(null), 4000);
          await loadAllAdminData();
          setConfirmDialog(prev => ({ ...prev, isOpen: false }));
        } catch (err) {
          console.info('Error deleting unit:', err);
          setActionError(getReadableErrorMessage(err, 'Failed to delete module.'));
        } finally {
          setConfirmProcessing(false);
        }
      },
    });
  };

  /** "2 modules" for the sub-modules of an order, which always holds whole modules. */
  const moduleCountText = (courseId: string, unitIds: string[] = []): string => {
    const units = courseLessonsMap[courseId] || [];
    if (units.length === 0) return `${unitIds.length} parts`;
    const n = payableModules(units, courses.find((c) => c.id === courseId)).filter((m) => m.units.some((u) => unitIds.includes(u.id))).length;
    return `${n} module${n === 1 ? '' : 's'}`;
  };

  const handleSplitCourseUnitFeesEqually = async (course: Course) => {
    if (!isAdmin || accountSuspended || !hasAcademyAdminAccess(rbacCtx, course.serviceId)) {
      setActionError('Access denied: insufficient academy privileges to adjust course fee divisions.');
      return;
    }
    const units = courseLessonsMap[course.id] || [];
    if (units.length === 0) return;
    const splits = computeEqualPercentages(units.length);
    setActionError(null);
    try {
      const updatedUnits = units.map((u, idx) => ({
        ...u,
        feePercentage: splits[idx],
      }));
      await Promise.all(updatedUnits.map((u) => educationService.saveLesson(course.id, u)));
      setCourseLessonsMap((prev) => ({
        ...prev,
        [course.id]: updatedUnits,
      }));
      setActionSuccess(
        `Course fee for "${course.title}" split equally across ${units.length} module${units.length === 1 ? '' : 's'} (100% total).`
      );
      setTimeout(() => setActionSuccess(null), 4000);
    } catch (err) {
      console.info('Error splitting course unit fee percentages:', err);
      setActionError(getReadableErrorMessage(err, 'Failed to divide course fee across modules.'));
    }
  };

  // Handle Sport Update
  const handleSaveSport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || accountSuspended || !hasPlatformAdminAccess(rbacCtx, 'sportech-education')) {
      setSportModalError('Access denied: Education Administrator privileges are required to edit sports tracks.');
      return;
    }
    if (!editingSport) return;
    if (!editingSport.description?.trim()) {
      setSportModalError('Please enter a description for this sport curriculum.');
      return;
    }
    setSportModalError(null);
    setSavingSport(true);
    try {
      await educationService.saveSport(editingSport);
      setSportModalOpen(false);
      setEditingSport(null);
      setActionSuccess(`Sport "${editingSport.name}" curriculum updated successfully!`);
      setTimeout(() => setActionSuccess(null), 4000);
      await loadAllAdminData();
    } catch (err) {
      console.info('Error updating sport:', err);
      setSportModalError(getReadableErrorMessage(err, 'Failed to update sport details.'));
    } finally {
      setSavingSport(false);
    }
  };

  // Handle Enquiry Status Update
  const handleUpdateEnquiryStatus = async (id: string, status: Enquiry['status']) => {
    if (!isAdmin || accountSuspended) {
      setActionError('Access denied: Administrator privileges are required to update enquiry statuses.');
      return;
    }
    setActionError(null);
    try {
      await educationService.updateEnquiryStatus(id, status);
      setActionSuccess(`Enquiry status updated to "${status}".`);
      setTimeout(() => setActionSuccess(null), 4000);
      await loadAllAdminData();
    } catch (err) {
      console.info('Error updating enquiry status:', err);
      setActionError(getReadableErrorMessage(err, 'Failed to update enquiry status.'));
    }
  };

  const filteredCategories = selectedAdminService === 'all'
    ? categories
    : categories.filter((c) => {
        return categoryInAcademy(c, selectedAdminService);
      });

  const learnerName = (uid: string): string => {
    const u = allUsers.find((x) => x.uid === uid);
    return [u?.displayName, u?.email].filter(Boolean).join(', ') || uid;
  };

  /** Learners who wait for their payment to be confirmed, in every academy that this administrator sees. */
  const waitingEnrolments = enrolments.filter((e) => e.status !== 'cancelled' && waitingRequest(e));

  const filteredEnrolments = selectedAdminService === 'all'
    ? enrolments
    : enrolments.filter((e) => e.serviceId === selectedAdminService);

  const filteredEnquiries = selectedAdminService === 'all'
    ? enquiries
    : enquiries.filter((e) => e.serviceId === selectedAdminService);

  const getServiceLabel = (service: ServiceId | 'all') => {
    switch (service) {
      case 'code-academy': return 'Sportech Code Academy';
      case 'athlete-education': return 'Sportech Athlete Academy';
      case 'coach-education': return 'Sportech Coaches Academy';
      case 'referees-academy': return 'Sportech Referees Academy';
      case 'all': return 'Global All-Service Overview';
    }
  };

  // Plain computation, not useMemo: this runs after the early returns above (loading /
  // access-restricted screens), and a hook here crashed the page when those screens
  // appeared (React error #300). filteredEnquiries is rebuilt every render anyway.
  const platformScopedEnquiries = (() => {
    if (!isAdmin || effectiveAdminPlatform === 'sportech-education') {
      // Questions about Education as a whole belong to every academy: they show whichever one is chosen.
      const inScope = enquiries.filter((e) => e.serviceId === 'sportech-education' || filteredEnquiries.includes(e));
      return inScope.filter(
        (e) =>
          e.serviceId !== 'sportech-innovations' &&
          e.serviceId !== 'innovations' &&
          !e.serviceId.startsWith('svc-')
      );
    }
    if (effectiveAdminPlatform === 'sportech-innovations') {
      return enquiries.filter(
        (e) =>
          e.serviceId === 'sportech-innovations' ||
          e.serviceId === 'innovations' ||
          e.serviceId === 'general'
      );
    }
    return enquiries.filter(
      (e) =>
        e.serviceId === effectiveAdminPlatform ||
        (activePlatformMeta.label &&
          e.subject?.toLowerCase().includes(activePlatformMeta.label.toLowerCase()))
    );
  })();

  const newEnquiriesCount = platformScopedEnquiries.filter((e) => e.status === 'new').length;
  /** Questions of learners without an answer, in the chosen academy (as on the page itself). */
  const openQuestionsCount = interactions.filter(
    (i) => i.status === 'open' && i.type !== 'praise' && (selectedAdminService === 'all' || i.serviceId === selectedAdminService)
  ).length;

  const platformEnquiriesScopeLabel =
    isAdmin && effectiveAdminPlatform === 'sportech-innovations'
      ? 'Sportech Innovations'
      : isAdmin && effectiveAdminPlatform !== 'sportech-education'
      ? activePlatformMeta.label
      : getServiceLabel(selectedAdminService);

  const innovationsCopyBranding = getCachedSiteContent().innovations || DEFAULT_INNOVATIONS_PAGE_CONTENT;

  /* ADMIN PLATFORM CONSOLE SWITCHER BAR */
  const platformSwitcher = isAdmin && (
        <div className="p-4 bg-slate-900 text-white rounded-2xl border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Active Platform Console:
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white/10 text-white font-bold text-xs border border-white/15 flex items-center gap-1.5">
              <span
                className={`w-2 h-2 rounded-full ${
                  effectiveAdminPlatform === 'sportech-innovations'
                    ? 'bg-rose-400'
                    : effectiveAdminPlatform === 'sportech-education'
                    ? 'bg-blue-400'
                    : effectiveAdminPlatform === 'sportech-podcast'
                    ? 'bg-indigo-400'
                    : effectiveAdminPlatform === 'sportech-shop' || effectiveAdminPlatform === 'sportech-fitness'
                    ? 'bg-sky-400'
                    : 'bg-emerald-400'
                }`}
              />
              {activePlatformMeta.label}
            </span>
          </div>

          {allowedAdminPlatforms.length > 1 ? (
            <div className="flex items-center gap-1.5 flex-wrap w-full md:w-auto pb-0.5 md:pb-0">
              {adminPlatformOptions
                .filter((p) => allowedAdminPlatforms.includes(p.id))
                .map((p) => {
                  const isCurrent = effectiveAdminPlatform === p.id;
                  const activeBg =
                    p.id === 'sportech-innovations'
                      ? 'bg-rose-600 text-white'
                      : p.id === 'sportech-education'
                      ? 'bg-blue-600 text-white'
                      : p.id === 'sportech-podcast'
                      ? 'bg-indigo-600 text-white'
                      : p.id === 'sportech-shop' || p.id === 'sportech-fitness'
                      ? 'bg-[#245BFF] text-white'
                      : 'bg-emerald-600 text-white';
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => handleSwitchAdminPlatform(p.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                        isCurrent
                          ? `${activeBg} shadow-xs`
                          : 'bg-slate-800 text-slate-300 border border-slate-700 hover:bg-slate-700 hover:text-white'
                      }`}
                    >
                      {p.label}
                    </button>
                  );
                })}
            </div>
          ) : (
            <span className="px-2.5 py-1 rounded-lg text-[10px] font-bold uppercase tracking-wider bg-slate-800 text-slate-300 border border-slate-700 flex items-center gap-1.5">
              <Lock className="w-3 h-3 text-slate-400" />
              <span>Assigned Platform Scope</span>
            </span>
          )}
        </div>
  );

  // The Monitoring Centre is a page of its own, without the tools of the services.
  if (isAdmin && canAccessConsole && !accountSuspended && effectiveAdminPlatform === MONITORING_PLATFORM && mayMonitor && activeTab !== 'admin-accounts') {
    return <MonitoringCentre switcher={allowedAdminPlatforms.length > 1 ? platformSwitcher : undefined} />;
  }

  return (
    <div className="space-y-6 sm:space-y-8 pb-20 sm:pb-24 max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 pt-5 sm:pt-8 bg-white text-slate-900">

      {/* Action Success Notification Banner */}
      {actionSuccess && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-start justify-between gap-3 shadow-xs animate-in fade-in">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <span className="font-bold block text-sm text-emerald-950">Action Completed</span>
              <p className="text-xs text-emerald-800 mt-0.5 leading-relaxed">{actionSuccess}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActionSuccess(null)}
            className="p-1 text-emerald-600 hover:text-emerald-900 rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer"
            title="Dismiss success message"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Banner with Official App Branding */}
      <div className={`flex flex-col md:flex-row items-start md:items-center justify-between gap-5 sm:gap-6 rounded-3xl bg-white border border-stone-200/90 shadow-xs ${isAdmin ? 'p-4 sm:p-8' : 'p-4 sm:p-6'}`}>
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5 min-w-0 flex-1 w-full">
          {isAdmin && effectiveAdminPlatform === 'sportech-innovations' ? (
            <div className="w-36 sm:w-44 shrink-0 flex flex-col items-center text-center">
              <SportechInnovationsLogo variant="light" size="md" showBorder={false} />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
                Parent Corporate Portal
              </span>
            </div>
          ) : isAdmin && effectiveAdminPlatform === 'sportech-podcast' ? (
            <div className="w-36 sm:w-44 shrink-0 flex flex-col items-center text-center">
              <SportechPodcastLogo variant="light" size="md" showBorder={false} />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
                Media &amp; Broadcast Portal
              </span>
            </div>
          ) : isAdmin && effectiveAdminPlatform === 'sportech-shop' ? (
            <div className="w-36 sm:w-44 shrink-0 flex flex-col items-center text-center">
              <SportechShopLogo variant="light" size="md" showBorder={false} />
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mt-1">
                Commerce &amp; Orders Portal
              </span>
            </div>
          ) : isAdmin && effectiveAdminPlatform === 'sportech-fitness' ? (
            <div className="w-36 sm:w-44 shrink-0 flex flex-col items-center text-center">
              <SportechFitnessLogo variant="light" size="md" />
            </div>
          ) : isAdmin && effectiveAdminPlatform !== 'sportech-education' ? (
            <div className="w-24 h-24 rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 shrink-0 shadow-xs flex items-center justify-center">
              {resolveInnovationsImage(activePlatformMeta.serviceItem?.imageUrl, 'devices') ? (
                <img
                  src={resolveInnovationsImage(activePlatformMeta.serviceItem?.imageUrl, 'devices')}
                  alt={activePlatformMeta.label}
                  referrerPolicy="no-referrer"
                  className="block w-full h-full object-cover object-center"
                />
              ) : (
                <Layers className="w-8 h-8 text-slate-400" />
              )}
            </div>
          ) : !isAdmin ? null : (
            <SportechLogo
              format="circular-emblem"
              size="md"
              activeService={
                isAdmin
                  ? effectiveAdminPlatform === 'sportech-education' && selectedAdminService !== 'all'
                    ? selectedAdminService
                    : null
                  : selectedAdminService === 'all'
                  ? null
                  : selectedAdminService
              }
              className="w-36 sm:w-44 shrink-0"
            />
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              {isAdmin && (
              <span
                className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${
                  isAdmin ? 'bg-slate-900 text-white' : 'bg-indigo-100 text-indigo-900 border border-indigo-200'
                }`}
              >
                {isSuperAdmin
                  ? 'Overall Super Admin Console'
                  : isAdmin
                  ? 'Platform Admin Console'
                  : activeTab === 'sportech-talks'
                  ? 'Podcast Host Console'
                  : 'Educator Console'}
              </span>
              )}
              {isAdmin && (
                <span
                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider border ${
                    effectiveAdminPlatform === 'sportech-innovations'
                      ? 'bg-rose-50 text-rose-800 border-rose-200'
                      : effectiveAdminPlatform === 'sportech-education'
                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                      : effectiveAdminPlatform === 'sportech-podcast'
                      ? 'bg-indigo-50 text-indigo-800 border-indigo-200'
                      : effectiveAdminPlatform === 'sportech-shop' || effectiveAdminPlatform === 'sportech-fitness'
                      ? 'bg-blue-50 text-blue-800 border-blue-200'
                      : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  }`}
                >
                  {activePlatformMeta.label}
                </span>
              )}
            </div>

            <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
              {isEducator && !isAdmin
                ? activeTab === 'sportech-talks'
                  ? 'Podcast Host & Broadcast Console'
                  : 'Educator workspace'
                : `${activePlatformMeta.label} Admin Console`}
            </h1>

            <p className="text-xs text-slate-500 mt-1">
              {isEducator && !isAdmin
                ? activeTab === 'sportech-talks'
                  ? 'Scoped Host Workspace: publish video and audio podcast episodes, shorts, reels, live YouTube stages, and upcoming show posters.'
                  : 'Materials and grades you send are checked by an Education admin before learners see them.'
                : activePlatformMeta.subtitle}
            </p>

          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {isAdmin && effectiveAdminPlatform === 'sportech-innovations' && (
            <button
              type="button"
              onClick={() => {
                setCurrentView('innovations');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Preview Innovations</span>
            </button>
          )}
          {isAdmin && effectiveAdminPlatform === 'sportech-podcast' && (
            <button
              type="button"
              onClick={() => {
                setCurrentView('sportech-podcast');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Preview Sportech Podcast</span>
            </button>
          )}
          {isAdmin && effectiveAdminPlatform === 'sportech-shop' && (
            <button
              type="button"
              onClick={() => {
                setCurrentView('sportech-shop');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-3.5 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Preview Sportech Shop</span>
            </button>
          )}
          {isAdmin && effectiveAdminPlatform === 'sportech-fitness' && (
            <button
              type="button"
              onClick={() => {
                setCurrentView('sportech-fitness');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-3.5 py-2 rounded-xl bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <Dumbbell className="w-3.5 h-3.5" />
              <span>Preview Sportech Fitness</span>
            </button>
          )}
          {canManageAdmins && activeTab !== 'admin-accounts' && (
            <button
              type="button"
              onClick={() => setActiveTab('admin-accounts')}
              className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-amber-300 text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>Admin Passwords</span>
            </button>
          )}
          <button
            onClick={loadAllAdminData}
            disabled={loading}
            className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 border border-slate-300 text-slate-700 text-xs font-semibold flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-blue-600' : ''}`} />
            <span>Sync</span>
          </button>
        </div>
      </div>

      {platformSwitcher}

      {/* SERVICE WORKSPACE SWITCHER - SHOWN FOR EDUCATION ADMIN OR EDUCATORS */}
      {isAdmin ? (
        effectiveAdminPlatform === 'sportech-education' && (
          <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Education Academy Focus:
              </span>
              <span className="px-2.5 py-1 rounded-lg bg-white text-slate-900 font-bold text-xs border border-slate-200 flex items-center gap-1.5 shadow-xs">
                <span className={`w-2 h-2 rounded-full ${
                  selectedAdminService === 'code-academy' ? 'bg-blue-600' :
                  selectedAdminService === 'athlete-education' ? 'bg-indigo-600' :
                  selectedAdminService === 'coach-education' ? 'bg-teal-600' :
                  selectedAdminService === 'referees-academy' ? 'bg-amber-600' : 'bg-emerald-600'
                }`} />
                {getServiceLabel(selectedAdminService)}
              </span>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto">
              {[
                { id: 'code-academy', label: 'Code Academy', activeClass: 'bg-blue-600 text-white font-semibold' },
                { id: 'athlete-education', label: 'Athlete Academy', activeClass: 'bg-indigo-600 text-white font-semibold' },
                { id: 'coach-education', label: 'Coaches Academy', activeClass: 'bg-teal-600 text-white font-semibold' },
                { id: 'referees-academy', label: 'Referees Academy', activeClass: 'bg-amber-600 text-white font-semibold' },
                ...(canManageAdmins || adminEducationAllowedAcademies.length === 4
                  ? [{ id: 'all', label: 'All Academies', activeClass: 'bg-slate-900 text-white font-semibold' }]
                  : []),
              ]
                .filter(
                  (item) =>
                    item.id === 'all' ||
                    adminEducationAllowedAcademies.includes(item.id as ServiceId)
                )
                .map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      const s = item.id as ServiceId | 'all';
                      setSelectedAdminService(s);
                      if (s !== 'all' && setActivePlatform) {
                        setActivePlatform(s);
                      }
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                      selectedAdminService === item.id
                        ? `${item.activeClass} shadow-xs`
                        : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900 hover:bg-slate-100'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
            </div>
          </div>
        )
      ) : educatorAssignedServices.length > 1 ? (
        <div className="p-4 bg-slate-50 border border-slate-200 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
              My Assigned Academies ({educatorAssignedServices.length}):
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-white text-slate-900 font-bold text-xs border border-slate-200 flex items-center gap-1.5 shadow-xs">
              <span className={`w-2 h-2 rounded-full ${
                selectedAdminService === 'code-academy' ? 'bg-blue-600' :
                selectedAdminService === 'athlete-education' ? 'bg-indigo-600' :
                selectedAdminService === 'coach-education' ? 'bg-teal-600' :
                selectedAdminService === 'referees-academy' ? 'bg-amber-600' : 'bg-emerald-600'
              }`} />
              {selectedAdminService === 'all' ? 'All Assigned Academies' : getServiceLabel(selectedAdminService)}
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setSelectedAdminService('all')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                selectedAdminService === 'all'
                  ? 'bg-slate-900 text-white font-semibold shadow-xs'
                  : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900 hover:bg-slate-100'
              }`}
            >
              All Assigned
            </button>
            {educatorAssignedServices.map((svc: ServiceId) => (
              <button
                key={svc}
                type="button"
                onClick={() => {
                  setSelectedAdminService(svc);
                  if (setActivePlatform) setActivePlatform(svc);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                  selectedAdminService === svc
                    ? 'bg-blue-600 text-white font-semibold shadow-xs'
                    : 'bg-white text-slate-600 border border-slate-200 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                {svc === 'code-academy'
                  ? 'Code Academy'
                  : svc === 'athlete-education'
                  ? 'Athlete Academy'
                  : svc === 'coach-education'
                  ? 'Coaches Academy'
                  : 'Referees Academy'}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-slate-500">
              Your academy:
            </span>
            <span className="font-bold text-slate-900">
              {getServiceLabel(selectedAdminService)}
            </span>
          </div>
        </div>
      )}

      {/* ACTIVE MODULE BANNER */}
      <div className={`flex flex-col justify-between gap-4 p-4 sm:p-5 rounded-2xl bg-white border border-stone-200/90 shadow-xs ${isAdmin ? 'sm:flex-row sm:items-center' : ''}`}>
        <div className="flex items-center gap-3 flex-wrap">
          {!isAdmin ? (
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-bold text-black">
                {activeTab === 'educator-courses' && `My courses (${filteredCourses.length})`}
                {activeTab === 'materials' && `Learning materials (${permittedMaterials.length})`}
                {activeTab === 'grading' && `Grading (${permittedSubmissions.filter((s) => s.status === 'pending').length} waiting)`}
                {activeTab === 'interactions' && `Learner questions`}
                {activeTab === 'suggestions' && `Course suggestions (${permittedSuggestions.length})`}
                {activeTab === 'progress-reports' && `Learner progress`}
                {activeTab === 'live-lectures' && `Live lectures`}
                {activeTab === 'sportech-talks' && `Sportech Podcast Studio (Episodes, Highlights & Posters)`}
                {activeTab === 'password-security' && `Password and security`}
              </h2>
            </div>
          ) : (activeTab === 'materials' || activeTab === 'grading' || activeTab === 'courses' || activeTab === 'categories' || activeTab === 'sports' || activeTab === 'educators' || activeTab === 'logos-slogans' || activeTab === 'partner-logos' || activeTab === 'sport-logos' || activeTab === 'service-carousels' || activeTab === 'page-editor' || activeTab === 'innovations-cms' || activeTab === 'company-cms' || activeTab === 'podcast-cms' || activeTab === 'shop-admin' || activeTab === 'fitness-admin' || activeTab === 'platform-service-admin' || activeTab === 'approvals' || activeTab === 'admin-accounts') ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-blue-600 text-white shadow-xs flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5" />
                <span>
                  {activeTab === 'approvals'
                    ? 'Approval Gate'
                    : activeTab === 'admin-accounts' || activeTab === 'company-cms'
                    ? 'Super Admin Authority'
                    : activeTab === 'platform-service-admin'
                    ? 'Platform Operations'
                    : activeTab === 'podcast-cms'
                    ? 'Podcast Brand & CMS'
                    : activeTab === 'shop-admin'
                    ? 'Commerce Operations'
                    : activeTab === 'fitness-admin'
                    ? 'Fitness Operations'
                    : 'Edit Updates'}
                </span>
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
              <span className="text-sm sm:text-base font-bold text-slate-900">
                {activeTab === 'admin-accounts' && `Admin Accounts & Password Issuance (${admins.length})`}
                {activeTab === 'company-cms' && `Company Page Sub-Tabs & Entries CRUD`}
                {activeTab === 'approvals' && `Administrator Approval Queue (${pendingApprovalsCount} pending)`}
                {activeTab === 'materials' && `Learning Materials (${materials.length})`}
                {activeTab === 'grading' && `Grade Learners (${submissions.filter((s) => s.status === 'pending').length} pending)`}
                {activeTab === 'courses' && `Courses & Syllabus Modules (${filteredCourses.length})`}
                {activeTab === 'categories' && `Course Categories & Subcategories (${categories.length})`}
                {activeTab === 'sports' && `Sports Methodology (${sports.length})`}
                {activeTab === 'educators' && `Educator Accounts Provisioning (${educators.length})`}
                {activeTab === 'logos-slogans' && `Logos and Slogans Management`}
                {activeTab === 'partner-logos' && `Partner & Benchmark Organizations Logos`}
                {activeTab === 'sport-logos' && `Our Sports Offer Logos`}
                {activeTab === 'service-carousels' && `Our Services Highlight Carousels (Education, Podcast & Shop)`}
                {activeTab === 'page-editor' && `Site Pages Editor (Home, About Us & Contact Us)`}
                {activeTab === 'innovations-cms' && `Sportech Innovations Landing, 3-Line Menu & Services CRUD`}
                {activeTab === 'podcast-cms' && `Sportech Podcast Logo CRUD & Page Copy CMS`}
                {activeTab === 'shop-admin' && `Sportech Shop Storefront, Products, Orders & Pickup Admin`}
                {activeTab === 'fitness-admin' && 'Sportech Fitness Home Page, Exercises, Programmes & Tests'}
                {activeTab === 'platform-service-admin' && `${activePlatformMeta.label} Configuration & Operations`}
              </span>
            </div>
          ) : (
            <div className="flex items-center gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider bg-slate-900 text-white shadow-xs">
                Console View
              </span>
              <ChevronRight className="w-4 h-4 text-slate-400" />
              <span className="text-sm sm:text-base font-bold text-slate-900">
                {activeTab === 'enquiries' && `Enquiries & Applications (${platformScopedEnquiries.length})`}
                {activeTab === 'interactions' && `Learner questions (${interactions.length})`}
                {activeTab === 'suggestions' && `Educator Course Suggestions (${courseSuggestions.length})`}
                {activeTab === 'enrolments' && `Enrolments (${filteredEnrolments.length})`}
                {activeTab === 'certificates' && 'Certificate Registry & QR Verification'}
                {activeTab === 'progress-reports' && `Learner Progress Tracking & Reporting`}
                {activeTab === 'live-lectures' && `Live Streaming Lectures & Broadcast Studio`}
                {activeTab === 'sportech-talks' && `Sportech Podcast Studio (Episodes, Highlights & Posters)`}
                {activeTab === 'error-reports' && `Runtime Error Reports & Developer Queue (${errorReports.filter((r) => r.status !== 'done').length} open)`}
                {activeTab === 'overview' && 'Console Overview & Data Architecture'}
                {activeTab === 'documentation' && 'Software User Guide & Live Documentation'}
              </span>
            </div>
          )}
          {(!isAdmin || effectiveAdminPlatform === 'sportech-education') && (
            <div className="flex flex-wrap items-center gap-2">
              {isAdmin && activeTab !== 'certificates' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('certificates')}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>Certificates Registry</span>
                </button>
              )}
              {activeTab !== 'live-lectures' && (
                <button
                  type="button"
                  onClick={() => setActiveTab('live-lectures')}
                  className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <Radio className="w-3.5 h-3.5" />
                  <span>{isAdmin ? 'Start Live YouTube Lecture' : 'Start live lecture'}</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Role & Platform-Scoped Quick Switcher */}
        {!isAdmin ? (
          <EducatorSectionNav activeTab={activeTab} onSelect={(tab) => setActiveTab(tab as AdminTab)} />
        ) : effectiveAdminPlatform === 'sportech-innovations' ? (
          <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200 flex-wrap max-w-full text-xs">
            {canManageAdmins && (
              <button
                type="button"
                onClick={() => setActiveTab('admin-accounts')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'admin-accounts'
                    ? 'bg-slate-900 text-amber-300 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Admin Passwords</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('innovations-cms')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'innovations-cms'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Innovations CMS</span>
            </button>
            {canManageCompany && (
              <button
                type="button"
                onClick={() => setActiveTab('company-cms')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'company-cms'
                    ? 'bg-slate-900 text-amber-300 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Company CRUD</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('news-cms')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'news-cms'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Newspaper className="w-3.5 h-3.5" />
              <span>Newsroom</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('service-carousels')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'service-carousels'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Service Carousels</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('partner-logos')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'partner-logos'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Partner Logos</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sport-logos')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'sport-logos'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Sport Logos</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('enquiries')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'enquiries'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Enquiries{newEnquiriesCount > 0 ? ` (${newEnquiriesCount})` : ''}</span>
            </button>
          </div>
        ) : effectiveAdminPlatform === 'sportech-podcast' ? (
          <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200 flex-wrap max-w-full text-xs">
            {canManageAdmins && (
              <button
                type="button"
                onClick={() => setActiveTab('admin-accounts')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'admin-accounts'
                    ? 'bg-slate-900 text-amber-300 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Admin Passwords</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('sportech-talks')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'sportech-talks'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Mic className="w-3.5 h-3.5" />
              <span>Podcast Studio</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('podcast-cms')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'podcast-cms'
                  ? 'bg-slate-900 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              <span>Logo &amp; Page CMS</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('enquiries')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'enquiries'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Enquiries{newEnquiriesCount > 0 ? ` (${newEnquiriesCount})` : ''}</span>
            </button>
          </div>
        ) : effectiveAdminPlatform === 'sportech-shop' ? (
          <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200 flex-wrap max-w-full text-xs">
            {canManageAdmins && (
              <button
                type="button"
                onClick={() => setActiveTab('admin-accounts')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'admin-accounts'
                    ? 'bg-slate-900 text-amber-300 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Admin Passwords</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('shop-admin')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'shop-admin'
                  ? 'bg-[#245BFF] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Shop Store &amp; Orders</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('enquiries')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'enquiries'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Enquiries{newEnquiriesCount > 0 ? ` (${newEnquiriesCount})` : ''}</span>
            </button>
          </div>
        ) : effectiveAdminPlatform === 'sportech-fitness' ? (
          <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200 flex-wrap max-w-full text-xs">
            {canManageAdmins && (
              <button
                type="button"
                onClick={() => setActiveTab('admin-accounts')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'admin-accounts'
                    ? 'bg-slate-900 text-amber-300 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Admin Passwords</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('fitness-admin')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'fitness-admin'
                  ? 'bg-[#245BFF] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Dumbbell className="w-3.5 h-3.5" />
              <span>Fitness</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('enquiries')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'enquiries'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Enquiries{newEnquiriesCount > 0 ? ` (${newEnquiriesCount})` : ''}</span>
            </button>
          </div>
        ) : effectiveAdminPlatform !== 'sportech-education' ? (
          <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200 flex-wrap max-w-full text-xs">
            {canManageAdmins && (
              <button
                type="button"
                onClick={() => setActiveTab('admin-accounts')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'admin-accounts'
                    ? 'bg-slate-900 text-amber-300 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Admin Passwords</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('platform-service-admin')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'platform-service-admin'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Platform Settings</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('enquiries')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'enquiries'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Mail className="w-3.5 h-3.5" />
              <span>Enquiries{newEnquiriesCount > 0 ? ` (${newEnquiriesCount})` : ''}</span>
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1 bg-slate-100/90 p-1 rounded-xl border border-slate-200 flex-wrap max-w-full text-xs">
            {canManageAdmins && (
              <button
                type="button"
                onClick={() => setActiveTab('admin-accounts')}
                className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                  activeTab === 'admin-accounts'
                    ? 'bg-slate-900 text-amber-300 shadow-xs'
                    : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Admin Passwords</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('approvals')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'approvals'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Shield className="w-3.5 h-3.5" />
              <span>Approvals{pendingApprovalsCount > 0 ? ` (${pendingApprovalsCount})` : ''}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('enrolments')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'enrolments'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Coins className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Enrolments{waitingEnrolments.length > 0 ? ` (${waitingEnrolments.length})` : ''}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('interactions')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'interactions'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Learner questions{openQuestionsCount > 0 ? ` (${openQuestionsCount})` : ''}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('enquiries')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'enquiries'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Mail className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Enquiries{newEnquiriesCount > 0 ? ` (${newEnquiriesCount})` : ''}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('progress-reports')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'progress-reports'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-700 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Learner progress</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('materials')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'materials'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Materials</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('grading')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'grading'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Award className="w-3.5 h-3.5" />
              <span>Grading</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('courses')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'courses'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Courses</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('categories')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'categories'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Categories</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sports')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'sports'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Sports Tracks</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('educators')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'educators'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <GraduationCap className="w-3.5 h-3.5" />
              <span>Educators</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveTab('logos-slogans');
                if (openBrandModal) openBrandModal();
              }}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'logos-slogans'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Edit3 className="w-3.5 h-3.5" />
              <span>Logos & Slogans</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('partner-logos')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'partner-logos'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              <span>Partner Logos</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('sport-logos')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'sport-logos'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Sport Logos</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('service-carousels')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'service-carousels'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Service Carousels</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('news-cms')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'news-cms'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <Newspaper className="w-3.5 h-3.5" />
              <span>Newsroom</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('page-editor')}
              className={`px-3 py-1.5 rounded-lg font-semibold flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'page-editor'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" />
              <span>Site Pages</span>
            </button>
          </div>
        )}
      </div>

      {/* ADMINISTRATOR APPROVAL QUEUE TAB */}
      {isAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'approvals' && (
        <AdminApprovalsTab
          materials={materials}
          submissions={submissions}
          interactions={interactions}
          suggestions={courseSuggestions}
          courses={courses}
          selectedService={selectedAdminService}
          adminInfo={{
            uid: user?.uid || 'admin',
            name: profile?.displayName || user?.displayName || user?.email || 'Administrator',
          }}
          onRefresh={loadAllAdminData}
        />
      )}

      {/* OVERVIEW TAB */}
      {isAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
            <div
              onClick={() => setActiveTab('materials')}
              className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs cursor-pointer hover:border-blue-400 transition-colors"
            >
              <span className="text-[11px] text-slate-500 block font-medium">Learning Materials</span>
              <div className="text-2xl font-extrabold text-blue-600 mt-1">
                {materials.length}
              </div>
              <span className="text-[10px] text-blue-600 font-semibold mt-0.5 block">Manage CRUD →</span>
            </div>

            <div
              onClick={() => setActiveTab('grading')}
              className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs cursor-pointer hover:border-emerald-400 transition-colors"
            >
              <span className="text-[11px] text-slate-500 block font-medium">Pending Grading</span>
              <div className="text-2xl font-extrabold text-emerald-600 mt-1">
                {submissions.filter((s) => s.status === 'pending').length}
              </div>
              <span className="text-[10px] text-emerald-600 font-semibold mt-0.5 block">Review Queue →</span>
            </div>

            <div
              onClick={() => setActiveTab('interactions')}
              className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs cursor-pointer hover:border-emerald-400 transition-colors"
            >
              <span className="text-[11px] text-slate-500 block font-medium">Student Q&A / Praise</span>
              <div className="text-2xl font-extrabold text-emerald-700 mt-1">
                {interactions.length}
              </div>
              <span className="text-[10px] text-emerald-600 font-semibold mt-0.5 block">Sentiment Pulse →</span>
            </div>

            <div
              onClick={() => setActiveTab('courses')}
              className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs cursor-pointer hover:border-slate-300 transition-colors"
            >
              <span className="text-[11px] text-slate-500 block font-medium">Courses</span>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {filteredCourses.length}
              </div>
              <span className="text-[10px] text-slate-500 font-semibold mt-0.5 block">Curricula →</span>
            </div>

            <div
              onClick={() => setActiveTab('sports')}
              className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs cursor-pointer hover:border-teal-400 transition-colors"
            >
              <span className="text-[11px] text-slate-500 block font-medium">Sports Tracks</span>
              <div className="text-2xl font-extrabold text-teal-600 mt-1">
                {sports.length}
              </div>
              <span className="text-[10px] text-teal-600 font-semibold mt-0.5 block">Sports Tracks →</span>
            </div>

            <div
              onClick={() => setActiveTab('enrolments')}
              className="p-4 rounded-xl bg-white border border-slate-200 shadow-xs cursor-pointer hover:border-slate-300 transition-colors"
            >
              <span className="text-[11px] text-slate-500 block font-medium">Enrolments</span>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {filteredEnrolments.length}
              </div>
              <span className="text-[10px] text-slate-500 font-semibold mt-0.5 block">Cohort Audit →</span>
            </div>
          </div>

          {/* Seed Database Card */}
          <div className="p-6 sm:p-8 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Database className="w-5 h-5 text-blue-600" />
                  <span>Academy Structure Synchronizer</span>
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Initialize or repair the 4 core academy routes without adding any sample courses, demo accounts, or placeholder articles.
                </p>
              </div>
              <button
                onClick={() => handleSeedDatabase(false)}
                disabled={seeding}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-semibold text-xs uppercase tracking-wider transition-all shadow-xs flex items-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {seeding ? (
                  <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    <span>Sync Core Academies</span>
                  </>
                )}
              </button>
            </div>

            {seedResult && seedResult.success && (
              <div className="p-3 rounded-xl text-xs flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>{seedResult.message}</span>
              </div>
            )}
          </div>

          {/* Super Admin Purge Legacy Seeded & AI-Generated Content Card */}
          {canPurgeDb && (
            <div className="p-6 sm:p-8 rounded-2xl bg-red-50/70 border border-red-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h3 className="text-base font-bold text-red-950 flex items-center gap-2">
                    <Trash2 className="w-5 h-5 text-red-600" />
                    <span>Purge All AI-Generated &amp; Pre-Seeded Data</span>
                  </h3>
                  <p className="text-xs text-red-800/90 mt-1 max-w-2xl">
                    Remove all legacy sample profiles, default newsroom/company entries, mock shop products, and pre-seeded marketing content so you can test exclusively with real content created inside your Admin panels.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handlePurgeSeededData}
                  disabled={purging}
                  className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-semibold text-xs uppercase tracking-wider transition-all shadow-xs flex items-center gap-2 disabled:opacity-50 cursor-pointer shrink-0"
                >
                  {purging ? (
                    <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  ) : (
                    <>
                      <Trash2 className="w-4 h-4" />
                      <span>Purge Seeded Content</span>
                    </>
                  )}
                </button>
              </div>

              {purgeResult && (
                <div
                  className={`p-3 rounded-xl text-xs flex items-center gap-2 border ${
                    purgeResult.success
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-red-100 border-red-300 text-red-900'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{purgeResult.message}</span>
                </div>
              )}
            </div>
          )}

          {/* FIRESTORE ARCHITECTURE CONSOLE */}
          <div className="p-6 sm:p-8 rounded-2xl bg-white border border-stone-200 shadow-xs space-y-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                    <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                    Supabase Backend
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900 mt-1 flex items-center gap-2">
                  <Database className="w-5 h-5 text-blue-600" />
                  <span>Data & Sign-In Architecture</span>
                </h3>
                <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                  Your application is connected to Supabase. Every action across courses, modules, topics, learning materials, and grading is handled with high-availability cloud storage and strict access rules.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
              {/* Database */}
              <div className="p-4 rounded-2xl bg-[#faf8f5] border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                    <Database className="w-4 h-4 text-amber-600" />
                    <span>Supabase Postgres</span>
                  </span>
                  <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-emerald-100 text-emerald-800">
                    CONNECTED
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Supabase stores all records and student progress, with row-level security on every table.
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-semibold">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Real-time persistence active</span>
                </div>
              </div>

              {/* Sign-in */}
              <div className="p-4 rounded-2xl bg-[#faf8f5] border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                    <Lock className="w-4 h-4 text-blue-600" />
                    <span>Supabase Auth</span>
                  </span>
                  <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-blue-100 text-blue-800">
                    VERIFIED
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Secures Google Sign-In and provisioned Educator logins, guaranteeing verified app-level access.
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-blue-700 font-semibold">
                  <Check className="w-3.5 h-3.5 text-blue-600" />
                  <span>App-isolated permissions</span>
                </div>
              </div>

              {/* Hardened Security Rules */}
              <div className="p-4 rounded-2xl bg-[#faf8f5] border border-stone-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-emerald-600" />
                    <span>Security Rules</span>
                  </span>
                  <span className="px-2 py-0.5 rounded font-bold text-[10px] bg-emerald-100 text-emerald-800">
                    DEPLOYED
                  </span>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  Strict Attribute-Based Access Control (ABAC) prevents unauthorized writes and protects sensitive student data.
                </p>
                <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-semibold">
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span>ABAC zero-trust rules live</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ACTIVE COURSE WORKSPACE BAR (EDUCATORS ONLY WHEN IN TEACHING SUB-TABS) */}
      {!isAdmin && isEducator && activeTab !== 'educator-courses' && activeTab !== 'sportech-talks' && activeTab !== 'password-security' && (
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap min-w-0 flex-1">
            <span className="text-xs font-semibold text-slate-500 shrink-0">
              Course:
            </span>
            <select
              value={activeSelectedCourseId}
              onChange={(e) => setSelectedEducatorCourseId(e.target.value)}
              aria-label="Select active course scope"
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500 max-w-full sm:max-w-sm"
            >
              <option value="">All Assigned Courses ({filteredCourses.length})</option>
              {filteredCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {activeSelectedEducatorCourse && (
              <button
                type="button"
                onClick={() => setSelectedEducatorCourseId('')}
                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-100 border border-slate-200 text-xs font-semibold text-slate-600 cursor-pointer"
              >
                Show All Courses
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveTab('educator-courses')}
              className="px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>Course Hub</span>
            </button>
          </div>
        </div>
      )}

      {/* EDUCATOR COURSES & TEACHING WORKSPACE HUB */}
      {!isAdmin && isEducator && activeTab === 'educator-courses' && (
        <EducatorCoursesWorkspaceTab
          courses={filteredCourses}
          courseLessonsMap={courseLessonsMap}
          materials={permittedMaterials}
          submissions={permittedSubmissions}
          interactions={permittedInteractions}
          liveSessions={permittedLiveSessions}
          selectedCourseId={activeSelectedCourseId || filteredCourses[0]?.id || ''}
          onSelectCourse={(cid) => setSelectedEducatorCourseId(cid)}
          onNavigateTab={(targetTab, cid) => {
            setSelectedEducatorCourseId(cid);
            setActiveTab(targetTab);
          }}
          selectedService={educatorEffectiveServiceFilter}
          currentUser={
            user
              ? {
                  uid: user.uid,
                  displayName: profile?.displayName || user.displayName,
                  email: user.email,
                }
              : null
          }
          educatorRecordId={currentEducatorRecord?.id}
          sports={sports}
        />
      )}

      {/* EDUCATOR IN-DASHBOARD PASSWORD & SECURITY MANAGEMENT */}
      {!isAdmin && isEducator && activeTab === 'password-security' && (() => {
        const hasPasswordProvider = Boolean(user?.providerData?.some((p) => p.providerId === 'password'));
        const newPwEval = validateStrongPassword(newPasswordInput, [
          user?.email || '',
          profile?.username || '',
          profile?.displayName || '',
        ]);
        return (
          <div className="max-w-2xl space-y-5">
            <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs space-y-4">
              <div className="flex items-start justify-between gap-3 flex-wrap border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-2xl bg-slate-900 text-white flex items-center justify-center shrink-0">
                    <KeyRound className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Update Educator Password
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Signed in as <strong className="text-slate-800">{profile?.displayName || user?.displayName || 'Educator'}</strong> ({user?.email})
                    </p>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold uppercase">
                  {currentEducatorRecord?.title || 'Educator Account'}
                </span>
              </div>

              {passwordUpdateError && (
                <PopupMessageNotice
                  variant="error"
                  title="Password Update Issue"
                  message={passwordUpdateError}
                  onDismiss={() => setPasswordUpdateError(null)}
                />
              )}

              {passwordUpdateSuccess && (
                <PopupMessageNotice
                  variant="success"
                  title="Password Updated"
                  message={passwordUpdateSuccess}
                  onDismiss={() => setPasswordUpdateSuccess(null)}
                />
              )}

              {!hasPasswordProvider ? (
                <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-900 space-y-1.5">
                  <div className="font-bold flex items-center gap-1.5">
                    <Shield className="w-4 h-4 text-blue-600" />
                    <span>Google Single Sign-In Account</span>
                  </div>
                  <p className="leading-relaxed">
                    Your educator session is authenticated through Google Sign-In rather than a separate local password. To change your password, update your Google Account security settings directly.
                  </p>
                </div>
              ) : (
                <form noValidate onSubmit={handleEducatorPasswordUpdate} className="space-y-4 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] text-slate-600">
                      Re-enter your current password to verify your identity before setting a new password.
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPasswordFields((prev) => !prev)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer shrink-0"
                    >
                      {showPasswordFields ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{showPasswordFields ? 'Hide Passwords' : 'Show Passwords'}</span>
                    </button>
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">
                      Current Password *
                    </label>
                    <div className="relative">
                      <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                      <input
                        type={showPasswordFields ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={currentPasswordInput}
                        onChange={(e) => setCurrentPasswordInput(e.target.value)}
                        placeholder="Enter current password"
                        className="w-full pl-8 pr-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        New Password * <span className="font-normal text-slate-400">(min {PASSWORD_MIN_LENGTH} chars)</span>
                      </label>
                      <input
                        type={showPasswordFields ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={newPasswordInput}
                        onChange={(e) => setNewPasswordInput(e.target.value)}
                        placeholder="Create strong new password"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">
                        Confirm New Password *
                      </label>
                      <input
                        type={showPasswordFields ? 'text' : 'password'}
                        autoComplete="new-password"
                        value={confirmNewPasswordInput}
                        onChange={(e) => setConfirmNewPasswordInput(e.target.value)}
                        placeholder="Repeat new password"
                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                      />
                    </div>
                  </div>

                  {newPasswordInput.length > 0 && (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="font-semibold text-slate-700">Password Strength</span>
                        <span
                          className={`font-bold uppercase ${
                            newPwEval.strength === 'strong'
                              ? 'text-emerald-700'
                              : newPwEval.strength === 'good'
                              ? 'text-blue-700'
                              : newPwEval.strength === 'fair'
                              ? 'text-amber-700'
                              : 'text-red-600'
                          }`}
                        >
                          {newPwEval.strength}
                        </span>
                      </div>
                      {!newPwEval.valid && newPwEval.errors.length > 0 && (
                        <ul className="space-y-0.5 text-[11px] text-slate-600 list-disc pl-4">
                          {newPwEval.errors.map((errMsg, idx) => (
                            <li key={idx}>{errMsg}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 flex-wrap">
                    <span className="text-[11px] text-slate-500">
                      Avoid reusing your name, username, or email address.
                    </span>
                    <button
                      type="submit"
                      disabled={updatingOwnPassword}
                      className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-2 shadow-xs disabled:opacity-50 cursor-pointer"
                    >
                      {updatingOwnPassword ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Updating Password...</span>
                        </>
                      ) : (
                        <>
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Update Password</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        );
      })()}

      {/* LEARNING MATERIALS TAB (CRUD FOR EDUCATORS & EDUCATION ADMINS) */}
      {(!isAdmin || effectiveAdminPlatform === 'sportech-education') && activeTab === 'materials' && (
        <LearningMaterialsTab
          materials={permittedMaterials}
          courses={filteredCourses}
          selectedService={educatorEffectiveServiceFilter}
          preselectedCourseId={!isAdmin ? activeSelectedCourseId : undefined}
          onRefresh={loadAllAdminData}
          currentUserName={currentEducatorRecord?.displayName?.trim() || graderDisplayName}
          currentUserId={user?.uid || 'educator'}
          isAdmin={isAdmin}
        />
      )}

      {/* GRADING CONSOLE TAB (EVALUATE & GRADE LEARNERS) */}
      {(!isAdmin || effectiveAdminPlatform === 'sportech-education') && activeTab === 'grading' && (
        <GradingConsoleTab
          submissions={permittedSubmissions}
          materials={permittedMaterials}
          courses={filteredCourses}
          selectedService={educatorEffectiveServiceFilter}
          preselectedCourseId={!isAdmin ? activeSelectedCourseId : undefined}
          onRefresh={loadAllAdminData}
          educatorId={user?.uid || 'educator'}
          educatorName={currentEducatorRecord?.displayName?.trim() || graderDisplayName}
          isAdmin={isAdmin}
        />
      )}

      {/* CATEGORIES CRUD TAB */}
      {isAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'categories' && (
        <CategoriesAdminTab
          categories={categories}
          courses={courses}
          selectedService={selectedAdminService}
          onRefresh={loadAllAdminData}
          onViewCategoryCourses={(catName) => {
            setSelectedCategoryFilter(catName);
            setSelectedSubcategoryFilter('all');
            setActiveTab('courses');
          }}
          onActionSuccess={(msg) => {
            setActionSuccess(msg);
            setTimeout(() => setActionSuccess(null), 4000);
          }}
          onActionError={(msg) => setActionError(msg)}
        />
      )}

      {/* COURSES & CATEGORY HIERARCHY TAB */}
      {isAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'courses' && (
        <div className="space-y-6">
          {/* Top Bar with Category & Course Actions */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-lg font-bold text-slate-900">
                  Course Catalogue & Category Hierarchy
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                  {selectedAdminService === 'all' ? 'All Services' : selectedAdminService}
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                  {filteredCourses.length} Courses Total
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Organize curricula across Math, Technology and Engineering, Sports, Science, Business, Management, and Humanities and Arts (plus custom categories). Assign subcategories on categories and organize Modules by Year and Semester.
              </p>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {/* View Mode Toggle */}
              <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 text-xs">
                <button
                  type="button"
                  onClick={() => setCoursesViewMode('grouped')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                    coursesViewMode === 'grouped'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Grouped by Category
                </button>
                <button
                  type="button"
                  onClick={() => setCoursesViewMode('table')}
                  className={`px-3 py-1.5 rounded-lg font-semibold transition-all ${
                    coursesViewMode === 'table'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Table View
                </button>
              </div>

              {/* Open Dedicated Categories CRUD Tab */}
              {isAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveTab('categories')}
                  className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs flex items-center gap-1.5 border border-slate-300 transition-colors shadow-xs cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4 text-slate-600" />
                  <span>Manage Categories ({categories.length})</span>
                </button>
              )}

              {/* Add Course Button */}
              <button
                type="button"
                onClick={() => {
                  setEditingCourse(null);
                  const defaultCatObj =
                    selectedCategoryFilter !== 'all'
                      ? categories.find((c) => c.name === selectedCategoryFilter)
                      : undefined;
                  const defaultCatName = defaultCatObj?.name || '';
                  const defaultSub =
                    selectedSubcategoryFilter !== 'all'
                      ? (defaultCatObj?.subcategories || []).find((s) => s.name === selectedSubcategoryFilter)
                      : undefined;

                  setCourseForm({
                    title: '',
                    serviceId: selectedAdminService !== 'all' ? selectedAdminService : 'code-academy',
                    sportId: selectedSportFilter !== 'all' ? selectedSportFilter : 'all-sports',
                    category: defaultCatName,
                    subcategory: defaultSub?.name || (selectedSubcategoryFilter !== 'all' ? selectedSubcategoryFilter : ''),
                    subcategoryId: defaultSub?.id || '',
                    year: 'Year 1',
                    semester: 'Semester 1',
                    description: '',
                    level: 'Beginner',
                    duration: '',
                    deliveryMode: 'Online Self-Paced',
                    thumbnail: '',
                    publicationStatus: 'published',
                    isFree: true,
                    priceUgx: 0,
                    priceUsd: 0,
                    learningObjectives: [],
                    learningOutcomes: [],
                    competences: [],
                    learningTools: [],
                    pedagogicalMethods: [],
                    assessmentCriteria: [],
                    qualityWatchpoints: [],
                  });
                  setCourseUnitsToCreate([]);
                  setCourseModalOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Course</span>
              </button>
            </div>
          </div>

          {/* Filters Bar: Category Drop-down, Subcategory Drop-down & Sport Selector */}
          <div className="flex items-center gap-3 flex-wrap">
            {/* Admin Category Select Drop-down List */}
            <div className="flex items-center gap-2">
              <div className="relative flex items-center">
                <Layers className="w-4 h-4 text-blue-600 absolute left-3 pointer-events-none" />
                <select
                  value={selectedCategoryFilter}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__create_new__') {
                      openCreateCategoryModal(null);
                      return;
                    }
                    setSelectedCategoryFilter(val);
                    setSelectedSubcategoryFilter('all');
                  }}
                  aria-label="Filter by Category"
                  className="pl-9 pr-8 py-2 bg-white border border-slate-300 hover:border-slate-400 rounded-xl text-xs font-semibold text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
                >
                  <option value="all">Category: All ({filteredCategories.length})</option>
                  {filteredCategories.map((cat) => {
                    const count = filteredCourses.filter(
                      (c: Course) => courseInCategory(c, cat.name || '')
                    ).length;
                    return (
                      <option key={cat.id} value={cat.name}>
                        {cat.name} ({count} courses • {cat.subcategories?.length || 0} sub)
                      </option>
                    );
                  })}
                  {isAdmin && (
                    <option value="__create_new__">+ Add More Categories...</option>
                  )}
                </select>
              </div>
            </div>

            {selectedCategoryFilter !== 'all' && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 border border-blue-200 rounded-xl text-xs font-semibold">
                <span>Category: {selectedCategoryFilter}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryFilter('all');
                    setSelectedSubcategoryFilter('all');
                  }}
                  className="text-blue-500 hover:text-blue-800 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Subcategory Drop-down List (Populated dynamically per category) */}
            {(() => {
              const sourceCats =
                selectedCategoryFilter === 'all'
                  ? filteredCategories
                  : filteredCategories.filter((c) => c.name === selectedCategoryFilter);
              const subOptions = Array.from(
                new Set([
                  ...sourceCats.flatMap((c) => (c.subcategories || []).map((s) => s.name)),
                  ...filteredCourses
                    .flatMap((c) => courseSubcategories(c, selectedCategoryFilter === 'all' ? undefined : selectedCategoryFilter).map((s) => s.name))
                    .filter(Boolean),
                ])
              );

              return (
                <div className="relative flex items-center gap-2">
                  <select
                    value={selectedSubcategoryFilter}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__add_sub__') {
                        const targetCat =
                          selectedCategoryFilter !== 'all'
                            ? filteredCategories.find((c) => c.name === selectedCategoryFilter) || null
                            : filteredCategories[0] || null;
                        openCreateCategoryModal(targetCat);
                        return;
                      }
                      setSelectedSubcategoryFilter(val);
                    }}
                    aria-label="Filter by Subcategory"
                    className="px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
                  >
                    <option value="all">
                      {subOptions.length > 0
                        ? `Subcategory: All (${subOptions.length})`
                        : 'Subcategory: None Added Yet'}
                    </option>
                    {subOptions.map((subName) => (
                      <option key={subName} value={subName}>
                        {subName}
                      </option>
                    ))}
                    {isAdmin && (
                      <option value="__add_sub__">+ Add a Subcategory...</option>
                    )}
                  </select>

                  {selectedSubcategoryFilter !== 'all' && (
                    <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-indigo-50 text-indigo-800 border border-indigo-200 rounded-xl text-xs font-semibold">
                      <span>Subcategory: {selectedSubcategoryFilter}</span>
                      <button
                        type="button"
                        onClick={() => setSelectedSubcategoryFilter('all')}
                        className="text-indigo-500 hover:text-indigo-800 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Sport Discipline Filter Dropdown */}
            <div className="relative">
              <select
                value={selectedSportFilter}
                onChange={(e) => setSelectedSportFilter(e.target.value)}
                className="px-3.5 py-2 bg-white border border-slate-300 rounded-xl text-xs font-semibold text-slate-800 shadow-xs focus:outline-none focus:ring-2 focus:ring-blue-100 cursor-pointer"
              >
                <option value="all">Sport Discipline: All</option>
                <option value={NO_SPORT_ID}>{NO_SPORT_NAME}</option>
                {sports.map((sp) => (
                  <option key={sp.id} value={sp.id}>
                    Sport: {sp.name}
                  </option>
                ))}
              </select>
            </div>

            {selectedSportFilter !== 'all' && (
              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-amber-50 text-amber-900 border border-amber-200 rounded-xl text-xs font-semibold">
                <span>Sport: {courseSportLabel(selectedSportFilter, sports)}</span>
                <button
                  type="button"
                  onClick={() => setSelectedSportFilter('all')}
                  className="text-amber-700 hover:text-amber-950 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Unassigned Courses / Units Reassignment Alert Banner */}
          {(() => {
            const unassignedCoursesCount = filteredCourses.filter(
              (c) => !resolveActiveInstructor(c, educators).isAssigned
            ).length;
            const unassignedUnitsCount = filteredCourses.reduce((sum, c) => {
              const units = courseLessonsMap[c.id] || [];
              return sum + units.filter((u) => !resolveActiveInstructor(u, educators).isAssigned).length;
            }, 0);
            if (unassignedCoursesCount === 0 && unassignedUnitsCount === 0) return null;
            return (
              <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 flex items-start gap-3 text-xs text-amber-950">
                <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold">
                    Educator Reassignment Needed ({unassignedCoursesCount} {unassignedCoursesCount === 1 ? 'course' : 'courses'}, {unassignedUnitsCount} {unassignedUnitsCount === 1 ? 'module' : 'modules'})
                  </div>
                  <p className="text-[11px] text-amber-800 leading-relaxed">
                    {activeEducators.length === 0
                      ? 'Courses or syllabus modules below currently have no active educator assigned. Provision a new educator in the Educators tab, then assign them directly on any course card or module row below.'
                      : 'Courses or syllabus modules marked "Unassigned" have no active educator (for example after an educator account was deleted). Select an active educator from the inline dropdown on any unassigned course card or module row below.'}
                  </p>
                </div>
              </div>
            );
          })()}

          {/* GROUPED BY CATEGORY & SUBCATEGORY VIEW */}
          {coursesViewMode === 'grouped' ? (
            <div className="space-y-8">
              {(selectedCategoryFilter === 'all' ? filteredCategories : filteredCategories.filter(c => c.name === selectedCategoryFilter)).map((cat) => {
                const rawCategoryCourses = filteredCourses.filter(
                  (c: Course) => courseInCategory(c, cat.name || '')
                );
                const categoryCourses =
                  selectedSubcategoryFilter === 'all'
                    ? rawCategoryCourses
                    : rawCategoryCourses.filter(
                        (c) => courseInSubcategory(c, selectedSubcategoryFilter, categories, cat.name)
                      );

                // Merge declared subcategories with any legacy subcategory strings used by courses
                const declaredSubs: CourseSubcategory[] = Array.isArray(cat.subcategories) ? [...cat.subcategories] : [];
                const declaredSubLower = new Set(declaredSubs.map((s) => s.name.toLowerCase()));
                rawCategoryCourses.flatMap((c) => courseSubcategories(c, cat.name)).forEach((s) => {
                  if (!declaredSubLower.has(s.name.toLowerCase())) {
                    declaredSubLower.add(s.name.toLowerCase());
                    declaredSubs.push({
                      id: s.id || `sub_legacy_${s.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
                      name: s.name,
                      slug: s.name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
                      sortOrder: declaredSubs.length + 1,
                    });
                  }
                });

                const inSub = (c: Course, s: CourseSubcategory) =>
                  courseSubcategories(c, cat.name).some((x) => (x.id && x.id === s.id) || x.name.toLowerCase() === s.name.toLowerCase());
                const hasCourses = (s: CourseSubcategory) =>
                  categoryCourses.some((c) => inSub(c, s));
                const emptySubcategories = selectedSubcategoryFilter === 'all' ? declaredSubs.filter((s) => !hasCourses(s)) : [];
                // Each course once; the level buttons narrow the list
                const coursesWithoutSub = categoryCourses.filter((c) => courseSubcategories(c, cat.name).length === 0);
                const NO_SUB = 'No subcategory yet';
                const tabs =
                  selectedSubcategoryFilter === 'all'
                    ? [
                        ...levelTabs(categoryCourses, cat),
                        ...(coursesWithoutSub.length > 0 && declaredSubs.length > 0 ? [{ name: NO_SUB, count: coursesWithoutSub.length }] : []),
                      ]
                    : [];
                const chosenLevel = tabs.some((t) => t.name === adminLevelOf[cat.id]) ? adminLevelOf[cat.id] : '';
                const shownCourses = !chosenLevel
                  ? categoryCourses
                  : chosenLevel === NO_SUB
                  ? coursesWithoutSub
                  : categoryCourses.filter((c) => courseInSubcategory(c, chosenLevel, [cat], cat.name));
                const levelToAdd = declaredSubs.find((s) => s.name.toLowerCase() === (chosenLevel || (selectedSubcategoryFilter === 'all' ? '' : selectedSubcategoryFilter)).toLowerCase());

                const renderAdminCourseCard = (course: Course) => {
                  const units = courseLessonsMap[course.id] || [];
                  const isUnitsExpanded = expandedCourseLessons[course.id] ?? false;
                  const resolvedCourseInstructor = resolveActiveInstructor(course, educators);
                  const courseAssignKey = `course_${course.id}`;

                  return (
                    <div
                      key={course.id}
                      className="rounded-xl border border-slate-200 bg-white hover:border-slate-300 transition-all flex flex-col justify-between shadow-xs overflow-hidden"
                    >
                      <div className="p-4 space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3">
                            <img
                              src={getCourseCoverImage(course)}
                              alt={course.title}
                              className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-200"
                              onError={(e) => {
                                const target = e.currentTarget;
                                target.onerror = null;
                                target.src = getCourseCoverImage(undefined, course.serviceId);
                              }}
                            />
                            <div>
                              <h4 className="font-bold text-sm text-slate-900 leading-snug wrap-break-word">
                                {course.title}
                              </h4>
                                <div className="flex items-center gap-1.5 mt-1 text-[11px] text-slate-500 flex-wrap">
                                  <span className="capitalize">{course.serviceId.replace('-', ' ')}</span>
                                  {placementLines(course).map((line) => (
                                    <span key={line} className="px-1.5 py-0.5 rounded font-semibold text-indigo-800 bg-indigo-50 border border-indigo-200">{line}</span>
                                  ))}
                                  {courseTerms(course) && (
                                    <>
                                      <span>•</span>
                                      <span className="px-1.5 py-0.5 rounded font-semibold text-blue-800 bg-blue-50 border border-blue-200">
                                        {courseTerms(course)}
                                      </span>
                                    </>
                                  )}
                                  <span>•</span>
                                  <span className="px-1.5 py-0.5 rounded font-semibold text-amber-900 bg-amber-50 border border-amber-200">
                                    {courseSportLabel(course.sportId, sports)}
                                  </span>
                                  <span>•</span>
                                  <span>{course.level}</span>
                                  <span>•</span>
                                  <span>{course.duration}</span>
                                </div>
                              </div>
                            </div>

                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 border ${
                                course.publicationStatus === 'published'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {course.publicationStatus === 'published' && isComingSoon(course) ? 'coming soon' : course.publicationStatus}
                            </span>
                          </div>

                          {/* Course Tuition (Free or UGX + Live FOREX USD) */}
                          {(() => {
                            const pricing = resolveCoursePricing(course, forexRateData.ugxPerUsd);
                            return pricing.isFree ? (
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-bold">
                                <span>FREE</span>
                                <span className="text-emerald-600 font-medium">&bull; UGX 0 ($0.00 USD)</span>
                              </div>
                            ) : (
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-[11px] font-bold">
                                <span>{pricing.ugxFormatted}</span>
                                <span className="text-emerald-700">&bull; &asymp; {pricing.usdFormatted} USD</span>
                              </div>
                            );
                          })()}

                          <ReadMore lines={2} className="text-xs text-slate-600 leading-relaxed">
                            {course.description}
                          </ReadMore>

                          {/* Course Lead Instructor Status & Quick Reassignment */}
                          <div className="flex items-center justify-between gap-2 flex-wrap pt-1 text-[11px]">
                            {resolvedCourseInstructor.isAssigned ? (
                              <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 border border-slate-200 text-slate-800 font-semibold">
                                <GraduationCap className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                <span>Lead: {resolvedCourseInstructor.instructorName}</span>
                              </div>
                            ) : (
                              <div className="w-full p-2 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-2 flex-wrap">
                                <span className="font-bold text-amber-900 flex items-center gap-1">
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                                  <span>Unassigned — Needs Educator</span>
                                </span>
                                {activeEducators.length > 0 ? (
                                  <select
                                    aria-label={`Assign lead educator for ${course.title}`}
                                    disabled={assigningInstructorKey === courseAssignKey}
                                    value=""
                                    onChange={(e) => void handleQuickAssignCourseInstructor(course, e.target.value)}
                                    className="px-2 py-1 rounded-md bg-white border border-amber-300 text-[11px] font-semibold text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-200 cursor-pointer disabled:opacity-50"
                                  >
                                    <option value="">
                                      {assigningInstructorKey === courseAssignKey ? 'Assigning...' : '+ Assign Educator...'}
                                    </option>
                                    {activeEducators.map((edu) => (
                                      <option key={edu.id || edu.uid} value={edu.id || edu.uid}>
                                        {edu.displayName} ({edu.email})
                                      </option>
                                    ))}
                                  </select>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setActiveTab('educators')}
                                    className="text-[11px] font-bold text-blue-700 hover:underline cursor-pointer"
                                  >
                                    Provision Educator →
                                  </button>
                                )}
                              </div>
                            )}
                          </div>

                          {/* Course Units Accordion Section (Grouped by Year -> Semester) */}
                          <div className="pt-2 border-t border-slate-100 space-y-2">
                            <div className="flex items-center justify-between">
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedCourseLessons((prev) => ({
                                    ...prev,
                                    [course.id]: !prev[course.id],
                                  }))
                                }
                                className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-700 hover:text-blue-900"
                              >
                                {isUnitsExpanded ? (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronRight className="w-3.5 h-3.5" />
                                )}
                                <span>{course.modules?.length ? partWord(course) === 'module' ? `Modules (${course.modules.length})` : `Modules (${course.modules.length}) and sub-modules (${units.length})` : `Modules (${units.length})`}</span>
                              </button>

                              <div className="flex items-center gap-1.5 flex-wrap">
                                {Boolean(course.modules?.length) && (
                                  <button
                                    type="button"
                                    onClick={() => setPricesFor(course)}
                                    className="px-2.5 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[11px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                  >
                                    <Coins className="w-3 h-3 text-amber-700" aria-hidden="true" />
                                    <span>Module prices</span>
                                  </button>
                                )}
                                {units.length > 0 && !course.modules?.length && (() => {
                                  const feeAlloc = resolveUnitFeeAllocations(course, units, forexRateData.ugxPerUsd);
                                  return (
                                    <>
                                      <span
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border ${
                                          feeAlloc.isBalanced100
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                            : 'bg-amber-50 text-amber-800 border-amber-200'
                                        }`}
                                      >
                                        Fee Split: {feeAlloc.totalAllocatedPercentage}%
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleSplitCourseUnitFeesEqually(course)}
                                        className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                                        title="Divide the course fee equally (100%) across all modules"
                                      >
                                        <Percent className="w-3 h-3 text-amber-700" />
                                        <span>Split 100% Equally</span>
                                      </button>
                                    </>
                                  );
                                })()}

                                <button
                                  type="button"
                                  onClick={() => {
                                    setExpandedCourseLessons((prev) => ({ ...prev, [course.id]: true }));
                                    setModuleDialog({ course, module: null });
                                  }}
                                  className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-semibold flex items-center gap-1 transition-colors"
                                >
                                  <ListPlus className="w-3 h-3" />
                                  <span>Add module</span>
                                </button>
                              </div>
                            </div>

                            {/* Expanded Units List Grouped by Year & Semester */}
                            {isUnitsExpanded && (() => {
                              const feeAlloc = resolveUnitFeeAllocations(course, units, forexRateData.ugxPerUsd);
                              return (
                                <div className="space-y-3 pt-1 pl-2 border-l-2 border-blue-200 animate-in fade-in">
                                  {units.length === 0 && !course.modules?.length ? (
                                    <div className="text-[12px] text-slate-600 py-1">
                                      Nothing here yet. Press &quot;Add module&quot; to start with Module 1. Then add its sub-modules, topics and sub-topics.
                                    </div>
                                  ) : (
                                    groupUnitsByYearAndSemester(units, course, { emptyModules: true }).map((yearGroup) => (
                                      <div key={yearGroup.yearLabel} className="space-y-2">
                                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800 uppercase tracking-wider">
                                          <span className="px-2 py-0.5 rounded bg-slate-800 text-white text-[10px]">
                                            {yearGroup.yearLabel}
                                          </span>
                                        </div>

                                        {yearGroup.semesters.map((semGroup) => (
                                          <div key={`${yearGroup.yearLabel}-${semGroup.semesterLabel}`} className="space-y-1.5 pl-2 border-l border-slate-200">
                                            <div className="text-[10px] font-bold text-blue-700 uppercase tracking-wider">
                                              {semGroup.semesterLabel} ({countModules(semGroup.modules)} {countModules(semGroup.modules) === 1 ? 'module' : 'modules'})
                                            </div>

                                            {semGroup.modules.map((group) => (
                                              <React.Fragment key={group.module?.id || 'other'}>
                                                <ModuleHeading
                                                  group={group}
                                                  hasModules={Boolean(course.modules?.length)}
                                                  note={(() => {
                                                    const module = !feeAlloc.coursePricing.isFree && group.units.length > 0 ? payableModuleOf(group.units[0].unit.id, payableModules(units, course)) : undefined;
                                                    return module && `Learners pay ${moduleFee(module, course, units, new Set(), forexRateData.ugxPerUsd).ugxFormatted}`;
                                                  })()}
                                                >
                                                {group.module && (
                                                  <ModuleActions
                                                    group={group}
                                                    first={semGroup.modules[0]?.module?.id === group.module.id}
                                                    last={semGroup.modules.filter((m) => m.module).at(-1)?.module?.id === group.module.id}
                                                    busy={savingStructure}
                                                    onAddUnit={() => handleOpenAddUnit(course, group.module!.id)}
                                                    onEdit={() => setModuleDialog({ course, module: group.module })}
                                                    onMove={(by) => void saveStructure(course, moveModule(course, group.module!.id, by), units)}
                                                    onDelete={() => handleDeleteModule(course, group)}
                                                  />
                                                )}
                                              </ModuleHeading>
                                                {group.units.map(({ unit, number }, placeInModule) => {
                                              const topicCount = unit.topics?.length || 0;
                                              const videoCount = unit.videos?.length || 0;
                                              const resourceCount = unit.resources?.length || 0;
                                              const bookCount = unit.books?.length || 0;
                                              const quizCount = unit.quizQuestions?.length || 0;
                                              const unitAlloc = feeAlloc.allocationsByLessonId[unit.id];

                                              return (
                                                <div
                                                  key={unit.id}
                                                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs hover:border-slate-300 transition-colors"
                                                >
                                                  <div className="min-w-0 pr-2 space-y-1">
                                                    <div className="font-semibold text-slate-900 min-w-0 wrap-break-word flex items-center gap-2 flex-wrap">
                                                      <span className="min-w-5 h-5 px-1 rounded-md bg-blue-100 text-blue-800 font-bold text-[10px] flex items-center justify-center shrink-0">
                                                        {number}
                                                      </span>
                                                      <span className="min-w-0 wrap-break-word">{unit.title}</span>
                                                      {unitAlloc && !course.modules?.length && (
                                                        <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-bold shrink-0">
                                                          {unitAlloc.percentage}% Fee
                                                          {!feeAlloc.coursePricing.isFree &&
                                                            ` • ${unitAlloc.ugxFormatted} (${unitAlloc.usdFormatted})`}
                                                        </span>
                                                      )}
                                                    </div>

                                                    <div className="text-[10px] text-slate-500 flex items-center gap-2 flex-wrap pl-7">
                                                      <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-800 font-semibold border border-blue-200">
                                                        {unit.year || yearGroup.yearLabel} • {unit.semester || semGroup.semesterLabel}
                                                      </span>
                                                      <span>{unit.estimatedDuration}</span>
                                                      <span>•</span>
                                                      <span className="capitalize">{unit.contentType.replace('_', ' ')}</span>

                                                      <div className="flex items-center gap-1 flex-wrap ml-1">
                                                        {(() => {
                                                          const resolvedUnitInst = resolveActiveInstructor(unit, educators);
                                                          const unitAssignKey = `lesson_${course.id}_${unit.id}`;
                                                          if (resolvedUnitInst.isAssigned) {
                                                            return (
                                                              <span className="px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 font-medium border border-slate-200">
                                                                Instructor: {resolvedUnitInst.instructorName}
                                                              </span>
                                                            );
                                                          }
                                                          return (
                                                            <span className="inline-flex items-center gap-1.5 px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 font-semibold border border-amber-200">
                                                              <span>No educator yet</span>
                                                              {activeEducators.length > 0 && (
                                                                <select
                                                                  aria-label={`Assign educator for module ${unit.title}`}
                                                                  disabled={assigningInstructorKey === unitAssignKey}
                                                                  value=""
                                                                  onChange={(e) => void handleQuickAssignUnitInstructor(course, unit, e.target.value)}
                                                                  className="px-1.5 py-0.5 rounded bg-white border border-amber-300 text-[10px] font-semibold text-slate-900 cursor-pointer disabled:opacity-50"
                                                                >
                                                                  <option value="">
                                                                    {assigningInstructorKey === unitAssignKey ? 'Assigning...' : '+ Assign...'}
                                                                  </option>
                                                                  {activeEducators.map((edu) => (
                                                                    <option key={edu.id || edu.uid} value={edu.id || edu.uid}>
                                                                      {edu.displayName}
                                                                    </option>
                                                                  ))}
                                                                </select>
                                                              )}
                                                            </span>
                                                          );
                                                        })()}
                                                        {topicCount > 0 && (
                                                          <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 font-medium border border-blue-200">
                                                            {topicCount} Topics
                                                          </span>
                                                        )}
                                                        {videoCount > 0 && (
                                                          <span className="px-1.5 py-0.2 rounded bg-red-50 text-red-700 font-medium border border-red-200">
                                                            {videoCount} Videos
                                                          </span>
                                                        )}
                                                        {resourceCount > 0 && (
                                                          <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 font-medium border border-amber-200">
                                                            {resourceCount} Resources
                                                          </span>
                                                        )}
                                                        {bookCount > 0 && (
                                                          <span className="px-1.5 py-0.2 rounded bg-purple-50 text-purple-700 font-medium border border-purple-200">
                                                            {bookCount} Books
                                                          </span>
                                                        )}
                                                        {quizCount > 0 && (
                                                          <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 font-medium border border-emerald-200">
                                                            {quizCount} MCQs
                                                          </span>
                                                        )}
                                                        {topicCount === 0 && videoCount === 0 && resourceCount === 0 && bookCount === 0 && quizCount === 0 && (
                                                          <span className="text-slate-400 italic">No extra media attached</span>
                                                        )}
                                                      </div>
                                                    </div>
                                                  </div>

                                                <div className="flex items-center gap-1.5 shrink-0 pl-7 sm:pl-0">
                                                  {!group.direct && <MoveButtons
                                                    name={unit.title}
                                                    first={placeInModule === 0}
                                                    last={placeInModule === group.units.length - 1}
                                                    busy={savingStructure}
                                                    onMove={(by) => void saveStructure(course, orderedModules(course), moveUnit(units, course, unit.id, by))}
                                                  />}
                                                  <button
                                                    type="button"
                                                    onClick={() => handleOpenEditUnit(course, unit)}
                                                    className="px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-[11px] flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
                                                    title="Add or edit module topics, videos, resources, books, links, Year/Semester, and MCQs"
                                                  >
                                                    <Sparkles className="w-3 h-3 text-blue-200" />
                                                    <span>Add / Manage Content</span>
                                                  </button>
                                                  {!group.direct && <button
                                                    type="button"
                                                    onClick={() => handleDeleteUnit(course.id, unit.id)}
                                                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                                                    title={`Delete ${partWord(course)}`}
                                                    aria-label={`Delete ${unit.title}`}
                                                  >
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                  </button>}
                                                </div>
                                              </div>
                                            );
                                          })}
                                              </React.Fragment>
                                            ))}
                                        </div>
                                      ))}
                                    </div>
                                  ))
                                )}
                              </div>
                            );
                            })()}
                          </div>
                        </div>

                        {/* Course Card Actions Footer */}
                        <div className="p-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setActiveTab('materials')}
                              className="px-2 py-1 rounded-lg bg-white hover:bg-blue-50 text-blue-700 border border-slate-200 font-semibold text-[11px] flex items-center gap-1 shadow-2xs"
                              title="Curriculum Materials"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Materials</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setActiveTab('grading')}
                              className="px-2 py-1 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-slate-200 font-semibold text-[11px] flex items-center gap-1 shadow-2xs"
                              title="Grading Console"
                            >
                              <Award className="w-3 h-3" />
                              <span>Grade</span>
                            </button>
                          </div>

                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingCourse(course);
                                setCourseForm({
                                  ...course,
                                  sportId: course.sportId || 'all-sports',
                                  subcategory: course.subcategory || '',
                                  subcategoryId: course.subcategoryId || '',
                                  year: course.year || 'Year 1',
                                  semester: course.semester || 'Semester 1',
                                  instructorId: resolvedCourseInstructor.isAssigned ? resolvedCourseInstructor.instructorId : '',
                                  instructorName: resolvedCourseInstructor.isAssigned ? resolvedCourseInstructor.instructorName : '',
                                  instructorEmail: resolvedCourseInstructor.isAssigned ? resolvedCourseInstructor.instructorEmail : '',
                                  isFree: course.isFree ?? (typeof course.priceUgx === 'number' ? course.priceUgx === 0 : true),
                                  priceUgx: course.priceUgx ?? 0,
                                  priceUsd: course.priceUsd ?? 0,
                                });
                                setCourseUnitsToCreate([]);
                                setCourseModalOpen(true);
                              }}
                              className="p-1.5 rounded-lg bg-white hover:bg-slate-200 text-slate-700 border border-slate-200"
                              title="Edit Course"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCourse(course.id)}
                              className="p-1.5 rounded-lg bg-white hover:bg-red-50 text-red-600 border border-slate-200"
                              title="Delete Course"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  };

                  const openAddCourseForCatSub = (sub?: CourseSubcategory) => {
                    setEditingCourse(null);
                    const catApp = resolveCategoryApp(cat);
                    const targetServiceId: ServiceId =
                      catApp !== 'all'
                        ? catApp
                        : selectedAdminService !== 'all' && categoryInAcademy(cat, selectedAdminService)
                        ? selectedAdminService
                        : categoryAcademies(cat)[0];
                    setCourseForm({
                      title: '',
                      serviceId: targetServiceId,
                      sportId: selectedSportFilter !== 'all' ? selectedSportFilter : 'all-sports',
                      category: cat.name,
                      subcategory: sub?.name || '',
                      subcategoryId: sub?.id || '',
                      year: 'Year 1',
                      semester: 'Semester 1',
                      description: '',
                      level: 'Beginner',
                      duration: '',
                      deliveryMode: 'Online Self-Paced',
                      thumbnail: '',
                      publicationStatus: 'published',
                      isFree: true,
                      priceUgx: 0,
                      priceUsd: 0,
                      learningObjectives: [],
                      learningOutcomes: [],
                      competences: [],
                      learningTools: [],
                      pedagogicalMethods: [],
                      assessmentCriteria: [],
                      qualityWatchpoints: [],
                    });
                    setCourseUnitsToCreate([]);
                    setCourseModalOpen(true);
                  };

                  return (
                    <div
                      key={cat.id}
                      className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs space-y-5"
                    >
                      {/* Category Header */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
                        <div className="flex items-start gap-3">
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${getCategoryColorClass(cat.name)}`}>
                            {renderCategoryIcon(cat.name, "w-5 h-5")}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-bold text-base text-slate-900">
                                {cat.name}
                              </h3>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-50 text-indigo-700 border border-indigo-200">
                                {declaredSubs.length} {declaredSubs.length === 1 ? 'Subcategory' : 'Subcategories'}
                              </span>
                              <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                                {categoryCourses.length} {categoryCourses.length === 1 ? 'Course' : 'Courses'}
                              </span>
                              <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                resolveCategoryApp(cat) === 'all'
                                  ? 'bg-slate-100 text-slate-700 border-slate-300'
                                  : resolveCategoryApp(cat) === 'code-academy'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : resolveCategoryApp(cat) === 'athlete-education'
                                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                  : resolveCategoryApp(cat) === 'referees-academy'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-teal-50 text-teal-800 border-teal-200'
                              }`}>
                                {academyLabel(cat)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {cat.description}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                          {/* Edit Category & Manage Subcategories (Admin Authority) */}
                          {isAdmin && (
                            <>
                              <button
                                type="button"
                                onClick={() => openEditCategoryModal(cat)}
                                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                                title="Edit category name, description, scope, or subcategories"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>Edit Category</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditCategoryModal(cat)}
                                className="px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                                title="Add or manage subcategories inside this category"
                              >
                                <Layers className="w-3.5 h-3.5" />
                                <span>Manage Subcategories ({declaredSubs.length})</span>
                              </button>
                            </>
                          )}

                          {/* Add course specifically to this category */}
                          <button
                            type="button"
                            onClick={() => openAddCourseForCatSub()}
                            className="px-3 py-1.5 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>+ Add Course to {cat.name}</span>
                          </button>

                          {/* Delete Category (All categories, Admin only) */}
                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => handleDeleteCategory(cat.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
                              title="Delete Category"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                    {(tabs.length > 0 || levelToAdd) && (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <LevelButtons admin category={cat.name} total={categoryCourses.length} tabs={tabs} value={chosenLevel} onChange={(name) => setAdminLevelOf((prev) => ({ ...prev, [cat.id]: name }))} />
                        {levelToAdd && (
                          <button type="button" onClick={() => openAddCourseForCatSub(levelToAdd)} className="px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-semibold flex items-center gap-1 cursor-pointer">
                            <Plus className="w-3 h-3" aria-hidden="true" />
                            <span>Add Course to {levelToAdd.name}</span>
                          </button>
                        )}
                      </div>
                    )}
                    {chosenLevel === NO_SUB && <p className="text-[11px] text-amber-800">Edit these courses and choose a subcategory, so learners can find them by level.</p>}

                    {categoryCourses.length === 0 ? (
                      <div className="py-8 text-center text-xs text-slate-400 bg-slate-50/50 rounded-xl border border-dashed border-slate-200 space-y-2.5">
                        <BookOpen className="w-6 h-6 mx-auto text-slate-300" />
                        <div>No courses {selectedSubcategoryFilter === 'all' ? '' : `for ${selectedSubcategoryFilter} `}under <strong>{cat.name}</strong> yet.</div>
                        <div className="flex items-center justify-center gap-3 flex-wrap">
                          {isAdmin && declaredSubs.length === 0 && (
                            <button
                              type="button"
                              onClick={() => openEditCategoryModal(cat)}
                              className="inline-flex items-center gap-1 text-xs text-indigo-600 font-semibold hover:underline cursor-pointer"
                            >
                              <Layers className="w-3.5 h-3.5" />
                              <span>+ Add Subcategories (e.g. Specialization / Track)</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openAddCourseForCatSub()}
                            className="inline-flex items-center gap-1 text-xs text-blue-600 font-semibold hover:underline cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" />
                            <span>Add the first course under {cat.name}</span>
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {shownCourses.map((course: Course) => renderAdminCourseCard(course))}
                      </div>
                    )}

                    {emptySubcategories.length > 0 && (
                      <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <span className="block text-[11px] font-semibold text-slate-600">No courses yet. Press one to add a course:</span>
                        <div className="flex flex-wrap gap-1.5">
                          {emptySubcategories.map((s) => (
                            <button key={s.id} type="button" onClick={() => openAddCourseForCatSub(s)} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 text-slate-700 border border-slate-200 text-[11px] font-semibold cursor-pointer">
                              <Plus className="w-3 h-3 text-blue-600" aria-hidden="true" />
                              {s.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            /* TABLE VIEW */
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                    <th className="py-3 px-4">Title & Service</th>
                    <th className="py-3 px-4">Sport Discipline</th>
                    <th className="py-3 px-4">Category & Subcategory</th>
                    <th className="py-3 px-4">Modules</th>
                    <th className="py-3 px-4">Tuition (UGX / USD)</th>
                    <th className="py-3 px-4">Level</th>
                    <th className="py-3 px-4">Duration</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredCourses.filter((c) =>
                    (selectedCategoryFilter === 'all' || courseInCategory(c, selectedCategoryFilter)) &&
                    (selectedSubcategoryFilter === 'all' || courseInSubcategory(c, selectedSubcategoryFilter, categories, selectedCategoryFilter === 'all' ? undefined : selectedCategoryFilter))
                  ).length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-8 text-center text-slate-500">
                        No courses found in {getServiceLabel(selectedAdminService)}.
                      </td>
                    </tr>
                  ) : (
                    filteredCourses
                      .filter((c) =>
                        (selectedCategoryFilter === 'all' || courseInCategory(c, selectedCategoryFilter)) &&
                        (selectedSubcategoryFilter === 'all' || courseInSubcategory(c, selectedSubcategoryFilter, categories, selectedCategoryFilter === 'all' ? undefined : selectedCategoryFilter))
                      )
                      .map((course: Course) => {
                      const units = courseLessonsMap[course.id] || [];
                      const resolvedLead = resolveActiveInstructor(course, educators);
                      const rowAssignKey = `course_${course.id}`;
                      return (
                        <tr key={course.id} className="hover:bg-slate-50 transition-colors">
                          <td className="py-3.5 px-4">
                            <div className="font-semibold text-slate-900">{course.title}</div>
                            <div className="text-[11px] text-slate-500 capitalize">{course.serviceId.replace('-', ' ')}</div>
                            <div className="mt-1">
                              {resolvedLead.isAssigned ? (
                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-semibold">
                                  Lead: {resolvedLead.instructorName}
                                </span>
                              ) : (
                                <div className="inline-flex items-center gap-1.5 flex-wrap">
                                  <span className="px-1.5 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-bold">
                                    Unassigned
                                  </span>
                                  {activeEducators.length > 0 && (
                                    <select
                                      aria-label={`Assign lead educator for ${course.title}`}
                                      disabled={assigningInstructorKey === rowAssignKey}
                                      value=""
                                      onChange={(e) => void handleQuickAssignCourseInstructor(course, e.target.value)}
                                      className="px-1.5 py-0.5 rounded bg-white border border-amber-300 text-[10px] font-semibold text-slate-900 cursor-pointer disabled:opacity-50"
                                    >
                                      <option value="">
                                        {assigningInstructorKey === rowAssignKey ? 'Assigning...' : '+ Assign...'}
                                      </option>
                                      {activeEducators.map((edu) => (
                                        <option key={edu.id || edu.uid} value={edu.id || edu.uid}>
                                          {edu.displayName}
                                        </option>
                                      ))}
                                    </select>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-50 text-amber-900 border border-amber-200">
                              {courseSportLabel(course.sportId, sports)}
                            </span>
                          </td>
                          <td className="py-3.5 px-4">
                            <div className="flex items-center gap-1 flex-wrap">
                              {placementLines(course).map((line, i) => (
                                <span key={line} className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${getCategoryColorClass(courseCategories(course)[i])}`}>{line}</span>
                              ))}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-semibold text-slate-700">
                            <button
                              type="button"
                              onClick={() => setModuleDialog({ course, module: null })}
                              className="hover:underline text-blue-600"
                              title="Click to add/manage modules"
                            >
                              {modulesLabel(units, course)}
                            </button>
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap">
                            {(() => {
                              const pricing = resolveCoursePricing(course, forexRateData.ugxPerUsd);
                              return pricing.isFree ? (
                                <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px]">
                                  FREE ($0.00)
                                </span>
                              ) : (
                                <div className="space-y-0.5">
                                  <div className="font-bold text-slate-900">{pricing.ugxFormatted}</div>
                                  <div className="text-[11px] font-semibold text-emerald-700">&asymp; {pricing.usdFormatted} USD</div>
                                </div>
                              );
                            })()}
                          </td>
                          <td className="py-3.5 px-4 text-slate-600">{course.level}</td>
                          <td className="py-3.5 px-4 text-slate-600">{course.duration}</td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                course.publicationStatus === 'published'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {course.publicationStatus === 'published' && isComingSoon(course) ? 'coming soon' : course.publicationStatus}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => setModuleDialog({ course, module: null })}
                                className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold flex items-center gap-1 transition-colors"
                                title="Add Module to Course"
                              >
                                <ListPlus className="w-3 h-3" />
                                <span>+ Module</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingCourse(course);
                                  setCourseForm({
                                    ...course,
                                    sportId: course.sportId || 'all-sports',
                                    subcategory: course.subcategory || '',
                                    subcategoryId: course.subcategoryId || '',
                                    year: course.year || 'Year 1',
                                    semester: course.semester || 'Semester 1',
                                    instructorId: resolvedLead.isAssigned ? resolvedLead.instructorId : '',
                                    instructorName: resolvedLead.isAssigned ? resolvedLead.instructorName : '',
                                    instructorEmail: resolvedLead.isAssigned ? resolvedLead.instructorEmail : '',
                                    isFree: course.isFree ?? (typeof course.priceUgx === 'number' ? course.priceUgx === 0 : true),
                                    priceUgx: course.priceUgx ?? 0,
                                    priceUsd: course.priceUsd ?? 0,
                                  });
                                  setCourseModalOpen(true);
                                }}
                                className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                                title="Edit Course"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteCourse(course.id)}
                                className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600 border border-red-200"
                                title="Delete Course"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* SPORTS TAB */}
      {isAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'sports' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Sports Tracks Configuration</h2>
              <p className="text-xs text-slate-500">Edit topics, images and descriptions. To add, rename, reorder or hide a sport, use Our Sports Offer.</p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('sport-logos')}
              className="px-4 py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold text-xs flex items-center gap-2 transition-colors cursor-pointer shrink-0"
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>Manage Homepage "Our Sports Offer" Logos</span>
            </button>
          </div>

          {sports.length === 0 ? (
            <div className="p-8 rounded-2xl bg-slate-50 border border-dashed border-slate-300 text-center space-y-2">
              <Trophy className="w-7 h-7 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800">No sports tracks added yet</p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Add sport disciplines via Our Sports Offer Logos or when configuring coaching courses.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {sports.map((sport) => (
                <div key={sport.id} className="p-5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center border border-teal-200 shrink-0">
                        <SportIcon sportId={sport.id} size={18} />
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-slate-900">{sport.name}</h3>
                        <span className="text-[10px] text-teal-700 font-semibold">Sport #{sport.sortOrder}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => {
                        setEditingSport(sport);
                        setSportModalOpen(true);
                      }}
                      className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs flex items-center gap-1 font-medium"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit</span>
                    </button>
                  </div>
                  <ReadMore lines={2} className="text-xs text-slate-600">{sport.description}</ReadMore>
                  <div className="text-[11px] text-teal-800 wrap-break-word font-medium">
                    {sport.coachingTopics?.length ? `Topics: ${sport.coachingTopics.join(', ')}` : 'No coaching topics yet'}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ENQUIRIES TAB (Strictly scoped to active platform) */}
      {isAdmin && activeTab === 'enquiries' && (
        <div className="space-y-6">
          {(isSuperAdmin || effectiveAdminPlatform === 'sportech-education') && <ParentRequestsPanel hideWhenEmpty />}
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-slate-900">Contact Enquiries Inbox</h2>
              <p className="text-xs text-slate-500">Incoming inquiries for {platformEnquiriesScopeLabel}.</p>
            </div>
            <span className="text-xs text-slate-500 font-medium">Total: {platformScopedEnquiries.length}</span>
          </div>

          {platformScopedEnquiries.length === 0 ? (
            <div className="p-8 rounded-xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
              No enquiries received for {platformEnquiriesScopeLabel}.
            </div>
          ) : (
            <div className="space-y-3">
              {platformScopedEnquiries.map((enq) => (
                <div key={enq.id} className="p-5 rounded-xl bg-white border border-slate-200 space-y-3 shadow-xs">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900">{enq.name}</span>
                        <span className="text-xs text-slate-500">({enq.email})</span>
                        {enq.phone && <span className="text-xs text-slate-400">• {enq.phone}</span>}
                      </div>
                      <div className="text-[11px] text-blue-700 font-medium mt-0.5">
                        Target Service: {enq.serviceId} • Subject: {enq.subject}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <select
                        value={enq.status}
                        onChange={(e) => handleUpdateEnquiryStatus(enq.id, e.target.value as any)}
                        className="px-2.5 py-1 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-600"
                      >
                        <option value="new">New</option>
                        <option value="in_review">In Review</option>
                        <option value="responded">Responded</option>
                        <option value="archived">Archived</option>
                      </select>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 p-3 rounded-lg bg-slate-50 border border-slate-200 leading-relaxed whitespace-pre-line break-words">
                    {enq.message}
                  </p>
                  <div className="text-[10px] text-slate-400">
                    Received: {safeFormatDateTime(enq.createdAt)}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Task 7.5: footer "updates" sign-ups for this platform */}
          {updatesServiceForPlatform(effectiveAdminPlatform) && (
            <UpdatesSignupsPanel service={updatesServiceForPlatform(effectiveAdminPlatform)!} />
          )}
        </div>
      )}

      {/* ENROLMENTS AUDIT TAB */}
      {isAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'enrolments' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">Learner Enrolment Audit</h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-slate-100 text-slate-700 border border-slate-200">
                  Cohort Audit &amp; Payment Confirmation
                </span>
              </div>
              <p className="text-xs text-slate-500">Enrolment log for {getServiceLabel(selectedAdminService)}.</p>
            </div>
            <span className="text-xs text-slate-500 font-medium">Total Enrolled: {filteredEnrolments.length}</span>
          </div>

          <section aria-label="Waiting for payment" className="space-y-3">
            <h3 className="text-base font-bold text-slate-900">Waiting for payment ({waitingEnrolments.length})</h3>
            {waitingEnrolments.length === 0 && <p className="text-sm text-slate-600">Nobody is waiting. A request for a paid course shows here.</p>}
            {waitingEnrolments.map((enr) => {
              const request = waitingRequest(enr)!;
              const course = courses.find((c) => c.id === enr.courseId);
              const checked = course ? checkRequest(enr, course, courseLessonsMap[enr.courseId] || [], forexRateData.ugxPerUsd) : null;
              return (
                <div key={enr.id} className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 space-y-0.5 text-sm text-slate-700">
                    <p className="font-bold text-slate-900 break-words">{learnerName(enr.userId)}</p>
                    <p className="break-words">{enr.courseTitle}</p>
                    <p>
                      {request.scope === 'full' ? (enr.status === 'active' ? 'All other modules' : 'Whole course') : moduleCountText(enr.courseId, request.unitIds)}
                      {checked && <strong className="text-slate-900"> · {formatUgx(checked.amountUgx)}</strong>}
                      {request.requestedAt ? ` · ${safeFormatDate(request.requestedAt)}` : ''}
                    </p>
                    {checked?.differs && <p className="font-semibold text-amber-800">The request says {formatUgx(checked.requestedUgx)}. Please check.</p>}
                  </div>
                  <button type="button" onClick={() => setConfirmingEnrolment(enr)} className="min-h-[44px] shrink-0 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 cursor-pointer">
                    Mark as paid
                  </button>
                </div>
              );
            })}
          </section>

          {/* Explicit Role Boundary Notice (Educators cannot add or remove learners) */}
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-start gap-2.5">
            <Lock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <div>
              <strong className="font-bold text-slate-900">Learner Account Privileges:</strong> Learners enrol themselves via the platform course catalogue, and administrative credential provisioning is reserved for Super Admins. Educators monitor active learners and grade their submissions; educators cannot add or remove learners.
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                  <th className="py-3 px-4">User UID</th>
                  <th className="py-3 px-4">Course Title</th>
                  <th className="py-3 px-4">Access Scope &amp; Fee Paid</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Enrolled At</th>
                  <th className="py-3 px-4 text-right">Evaluation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEnrolments.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      No enrolments logged for {getServiceLabel(selectedAdminService)}.
                    </td>
                  </tr>
                ) : (
                  filteredEnrolments.map((enr) => {
                    const isCancelled = enr.status === 'cancelled';
                    const isPartial = enr.accessScope === 'partial_units';
                    const paymentRequest = waitingRequest(enr);
                    const requestCourse = paymentRequest && courses.find((c) => c.id === enr.courseId);
                    const checkedRequest = requestCourse ? checkRequest(enr, requestCourse, courseLessonsMap[enr.courseId] || [], forexRateData.ugxPerUsd) : null;
                    const isAwaitingPayment = enr.status === 'pending_payment';
                    return (
                      <tr key={enr.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-500">{enr.userId}</td>
                        <td className="py-3 px-4">
                          <div className="font-semibold text-slate-900">{enr.courseTitle}</div>
                          <div className="text-[10px] text-slate-500 capitalize">{enr.serviceId}</div>
                        </td>
                        <td className="py-3 px-4">
                          {!isAwaitingPayment && (
                          <div className="font-semibold text-slate-800">
                            {isPartial
                              ? `${moduleCountText(enr.courseId, enr.paidUnitIds)} (${enr.paidPercentage ?? 0}%)`
                              : 'Full Course (100%)'}
                          </div>
                          )}
                          {paymentRequest && (
                            <div className="text-[11px] text-black mt-0.5">
                              Requested: {paymentRequest.scope === 'full' ? 'full course' : moduleCountText(enr.courseId, paymentRequest.unitIds)}
                              {checkedRequest ? ` · ${formatUgx(checkedRequest.amountUgx)}` : ''}
                              {checkedRequest?.differs && <span className="mt-0.5 block font-semibold text-amber-800">The request says {formatUgx(checkedRequest.requestedUgx)}. Please check.</span>}
                            </div>
                          )}
                          {typeof enr.paidAmountUgx === 'number' && (
                            <div className="text-[10px] text-slate-500">
                              {formatUgx(enr.paidAmountUgx)} ({formatUsd(enr.paidAmountUsd || 0)})
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4">
                          <span
                            className={`px-2 py-0.5 rounded border text-[10px] font-bold uppercase ${
                              isCancelled
                                ? 'bg-slate-100 text-slate-600 border-slate-300'
                                : isAwaitingPayment
                                  ? 'bg-white text-[#245BFF] border-[#245BFF]'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            }`}
                          >
                            {isCancelled ? 'Unenrolled' : isAwaitingPayment ? 'Awaiting payment' : enr.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-slate-500 text-[11px]">{safeFormatDate(enr.enrolledAt)}</td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex flex-wrap justify-end gap-1.5">
                          {paymentRequest && (
                            <button
                              type="button"
                              onClick={() => setConfirmingEnrolment(enr)}
                              className="px-2.5 py-1 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                            >
                              <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                              <span>Mark as paid</span>
                            </button>
                          )}
                          <button
                            onClick={() => setActiveTab('grading')}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 text-xs font-semibold inline-flex items-center gap-1 transition-colors"
                          >
                            <Award className="w-3 h-3" />
                            <span>Grade Submissions</span>
                          </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Task 8.5: online (Pesapal) course payments and refunds */}
          <AdminPaymentsPanel service="education" />
        </div>
      )}

      {/* EDUCATORS MANAGEMENT TAB */}
      {isAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'educators' && (
        <div className="space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-slate-900">
                  Course Educators & Curriculum Managers
                </h2>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-indigo-50 text-indigo-800 border border-indigo-200">
                  Overall Service Scope
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                Educators have overall authority to manage courses, lessons, and content across all services. Educators do not sign up themselves; administrators provision their accounts here and provide them with their username and password.
              </p>
            </div>
          </div>

          {/* Creation Form for Administrators */}
          {isAdmin ? (
            <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 shadow-xs space-y-5 text-slate-900">
              <div className="flex items-center justify-between border-b border-slate-200 pb-3">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-200">
                    <GraduationCap className="w-4 h-4" />
                  </div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Provision New Educator Account
                  </h3>
                </div>
                <span className="text-[11px] text-blue-700 font-semibold flex items-center gap-1">
                  <Shield className="w-3.5 h-3.5" />
                  <span>Admin Authority</span>
                </span>
              </div>

              {educatorSuccess && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>{educatorSuccess}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {lastCreatedEducator && (
                      <button
                        type="button"
                        onClick={() => setSendCredsEducator(lastCreatedEducator)}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Send className="w-3.5 h-3.5" />
                        <span>Send Credentials Now</span>
                      </button>
                    )}
                    <button
                      onClick={() => {
                        setEducatorSuccess(null);
                        setLastCreatedEducator(null);
                      }}
                      className="text-emerald-700 hover:text-emerald-900 p-1 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              <form noValidate onSubmit={handleCreateEducator} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={educatorForm.displayName}
                      onChange={(e) => {
                        const name = e.target.value;
                        const suggested = name.toLowerCase().replace(/[^a-z0-9]/g, '_').slice(0, 20);
                        setEducatorForm((prev) => ({
                          ...prev,
                          displayName: name,
                          username: prev.username ? prev.username : suggested,
                          email: prev.email ? prev.email : (suggested ? `${suggested}@sportech.internal` : ''),
                        }));
                      }}
                      placeholder="Full name"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Username * <span className="text-[10px] text-blue-600">(for Educator Sign In)</span>
                    </label>
                    <input
                      type="text"
                      required
                      value={educatorForm.username}
                      onChange={(e) => {
                        const u = e.target.value.toLowerCase().replace(/\s+/g, '_');
                        setEducatorForm((prev) => ({
                          ...prev,
                          username: u,
                          email: prev.email.includes('@sportech.internal') || !prev.email ? `${u}@sportech.internal` : prev.email,
                        }));
                      }}
                      placeholder="username"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={educatorForm.email}
                      onChange={(e) => setEducatorForm({ ...educatorForm, email: e.target.value })}
                      placeholder="educator@domain.com"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="text-xs font-semibold text-slate-700">
                        Initial Bootstrap Password * <span className="text-[10px] text-slate-400">(never stored)</span>
                      </label>
                      <button
                        type="button"
                        onClick={generateEducatorPassword}
                        className="text-[10px] text-blue-600 hover:text-blue-700 font-semibold"
                      >
                        Auto-Generate
                      </button>
                    </div>
                    <input
                      type="text"
                      required
                      value={educatorForm.password}
                      onChange={(e) => setEducatorForm({ ...educatorForm, password: e.target.value })}
                      placeholder={`At least ${PASSWORD_MIN_LENGTH} characters`}
                      aria-describedby="educator-password-rule"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-mono"
                    />
                    <p id="educator-password-rule" className="mt-1 text-[11px] text-slate-500">
                      Use capital and small letters, a number and a symbol.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Educator Specialization / Title
                    </label>
                    <input
                      type="text"
                      value={educatorForm.title}
                      onChange={(e) => setEducatorForm({ ...educatorForm, title: e.target.value })}
                      placeholder="Subject or coaching specialization"
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <div className="flex items-center justify-between mb-1.5">
                      <label className="block text-xs font-semibold text-slate-800">
                        Assigned Academy / App Access * <span className="text-[11px] font-normal text-slate-500">(Educator can belong to 1, 2, 3, or all 4)</span>
                      </label>
                      <div className="flex items-center gap-2 text-[10px]">
                        <button
                          type="button"
                          onClick={() =>
                            setEducatorForm((prev) => ({
                              ...prev,
                              assignedServices: [...adminEducationAllowedAcademies],
                            }))
                          }
                          className="text-blue-600 hover:text-blue-800 font-bold cursor-pointer"
                        >
                          Select Permitted ({adminEducationAllowedAcademies.length})
                        </button>
                        <span className="text-slate-300">|</span>
                        <button
                          type="button"
                          onClick={() => setEducatorForm((prev) => ({ ...prev, assignedServices: [] }))}
                          className="text-slate-500 hover:text-slate-700 font-medium cursor-pointer"
                        >
                          Clear
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {[
                        {
                          id: 'code-academy' as ServiceId,
                          name: 'Sportech Code Academy',
                          color: 'border-blue-300 bg-blue-50/50 text-blue-900',
                          badge: 'bg-blue-600 text-white',
                          desc: 'Software Engineering & Sports Data',
                        },
                        {
                          id: 'athlete-education' as ServiceId,
                          name: 'Sportech Athlete Academy',
                          color: 'border-indigo-300 bg-indigo-50/50 text-indigo-900',
                          badge: 'bg-indigo-600 text-white',
                          desc: 'Dual-Career, Finance & WADA Ethics',
                        },
                        {
                          id: 'coach-education' as ServiceId,
                          name: 'Sportech Coaches Academy',
                          color: 'border-teal-300 bg-teal-50/50 text-teal-900',
                          badge: 'bg-teal-700 text-white',
                          desc: 'Coaching Science & 10 Disciplines',
                        },
                        {
                          id: 'referees-academy' as ServiceId,
                          name: 'Sportech Referees Academy',
                          color: 'border-amber-300 bg-amber-50/50 text-amber-900',
                          badge: 'bg-amber-600 text-white',
                          desc: 'Laws of Game, VAR & Officiating',
                        },
                      ]
                        .filter((app) => adminEducationAllowedAcademies.includes(app.id))
                        .map((app) => {
                        const isChecked = educatorForm.assignedServices.includes(app.id);
                        return (
                          <label
                            key={app.id}
                            className={`p-3 rounded-xl border-2 cursor-pointer transition-all flex items-start gap-3 ${
                              isChecked
                                ? `${app.color} shadow-xs ring-1 ring-blue-400`
                                : 'border-slate-200 bg-white hover:border-slate-300 text-slate-700'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={(e) => {
                                const checked = e.target.checked;
                                setEducatorForm((prev) => {
                                  const current = prev.assignedServices || [];
                                  if (checked) {
                                    return {
                                      ...prev,
                                      assignedServices: [...current.filter((x) => x !== app.id), app.id],
                                    };
                                  } else {
                                    return {
                                      ...prev,
                                      assignedServices: current.filter((x) => x !== app.id),
                                    };
                                  }
                                });
                              }}
                              className="mt-0.5 rounded text-blue-600 focus:ring-blue-500 h-4 w-4"
                            />
                            <div className="min-w-0">
                              <div className="font-bold text-xs flex items-center gap-1.5">
                                <span>{app.name}</span>
                              </div>
                              <p className="text-[10px] text-slate-500 leading-tight mt-0.5">
                                {app.desc}
                              </p>
                            </div>
                          </label>
                        );
                      })}
                    </div>
                    {educatorForm.assignedServices.length === 0 && (
                      <p className="text-[11px] text-red-600 font-semibold mt-1">
                        * Please select at least one academy for this educator.
                      </p>
                    )}
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-2">
                  <p className="text-[11px] text-slate-500">
                    The account will be created securely. Send a single-use password setup link instead of sharing plaintext passwords.
                  </p>
                  <button
                    type="submit"
                    disabled={creatingEducator}
                    className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider flex items-center gap-2 transition-all shadow-xs disabled:opacity-50"
                  >
                    {creatingEducator ? (
                      <>
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                        <span>Provisioning...</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-4 h-4" />
                        <span>Create Educator Account</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>You are viewing the educators directory as an authorized Educator with overall course management privileges.</span>
            </div>
          )}

          {/* Directory of Educators */}
          {(() => {
            const visibleEducators = educators.filter((e) => (e.status as string) !== 'deleted');
            return (
          <div className="space-y-4">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <span>Provisioned Educator Accounts ({visibleEducators.length})</span>
            </h3>

            {visibleEducators.length === 0 ? (
              <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-xl text-slate-500 text-xs">
                No educator accounts provisioned yet. {isAdmin && 'Use the form above to create the first Educator account.'}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {visibleEducators.map((edu) => {
                  const isCopied = copiedId === edu.id;
                  const isSuspended = edu.status === 'suspended';
                  return (
                    <div
                      key={edu.id}
                      className={`p-5 rounded-xl bg-white border transition-all flex flex-col justify-between space-y-4 shadow-xs ${
                        isSuspended ? 'border-rose-200 bg-rose-50/20' : 'border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className={`w-10 h-10 rounded-xl font-bold flex items-center justify-center border ${
                            isSuspended
                              ? 'bg-rose-50 text-rose-700 border-rose-200'
                              : 'bg-blue-50 text-blue-700 border-blue-200'
                          }`}>
                            {(edu.displayName || edu.email || 'E').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <h4 className="font-bold text-slate-900 text-sm">
                                {edu.displayName}
                              </h4>
                              <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-indigo-50 text-indigo-800 border border-indigo-200">
                                Educator
                              </span>
                              {isSuspended && (
                                <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-rose-50 text-rose-700 border border-rose-200">
                                  Suspended
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500">{edu.title}</p>
                          </div>
                        </div>

                        {isAdmin && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditEducatorModal(edu)}
                              className="p-1.5 text-slate-500 hover:text-blue-600 rounded-lg hover:bg-blue-50 transition-colors cursor-pointer"
                              title="Edit Educator Details & Academy Scope"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleSuspendEducator(edu)}
                              className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                                isSuspended
                                  ? 'text-emerald-600 hover:bg-emerald-50'
                                  : 'text-amber-600 hover:bg-amber-50'
                              }`}
                              title={isSuspended ? 'Reactivate Educator Account' : 'Suspend Educator Account'}
                            >
                              {isSuspended ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteEducator(edu.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition-colors cursor-pointer"
                              title="Revoke / Delete Educator Account"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      {/* Onboarding Details Box (Zero Plaintext Passwords) */}
                      <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Username:</span>
                          <span className="font-mono text-blue-700 font-bold">{edu.username}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Email:</span>
                          <span className="font-mono text-slate-700">{edu.email}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-slate-500">Password Setup:</span>
                          <span className="text-[11px] font-semibold text-emerald-700">
                            Single-use Email Link
                          </span>
                        </div>
                        <div className="flex flex-col gap-1 pt-1 border-t border-slate-200 text-[11px]">
                          <span className="text-slate-500 font-semibold">Assigned Academies ({(!edu.assignedServices || edu.assignedServices.includes('all')) ? 4 : edu.assignedServices.length}):</span>
                          <div className="flex flex-wrap gap-1">
                            {(!edu.assignedServices || edu.assignedServices.includes('all')) ? (
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                All 4 Academies
                              </span>
                            ) : (
                              edu.assignedServices.map((svc) => (
                                <span
                                  key={svc}
                                  className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                                    svc === 'code-academy'
                                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                                      : svc === 'athlete-education'
                                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                      : svc === 'coach-education'
                                      ? 'bg-teal-50 text-teal-700 border-teal-200'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                  }`}
                                >
                                  {svc === 'code-academy'
                                    ? 'Code'
                                    : svc === 'athlete-education'
                                    ? 'Athlete'
                                    : svc === 'coach-education'
                                    ? 'Coaches'
                                    : 'Referees'} Academy
                                </span>
                              ))
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Send & Copy credentials actions */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                        <div className="flex flex-col gap-0.5">
                          <span className="text-[10px] text-slate-400">
                            Created {safeFormatDate(edu.createdAt)}
                          </span>
                          {edu.credentialsSentAt && (
                            <span className="text-[10px] font-semibold text-emerald-700 flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                              <span>
                                Sent {safeFormatDate(edu.credentialsSentAt)}
                                {edu.credentialsSentTo ? ` • ${edu.credentialsSentTo}` : ''}
                              </span>
                            </span>
                          )}
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => copyEducatorCredentials(edu)}
                            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                              isCopied
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold'
                                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300'
                            }`}
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                                <span>Copied!</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-slate-500" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>

                          {isAdmin && (
                            <button
                              type="button"
                              onClick={() => setSendCredsEducator(edu)}
                              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                            >
                              <Send className="w-3.5 h-3.5" />
                              <span>{edu.credentialsSentAt ? 'Resend Credentials' : 'Send Credentials'}</span>
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
            );
          })()}
        </div>
      )}

      {/* LOGOS AND SLOGANS TAB (Sportech Education Only) */}
      {isAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'logos-slogans' && (
        <LogosSlogansAdminTab
          initialService={selectedAdminService}
          openBrandModal={openBrandModal}
          onOpenPartnerLogos={() => setActiveTab('partner-logos')}
        />
      )}

      {/* PARTNER & BENCHMARK LOGOS CRUD TAB */}
      {isAdmin &&
        (effectiveAdminPlatform === 'sportech-education' ||
          effectiveAdminPlatform === 'sportech-innovations') &&
        activeTab === 'partner-logos' && <PartnerLogosAdminTab />}

      {/* OUR SPORTS OFFER LOGOS CRUD TAB */}
      {isAdmin &&
        (effectiveAdminPlatform === 'sportech-education' ||
          effectiveAdminPlatform === 'sportech-innovations') &&
        activeTab === 'sport-logos' && <SportLogosAdminTab onLogosUpdated={async () => setSports(await educationService.getSports())} />}

      {/* OUR SERVICES HIGHLIGHT CAROUSELS CRUD TAB (Sportech Education & Sportech Podcast) */}
      {isAdmin &&
        (effectiveAdminPlatform === 'sportech-education' ||
          effectiveAdminPlatform === 'sportech-innovations') &&
        activeTab === 'service-carousels' && (
          <ServiceCarouselsAdminTab
            adminUid={user?.uid}
            onPreviewInnovations={() => {
              setCurrentView('innovations');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

      {/* SITE PAGES CMS EDITOR TAB (Sportech Education Home, About Us & Contact Us) */}
      {isAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'page-editor' && (
        <SitePagesEditorTab
          adminUid={user?.uid}
          onOpenPage={(view) => {
            setCurrentView(view);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {/* NEWSROOM & EDITORIAL CATEGORIES CRUD TAB */}
      {isAdmin &&
        (effectiveAdminPlatform === 'sportech-education' ||
          effectiveAdminPlatform === 'sportech-innovations') &&
        activeTab === 'news-cms' && (
          <NewsAdminTab
            adminUid={user?.uid}
            adminName={profile?.displayName || user?.displayName || 'Sportech Editorial Desk'}
            onPreviewNewsPage={() => {
              setCurrentView('innovations-news');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

      {/* SPORTECH INNOVATIONS PARENT LANDING PAGE, 3-LINE MENU & SERVICES CRUD TAB */}
      {isAdmin && effectiveAdminPlatform === 'sportech-innovations' && activeTab === 'innovations-cms' && (
        <InnovationsAdminTab
          adminUid={user?.uid}
          isSuperAdmin={canManageCompany}
          onPreviewLanding={() => {
            setCurrentView('innovations');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onPreviewNewsPage={() => {
            setCurrentView('innovations-news');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onPreviewCompanyPage={() => {
            setCurrentView('innovations-company');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {/* SUPER ADMIN ONLY: COMPANY SUB-TABS & ENTRIES CRUD TAB */}
      {canManageCompany && activeTab === 'company-cms' && (
        <CompanyAdminTab
          isSuperAdmin={canManageCompany}
          adminUid={user?.uid}
          onPreviewCompanyPage={() => {
            setCurrentView('innovations-company');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {/* DEDICATED CUSTOM SERVICE PLATFORM ADMIN OPERATIONS TAB */}
      {isAdmin &&
        effectiveAdminPlatform !== 'sportech-education' &&
        effectiveAdminPlatform !== 'sportech-innovations' &&
        activeTab === 'platform-service-admin' && (
        <PlatformServiceAdminTab
          serviceItem={activePlatformMeta.serviceItem || null}
          platformId={effectiveAdminPlatform}
          enquiries={enquiries}
          adminUid={user?.uid}
          onRefresh={loadAllAdminData}
          onPreviewInnovations={() => {
            setCurrentView('innovations');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {/* STUDENT <-> INSTRUCTOR INTERACTIONS & CONTENT SENTIMENT TAB */}
      {(!isAdmin || effectiveAdminPlatform === 'sportech-education') && activeTab === 'interactions' && (
        <CourseInteractionsTab
          interactions={permittedInteractions}
          courses={educatorInteractionCourses}
          courseLessonsMap={courseLessonsMap}
          educators={educators}
          selectedService={educatorEffectiveServiceFilter}
          preselectedCourseId={!isAdmin ? activeSelectedCourseId : undefined}
          isAdmin={isAdmin}
          currentUser={{
            uid: user?.uid || '',
            displayName: profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Educator',
            email: user?.email || '',
          }}
          onRefresh={loadAllAdminData}
        />
      )}

      {/* EDUCATOR COURSE SUGGESTIONS TAB (ADDITIONS / CORRECTIONS / SUGGESTIONS) */}
      {(!isAdmin || effectiveAdminPlatform === 'sportech-education') && activeTab === 'suggestions' && (
        <CourseSuggestionsTab
          courses={isAdmin ? academyCourses : filteredCourses}
          courseLessonsMap={courseLessonsMap}
          materials={isAdmin ? academyMaterials : permittedMaterials}
          suggestions={permittedSuggestions}
          selectedService={educatorEffectiveServiceFilter}
          preselectedCourseId={!isAdmin ? activeSelectedCourseId : undefined}
          currentUser={{
            uid: user?.uid || '',
            displayName: profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Educator',
            email: user?.email || '',
          }}
          onRefresh={loadAllAdminData}
        />
      )}

      {/* LEARNER PROGRESS TRACKING & REPORTING TAB (ADMIN & EDUCATOR) */}
      {((isAdmin && effectiveAdminPlatform === 'sportech-education') || (!isAdmin && isEducator)) && activeTab === 'progress-reports' && (
        <LearnerProgressReportingTab
          isAdmin={isAdmin}
          selectedService={educatorEffectiveServiceFilter}
          educatorAssignedServices={educatorAssignedServices}
          preselectedCourseId={!isAdmin ? activeSelectedCourseId : undefined}
          users={allUsers}
          enrolments={permittedEnrolments}
          courses={isAdmin ? courses : filteredCourses}
          lessonsMap={courseLessonsMap}
          progressRecords={allProgressRecords}
          materials={isAdmin ? materials : permittedMaterials}
          submissions={isAdmin ? submissions : permittedSubmissions}
          onRefresh={loadAllAdminData}
            brandName={
              brandingConfig.global
                ? `${brandingConfig.global.mainTitle} ${brandingConfig.global.serviceText}`.trim()
                : 'Sportech Education'
            }
          />
        )}

      {/* LIVE STREAMING LECTURES STUDIO TAB (ADMIN & EDUCATOR) */}
      {((isAdmin && effectiveAdminPlatform === 'sportech-education') || (!isAdmin && isEducator)) && activeTab === 'live-lectures' && (
        <LiveLecturesTab
          isAdmin={isAdmin}
          selectedService={educatorEffectiveServiceFilter}
          educatorAssignedServices={educatorAssignedServices}
          preselectedCourseId={!isAdmin ? activeSelectedCourseId : undefined}
          courses={isAdmin ? courses : filteredCourses}
          lessonsMap={courseLessonsMap}
          educators={educators}
          onRefresh={loadAllAdminData}
          currentUser={{
            uid: user?.uid || 'staff',
            displayName:
              profile?.displayName || user?.displayName || user?.email?.split('@')[0] || (isAdmin ? 'Administrator' : 'Instructor'),
            email: user?.email || undefined,
            role: isAdmin ? 'admin' : 'educator',
          }}
        />
      )}

      {/* SPORTECH PODCAST STANDALONE ADMIN WORKSPACE (PODCAST STUDIO + LOGO CRUD + PAGE CMS) */}
      {isAdmin &&
        effectiveAdminPlatform === 'sportech-podcast' &&
        (activeTab === 'sportech-talks' || activeTab === 'podcast-cms') && (
          <PodcastAdminTab
            isAdmin={isAdmin}
            selectedService={selectedAdminService}
            initialSection={activeTab === 'podcast-cms' ? 'logo' : 'studio'}
            onPreviewPodcastPage={() => {
              setCurrentView('sportech-podcast');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            currentUser={{
              uid: user?.uid || 'staff',
              displayName:
                profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Administrator',
              email: user?.email || undefined,
              role: 'admin',
            }}
          />
        )}

      {/* SPORTECH SHOP STANDALONE ADMIN WORKSPACE (PRODUCTS, ORDERS, PICKUP & CMS) */}
      {isAdmin &&
        effectiveAdminPlatform === 'sportech-shop' &&
        activeTab === 'shop-admin' && (
          <ShopAdminWorkspace embedded />
        )}

      {/* SPORTECH FITNESS ADMIN AREA */}
      {isAdmin && effectiveAdminPlatform === 'sportech-fitness' && activeTab === 'fitness-admin' && (
        <FitnessAdminTab
          onOpenPage={() => {
            setCurrentView('sportech-fitness');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
        />
      )}

      {/* EDUCATOR PODCAST STUDIO TAB */}
      {!isAdmin && isEducator && activeTab === 'sportech-talks' && (
        <PodcastTeamGate userId={user?.uid}>
          <PodcastMemberStudio userId={user?.uid || ''}>
          <SportechTalksAdminTab
            isAdmin={false}
            selectedService={selectedAdminService}
            currentUser={{
              uid: user?.uid || 'staff',
              displayName:
                profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Instructor',
              email: user?.email || undefined,
              role: 'educator',
            }}
          />
          </PodcastMemberStudio>
        </PodcastTeamGate>
      )}

      {/* RUNTIME ERROR REPORTS & DEVELOPER QUEUE TAB */}
      {isSuperAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'error-reports' && (
        <ErrorReportsTab
          reports={errorReports}
          queuedCount={queuedErrorCount}
          loading={loading}
          onRefresh={async () => {
            const list = await errorReportService.getAllReports();
            setErrorReports(list);
            setQueuedErrorCount(errorReportService.getQueuedCount());
          }}
          onSyncQueued={async () => {
            const synced = await errorReportService.flushQueuedReports();
            const list = await errorReportService.getAllReports();
            setErrorReports(list);
            setQueuedErrorCount(errorReportService.getQueuedCount());
            setActionSuccess(
              synced > 0
                ? `Synced ${synced} queued error report(s).`
                : 'Error report queue is up to date.'
            );
          }}
          onCreateReport={async (input) => {
            const created = await errorReportService.createReport(input);
            setErrorReports((prev) => [created, ...prev]);
            setActionSuccess('Error report logged.');
          }}
          onUpdateReport={async (id, existing, updates) => {
            const updated = await errorReportService.updateReport(id, existing, updates);
            setErrorReports((prev) => prev.map((r) => (r.id === id ? updated : r)));
            setActionSuccess('Error report updated.');
          }}
          onMarkStatus={async (report, status: ErrorReportStatus) => {
            const updated = await errorReportService.markStatus(report, status);
            setErrorReports((prev) => prev.map((r) => (r.id === report.id ? updated : r)));
            setActionSuccess(
              status === 'done'
                ? `Marked "${report.title}" as Done.`
                : status === 'in_progress'
                ? `Marked "${report.title}" as In Progress.`
                : `Reopened "${report.title}".`
            );
          }}
          onMarkReported={async (report) => {
            const updated = await errorReportService.markReportedToDeveloper(report);
            setErrorReports((prev) => prev.map((r) => (r.id === report.id ? updated : r)));
            setActionSuccess('Bug report copied for developer and flagged as reported.');
          }}
          onDeleteReport={async (id) => {
            await errorReportService.deleteReport(id);
            setErrorReports((prev) => prev.filter((r) => r.id !== id));
            setActionSuccess('Error report deleted.');
          }}
          onClearDone={async (ids) => {
            await errorReportService.deleteMultipleReports(ids);
            const idSet = new Set(ids);
            setErrorReports((prev) => prev.filter((r) => !idSet.has(r.id)));
            setActionSuccess(`Cleared ${ids.length} completed error report(s).`);
          }}
        />
      )}

      {/* OVERALL SUPER ADMIN: ADMIN ACCOUNTS & ACCESS MANAGEMENT TAB */}
      {canManageAdmins && activeTab === 'admin-accounts' && (
        <AdminAccountsTab
          admins={admins}
          innovationsServices={innovationsServices}
          currentUserEmail={user?.email || undefined}
          currentUserUid={user?.uid}
          onRefresh={loadAllAdminData}
          onAskConfirm={(opts) => {
            setConfirmDialog({
              isOpen: true,
              title: opts.title,
              message: opts.message,
              confirmLabel: opts.confirmLabel,
              onConfirm: async () => {
                setConfirmProcessing(true);
                setActionError(null);
                try {
                  await opts.onConfirm();
                  setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
                } catch (err) {
                  setActionError(getReadableErrorMessage(err, 'Could not complete Admin account update.'));
                } finally {
                  setConfirmProcessing(false);
                }
              },
            });
          }}
        />
      )}

      {/* CERTIFICATE REGISTRY & QR VERIFICATION TAB */}
      {isAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'certificates' && (
        <CertificateRegistryAdminTab
          selectedService={selectedAdminService}
          adminInfo={{
            uid: user?.uid || 'admin',
            name: profile?.displayName || user?.displayName || user?.email || 'Administrator',
          }}
          onVerifyCertificate={(certId) => {
            if (onVerifyCertificate) {
              onVerifyCertificate(certId);
            } else {
              setCurrentView('verify-certificate');
            }
          }}
        />
      )}

      {/* DOCUMENTATION & AUTO-UPDATED USER GUIDE TAB */}
      {isAdmin && effectiveAdminPlatform === 'sportech-education' && activeTab === 'documentation' && (
        <AdminDocumentationTab
          snapshot={{
            courses,
            categories,
            sports,
            educators,
            materials,
            submissions,
            interactions,
            suggestions: courseSuggestions,
            partnerLogos,
            sportLogos,
            enrolments,
            enquiries,
            courseLessonsMap,
            pendingApprovalsCount,
          }}
        />
      )}

      {/* Create / Edit Course Modal with Category Selector & Course Units Builder */}
      {isAdmin && courseModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-2xl max-h-[92vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 sm:p-8 text-slate-900 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                  Curriculum Architecture
                </span>
                <h3 className="font-bold text-base text-slate-900">
                  {editingCourse ? 'Edit Course & Modules' : 'Create New Educational Course'}
                </h3>
              </div>
              <button onClick={() => setCourseModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {courseModalError && (
              <PopupMessageNotice
                variant="error"
                title="Unable to Save Course"
                message={courseModalError}
                onDismiss={() => setCourseModalError(null)}
              />
            )}

            <form noValidate onSubmit={handleSaveCourse} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Course Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Modern Football Tactical Analysis & Periodisation"
                  value={courseForm.title || ''}
                  onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              {/* Service Pillar, Associated Sport, Major Category & Subcategory Selectors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Application (App Track) *</label>
                  <select
                    value={courseForm.serviceId}
                    onChange={(e) => {
                      const newService = e.target.value as ServiceId;
                      // Categories that are not in the new academy come off
                      const kept = formPlacements.filter((row) => !row.category || categories.some((c) => c.name === row.category && categoryInAcademy(c, newService)));
                      setCourseForm({ ...courseForm, serviceId: newService, placements: kept });
                    }}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-medium"
                  >
                    {[
                      { id: 'code-academy' as ServiceId, label: 'Sportech Code Academy' },
                      { id: 'athlete-education' as ServiceId, label: 'Sportech Athlete Education' },
                      { id: 'coach-education' as ServiceId, label: 'Sportech Coaches Academy' },
                      { id: 'referees-academy' as ServiceId, label: 'Sportech Referees Academy' },
                    ]
                      .filter((opt) => adminEducationAllowedAcademies.includes(opt.id))
                      .map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Associated Sport Discipline *</label>
                  <select
                    value={courseForm.sportId || 'all-sports'}
                    onChange={(e) => setCourseForm({ ...courseForm, sportId: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-medium"
                  >
                    <option value={NO_SPORT_ID}>{NO_SPORT_NAME}</option>
                    <option value="all-sports">Cross-Discipline / All Sports</option>
                    {courseForm.sportId && courseForm.sportId !== NO_SPORT_ID && courseForm.sportId !== 'all-sports' && !sports.some((sp) => sp.id === courseForm.sportId) && (
                      <option value={courseForm.sportId}>{courseSportLabel(courseForm.sportId, sports)} (no longer in Our Sports Offer)</option>
                    )}
                    {sports.map((sp) => (
                      <option key={sp.id} value={sp.id}>
                        {sp.name}
                      </option>
                    ))}
                  </select>
                </div>

              </div>

              <CoursePlacementFields
                value={formPlacements}
                categories={categories.filter((c) => !courseForm.serviceId || categoryInAcademy(c, courseForm.serviceId))}
                level={courseForm.level || 'Beginner'}
                onChange={setFormPlacements}
                onLevel={(level) => setCourseForm({ ...courseForm, level })}
                onManage={openCreateCategoryModal}
                onAddSubcategory={addSubcategoryFromCourseForm}
              />

              {/* Course Level, Duration, Default Academic Year & Semester */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Academic Year *</label>
                  <select
                    value={STANDARD_ACADEMIC_YEARS.includes(courseForm.year || '') ? courseForm.year : 'Year 1'}
                    onChange={(e) => setCourseForm({ ...courseForm, year: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-medium"
                  >
                    {STANDARD_ACADEMIC_YEARS.map((yr) => (
                      <option key={yr} value={yr}>{yr}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Semester *</label>
                  <select
                    value={STANDARD_SEMESTERS.includes(courseForm.semester || '') ? courseForm.semester : 'Semester 1'}
                    onChange={(e) => setCourseForm({ ...courseForm, semester: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-medium"
                  >
                    {STANDARD_SEMESTERS.map((sem) => (
                      <option key={sem} value={sem}>{sem}</option>
                    ))}
                  </select>
                </div>

                {!isInformal({ placements: formPlacements }) && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Target Level</label>
                  <select
                    value={courseForm.level}
                    onChange={(e) => setCourseForm({ ...courseForm, level: e.target.value as any })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  >
                    <option value="Beginner">Beginner</option>
                    <option value="Intermediate">Intermediate</option>
                    <option value="Advanced">Advanced</option>
                    <option value="All Levels">All Levels</option>
                  </select>
                </div>
                )}
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Estimated Duration</label>
                  <input
                    type="text"
                    value={courseForm.duration || ''}
                    placeholder="e.g. 6 Weeks (24 Hours)"
                    onChange={(e) => setCourseForm({ ...courseForm, duration: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>
              </div>

              {/* Course Tuition Pricing & Live FOREX USD Conversion Counter */}
              {editingCourse && !courseForm.isFree && typedModulePrices(editingCourse) ? (
                <div className="p-4 rounded-xl border border-amber-200 bg-amber-50 space-y-2 text-sm text-slate-800">
                  <p className="font-bold text-slate-900">Course price: {formatUgx([...typedModulePrices(editingCourse)!.values()].reduce((a, b) => a + b, 0))}</p>
                  <p>This is the sum of the module prices. To change it, close this window and press &quot;Module prices&quot; at the course.</p>
                  <button type="button" onClick={() => setCourseForm((prev) => ({ ...prev, isFree: true, priceUgx: 0, priceUsd: 0 }))} className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-100">Make this course free</button>
                </div>
              ) : (
              <CoursePricingForexField
                isFree={Boolean(
                  courseForm.isFree ?? (typeof courseForm.priceUgx === 'number' ? courseForm.priceUgx === 0 : true)
                )}
                priceUgx={courseForm.priceUgx ?? 0}
                onChange={(pricing) =>
                  setCourseForm((prev) => ({
                    ...prev,
                    isFree: pricing.isFree,
                    priceUgx: pricing.priceUgx,
                    priceUsd: pricing.priceUsd,
                    exchangeRateUgxPerUsd: pricing.exchangeRateUgxPerUsd,
                    exchangeRateUpdatedAt: pricing.exchangeRateUpdatedAt,
                  }))
                }
              />
              )}

              {!courseForm.isFree && (
                <label className="flex items-start gap-3 p-3 rounded-xl border border-[#E6E6E0] bg-white cursor-pointer">
                  <input
                    type="checkbox"
                    checked={Boolean(courseForm.includedInTrial)}
                    onChange={(e) => setCourseForm((prev) => ({ ...prev, includedInTrial: e.target.checked }))}
                    className="mt-0.5 w-4 h-4 accent-[#245BFF]"
                  />
                  <span>
                    <span className="block font-semibold text-black">Included in the 7-day free trial</span>
                    <span className="block text-[11px] text-[#6B6B66]">
                      New learners can study this paid course free for their first 7 days. Certificates still need payment.
                    </span>
                  </span>
                </label>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Course &ldquo;About&rdquo; Description</label>
                <textarea
                  rows={2}
                  placeholder="Pedagogical objectives, scope, and what learners gain from this course..."
                  value={courseForm.description || ''}
                  onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 resize-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              <div>
                <label htmlFor="course-what-you-need" className="block font-semibold text-slate-700 mb-1">What you need</label>
                <p id="course-what-you-need-help" className="mb-1 text-slate-600">What a learner must have for this course, such as a computer or a program. Write one thing on each line. Everybody sees it on the course page.</p>
                <textarea
                  id="course-what-you-need"
                  aria-describedby="course-what-you-need-help"
                  rows={3}
                  value={(courseForm.learningTools || []).join('\n')}
                  onChange={(e) => setCourseForm({ ...courseForm, learningTools: e.target.value.split('\n') })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              <CurriculumQualitySpecEditor
                level="course"
                entityTitle={courseForm.title}
                serviceId={courseForm.serviceId}
                defaultOpen={false}
                value={extractNormalizedQualitySpec(courseForm)}
                onChange={(nextSpec: CurriculumQualitySpec) =>
                  setCourseForm((prev) => ({
                    ...prev,
                    learningOutcomes: nextSpec.learningOutcomes,
                    learningObjectives: nextSpec.learningOutcomes || [],
                    competences: nextSpec.competences,
                    learningTools: nextSpec.learningTools,
                    pedagogicalMethods: nextSpec.pedagogicalMethods,
                    assessmentCriteria: nextSpec.assessmentCriteria,
                    prerequisites: (nextSpec.prerequisites || []).join('; '),
                    qualityWatchpoints: nextSpec.qualityWatchpoints,
                  }))
                }
              />

              {/* COURSE COVER IMAGE SELECTOR & PREVIEW (UPLOAD FROM COMPUTER OR CURATED SOURCES) */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <label className="block font-bold text-xs uppercase tracking-wider text-slate-800">
                      Course Cover Image (Required)
                    </label>
                    <p className="text-[11px] text-slate-500">
                      Upload an image from your computer, choose from curated sports sources, or select a 1-click preset.
                    </p>
                  </div>
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-800 border border-emerald-200 self-start sm:self-auto">
                    Always Guaranteed
                  </span>
                </div>

                {/* Cover Mode Navigation Tabs */}
                <div className="flex items-center gap-1.5 p-1 bg-slate-200/70 rounded-xl text-[11px] font-bold flex-wrap">
                  <button
                    type="button"
                    onClick={() => setCourseCoverUploadTab('upload')}
                    className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      courseCoverUploadTab === 'upload'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <UploadCloud className="w-3.5 h-3.5" />
                    <span>Upload from Computer</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCourseCoverUploadTab('presets')}
                    className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      courseCoverUploadTab === 'presets'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>1-Click Sport Presets</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCourseCoverUploadTab('sources')}
                    className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      courseCoverUploadTab === 'sources'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <Globe className="w-3.5 h-3.5" />
                    <span>Curated Free Sources</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCourseCoverUploadTab('url')}
                    className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all cursor-pointer whitespace-nowrap ${
                      courseCoverUploadTab === 'url'
                        ? 'bg-white text-blue-700 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    <span>Direct Web Link</span>
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row gap-4 items-start">
                  {/* Live Cover Preview Card */}
                  {(() => {
                    const previewSrc = courseForm.thumbnail?.trim() || getCourseCoverImage(courseForm);
                    if (!previewSrc) {
                      return (
                        <div className="relative w-full sm:w-48 h-28 rounded-xl overflow-hidden bg-slate-100 border border-slate-300 shrink-0 shadow-xs flex flex-col items-center justify-center text-slate-400 gap-1">
                          <BookOpen className="w-6 h-6" />
                          <span className="text-[10px] font-semibold">No Cover Image</span>
                        </div>
                      );
                    }
                    return (
                      <div className="relative w-full sm:w-48 h-28 rounded-xl overflow-hidden bg-slate-200 border border-slate-300 shrink-0 shadow-xs">
                        <img
                          src={previewSrc}
                          alt="Course Cover Preview"
                          className="w-full h-full object-cover"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                        <div className="absolute inset-0 bg-linear-to-t from-black/70 via-transparent to-transparent" />
                        <div className="absolute bottom-1.5 left-2 right-2 text-[10px] text-white font-semibold min-w-0 wrap-break-word drop-shadow-xs">
                          Live Cover Preview
                        </div>
                      </div>
                    );
                  })()}

                  <div className="flex-1 w-full space-y-3">
                    {/* OPTION 1: UPLOAD FROM LOCAL COMPUTER */}
                    {courseCoverUploadTab === 'upload' && (
                      <div className="space-y-2">
                        <div className="relative border-2 border-dashed border-blue-300/80 rounded-xl p-4 bg-white text-center hover:bg-blue-50/30 hover:border-blue-500 transition-colors">
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              if (e.target.files && e.target.files[0]) {
                                handleCoverFileUpload(e.target.files[0]);
                              }
                            }}
                            className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                            title="Choose image from your computer"
                          />
                          <div className="flex flex-col items-center justify-center space-y-1.5 pointer-events-none">
                            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center border border-blue-200">
                              {uploadingCoverImage ? (
                                <span className="w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
                              ) : (
                                <UploadCloud className="w-4 h-4" />
                              )}
                            </div>
                            <span className="text-xs font-bold text-slate-800">
                              {uploadingCoverImage ? 'Optimizing local image...' : 'Click to Browse Computer or Drag Image Here'}
                            </span>
                            <span className="text-[10px] text-slate-500">
                              Supports JPG, PNG, WEBP, or SVG from your local files
                            </span>
                          </div>
                        </div>

                        {uploadedCoverMeta && (
                          <div className="px-3 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-[11px] font-semibold flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <FileCheck className="w-3.5 h-3.5 text-emerald-600" />
                              <span>Uploaded: {uploadedCoverMeta.name} ({uploadedCoverMeta.size})</span>
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setUploadedCoverMeta(null);
                                setCourseForm((prev) => ({ ...prev, thumbnail: '' }));
                              }}
                              className="text-[10px] text-slate-500 hover:text-red-600 underline cursor-pointer"
                            >
                              Clear
                            </button>
                          </div>
                        )}

                        {coverUploadError && (
                          <PopupMessageNotice
                            variant="error"
                            message={coverUploadError}
                            onDismiss={() => setCoverUploadError(null)}
                          />
                        )}
                      </div>
                    )}

                    {/* OPTION 2: 1-CLICK PRESETS */}
                    {courseCoverUploadTab === 'presets' && (
                      <div className="space-y-1.5">
                        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                          Select High-Resolution Discipline Cover:
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-36 overflow-y-auto p-1">
                          {SPORT_COVER_PRESETS.map((preset) => {
                            const isSelected = courseForm.thumbnail === preset.url;
                            return (
                              <button
                                key={preset.id}
                                type="button"
                                onClick={() => {
                                  setCourseForm({ ...courseForm, thumbnail: preset.url });
                                  setUploadedCoverMeta(null);
                                }}
                                className={`px-2.5 py-1.5 rounded-lg text-left text-xs font-medium border transition-all cursor-pointer flex items-center justify-between gap-1.5 ${
                                  isSelected
                                    ? 'bg-blue-600 text-white border-blue-600 shadow-2xs font-bold'
                                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100 hover:border-slate-300'
                                }`}
                              >
                                <span className="min-w-0 wrap-break-word">{preset.title}</span>
                                {isSelected && <Check className="w-3 h-3 shrink-0" />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* OPTION 3: CURATED FREE SOURCES */}
                    {courseCoverUploadTab === 'sources' && (
                      <div className="p-3 bg-white rounded-xl border border-slate-200 space-y-2 text-xs text-slate-600">
                        <span className="font-bold text-slate-800 text-[11px] block">
                          Curated Free Sports & Tech Image Repositories:
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          <a
                            href="https://www.pexels.com/search/sports%20coaching/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors flex items-center justify-between group"
                          >
                            <div>
                              <div className="font-bold text-slate-900 group-hover:text-blue-700">Pexels Sports Library</div>
                              <div className="text-[10px] text-slate-500">Open access coach &amp; match imagery</div>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
                          </a>

                          <a
                            href="https://commons.wikimedia.org/wiki/Category:Sports"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors flex items-center justify-between group"
                          >
                            <div>
                              <div className="font-bold text-slate-900 group-hover:text-blue-700">Wikimedia Commons</div>
                              <div className="text-[10px] text-slate-500">Public domain sporting diagrams &amp; archives</div>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
                          </a>

                          <a
                            href="https://pixabay.com/images/search/sports%20academy/"
                            target="_blank"
                            rel="noopener noreferrer"
                            className="p-2.5 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-blue-300 transition-colors flex items-center justify-between group"
                          >
                            <div>
                              <div className="font-bold text-slate-900 group-hover:text-blue-700">Pixabay Sports</div>
                              <div className="text-[10px] text-slate-500">Free commercial sport photos &amp; vectors</div>
                            </div>
                            <ExternalLink className="w-3.5 h-3.5 text-slate-400 group-hover:text-blue-600" />
                          </a>
                        </div>
                        <p className="text-[10px] text-slate-500 pt-1">
                          Copy any verified image address from your asset library or upload a local file directly.
                        </p>
                      </div>
                    )}

                    {/* OPTION 4: DIRECT WEB URL */}
                    {courseCoverUploadTab === 'url' && (
                      <div className="space-y-1.5">
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Paste Direct Image Web Link
                        </label>
                        <input
                          type="text"
                          placeholder="https://example.com/course-cover.jpg"
                          value={courseForm.thumbnail || ''}
                          onChange={(e) => {
                            setCourseForm({ ...courseForm, thumbnail: e.target.value });
                            setUploadedCoverMeta(null);
                          }}
                          className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 font-mono"
                        />
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* COURSE LEAD INSTRUCTOR (Requirement: Selected from registered educators) */}
              <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block font-bold text-slate-900 text-xs flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-blue-600" />
                    <span>Course Lead Instructor * (Registered Educators Directory)</span>
                  </label>
                  <span className="text-[10px] font-bold text-blue-700 bg-blue-100 border border-blue-200 px-2 py-0.5 rounded uppercase">
                    Accredited Faculty
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Select the lead instructor from the registered educators directory to oversee this course.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-700 mb-1">
                      Lead Instructor Member *
                    </label>
                    <select
                      required
                      value={courseForm.instructorId || ''}
                      onChange={(e) => {
                        const selectedId = e.target.value;
                        const edu = activeEducators.find((item) => (item.id || item.uid) === selectedId);
                        if (edu) {
                          setCourseForm({
                            ...courseForm,
                            instructorId: edu.id || edu.uid,
                            instructorName: edu.displayName,
                            instructorRole: courseForm.instructorRole || 'Course Lead Instructor',
                            instructorEmail: edu.email,
                          });
                        } else {
                          setCourseForm({
                            ...courseForm,
                            instructorId: '',
                            instructorName: '',
                            instructorRole: '',
                            instructorEmail: '',
                          });
                        }
                      }}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                    >
                      <option value="">-- Choose Registered Lead Instructor from Directory --</option>
                      {activeEducators.map((edu) => (
                        <option key={edu.id || edu.uid} value={edu.id || edu.uid}>
                          {edu.displayName} — {edu.title || 'Instructor'} ({edu.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[10px] font-semibold text-slate-700 mb-1">
                      Instructor Lead Role / Title in Course *
                    </label>
                    <select
                      value={courseForm.instructorRole || 'Course Lead Instructor'}
                      onChange={(e) => setCourseForm({ ...courseForm, instructorRole: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                    >
                      {LEAD_INSTRUCTOR_ROLES.map((role) => (
                        <option key={role} value={role}>
                          {role}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {courseForm.instructorName ? (
                  <div className="p-2.5 rounded-lg bg-white border border-blue-200 flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-full bg-blue-600 text-white font-bold flex items-center justify-center text-xs shadow-xs">
                        {(courseForm.instructorName || 'I').charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <div className="font-bold text-slate-900">{courseForm.instructorName}</div>
                        <div className="text-[10px] text-slate-500">
                          {courseForm.instructorRole || 'Lead Instructor'} {courseForm.instructorEmail ? `• ${courseForm.instructorEmail}` : ''}
                        </div>
                      </div>
                    </div>
                    <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <Check className="w-3 h-3 text-emerald-600" />
                      Assigned Lead
                    </span>
                  </div>
                ) : (
                  <div className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 p-2 rounded-lg">
                    Please select an educator. If no instructors appear, provision accounts in the Educators tab.
                  </div>
                )}
              </div>

              {/* COURSE UNITS BUILDER (When creating new course — each unit belongs to a Year & Semester and gets a Fee % share) */}
              {!editingCourse ? (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  {(() => {
                    const totalDraftPct = Number(
                      courseUnitsToCreate
                        .reduce((sum, u) => sum + clampPercentage(u.feePercentage ?? 0), 0)
                        .toFixed(2)
                    );
                    const isDraftBalanced = Math.abs(totalDraftPct - 100) <= 0.1;
                    return (
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div>
                          <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5 flex-wrap">
                            <BookOpen className="w-4 h-4 text-blue-600" />
                            <span>Modules &amp; Fee Division ({courseUnitsToCreate.length})</span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border ${
                                isDraftBalanced
                                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                  : 'bg-amber-50 text-amber-800 border-amber-200'
                              }`}
                            >
                              Allocated: {totalDraftPct}% / 100%
                            </span>
                          </h4>
                          <p className="text-[11px] text-slate-500">
                            Assign Academic Year, Semester, and % of Course Fee for each module so learners can pay per module flexibly.
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              const splits = computeEqualPercentages(courseUnitsToCreate.length);
                              setCourseUnitsToCreate(
                                courseUnitsToCreate.map((u, i) => ({
                                  ...u,
                                  feePercentage: splits[i],
                                }))
                              );
                            }}
                            className="px-2.5 py-1 rounded-lg bg-amber-50 text-amber-900 hover:bg-amber-100 font-semibold text-[11px] flex items-center gap-1 border border-amber-200 transition-colors cursor-pointer"
                          >
                            <Percent className="w-3 h-3" />
                            <span>Split 100% Equally</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              const lastUnit = courseUnitsToCreate[courseUnitsToCreate.length - 1];
                              const nextUnits = [
                                ...courseUnitsToCreate,
                                {
                                  title: '',
                                  duration: '45 mins',
                                  year: lastUnit?.year || courseForm.year || 'Year 1',
                                  semester: lastUnit?.semester || courseForm.semester || 'Semester 1',
                                  contentType: 'article' as const,
                                  content: '',
                                  keyTakeaways: [],
                                  feePercentage: 0,
                                  instructorId: courseForm.instructorId,
                                  instructorName: courseForm.instructorName || '',
                                  instructorRole: courseForm.instructorRole || 'Module Instructor',
                                  instructorEmail: courseForm.instructorEmail,
                                },
                              ];
                              const splits = computeEqualPercentages(nextUnits.length);
                              setCourseUnitsToCreate(
                                nextUnits.map((u, i) => ({
                                  ...u,
                                  feePercentage: splits[i],
                                }))
                              );
                            }}
                            className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-[11px] flex items-center gap-1 border border-blue-200 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3 h-3" />
                            <span>Add Another Module</span>
                          </button>
                        </div>
                      </div>
                    );
                  })()}

                  <div className="space-y-3 max-h-80 overflow-y-auto pr-1">
                    {courseUnitsToCreate.map((unit, idx) => {
                      const courseFeeDraft = courseForm.isFree ? 0 : Math.max(0, Math.round(Number(courseForm.priceUgx) || 0));
                      const pctVal = clampPercentage(unit.feePercentage ?? 0);
                      const unitUgxDraft = Math.round((courseFeeDraft * pctVal) / 100);
                      const unitUsdDraft = convertUgxToUsd(unitUgxDraft, forexRateData.ugxPerUsd);
                      return (
                      <div
                        key={idx}
                        className="p-3 bg-white rounded-xl border border-slate-200 space-y-2.5 relative shadow-2xs"
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-800 text-[11px]">
                              Module #{idx + 1}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200 text-[10px] font-bold">
                              {unit.year || 'Year 1'} • {unit.semester || 'Semester 1'}
                            </span>
                            <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-bold">
                              {pctVal}% {courseFeeDraft > 0 ? `• ${formatUgx(unitUgxDraft)} (${formatUsd(unitUsdDraft)})` : '• Free'}
                            </span>
                          </div>
                          {courseUnitsToCreate.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                const remaining = courseUnitsToCreate.filter((_, i) => i !== idx);
                                const splits = computeEqualPercentages(remaining.length);
                                setCourseUnitsToCreate(
                                  remaining.map((u, i) => ({
                                    ...u,
                                    feePercentage: splits[i],
                                  }))
                                );
                              }}
                              className="text-slate-400 hover:text-red-600 p-0.5 rounded cursor-pointer"
                              title="Remove Module"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <div className="sm:col-span-2">
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Module Title *</label>
                            <input
                              type="text"
                              required
                              placeholder="e.g. Computer Literacy"
                              value={unit.title}
                              onChange={(e) => {
                                const copy = [...courseUnitsToCreate];
                                copy[idx].title = e.target.value;
                                setCourseUnitsToCreate(copy);
                              }}
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 text-xs"
                            />
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Academic Year *</label>
                            <select
                              value={unit.year || 'Year 1'}
                              onChange={(e) => {
                                const copy = [...courseUnitsToCreate];
                                copy[idx].year = e.target.value;
                                setCourseUnitsToCreate(copy);
                              }}
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 text-xs font-medium"
                            >
                              {STANDARD_ACADEMIC_YEARS.map((yr) => (
                                <option key={yr} value={yr}>{yr}</option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Semester *</label>
                            <select
                              value={unit.semester || 'Semester 1'}
                              onChange={(e) => {
                                const copy = [...courseUnitsToCreate];
                                copy[idx].semester = e.target.value;
                                setCourseUnitsToCreate(copy);
                              }}
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 text-xs font-medium"
                            >
                              {STANDARD_SEMESTERS.map((sem) => (
                                <option key={sem} value={sem}>{sem}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Fee Share (%)</label>
                            <div className="relative">
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={0.5}
                                value={safeFiniteNumber(unit.feePercentage, 0)}
                                onChange={(e) => {
                                  const copy = [...courseUnitsToCreate];
                                  copy[idx].feePercentage = clampPercentage(safeFiniteNumber(e.target.value, 0));
                                  setCourseUnitsToCreate(copy);
                                }}
                                className="w-full px-2.5 py-1.5 pr-6 bg-amber-50/70 border border-amber-300 rounded-lg text-slate-900 text-xs font-bold"
                              />
                              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-amber-800">
                                %
                              </span>
                            </div>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Duration</label>
                            <input
                              type="text"
                              placeholder="e.g. 45 mins"
                              value={unit.duration}
                              onChange={(e) => {
                                const copy = [...courseUnitsToCreate];
                                copy[idx].duration = e.target.value;
                                setCourseUnitsToCreate(copy);
                              }}
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 text-xs"
                            />
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Assigned Module Instructor *
                            </label>
                            <select
                              value={unit.instructorId || courseForm.instructorId || ''}
                              onChange={(e) => {
                                const selId = e.target.value;
                                const edu = activeEducators.find((item) => (item.id || item.uid) === selId);
                                const copy = [...courseUnitsToCreate];
                                if (edu) {
                                  copy[idx].instructorId = edu.id || edu.uid;
                                  copy[idx].instructorName = edu.displayName;
                                  copy[idx].instructorEmail = edu.email;
                                  if (!copy[idx].instructorRole) {
                                    copy[idx].instructorRole = 'Module Instructor';
                                  }
                                } else {
                                  copy[idx].instructorId = courseForm.instructorId;
                                  copy[idx].instructorName = courseForm.instructorName || '';
                                  copy[idx].instructorRole = copy[idx].instructorRole || courseForm.instructorRole || 'Module Instructor';
                                  copy[idx].instructorEmail = courseForm.instructorEmail;
                                }
                                setCourseUnitsToCreate(copy);
                              }}
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 text-xs font-medium"
                            >
                              {courseForm.instructorName && (
                                <option value={courseForm.instructorId || ''}>
                                  {courseForm.instructorName} (Course Lead)
                                </option>
                              )}
                              {activeEducators
                                .filter((edu) => (edu.id || edu.uid) !== courseForm.instructorId)
                                .map((edu) => (
                                  <option key={edu.id || edu.uid} value={edu.id || edu.uid}>
                                    {edu.displayName} — {edu.title || 'Instructor'} ({edu.email})
                                  </option>
                                ))}
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">
                              Module Instructor Role *
                            </label>
                            <select
                              value={unit.instructorRole || 'Module Instructor'}
                              onChange={(e) => {
                                const copy = [...courseUnitsToCreate];
                                copy[idx].instructorRole = e.target.value;
                                setCourseUnitsToCreate(copy);
                              }}
                              className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 text-xs font-medium"
                            >
                              {UNIT_INSTRUCTOR_ROLES.map((role) => (
                                <option key={role} value={role}>
                                  {role}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-semibold text-slate-600 mb-0.5">Study Content & Instructions</label>
                          <textarea
                            rows={2}
                            placeholder="Module study content and summary instructions..."
                            value={unit.content}
                            onChange={(e) => {
                              const copy = [...courseUnitsToCreate];
                              copy[idx].content = e.target.value;
                              setCourseUnitsToCreate(copy);
                            }}
                            className="w-full px-2.5 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 text-xs resize-none"
                          />
                        </div>

                        <CurriculumQualitySpecEditor
                          level="unit"
                          compact
                          defaultOpen={false}
                          entityTitle={unit.title}
                          serviceId={courseForm.serviceId}
                          value={extractNormalizedQualitySpec(unit)}
                          onChange={(nextSpec) => {
                            const copy = [...courseUnitsToCreate];
                            copy[idx] = {
                              ...copy[idx],
                              ...nextSpec,
                            };
                            setCourseUnitsToCreate(copy);
                          }}
                        />
                      </div>
                      );
                    })}
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-slate-900 text-xs flex items-center gap-1.5">
                        <BookOpen className="w-4 h-4 text-blue-600" />
                        <span>Existing Modules Organized by Year &amp; Semester ({modulesLabel(courseLessonsMap[editingCourse.id] || [], editingCourse)})</span>
                      </h4>
                      <p className="text-[11px] text-slate-500">
                        Edit individual modules to adjust their Academic Year, Semester, topics, or learning materials.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setModuleDialog({ course: courses.find((c) => c.id === editingCourse.id) || editingCourse, module: null })}
                      className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-[11px] flex items-center gap-1 border border-blue-200 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>+ Add Module</span>
                    </button>
                  </div>
                  {(courseLessonsMap[editingCourse.id] || []).length === 0 ? (
                    <div className="text-[11px] text-slate-400 py-2 text-center bg-white rounded-lg border border-dashed border-slate-200">
                      No modules created for this course yet. Click &quot;+ Add Module&quot; to assign modules under a Year and Semester.
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                      {groupUnitsByYearAndSemester(courseLessonsMap[editingCourse.id] || [], editingCourse).map((yg) => (
                        <div key={yg.yearLabel} className="space-y-1.5">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-700 bg-slate-200/70 px-2 py-0.5 rounded inline-block">
                            {yg.yearLabel}
                          </div>
                          {yg.semesters.map((sg) => (
                            <div key={`${yg.yearLabel}-${sg.semesterLabel}`} className="pl-2 border-l border-blue-200 space-y-1">
                              <div className="text-[10px] font-bold text-blue-700">{sg.semesterLabel}</div>
                              {sg.modules.map((group) => (
                              <React.Fragment key={group.module?.id || 'other'}>
                              {moduleTitle(group, editingCourse) && <div className="pt-1 text-[12px] font-bold text-slate-900">{moduleTitle(group, editingCourse)}</div>}
                              {group.units.map(({ unit, number }) => (
                                <div
                                  key={unit.id}
                                  className="flex items-center justify-between gap-2 p-2 rounded-lg bg-white border border-slate-200 text-xs"
                                >
                                  <span className="min-w-0 wrap-break-word font-medium text-slate-800">
                                    {number}. {unit.title}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEditUnit(editingCourse, unit)}
                                    className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-[10px] shrink-0 cursor-pointer"
                                  >
                                    Edit Year / Content
                                  </button>
                                </div>
                              ))}
                              </React.Fragment>
                              ))}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="pt-4 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setCourseModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCourse}
                  className="px-5 py-2 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 shadow-xs flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {savingCourse ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>{editingCourse ? 'Save Changes' : 'Create Course & Modules'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* CREATE / EDIT MAJOR CATEGORY & SUBCATEGORIES MODAL */}
      {isAdmin && categoryModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-2xl max-h-[90vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 text-slate-900 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-teal-700 block">
                  Admin Categories &amp; Subcategories Manager
                </span>
                <h3 className="font-bold text-base text-slate-900">
                  {editingCategory
                    ? `Manage Category & Subcategories: ${editingCategory.name}`
                    : 'Create Category or Manage Subcategories'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCategoryModalOpen(false);
                  setEditingCategory(null);
                }}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {categoryModalError && (
              <PopupMessageNotice
                variant="error"
                title="Unable to Save Category"
                message={categoryModalError}
                onDismiss={() => setCategoryModalError(null)}
              />
            )}

            <form noValidate onSubmit={handleSaveCategory} className="space-y-4 text-xs">
              {/* Category Drop-Down List for Admin to Select From or Add New */}
              <div className="p-3.5 rounded-xl bg-blue-50/60 border border-blue-200 space-y-2">
                <label className="block font-bold text-slate-800">
                  Select Category from Drop-Down (or Create a New Category)
                </label>
                <select
                  value={editingCategory?.id || '__new__'}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val === '__new__') {
                      setEditingCategory(null);
                      setSelectedModalSubPreview('');
                      setNewSubcategoryName('');
                      setNewSubcategoryDesc('');
                      setCategoryForm({
                        name: '',
                        description: '',
                        icon: 'BookOpen',
                        color: 'teal',
                        serviceId: 'all',
                        subcategories: [],
                      });
                    } else {
                      const picked = categories.find((c) => c.id === val);
                      if (picked) {
                        setEditingCategory(picked);
                        setSelectedModalSubPreview(picked.subcategories?.[0]?.name || '');
                        setNewSubcategoryName('');
                        setNewSubcategoryDesc('');
                        setCategoryForm({
                          ...picked,
                          serviceId: resolveCategoryApp(picked),
                          subcategories: Array.isArray(picked.subcategories) ? [...picked.subcategories] : [],
                        });
                      }
                    }
                  }}
                  className="w-full px-3 py-2 bg-white border border-blue-300 rounded-xl text-slate-900 font-semibold focus:outline-none focus:ring-2 focus:ring-blue-100"
                >
                  <option value="__new__">+ Add a New Category...</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name} ({cat.subcategories?.length || 0} subcategories)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <AcademyPicker value={categoryForm} onChange={(scope) => setCategoryForm({ ...categoryForm, ...scope })} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Major Category Name *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Math, Technology and Engineering, Health Sciences..."
                    value={categoryForm.name || ''}
                    onChange={(e) => setCategoryForm({ ...categoryForm, name: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Description</label>
                  <input
                    type="text"
                    placeholder="Brief curriculum description for this category..."
                    value={categoryForm.description || ''}
                    onChange={(e) => setCategoryForm({ ...categoryForm, description: e.target.value })}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>
              </div>

              {/* SUBCATEGORIES PLACEHOLDER & DYNAMIC DROPDOWN LIST */}
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                <div>
                  <h4 className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
                    <Layers className="w-4 h-4 text-indigo-600" />
                    <span>Subcategories Inside {categoryForm.name?.trim() || 'This Category'} ({(categoryForm.subcategories || []).length})</span>
                  </h4>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Add subcategories using the placeholder below. Every subcategory you add is immediately placed into this category&apos;s drop-down list so you can always pick from it.
                  </p>
                </div>

                {/* Live Subcategory Drop-Down List for Admin */}
                <div className="p-3 rounded-xl bg-white border border-indigo-200 space-y-1.5">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                    Subcategory Drop-Down List ({(categoryForm.subcategories || []).length} available)
                  </label>
                  <select
                    value={selectedModalSubPreview}
                    onChange={(e) => setSelectedModalSubPreview(e.target.value)}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 font-medium focus:outline-none focus:border-indigo-500"
                  >
                    {(categoryForm.subcategories || []).length === 0 ? (
                      <option value="">-- Placeholder: No subcategories added yet (add below) --</option>
                    ) : (
                      <>
                        <option value="">-- Pick a subcategory from list --</option>
                        {(categoryForm.subcategories || []).map((sub) => (
                          <option key={sub.id} value={sub.name}>
                            {sub.name}
                          </option>
                        ))}
                      </>
                    )}
                  </select>
                </div>

                {/* Add Subcategory Placeholder Row */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end bg-white p-3 rounded-xl border border-slate-200">
                  <div className="sm:col-span-5">
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      Add Subcategory Placeholder
                    </label>
                    <input
                      type="text"
                      placeholder="Enter subcategory name..."
                      value={newSubcategoryName}
                      onChange={(e) => setNewSubcategoryName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSubcategoryDraft();
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                      Optional Note
                    </label>
                    <input
                      type="text"
                      placeholder="Short description (optional)"
                      value={newSubcategoryDesc}
                      onChange={(e) => setNewSubcategoryDesc(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddSubcategoryDraft();
                        }
                      }}
                      className="w-full px-3 py-1.5 bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:border-indigo-500"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="button"
                      onClick={handleAddSubcategoryDraft}
                      className="w-full px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs flex items-center justify-center gap-1 shadow-2xs cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add to List</span>
                    </button>
                  </div>
                </div>

                <StandardLevelsPicker value={categoryForm.subcategories || []} onChange={(subcategories) => setCategoryForm((prev) => ({ ...prev, subcategories }))} />

                {/* Added Subcategories List */}
                {(categoryForm.subcategories || []).length === 0 ? (
                  <div className="p-3 rounded-lg bg-white border border-dashed border-slate-300 text-center text-[11px] text-slate-400">
                    Subcategories placeholder is empty. Enter a subcategory above and click &quot;Add to List&quot; to add it to this category&apos;s dropdown.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                    {(categoryForm.subcategories || []).map((sub, idx) => (
                      <div
                        key={sub.id}
                        className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-2 p-2.5 rounded-xl bg-white border border-slate-200 shadow-2xs"
                      >
                        <div className="flex items-center gap-2 basis-full sm:basis-0 sm:flex-1 min-w-0">
                          <span className="w-5 h-5 rounded-md bg-indigo-100 text-indigo-800 font-bold text-[10px] flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <input
                            type="text"
                            value={sub.name}
                            onChange={(e) => {
                              const nextName = e.target.value;
                              setCategoryForm((prev) => ({
                                ...prev,
                                subcategories: (prev.subcategories || []).map((item, i) =>
                                  i === idx ? { ...item, name: nextName } : item
                                ),
                              }));
                            }}
                            className="flex-1 min-w-0 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg font-semibold text-slate-900 focus:outline-none focus:border-indigo-500"
                          />
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => {
                              const arr = [...(categoryForm.subcategories || [])];
                              [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                              setCategoryForm((prev) => ({ ...prev, subcategories: arr }));
                            }}
                            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="Move Up"
                          >
                            <ChevronUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === (categoryForm.subcategories || []).length - 1}
                            onClick={() => {
                              const arr = [...(categoryForm.subcategories || [])];
                              [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
                              setCategoryForm((prev) => ({ ...prev, subcategories: arr }));
                            }}
                            className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                            title="Move Down"
                          >
                            <ChevronDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const used = editingCategory ? coursesUsing(sub, editingCategory.name, courses) : 0;
                              if (used > 0) {
                                setCategoryModalError(`"${sub.name}" has ${used} ${used === 1 ? 'course' : 'courses'}. Move ${used === 1 ? 'it' : 'them'} to another subcategory first, or give this one a new name.`);
                                return;
                              }
                              setCategoryForm((prev) => ({
                                ...prev,
                                subcategories: (prev.subcategories || []).filter((_, i) => i !== idx),
                              }));
                            }}
                            className="p-1 rounded text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                            title="Remove Subcategory"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-3 flex flex-wrap justify-end gap-2 border-t border-slate-200">
                {editingCategory && (
                  <button
                    type="button"
                    onClick={() => handleDeleteCategory(editingCategory.id)}
                    className="mr-auto px-4 py-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Delete Category</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setCategoryModalOpen(false);
                    setEditingCategory(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingCategory}
                  className="px-5 py-2 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 shadow-xs flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {savingCategory ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>{editingCategory ? 'Save Category & Subcategories' : 'Save New Category & Subcategories'}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {isAdmin && confirmingEnrolment && (
        <ConfirmPaymentDialog
          enrolment={confirmingEnrolment}
          learner={learnerName(confirmingEnrolment.userId)}
          ugxPerUsd={forexRateData.ugxPerUsd}
          onClose={() => setConfirmingEnrolment(null)}
          onDone={(updated, message) => {
            setEnrolments((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
            setConfirmingEnrolment(null);
            setActionError(null);
            setActionSuccess(message);
          }}
        />
      )}
      {isAdmin && pricesFor && (
        <ModulePricesDialog
          course={pricesFor}
          units={courseLessonsMap[pricesFor.id] || []}
          ugxPerUsd={forexRateData.ugxPerUsd}
          onClose={() => setPricesFor(null)}
          onSave={(prices) => saveModulePrices(pricesFor, prices)}
        />
      )}
      {isAdmin && moduleDialog && (
        <CourseModuleDialog
          course={moduleDialog.course}
          module={moduleDialog.module}
          onClose={() => setModuleDialog(null)}
          subModules={(courseLessonsMap[moduleDialog.course.id] || []).filter((u) => u.moduleId && u.moduleId === moduleDialog.module?.id).length}
          onSave={(module) => saveModule(moduleDialog.course, module)}
        />
      )}

      {/* SENIOR EDUCATIONAL CONTENT BUILDER MODAL */}
      {isAdmin && unitModalOpen && targetCourseForUnit && (
        <CourseUnitContentModal
          course={targetCourseForUnit}
          unit={editingUnit}
          moduleId={newUnitModuleId}
          allCourseUnits={courseLessonsMap[targetCourseForUnit.id] || []}
          isOpen={unitModalOpen}
          educators={educators}
          onClose={() => {
            setUnitModalOpen(false);
            setEditingUnit(null);
            setTargetCourseForUnit(null);
          }}
          onSave={handleSaveUnitFromModal}
        />
      )}

      {/* Edit Sport Modal */}
      {isAdmin && sportModalOpen && editingSport && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-lg bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 text-slate-900 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="font-bold text-base text-slate-900">
                Edit {editingSport.name} Sport Record
              </h3>
              <button onClick={() => setSportModalOpen(false)} className="text-slate-400 hover:text-slate-700">
                <X className="w-5 h-5" />
              </button>
            </div>

            {sportModalError && (
              <PopupMessageNotice
                variant="error"
                title="Unable to Update Sport"
                message={sportModalError}
                onDismiss={() => setSportModalError(null)}
              />
            )}

            <form noValidate onSubmit={handleSaveSport} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Description</label>
                <textarea
                  rows={3}
                  value={editingSport.description}
                  onChange={(e) => setEditingSport({ ...editingSport, description: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 resize-none focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Coaching Topics (comma separated)</label>
                <input
                  type="text"
                  value={editingSport.coachingTopics?.join(', ') || ''}
                  onChange={(e) =>
                    setEditingSport({
                      ...editingSport,
                      coachingTopics: e.target.value.split(',').map((s) => s.trim()),
                    })
                  }
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Image URL</label>
                <input
                  type="text"
                  value={editingSport.image}
                  onChange={(e) => setEditingSport({ ...editingSport, image: e.target.value })}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setSportModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingSport}
                  className="px-5 py-2 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 shadow-xs flex items-center gap-2 disabled:opacity-50"
                >
                  {savingSport ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving...</span>
                    </>
                  ) : (
                    <span>Update Sport</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Educator Profile Modal (Administrator) */}
      {isAdmin && editingEducator && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-lg max-h-[92vh] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-2xl p-6 text-slate-900 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="font-bold text-base text-slate-900">
                  Edit Educator Details
                </h3>
                <p className="text-[11px] text-slate-500">
                  Changes sync across the educator directory, profile, and assigned courses &amp; modules.
                </p>
              </div>
              <button
                type="button"
                onClick={() => !savingEditEducator && setEditingEducator(null)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {editEducatorError && (
              <PopupMessageNotice
                variant="error"
                title="Unable to Update Educator"
                message={editEducatorError}
                onDismiss={() => setEditEducatorError(null)}
              />
            )}

            <form noValidate onSubmit={handleSaveEditedEducator} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={editEducatorForm.displayName}
                    onChange={(e) => setEditEducatorForm((p) => ({ ...p, displayName: e.target.value }))}
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Username *</label>
                  <input
                    type="text"
                    required
                    value={editEducatorForm.username}
                    onChange={(e) =>
                      setEditEducatorForm((p) => ({
                        ...p,
                        username: e.target.value.toLowerCase().replace(/\s+/g, '_'),
                      }))
                    }
                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 font-mono focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Contact Email Address *</label>
                <input
                  type="email"
                  required
                  value={editEducatorForm.email}
                  onChange={(e) => setEditEducatorForm((p) => ({ ...p, email: e.target.value }))}
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
                <p className="text-[10px] text-slate-500 mt-1">
                  Updates directory, profile, and course contact email metadata. Changing the underlying Auth login email requires re-provisioning a new account.
                </p>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Specialization / Title</label>
                <input
                  type="text"
                  value={editEducatorForm.title}
                  onChange={(e) => setEditEducatorForm((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Lead Curriculum & Course Educator"
                  className="w-full px-3 py-2 bg-white border border-slate-300 rounded-xl text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1.5">Assigned Academies *</label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { id: 'code-academy' as ServiceId, name: 'Sportech Code Academy' },
                    { id: 'athlete-education' as ServiceId, name: 'Sportech Athlete Academy' },
                    { id: 'coach-education' as ServiceId, name: 'Sportech Coaches Academy' },
                    { id: 'referees-academy' as ServiceId, name: 'Sportech Referees Academy' },
                  ]
                    .filter((app) => adminEducationAllowedAcademies.includes(app.id))
                    .map((app) => {
                      const checked = editEducatorForm.assignedServices.includes(app.id);
                      return (
                        <label
                          key={app.id}
                          className={`p-2.5 rounded-xl border cursor-pointer flex items-center gap-2 transition-colors ${
                            checked
                              ? 'bg-blue-50 border-blue-300 text-blue-900 font-semibold'
                              : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => {
                              setEditEducatorForm((prev) => {
                                const exists = prev.assignedServices.includes(app.id);
                                return {
                                  ...prev,
                                  assignedServices: exists
                                    ? prev.assignedServices.filter((s) => s !== app.id)
                                    : [...prev.assignedServices, app.id],
                                };
                              });
                            }}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                          />
                          <span>{app.name}</span>
                        </label>
                      );
                    })}
                </div>
              </div>

              <div className="pt-4 flex justify-end gap-2 border-t border-slate-200">
                <button
                  type="button"
                  disabled={savingEditEducator}
                  onClick={() => setEditingEducator(null)}
                  className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 font-medium cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEditEducator}
                  className="px-5 py-2 rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700 shadow-xs flex items-center gap-2 disabled:opacity-50 cursor-pointer"
                >
                  {savingEditEducator ? (
                    <>
                      <span className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <span>Save Educator Profile</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Send Educator Credentials Modal */}
      <SendEducatorCredentialsModal
        isOpen={Boolean(sendCredsEducator)}
        educator={sendCredsEducator}
        onClose={() => setSendCredsEducator(null)}
        onSentUpdate={(updated) => {
          setEducators((prev) => prev.map((e) => (e.id === updated.id ? updated : e)));
          setSendCredsEducator(updated);
          setActionSuccess(`Credentials delivery recorded for ${updated.displayName} (${updated.credentialsSentTo || updated.email}).`);
          setTimeout(() => setActionSuccess(null), 5000);
        }}
      />

      {/* In-App Confirmation Modal (Replaces blocked window.confirm) */}
      <ConfirmDialogModal
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        message={confirmDialog.message}
        confirmLabel={confirmDialog.confirmLabel}
        isProcessing={confirmProcessing}
        onConfirm={confirmDialog.onConfirm}
        onClose={() => {
          if (!confirmProcessing) {
            setConfirmDialog((prev) => ({ ...prev, isOpen: false }));
          }
        }}
      />
    </div>
  );
};
