import { requestMark, waitingRequest, type CheckedRequest } from '../utils/modulePayment';
import { courseInCategory, courseSubcategories } from '../utils/educationLevels';
import { categoryInAcademy } from '../utils/categoryAcademies';
import {
  collection,
  doc,
  getDocs,
  getDocsFromServer,
  getDoc,
  getDocFromServer,
  setDoc,
  updateDoc,
  deleteDoc,
  arrayUnion,
  arrayRemove,
  query,
  where,
  orderBy,
  onSnapshot,
  Unsubscribe,
} from '../backend/compat/firestore';
import { SUPER_ADMIN_EMAIL } from '../utils/rbac';
import { auth, db, BACKEND_PROVIDER } from '../backend/compat/instances';
import { callFunction } from '../backend/supabase/repository';
import { NO_FREE_TRIAL, type FreeTrialInfo } from '../utils/freeTrial';
import { fromRow } from '../backend/supabase/mapper';
import { resolveCollection } from '../backend/supabase/tables';
import {
  Service,
  ServiceId,
  Sport,
  Course,
  CourseCategory,
  CourseModule,
  Lesson,
  Enrolment,
  UnitPaymentOrder,
  Progress,
  Enquiry,
  AdminAccount,
  AdminCredentialVaultRecord,
  EducatorAccount,
  LearningMaterial,
  Submission,
  CourseInteraction,
  CourseSuggestion,
  ApprovalStatus,
  PartnerLogo,
  SportLogo,
  UserProfile,
  LiveLectureSession,
  LiveLectureMessage,
  LiveLectureParticipant,
  LiveSessionStatus,
  WebRtcPeerSignal,
  SitePageId,
  SitePageContentMap,
  HomePageContent,
  AboutUsPageContent,
  ContactUsPageContent,
  SportechInnovationsPageContent,
  SportechPodcastPageContent,
  InnovationsNavItem,
  InnovationsServiceItem,
  IssuedCertificate,
  CertificateVerificationLog,
  CertificateVerificationResult,
  IssuedTranscript,
  TranscriptVerificationLog,
  TranscriptVerificationResult,
  NewsCategory,
  NewsArticle,
  CompanyCategory,
  CompanyEntry,
} from '../types';
import {
  DEFAULT_NEWS_CATEGORIES,
  NEWS_ARTICLES_STORAGE_KEY,
  NEWS_CATEGORIES_STORAGE_KEY,
  estimateReadTimeMinutes,
  isLegacySeededNewsCategories,
  resolveNewsSectionCategory,
  sanitizeNewsArticles,
  sanitizeNewsCategories,
  slugifyNewsText,
} from '../utils/newsDefaults';
import {
  COMPANY_CATEGORIES_STORAGE_KEY,
  COMPANY_ENTRIES_STORAGE_KEY,
  DEFAULT_COMPANY_CATEGORIES,
  sanitizeCompanyCategories,
  sanitizeCompanyEntries,
  slugifyCompanyText,
} from '../utils/companyDefaults';
import { INITIAL_SERVICES, INITIAL_SPORTS, INITIAL_EDUCATORS } from '../firebase/seed';
import { getActionableErrorDetails, handleFirestoreError, OperationType } from '../firebase/errors';
import { isMaterialVisibleToLearner } from '../utils/approvalHelpers';
import { assertAuthenticatedUidMatch } from '../utils/rbac';
import { resolveCoursePricing } from '../utils/forex';
import { normalizeExternalStreamUrl } from '../utils/streamEmbed';
import {
  buildCertificateVerificationId,
  computeCertificateSecurityFingerprint,
  isValidCertificateIdFormat,
  normalizeCertificateId,
} from '../utils/certificateConfig';
import {
  buildTranscriptVerificationId,
  computeTranscriptSecurityFingerprint,
  isValidTranscriptIdFormat,
  normalizeTranscriptId,
} from '../utils/transcriptConfig';
import {
  DEFAULT_INNOVATIONS_NAV_ITEMS,
  DEFAULT_SITE_CONTENT,
  INNOVATIONS_NAV_STORAGE_KEY,
  INNOVATIONS_SERVICES_STORAGE_KEY,
  getCachedSiteContent,
  hydrateInnovationsNavItemVisuals,
  mergeAboutContent,
  mergeContactContent,
  mergeHomeContent,
  mergeInnovationsContent,
  mergePodcastContent,
  sanitizeInnovationsNavList,
  sanitizeInnovationsServicesList,
  saveAllCachedSiteContent,
  saveCachedSitePage,
} from '../utils/siteContent';
import {
  applyRemoteBrandingSnapshot,
  BrandingConfig,
  clampLogoOffset,
  clampLogoScale,
  DEFAULT_BRANDING,
  isValidBrandingKey,
  markCloudBrandingMigrated,
  normalizeBrandingEntry,
  resetCustomBranding,
  saveCustomBranding,
  ServiceBranding,
} from '../utils/branding';
import {
  dispatchRuntimeNotice,
  safeFiniteNumber,
  safeFormatDateTime,
  safePercentage,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from '../utils/safeHelpers';
import { sanitizeDisplayNameInput, validateEmailAddress } from '../utils/authSecurity';

function reportSnapshotIssue(source: string, err: unknown): void {
  const raw = err instanceof Error ? err.message : String(err || '');
  const lower = raw.toLowerCase();
  if (lower.includes('permission-denied') && !auth.currentUser) {
    return;
  }
  if (
    lower.includes('resource-exhausted') ||
    lower.includes('quota') ||
    lower.includes('permission-denied') ||
    lower.includes('unavailable')
  ) {
    const details = getActionableErrorDetails(err);
    dispatchRuntimeNotice({
      ...details,
      source,
    });
  }
}

/**
 * Safely parses a JSON array from localStorage without throwing on corrupted data.
 */
function safeReadCachedArray<T>(key: string, fallback: T[]): T[] {
  try {
    const raw = safeStorageGet(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : fallback;
  } catch {
    return fallback;
  }
}

function safeWriteCachedJson(key: string, value: unknown): void {
  try {
    safeStorageSet(key, JSON.stringify(value));
  } catch {
    // Ignore serialization failure
  }
}

// Keep sensitive user/educator/submission caches strictly in memory for the current session
let sessionEducatorsCache: EducatorAccount[] = [];
let sessionSubmissionsCache: Submission[] = [];
let hasSyncedEducatorUsernamesSession = false;

function normalizeEducatorUsernameKey(username?: string): string | null {
  const clean = (username || '').toLowerCase().trim();
  return /^[a-z0-9_.-]{3,40}$/.test(clean) ? clean : null;
}

function scrubLegacySensitiveServiceCaches(): void {
  safeStorageRemove('sportech_educators_cache');
  safeStorageRemove('sportech_submissions_cache');
}

/**
 * Recursively cleans an object so that no `undefined`, `NaN`, or `Infinity` values are ever passed to Firestore.
 */
export function cleanFirestorePayload<T>(obj: T): T {
  if (obj === null || obj === undefined) {
    return obj;
  }
  if (typeof obj === 'number') {
    return (Number.isFinite(obj) ? obj : undefined) as unknown as T;
  }
  if (Array.isArray(obj)) {
    return obj
      .filter((item) => item !== undefined && !(typeof item === 'number' && !Number.isFinite(item)))
      .map((item) => (typeof item === 'object' && item !== null ? cleanFirestorePayload(item) : item)) as unknown as T;
  }
  if (typeof obj === 'object') {
    const cleaned: Record<string, any> = {};
    for (const [key, value] of Object.entries(obj)) {
      if (value === undefined) continue;
      if (typeof value === 'number' && !Number.isFinite(value)) continue;
      cleaned[key] = typeof value === 'object' && value !== null ? cleanFirestorePayload(value) : value;
    }
    return cleaned as T;
  }
  return obj;
}

function requireAuthUid(operationLabel = 'this operation'): string {
  return assertAuthenticatedUidMatch(auth.currentUser?.uid, undefined, operationLabel);
}

type QuizAnswerKey = { id?: string; correctOptionIndex?: number; explanation?: string };

/** Adds the correct answers to quiz questions, for Education staff only. */
async function attachQuizAnswerKeys(materials: LearningMaterial[]): Promise<LearningMaterial[]> {
  const quizIds = materials
    .filter((m) => Array.isArray(m.quizData?.questions) && m.quizData!.questions.length > 0)
    .map((m) => m.id);
  if (quizIds.length === 0) return materials;
  try {
    const keys = await callFunction<Record<string, QuizAnswerKey[]> | null>('get_quiz_answer_keys', {
      p_material_ids: quizIds,
    });
    if (!keys) return materials;
    return materials.map((m) => {
      const key = keys[m.id];
      if (!key || !m.quizData?.questions) return m;
      return {
        ...m,
        quizData: {
          ...m.quizData,
          questions: m.quizData.questions.map((q) => {
            const k = key.find((entry) => entry.id === q.id);
            return k
              ? {
                  ...q,
                  ...(typeof k.correctOptionIndex === 'number' ? { correctOptionIndex: k.correctOptionIndex } : {}),
                  ...(k.explanation ? { explanation: k.explanation } : {}),
                }
              : q;
          }),
        },
      };
    });
  } catch (err) {
    console.warn('Could not load quiz answers:', err);
    return materials;
  }
}

export interface QuizReviewItem {
  questionId: string;
  chosenIndex?: number;
  correctIndex?: number;
  isCorrect: boolean;
  explanation?: string;
  points: number;
}

export interface QuizResult {
  submissionId: string;
  score: number;
  maxScore: number;
  percentage: number;
  gradeLetter: string;
  review: QuizReviewItem[];
}

/** The sports follow "Our Sports Offer": screens that are open read them again. */
export const SPORTS_CHANGED = 'sportech_sports_changed';
const sportsChanged = () => {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent(SPORTS_CHANGED));
  window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
};

export const educationService = {
  // Fetch services
  async getServices(): Promise<Service[]> {
    try {
      const q = query(collection(db, 'services'));
      const snapshot = await getDocs(q);
      if (snapshot.empty) {
        return INITIAL_SERVICES;
      }
      return snapshot.docs.map(doc => doc.data() as Service).sort((a, b) => a.sortOrder - b.sortOrder);
    } catch (err) {
      console.warn('Could not fetch services, using initial dataset:', err);
      return INITIAL_SERVICES;
    }
  },

  // Fetch sports
  async getSports(): Promise<Sport[]> {
    try {
      const q = query(collection(db, 'sports'));
      const snapshot = await getDocs(q);
      if (snapshot.empty) {
        return INITIAL_SPORTS;
      }
      // Hidden ones are no longer in "Our Sports Offer", which fills this list (migration 20261230000063).
      return snapshot.docs.map(doc => doc.data() as Sport).filter((s) => s.publicationStatus !== 'draft').sort((a, b) => a.sortOrder - b.sortOrder);
    } catch (err) {
      console.warn('Could not fetch sports, using initial dataset:', err);
      return INITIAL_SPORTS;
    }
  },

  // Fetch course categories strictly from Firestore
  async getCategories(serviceId?: string): Promise<CourseCategory[]> {
    const CATALOG_META_DOC_ID = '__catalog_meta__';

    try {
      const q = query(collection(db, 'categories'));
      const snapshot = await getDocs(q);
      if (snapshot.empty) {
        return [];
      }

      let list: CourseCategory[] = snapshot.docs
        .filter((d) => d.id !== CATALOG_META_DOC_ID)
        .map((d) => {
          const c = d.data() as CourseCategory;
          return {
            ...c,
            id: d.id,
            serviceId: c.serviceId || 'all',
            sortOrder: typeof c.sortOrder === 'number' ? c.sortOrder : 99,
            subcategories: Array.isArray(c.subcategories)
              ? [...c.subcategories].sort((a, b) => (a.sortOrder ?? 99) - (b.sortOrder ?? 99))
              : [],
          };
        });

      if (serviceId && serviceId !== 'all') {
        list = list.filter((c) => categoryInAcademy(c, serviceId as ServiceId));
      }

      return list.sort((a, b) => {
        const orderDiff = (a.sortOrder ?? 99) - (b.sortOrder ?? 99);
        if (orderDiff !== 0) return orderDiff;
        return (a.name || '').localeCompare(b.name || '');
      });
    } catch (err) {
      console.warn('Could not fetch categories:', err);
      return [];
    }
  },

  // Save or update category (including its nested subcategories)
  async saveCategory(category: CourseCategory): Promise<void> {
    requireAuthUid('save course category');
    const CATALOG_META_DOC_ID = '__catalog_meta__';
    try {
      const ref = doc(db, 'categories', category.id);
      const payload = cleanFirestorePayload({
        ...category,
        subcategories: Array.isArray(category.subcategories) ? category.subcategories : [],
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, payload, { merge: true });
      // Ensure recreated/edited category is no longer flagged as deleted
      await setDoc(
        doc(db, 'categories', CATALOG_META_DOC_ID),
        {
          id: CATALOG_META_DOC_ID,
          deletedCategoryIds: arrayRemove(category.id),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      ).catch(() => {});
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `categories/${category.id}`);
    }
  },

  // Delete category (and record deletion so seeded default categories do not resurrect)
  async deleteCategory(categoryId: string): Promise<void> {
    requireAuthUid('delete course category');
    const CATALOG_META_DOC_ID = '__catalog_meta__';
    try {
      await deleteDoc(doc(db, 'categories', categoryId));
      await setDoc(
        doc(db, 'categories', CATALOG_META_DOC_ID),
        {
          id: CATALOG_META_DOC_ID,
          deletedCategoryIds: arrayUnion(categoryId),
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `categories/${categoryId}`);
    }
  },

  // Clear deleted category tracking metadata
  async restoreDefaultCategories(): Promise<void> {
    requireAuthUid('restore default categories');
    const CATALOG_META_DOC_ID = '__catalog_meta__';
    try {
      await setDoc(
        doc(db, 'categories', CATALOG_META_DOC_ID),
        {
          id: CATALOG_META_DOC_ID,
          deletedCategoryIds: [],
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'categories/__catalog_meta__');
    }
  },

  // Fetch courses with optional filters (strictly from Firestore, without preloaded dummy courses)
  async getCourses(filters?: { serviceId?: string; sportId?: string; level?: string; category?: string; subcategory?: string }): Promise<Course[]> {
    try {
      const snapshot = await getDocs(collection(db, 'courses'));
      let courses: Course[] = [];
      if (!snapshot.empty) {
        courses = snapshot.docs
          .map(doc => ({ ...doc.data(), id: doc.id } as Course))
          // Exclude any legacy preloaded dummy courses
          .filter(c => !c.id.startsWith('course-code-') && !c.id.startsWith('course-ath-') && !c.id.startsWith('course-coach-') && !c.id.startsWith('course-math-') && !c.id.startsWith('course-chem-') && !c.id.startsWith('course-bio-') && !c.id.startsWith('course-physics-') && !c.id.startsWith('course-graph-') && !c.id.startsWith('course-data-') && !c.id.startsWith('course-fin-'));
      }

      if (filters?.serviceId) {
        courses = courses.filter(c => c.serviceId === filters.serviceId);
      }
      if (filters?.sportId) {
        courses = courses.filter(c => c.sportId === filters.sportId);
      }
      if (filters?.level && filters.level !== 'All') {
        courses = courses.filter(c => c.level === filters.level);
      }
      if (filters?.category && filters.category !== 'All') {
        courses = courses.filter(c => courseInCategory(c, filters.category!));
      }
      if (filters?.subcategory && filters.subcategory !== 'All') {
        const subLower = filters.subcategory.toLowerCase();
        courses = courses.filter(
          c =>
            courseSubcategories(c).some((s) => s.name.toLowerCase() === subLower || s.id.toLowerCase() === subLower)
        );
      }

      return courses;
    } catch (err) {
      console.warn('Could not fetch courses:', err);
      return [];
    }
  },

  // Get single course by ID
  async getCourseById(courseId: string): Promise<Course | null> {
    try {
      const docRef = doc(db, 'courses', courseId);
      const snapshot = await getDoc(docRef);
      if (snapshot.exists()) {
        const data = { ...snapshot.data(), id: snapshot.id } as Course;
        if (data.id.startsWith('course-code-') || data.id.startsWith('course-ath-') || data.id.startsWith('course-coach-') || data.id.startsWith('course-math-') || data.id.startsWith('course-chem-') || data.id.startsWith('course-bio-') || data.id.startsWith('course-physics-') || data.id.startsWith('course-graph-') || data.id.startsWith('course-data-') || data.id.startsWith('course-fin-')) {
          return null;
        }
        return data;
      }
      return null;
    } catch (err) {
      console.warn('Could not fetch course by id:', err);
      return null;
    }
  },

  // Get lessons for a course
  async getCourseLessons(courseId: string): Promise<Lesson[]> {
    try {
      if (BACKEND_PROVIDER === 'supabase') {
        // The database returns the full lessons the user may study and only
        // the outline (titles, order, unit fees) of locked or paid units.
        const rows = await callFunction<Record<string, unknown>[] | null>('get_course_lessons', {
          p_course_id: courseId,
        });
        const lessonSpec = resolveCollection(['courses', courseId, 'lessons']).spec;
        return (rows || [])
          .map((row) => fromRow<Lesson>(lessonSpec, row))
          .sort((a, b) => a.sortOrder - b.sortOrder);
      }
      const lessonsCol = collection(db, 'courses', courseId, 'lessons');
      const snapshot = await getDocs(lessonsCol);
      if (snapshot.empty) {
        return [];
      }
      return snapshot.docs.map(doc => doc.data() as Lesson).sort((a, b) => a.sortOrder - b.sortOrder);
    } catch (err) {
      console.warn('Could not fetch course lessons:', err);
      return [];
    }
  },

  // Learner Enrolment (Full course) with duplicate prevention
  async enrolLearner(userId: string, course: Course): Promise<{ success: boolean; message: string }> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, userId, 'enrol in a course');
    const enrolmentId = `${verifiedUid}_${course.id}`;
    const enrolmentRef = doc(db, 'enrolments', enrolmentId);

    try {
      let existingData: Enrolment | null = null;
      try {
        const existing = await getDoc(enrolmentRef);
        if (existing.exists()) {
          existingData = existing.data() as Enrolment;
        }
      } catch {
        // In case getDoc is restricted for non-existent document
      }

      if (existingData && existingData.status === 'active' && (!existingData.accessScope || existingData.accessScope === 'full')) {
        return { success: false, message: 'You are already enrolled in the full course.' };
      }

      const nowIso = new Date().toISOString();
      const newEnrolment: Enrolment = cleanFirestorePayload({
        id: enrolmentId,
        userId: verifiedUid,
        courseId: course.id,
        courseTitle: course.title || 'Sportech Course',
        serviceId: course.serviceId || 'code-academy',
        status: 'active',
        accessScope: 'full',
        paidPercentage: 100,
        enrolledAt: existingData?.status === 'active' ? existingData.enrolledAt : nowIso,
        updatedAt: nowIso,
      });

      await setDoc(enrolmentRef, newEnrolment, { merge: true });
      return { success: true, message: `Successfully enrolled in ${course.title}!` };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `enrolments/${enrolmentId}`);
      return { success: false, message: 'Enrolment failed. Please ensure you are logged in.' };
    }
  },

  // Flexible Enrolment & Order Checkout: Pay for selected individual unit(s) or all course units (full course)
  async enrolCourseUnitsOrFull(
    userId: string,
    course: Course,
    options: {
      mode: 'full' | 'selected_units';
      unitIds: string[];
      allLessons: Lesson[];
      amountUgx: number;
      amountUsd: number;
      exchangeRateUgxPerUsd: number;
      percentagePaid: number;
      paymentMethod?: string;
      reference?: string;
    }
  ): Promise<{ success: boolean; message: string; enrolment?: Enrolment }> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, userId, 'complete course enrolment');
    const enrolmentId = `${verifiedUid}_${course.id}`;
    const enrolmentRef = doc(db, 'enrolments', enrolmentId);

    try {
      let existingData: Enrolment | null = null;
      try {
        const existingSnap = await getDoc(enrolmentRef);
        if (existingSnap.exists()) {
          existingData = existingSnap.data() as Enrolment;
        }
      } catch {
        // Ignore if document does not exist yet
      }

      const isCurrentlyActive = existingData?.status === 'active';
      const isAlreadyFull =
        isCurrentlyActive && (!existingData?.accessScope || existingData.accessScope === 'full');

      if (isAlreadyFull) {
        return {
          success: false,
          message: 'All modules are already unlocked under your active enrolment.',
          enrolment: existingData || undefined,
        };
      }

      const allLessonIds = options.allLessons.map((l) => l.id);
      const prevPaidUnitIds = isCurrentlyActive ? (existingData?.paidUnitIds || []) : [];
      const nowIso = new Date().toISOString();
      const isPaidOrder = !resolveCoursePricing(course).isFree && (options.amountUgx || 0) > 0;

      const orderBase = {
        id: `ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        unitIds: options.mode === 'full'
          ? allLessonIds.filter((id) => !prevPaidUnitIds.includes(id))
          : options.unitIds,
        scope: options.mode === 'full' ? 'full' : 'partial_units',
        amountUgx: Math.max(0, Math.round(options.amountUgx || 0)),
        amountUsd: Math.max(0, Number((options.amountUsd || 0).toFixed(2))),
        exchangeRateUgxPerUsd: options.exchangeRateUgxPerUsd,
        percentagePaid: Number((options.percentagePaid || 0).toFixed(2)),
        reference: options.reference,
      } as const;

      if (isPaidOrder) {
        // Task 4.1: a paid course is never unlocked from the browser. The learner
        // sends a request; an Education admin confirms the payment, which unlocks it.
        const requestOrder: UnitPaymentOrder = cleanFirestorePayload({
          ...orderBase,
          paymentMethod: options.paymentMethod || 'Enrolment Request',
          status: 'requested',
          requestedAt: nowIso,
        });
        const keptOrders = (existingData?.paymentOrders || []).filter((o) => o.status !== 'requested');
        const paymentOrders = [...keptOrders, requestOrder];

        const requestPayload: Partial<Enrolment> = isCurrentlyActive
          ? { paymentOrders, updatedAt: nowIso }
          : cleanFirestorePayload({
              id: enrolmentId,
              userId: verifiedUid,
              courseId: course.id,
              courseTitle: course.title || 'Sportech Course',
              serviceId: course.serviceId || 'code-academy',
              status: 'pending_payment',
              paymentOrders,
              updatedAt: nowIso,
            });
        await setDoc(enrolmentRef, requestPayload, { merge: true });

        const requestedEnrolment = { ...(existingData || {}), ...requestPayload } as Enrolment;
        return {
          success: true,
          message: `Enrolment request sent for "${course.title}". The course unlocks as soon as your payment is confirmed by Sportech Education.`,
          enrolment: requestedEnrolment,
        };
      }

      const incomingIds = options.mode === 'full' ? allLessonIds : options.unitIds;
      const mergedUnitIds = Array.from(new Set([...prevPaidUnitIds, ...incomingIds]));

      const completesAllUnits =
        options.mode === 'full' ||
        (allLessonIds.length > 0 && allLessonIds.every((id) => mergedUnitIds.includes(id)));

      const nextAccessScope: 'full' | 'partial_units' = completesAllUnits ? 'full' : 'partial_units';

      const newOrder: UnitPaymentOrder = cleanFirestorePayload({
        ...orderBase,
        amountUgx: 0,
        amountUsd: 0,
        paymentMethod: 'Free Enrolment',
        status: 'paid',
        paidAt: nowIso,
      });

      const prevOrders = isCurrentlyActive ? (existingData?.paymentOrders || []) : [];

      const updatedEnrolment: Enrolment = cleanFirestorePayload({
        id: enrolmentId,
        userId: verifiedUid,
        courseId: course.id,
        courseTitle: course.title || 'Sportech Course',
        serviceId: course.serviceId || 'code-academy',
        status: 'active',
        accessScope: nextAccessScope,
        paidUnitIds: mergedUnitIds,
        paidAmountUgx: 0,
        paidAmountUsd: 0,
        paidPercentage: completesAllUnits
          ? 100
          : Math.min(100, Number(((isCurrentlyActive ? existingData?.paidPercentage || 0 : 0) + orderBase.percentagePaid).toFixed(2))),
        paymentOrders: [...prevOrders, newOrder],
        enrolledAt: isCurrentlyActive && existingData?.enrolledAt ? existingData.enrolledAt : nowIso,
        updatedAt: nowIso,
      });

      await setDoc(enrolmentRef, updatedEnrolment, { merge: true });

      const message = completesAllUnits
        ? `All modules unlocked for "${course.title}"!`
        : `The modules you chose in "${course.title}" are open now.`;

      return { success: true, message, enrolment: updatedEnrolment };
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `enrolments/${enrolmentId}`);
      return { success: false, message: 'Unable to complete your module order. Please try again.' };
    }
  },

  /** One enrolment, read again from the server. */
  async getEnrolmentForAdmin(enrolmentId: string): Promise<Enrolment | null> {
    const snap = await getDoc(doc(db, 'enrolments', enrolmentId));
    return snap.exists() ? ({ ...snap.data(), id: snap.id } as Enrolment) : null;
  },

  // Education admin confirms a payment request (task 4.1). The database only
  // lets an Education admin of the course's academy make this change.
  // What is opened and recorded comes from `checked` (the course's own prices), not from the learner's request.
  async confirmEnrolmentPayment(enrolmentId: string, checked: CheckedRequest): Promise<{ success: boolean; message: string; enrolment?: Enrolment }> {
    const adminUid = auth.currentUser?.uid;
    if (!adminUid) return { success: false, message: 'Please sign in as an Education admin.' };
    let enrolment: Enrolment | null = null;
    try {
      enrolment = await educationService.getEnrolmentForAdmin(enrolmentId);
    } catch {
      return { success: false, message: 'The request could not be read. Please try again.' };
    }
    const asked = enrolment && waitingRequest(enrolment);
    if (!enrolment || !asked) return { success: false, message: 'This enrolment has no payment request waiting.' };
    if (requestMark(asked) !== checked.mark) {
      return { success: false, message: 'The learner changed this request just now. Close this window and open it again.' };
    }
    const request: UnitPaymentOrder = {
      ...asked,
      unitIds: checked.unitIds,
      scope: checked.scope,
      amountUgx: checked.amountUgx,
      amountUsd: checked.amountUsd,
      percentagePaid: checked.percentagePaid,
    };

    const nowIso = new Date().toISOString();
    const wasActive = enrolment.status === 'active';
    const prevUnitIds = wasActive ? enrolment.paidUnitIds || [] : [];
    const isFull = request.scope === 'full' || (wasActive && (!enrolment.accessScope || enrolment.accessScope === 'full'));
    const paidOrder: UnitPaymentOrder = { ...request, status: 'paid', paidAt: nowIso, confirmedById: adminUid };
    const paymentOrders = (enrolment.paymentOrders || []).map((o) => (o.id === request.id ? paidOrder : o));

    const updates: Partial<Enrolment> = cleanFirestorePayload({
      status: 'active',
      accessScope: isFull ? 'full' : 'partial_units',
      paidUnitIds: Array.from(new Set([...prevUnitIds, ...(request.unitIds || [])])),
      paidAmountUgx: (wasActive ? enrolment.paidAmountUgx || 0 : 0) + (request.amountUgx || 0),
      paidAmountUsd: Number(((wasActive ? enrolment.paidAmountUsd || 0 : 0) + (request.amountUsd || 0)).toFixed(2)),
      paidPercentage: isFull ? 100 : Math.min(100, Number(((wasActive ? enrolment.paidPercentage || 0 : 0) + (request.percentagePaid || 0)).toFixed(2))),
      paymentOrders,
      enrolledAt: wasActive && enrolment.enrolledAt ? enrolment.enrolledAt : nowIso,
      updatedAt: nowIso,
    });

    try {
      await updateDoc(doc(db, 'enrolments', enrolment.id), updates);
      return {
        success: true,
        message: `Payment confirmed: "${enrolment.courseTitle}" is now unlocked for this learner.`,
        enrolment: { ...enrolment, ...updates } as Enrolment,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `enrolments/${enrolment.id}`);
      return { success: false, message: 'Could not confirm this payment. Please try again.' };
    }
  },

  // Learner Unenrolment: cancels active course enrolment cleanly
  async unenrolLearner(userId: string, courseId: string): Promise<{ success: boolean; message: string }> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, userId, 'cancel enrolment');
    const enrolmentId = `${verifiedUid}_${courseId}`;
    const enrolmentRef = doc(db, 'enrolments', enrolmentId);

    try {
      const existingSnap = await getDoc(enrolmentRef);
      if (!existingSnap.exists()) {
        return { success: false, message: 'No active enrolment found for this course.' };
      }

      const nowIso = new Date().toISOString();
      await updateDoc(enrolmentRef, cleanFirestorePayload({
        status: 'cancelled',
        cancelledAt: nowIso,
        updatedAt: nowIso,
      }));

      return { success: true, message: 'You have successfully unenrolled from this course.' };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `enrolments/${enrolmentId}`);
      return { success: false, message: 'Failed to unenrol from this course. Please try again.' };
    }
  },

  // The signed-in learner's 7-day free trial (dates and courses come from the database).
  async getMyFreeTrial(): Promise<FreeTrialInfo> {
    if (!auth.currentUser?.uid) return NO_FREE_TRIAL;
    try {
      const data = await callFunction<Partial<FreeTrialInfo> | null>('my_free_trial');
      return {
        endsAt: data?.endsAt ?? null,
        active: Boolean(data?.active),
        courseIds: Array.isArray(data?.courseIds) ? data!.courseIds!.map(String) : [],
      };
    } catch (err) {
      console.warn('Could not load the free trial:', err);
      return NO_FREE_TRIAL;
    }
  },

  // Fetch learner's enrolments (strictly authenticated self)
  async getUserEnrolments(userId: string): Promise<Enrolment[]> {
    const authUid = auth.currentUser?.uid;
    if (!authUid || authUid !== userId) return [];
    try {
      const q = query(collection(db, 'enrolments'), where('userId', '==', authUid));
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => doc.data() as Enrolment);
    } catch (err) {
      console.warn('Could not fetch enrolments for user:', err);
      return [];
    }
  },

  // Fetch user progress for a course (strictly authenticated self)
  async getUserProgress(userId: string, courseId: string): Promise<Progress[]> {
    const authUid = auth.currentUser?.uid;
    if (!authUid || authUid !== userId) return [];
    try {
      const q = query(
        collection(db, 'progress'),
        where('userId', '==', authUid),
        where('courseId', '==', courseId)
      );
      const snapshot = await getDocs(q);
      return snapshot.docs.map(doc => doc.data() as Progress);
    } catch (err) {
      console.warn('Could not fetch user progress:', err);
      return [];
    }
  },

  // Mark lesson progress
  async updateLessonProgress(
    userId: string,
    courseId: string,
    lessonId: string,
    completed: boolean
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, userId, 'update lesson progress');
    const progressId = `${verifiedUid}_${courseId}_${lessonId}`;
    const ref = doc(db, 'progress', progressId);

    try {
      const data = cleanFirestorePayload({
        id: progressId,
        userId: verifiedUid,
        courseId,
        lessonId,
        completionStatus: completed ? 'completed' : 'in_progress',
        completedAt: completed ? new Date().toISOString() : null,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, data, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `progress/${progressId}`);
    }
  },

  // Persist where learner left off in Firestore so they can resume across sessions/devices
  async saveLearnerJourneySession(
    userId: string,
    session: {
      courseId: string;
      courseTitle?: string;
      serviceId?: string;
      lessonId: string;
      lessonTitle?: string;
      materialId?: string;
      materialTitle?: string;
      scrollPercent?: number;
      videoTimestamp?: number;
      timeSpentSeconds?: number;
    }
  ): Promise<void> {
    if (!userId || !session.courseId || !session.lessonId) return;
    if (!auth.currentUser?.uid || auth.currentUser.uid !== userId) return;
    const verifiedUid = auth.currentUser.uid;
    const progressId = `${verifiedUid}_${session.courseId}_${session.lessonId}`;
    const progressRef = doc(db, 'progress', progressId);
    const userRef = doc(db, 'users', verifiedUid);
    const nowIso = new Date().toISOString();

    try {
      const safeMatKey = session.materialId
        ? session.materialId.replace(/[^a-zA-Z0-9_-]/g, '_')
        : undefined;
      const roundedSeconds =
        typeof session.timeSpentSeconds === 'number' && Number.isFinite(session.timeSpentSeconds)
          ? Math.max(0, Math.round(session.timeSpentSeconds))
          : undefined;

      const progressPayload = cleanFirestorePayload({
        id: progressId,
        userId: verifiedUid,
        courseId: session.courseId,
        lessonId: session.lessonId,
        lastMaterialId: session.materialId,
        lastMaterialTitle: session.materialTitle,
        lastStudiedAt: nowIso,
        updatedAt: nowIso,
        ...(roundedSeconds !== undefined ? { timeSpentSeconds: roundedSeconds } : {}),
        ...(roundedSeconds !== undefined && safeMatKey
          ? { materialTimeSeconds: { [safeMatKey]: roundedSeconds } }
          : {}),
      });
      await setDoc(progressRef, progressPayload, { merge: true });

      const userPayload = cleanFirestorePayload({
        lastLearningSession: {
          ...session,
          updatedAt: nowIso,
        },
        updatedAt: nowIso,
      });
      await setDoc(userRef, userPayload, { merge: true });
    } catch (err) {
      console.warn('Non-blocking resume session sync warning:', err);
    }
  },

  // Sync verified material completions (documents/videos/audios) into unit progress document
  async syncUnitMaterialCompletion(
    userId: string,
    courseId: string,
    lessonId: string,
    completedMaterialIds: string[],
    watchedVideoIds: string[]
  ): Promise<void> {
    if (!userId || !courseId || !lessonId) return;
    if (!auth.currentUser?.uid || auth.currentUser.uid !== userId) return;
    const verifiedUid = auth.currentUser.uid;
    const progressId = `${verifiedUid}_${courseId}_${lessonId}`;
    const progressRef = doc(db, 'progress', progressId);
    try {
      const data = cleanFirestorePayload({
        id: progressId,
        userId: verifiedUid,
        courseId,
        lessonId,
        completedMaterialIds,
        watchedVideoIds,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(progressRef, data, { merge: true });
    } catch (err) {
      console.warn('Non-blocking material completion sync warning:', err);
    }
  },

  // Public enquiry submission
  async submitEnquiry(enquiry: Omit<Enquiry, 'id' | 'status' | 'createdAt'>): Promise<{ success: boolean; message: string }> {
    try {
      const nameCheck = sanitizeDisplayNameInput(enquiry.name || '');
      const emailCheck = validateEmailAddress(enquiry.email || '');
      const cleanMessage = String(enquiry.message || '')
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .trim()
        .slice(0, 2000);
      if (!nameCheck.valid || !emailCheck.valid || !cleanMessage) {
        return { success: false, message: 'Please provide a valid name, email address, and message.' };
      }

      const enquiryId = 'enq_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7);
      const ref = doc(db, 'enquiries', enquiryId);
      const data = cleanFirestorePayload({
        ...enquiry,
        name: nameCheck.cleaned.slice(0, 80),
        email: emailCheck.normalized,
        phone: enquiry.phone ? String(enquiry.phone).replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 30) : undefined,
        subject: (enquiry.subject ? String(enquiry.subject).replace(/[\u0000-\u001F\u007F]/g, '').trim() : 'General Enquiry').slice(0, 140),
        message: cleanMessage,
        id: enquiryId,
        status: 'new',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, data);
      return { success: true, message: 'Thank you for reaching out! A Sportech representative will contact you shortly.' };
    } catch (err) {
      // The daily limit of the form (task 10.7b) has its own message.
      const text = err instanceof Error ? err.message : '';
      if (/many messages today/.test(text)) return { success: false, message: `We received many messages today. Please try again tomorrow, or write to ${SUPER_ADMIN_EMAIL}.` };
      handleFirestoreError(err, OperationType.CREATE, 'enquiries');
      return { success: false, message: 'Failed to send message. Please check required fields.' };
    }
  },

  // Admin: Get all enquiries
  async getAllEnquiries(): Promise<Enquiry[]> {
    try {
      const snapshot = await getDocs(collection(db, 'enquiries'));
      return snapshot.docs.map(doc => doc.data() as Enquiry).sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    } catch (err) {
      console.warn('Could not fetch enquiries:', err);
      return [];
    }
  },

  // Admin: Update enquiry status
  async updateEnquiryStatus(enquiryId: string, status: Enquiry['status']): Promise<void> {
    requireAuthUid('update enquiry status');
    try {
      const ref = doc(db, 'enquiries', enquiryId);
      await updateDoc(ref, cleanFirestorePayload({
        status,
        updatedAt: new Date().toISOString(),
      }));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `enquiries/${enquiryId}`);
    }
  },

  // Admin: Save or update course
  async saveCourse(course: Course): Promise<void> {
    requireAuthUid('save course');
    try {
      const ref = doc(db, 'courses', course.id);
      const payload = cleanFirestorePayload({
        ...course,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, payload, { merge: true });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `courses/${course.id}`);
    }
  },

  /** Saves the modules of a course, and the order and module of its units, in one step. */
  async saveCourseStructure(courseId: string, modules: CourseModule[], units: Pick<Lesson, 'id' | 'moduleId'>[]): Promise<void> {
    requireAuthUid('save course structure');
    await callFunction('save_course_structure', {
      p_course_id: courseId,
      p_modules: modules.map((m) => ({ id: m.id, title: m.title.trim(), code: m.code?.trim() || '', year: m.year, semester: m.semester, ...(m.direct ? { direct: true } : {}), ...(m.priceUgx ? { priceUgx: m.priceUgx } : {}) })),
      p_units: units.map((u) => ({ id: u.id, moduleId: u.moduleId || null })),
    });
    window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
  },

  /** Saves the price of every module and makes the course a paid one. Gives back the price of the whole course. */
  async saveModulePrices(courseId: string, prices: Record<string, number>): Promise<number> {
    requireAuthUid('save module prices');
    const total = await callFunction('save_module_prices', { p_course_id: courseId, p_prices: prices });
    window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
    return Number(total);
  },

  // Admin / Educator: Delete course
  async deleteCourse(courseId: string): Promise<void> {
    requireAuthUid('delete course');
    try {
      await deleteDoc(doc(db, 'courses', courseId));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `courses/${courseId}`);
    }
  },

  // Admin / Educator: Save or update lesson / course unit
  async saveLesson(courseId: string, lesson: Lesson): Promise<void> {
    requireAuthUid('save course unit');
    try {
      const ref = doc(db, 'courses', courseId, 'lessons', lesson.id);
      const payload = cleanFirestorePayload({
        ...lesson,
        updatedAt: new Date().toISOString(),
      });
      await setDoc(ref, payload, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `courses/${courseId}/lessons/${lesson.id}`);
    }
  },

  // Admin / Educator: Delete lesson / course unit
  async deleteLesson(courseId: string, lessonId: string): Promise<void> {
    requireAuthUid('delete course unit');
    try {
      await deleteDoc(doc(db, 'courses', courseId, 'lessons', lessonId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `courses/${courseId}/lessons/${lessonId}`);
    }
  },

  // Admin: Update sport
  async saveSport(sport: Sport): Promise<void> {
    requireAuthUid('save sport curriculum');
    try {
      const ref = doc(db, 'sports', sport.id);
      // Name, order and shown or hidden come from "Our Sports Offer" only.
      const payload = cleanFirestorePayload({
        description: sport.description,
        coachingTopics: sport.coachingTopics,
        image: sport.image,
        updatedAt: new Date().toISOString(),
      });
      await updateDoc(ref, payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `sports/${sport.id}`);
    }
  },

  // Admin & Educator: Get enrolments (Educators query scoped to assigned academies so rules enforce academy isolation)
  async getAllEnrolments(serviceIds?: (ServiceId | 'all')[]): Promise<Enrolment[]> {
    try {
      const scopedIds = (serviceIds || []).filter((id): id is ServiceId => id !== 'all');
      const snapPromise =
        serviceIds && !serviceIds.includes('all') && scopedIds.length > 0 && scopedIds.length <= 10
          ? getDocs(query(collection(db, 'enrolments'), where('serviceId', 'in', scopedIds)))
          : serviceIds && !serviceIds.includes('all') && scopedIds.length === 0
          ? Promise.resolve(null)
          : getDocs(collection(db, 'enrolments'));
      const snapshot = await snapPromise;
      if (!snapshot) return [];
      return snapshot.docs.map(doc => doc.data() as Enrolment);
    } catch (err) {
      console.warn('Could not fetch all enrolments:', err);
      return [];
    }
  },

  // Admin & Educator: Get user profiles (Educators query strictly role=='learner' for cohort progress reporting)
  async getAllUsers(options?: { learnersOnly?: boolean }): Promise<UserProfile[]> {
    try {
      const targetQuery = options?.learnersOnly
        ? query(collection(db, 'users'), where('role', '==', 'learner'))
        : collection(db, 'users');
      const snapshot = await getDocs(targetQuery);
      return snapshot.docs.map((d) => ({ ...d.data(), uid: d.id }) as UserProfile);
    } catch (err) {
      console.warn('Could not fetch users:', err);
      return [];
    }
  },

  // Admin & Educator: Get all lesson progress records across learners
  async getAllProgress(): Promise<Progress[]> {
    try {
      const snapshot = await getDocs(collection(db, 'progress'));
      return snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as Progress);
    } catch (err) {
      console.warn('Could not fetch all progress records:', err);
      return [];
    }
  },

  // Fetch all progress records for a single learner across all courses (strictly authenticated self)
  async getUserAllProgress(userId: string): Promise<Progress[]> {
    const authUid = auth.currentUser?.uid;
    if (!authUid || authUid !== userId) return [];
    try {
      const q = query(collection(db, 'progress'), where('userId', '==', authUid));
      const snapshot = await getDocs(q);
      return snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as Progress);
    } catch (err) {
      console.warn('Could not fetch progress records for user:', err);
      return [];
    }
  },

  // Educator Management & Account Provisioning
  async getEducators(): Promise<EducatorAccount[]> {
    scrubLegacySensitiveServiceCaches();
    try {
      const snapshot = await getDocs(collection(db, 'educators'));
      if (!snapshot.empty) {
        const list = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() }) as EducatorAccount)
          .filter((e) => (e.status as string) !== 'deleted');
        sessionEducatorsCache = list;
        return list;
      }
      sessionEducatorsCache = [];
      return [];
    } catch (err: any) {
      console.warn('Could not fetch educators:', err?.code || 'offline-fallback');
      return sessionEducatorsCache.length > 0 ? [...sessionEducatorsCache] : INITIAL_EDUCATORS;
    }
  },

  async upsertEducatorUsernameIndex(educator: {
    id?: string;
    uid?: string;
    username?: string;
    email?: string;
    displayName?: string;
    status?: string;
  }): Promise<void> {
    const key = normalizeEducatorUsernameKey(educator.username);
    const cleanEmail = (educator.email || '').toLowerCase().trim();
    const uid = (educator.uid || educator.id || '').trim();
    if (!key || !cleanEmail || !uid || educator.status === 'deleted') return;
    await setDoc(
      doc(db, 'educator_usernames', key),
      cleanFirestorePayload({
        username: key,
        email: cleanEmail,
        uid,
        displayName: (educator.displayName || '').trim() || undefined,
        status: educator.status === 'suspended' ? 'suspended' : 'active',
        updatedAt: new Date().toISOString(),
      }),
      { merge: true }
    ).catch(() => {});
  },

  async deleteEducatorUsernameIndex(username?: string): Promise<void> {
    const key = normalizeEducatorUsernameKey(username);
    if (!key) return;
    await deleteDoc(doc(db, 'educator_usernames', key)).catch(() => {});
  },

  async syncEducatorUsernamesIndex(educators: EducatorAccount[]): Promise<void> {
    if (hasSyncedEducatorUsernamesSession || !auth.currentUser?.uid || educators.length === 0) return;
    hasSyncedEducatorUsernamesSession = true;
    await Promise.all(
      educators
        .filter((e) => (e.status as string) !== 'deleted')
        .map((e) => this.upsertEducatorUsernameIndex(e))
    ).catch(() => {});
  },

  async saveEducator(educator: EducatorAccount): Promise<void> {
    scrubLegacySensitiveServiceCaches();
    requireAuthUid('save educator account');
    const { initialPassword: _stripped, ...sanitizedEducator } = educator as EducatorAccount & {
      initialPassword?: string;
    };
    const safeRecord: EducatorAccount = {
      ...sanitizedEducator,
      updatedAt: new Date().toISOString(),
    };
    try {
      const ref = doc(db, 'educators', safeRecord.id);
      await setDoc(ref, cleanFirestorePayload(safeRecord), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `educators/${safeRecord.id}`);
    }
    await this.upsertEducatorUsernameIndex(safeRecord);
    const cleanEmail = (safeRecord.email || '').toLowerCase().trim();
    const list = (sessionEducatorsCache.length > 0 ? [...sessionEducatorsCache] : [...INITIAL_EDUCATORS]).filter(
      (e) =>
        e.id === safeRecord.id ||
        !cleanEmail ||
        (e.email || '').toLowerCase().trim() !== cleanEmail
    );
    const index = list.findIndex((e) => e.id === safeRecord.id);
    if (index >= 0) {
      list[index] = { ...list[index], ...safeRecord };
    } else {
      list.push(safeRecord);
    }
    sessionEducatorsCache = list;
  },

  async updateEducatorStatus(educatorId: string, status: 'active' | 'suspended'): Promise<void> {
    scrubLegacySensitiveServiceCaches();
    requireAuthUid('update educator status');
    const nowIso = new Date().toISOString();
    await setDoc(
      doc(db, 'educators', educatorId),
      cleanFirestorePayload({ status, updatedAt: nowIso }),
      { merge: true }
    );
    try {
      await setDoc(
        doc(db, 'users', educatorId),
        cleanFirestorePayload({ status, updatedAt: nowIso }),
        { merge: true }
      );
    } catch {
      // Ignore if user doc not yet initialized
    }
    let known = sessionEducatorsCache.find((e) => e.id === educatorId || e.uid === educatorId);
    if (!known) {
      const eduSnap = await getDoc(doc(db, 'educators', educatorId)).catch(() => null);
      if (eduSnap?.exists()) {
        known = { ...(eduSnap.data() as EducatorAccount), id: eduSnap.id };
      }
    }
    if (known) {
      await this.upsertEducatorUsernameIndex({ ...known, status });
    }
    if (sessionEducatorsCache.length > 0) {
      sessionEducatorsCache = sessionEducatorsCache.map((e) =>
        e.id === educatorId ? { ...e, status, updatedAt: nowIso } : e
      );
    }
  },

  async updateEducatorProfile(
    educatorId: string,
    updates: {
      displayName: string;
      username: string;
      email: string;
      title: string;
      assignedServices: (ServiceId | 'all')[];
    }
  ): Promise<EducatorAccount> {
    scrubLegacySensitiveServiceCaches();
    requireAuthUid('update educator profile');

    const eduRef = doc(db, 'educators', educatorId);
    const existingSnap = await getDoc(eduRef).catch(() => null);
    const existingEdu = existingSnap?.exists()
      ? ({ id: existingSnap.id, ...existingSnap.data() } as EducatorAccount)
      : sessionEducatorsCache.find((e) => e.id === educatorId || e.uid === educatorId);

    if (!existingEdu) {
      throw new Error('Educator record could not be found.');
    }

    const cleanName = sanitizeDisplayNameInput(updates.displayName).cleaned || existingEdu.displayName;
    const cleanUsername = (updates.username || existingEdu.username).toLowerCase().trim().replace(/\s+/g, '_');
    const cleanEmail = (updates.email || existingEdu.email).toLowerCase().trim();
    const cleanTitle = (updates.title || existingEdu.title || 'Curriculum & Course Educator').trim();
    const cleanServices: (ServiceId | 'all')[] =
      updates.assignedServices && updates.assignedServices.length > 0
        ? updates.assignedServices
        : existingEdu.assignedServices || ['code-academy'];

    if (!cleanName) throw new Error('Educator full name is required.');
    const emailValidation = validateEmailAddress(cleanEmail, { allowInternal: true });
    if (!emailValidation.valid) {
      throw new Error(emailValidation.error || 'Please provide a valid email address.');
    }
    if (cleanEmail === 'sportechinnovationsug@gmail.com') {
      throw new Error('This email belongs to the Overall Super Admin and cannot be assigned to an Educator.');
    }

    const targetUid = existingEdu.uid || existingEdu.id || educatorId;

    // Enforce uniqueness for username and email against other active accounts
    const allEducators = await this.getEducators().catch(() => sessionEducatorsCache);
    const duplicateUser = allEducators.find(
      (e) =>
        e.id !== educatorId &&
        e.uid !== targetUid &&
        (e.username || '').toLowerCase().trim() === cleanUsername
    );
    if (duplicateUser) {
      throw new Error(`Username "${cleanUsername}" is already used by another educator.`);
    }

    const duplicatePriv = await this.findExistingAccountPrivilegeByEmail(cleanEmail, targetUid);
    if (
      duplicatePriv &&
      duplicatePriv.privilege !== 'revoked' &&
      duplicatePriv.uid !== educatorId &&
      duplicatePriv.uid !== targetUid
    ) {
      throw new Error(`Email "${cleanEmail}" is already registered with another account.`);
    }

    const nowIso = new Date().toISOString();
    const updatedEducator: EducatorAccount = {
      ...existingEdu,
      id: educatorId,
      uid: targetUid,
      displayName: cleanName,
      username: cleanUsername,
      email: cleanEmail,
      title: cleanTitle,
      assignedServices: cleanServices,
      updatedAt: nowIso,
    };

    try {
      await setDoc(eduRef, cleanFirestorePayload(updatedEducator), { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `educators/${educatorId}`);
    }

    const oldUsernameKey = normalizeEducatorUsernameKey(existingEdu.username);
    const newUsernameKey = normalizeEducatorUsernameKey(cleanUsername);
    if (oldUsernameKey && oldUsernameKey !== newUsernameKey) {
      await this.deleteEducatorUsernameIndex(oldUsernameKey);
    }
    await this.upsertEducatorUsernameIndex(updatedEducator);

    // Sync user profile record
    try {
      await setDoc(
        doc(db, 'users', targetUid),
        cleanFirestorePayload({
          uid: targetUid,
          displayName: cleanName,
          username: cleanUsername,
          email: cleanEmail,
          title: cleanTitle,
          assignedServices: cleanServices,
          targetService: cleanServices.includes('all') || cleanServices.length > 1 ? 'all' : cleanServices[0],
          adminService: cleanServices.includes('all') || cleanServices.length > 1 ? 'all' : cleanServices[0],
          registeredServices: cleanServices.includes('all')
            ? ['code-academy', 'athlete-education', 'coach-education', 'referees-academy']
            : (cleanServices as ServiceId[]),
          updatedAt: nowIso,
        }),
        { merge: true }
      );
    } catch (err) {
      console.warn('Could not sync updated educator profile to users doc:', err);
    }

    // Propagate updated educator display name / email across assigned courses, lessons, and live sessions
    const oldEmailLower = (existingEdu.email || '').toLowerCase().trim();
    const matchTarget = (recId?: string, recEmail?: string) =>
      (recId && (recId === educatorId || recId === targetUid)) ||
      (recEmail && oldEmailLower && recEmail.toLowerCase().trim() === oldEmailLower);

    try {
      const coursesSnap = await getDocs(collection(db, 'courses'));
      for (const cDoc of coursesSnap.docs) {
        const cData = cDoc.data() as Course;
        if (matchTarget(cData.instructorId, cData.instructorEmail)) {
          await setDoc(
            doc(db, 'courses', cDoc.id),
            cleanFirestorePayload({
              instructorId: targetUid,
              instructorName: cleanName,
              instructorEmail: cleanEmail,
              updatedAt: nowIso,
            }),
            { merge: true }
          ).catch(() => {});
        }
        const lessonsSnap = await getDocs(collection(db, 'courses', cDoc.id, 'lessons')).catch(() => null);
        if (lessonsSnap && !lessonsSnap.empty) {
          for (const lDoc of lessonsSnap.docs) {
            const lData = lDoc.data() as Lesson;
            if (matchTarget(lData.instructorId, lData.instructorEmail)) {
              await setDoc(
                doc(db, 'courses', cDoc.id, 'lessons', lDoc.id),
                cleanFirestorePayload({
                  instructorId: targetUid,
                  instructorName: cleanName,
                  instructorEmail: cleanEmail,
                  updatedAt: nowIso,
                }),
                { merge: true }
              ).catch(() => {});
            }
          }
        }
      }

      const sessionsSnap = await getDocs(collection(db, 'live_sessions')).catch(() => null);
      if (sessionsSnap && !sessionsSnap.empty) {
        for (const sDoc of sessionsSnap.docs) {
          const sData = sDoc.data() as LiveLectureSession;
          if (matchTarget(sData.instructorId, sData.instructorEmail)) {
            await setDoc(
              doc(db, 'live_sessions', sDoc.id),
              cleanFirestorePayload({
                instructorId: targetUid,
                instructorName: cleanName,
                instructorEmail: cleanEmail,
                updatedAt: nowIso,
              }),
              { merge: true }
            ).catch(() => {});
          }
        }
      }
    } catch (syncErr) {
      console.warn('Partial educator metadata propagation warning:', syncErr);
    }

    sessionEducatorsCache = sessionEducatorsCache.some((e) => e.id === educatorId)
      ? sessionEducatorsCache.map((e) => (e.id === educatorId ? updatedEducator : e))
      : [...sessionEducatorsCache, updatedEducator];

    if (typeof window !== 'undefined') {
      safeStorageRemove('sportech_courses_cache');
      safeStorageRemove('sportech_live_sessions_cache');
      window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
    }

    return updatedEducator;
  },

  async assignInstructorToCourse(
    courseId: string,
    instructor: {
      instructorId: string;
      instructorName: string;
      instructorRole?: string;
      instructorEmail?: string;
    }
  ): Promise<void> {
    requireAuthUid('assign course instructor');
    const nowIso = new Date().toISOString();
    try {
      await setDoc(
        doc(db, 'courses', courseId),
        cleanFirestorePayload({
          instructorId: instructor.instructorId,
          instructorName: instructor.instructorName,
          instructorRole: instructor.instructorRole || 'Course Lead Instructor',
          instructorEmail: instructor.instructorEmail || '',
          updatedAt: nowIso,
        }),
        { merge: true }
      );
      if (typeof window !== 'undefined') {
        safeStorageRemove('sportech_courses_cache');
        window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `courses/${courseId}`);
    }
  },

  async assignInstructorToLesson(
    courseId: string,
    lessonId: string,
    instructor: {
      instructorId: string;
      instructorName: string;
      instructorRole?: string;
      instructorEmail?: string;
    }
  ): Promise<void> {
    requireAuthUid('assign course unit instructor');
    const nowIso = new Date().toISOString();
    try {
      await setDoc(
        doc(db, 'courses', courseId, 'lessons', lessonId),
        cleanFirestorePayload({
          instructorId: instructor.instructorId,
          instructorName: instructor.instructorName,
          instructorRole: instructor.instructorRole || 'Module Instructor',
          instructorEmail: instructor.instructorEmail || '',
          updatedAt: nowIso,
        }),
        { merge: true }
      );
      if (typeof window !== 'undefined') {
        safeStorageRemove(`sportech_lessons_${courseId}`);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `courses/${courseId}/lessons/${lessonId}`);
    }
  },

  async deleteEducator(id: string): Promise<void> {
    scrubLegacySensitiveServiceCaches();
    const verifiedUid = requireAuthUid('delete educator account');
    const nowIso = new Date().toISOString();

    // 1. Read educator record before deletion so we capture uid, email, and username
    let eduRecord: Partial<EducatorAccount> | undefined =
      sessionEducatorsCache.find((e) => e.id === id || e.uid === id);
    try {
      const eduSnap = await getDoc(doc(db, 'educators', id));
      if (eduSnap.exists()) {
        eduRecord = { ...(eduSnap.data() as EducatorAccount), id: eduSnap.id };
      }
    } catch {
      // Proceed with cached metadata if pre-read fails
    }

    const cleanEmail = (eduRecord?.email || '').toLowerCase().trim();
    const targetIds = new Set<string>([id]);
    if (eduRecord?.uid) targetIds.add(eduRecord.uid);
    const usernamesToDelete = new Set<string>();
    const initialUname = normalizeEducatorUsernameKey(eduRecord?.username);
    if (initialUname) usernamesToDelete.add(initialUname);

    // 2. Delete /educators doc(s) including any stale duplicate docs matching this email
    try {
      await deleteDoc(doc(db, 'educators', id));
      if (eduRecord?.uid && eduRecord.uid !== id) {
        targetIds.add(eduRecord.uid);
        await deleteDoc(doc(db, 'educators', eduRecord.uid)).catch(() => {});
      }
      if (cleanEmail) {
        const allEduSnap = await getDocs(collection(db, 'educators')).catch(() => null);
        if (allEduSnap && !allEduSnap.empty) {
          for (const d of allEduSnap.docs) {
            const dEmail = ((d.data()?.email as string) || '').toLowerCase().trim();
            if (dEmail === cleanEmail) {
              targetIds.add(d.id);
              const dupUname = normalizeEducatorUsernameKey(d.data()?.username as string);
              if (dupUname) usernamesToDelete.add(dupUname);
              if (d.id !== id) {
                await deleteDoc(doc(db, 'educators', d.id)).catch(() => {});
              }
            }
          }
        }
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `educators/${id}`);
    }

    await Promise.all(
      Array.from(usernamesToDelete).map((uname) => this.deleteEducatorUsernameIndex(uname))
    ).catch(() => {});

    // 3. Find any matching /users records by email and tombstone them all so login is permanently revoked
    if (cleanEmail) {
      try {
        const matchedUsers = await getDocs(
          query(collection(db, 'users'), where('email', '==', cleanEmail))
        );
        matchedUsers.docs.forEach((uDoc) => {
          const role = String(uDoc.data()?.role || '').toLowerCase();
          if (role !== 'admin') {
            targetIds.add(uDoc.id);
          }
        });
      } catch {
        // Fallback to known IDs
      }
    }

    await Promise.all(
      Array.from(targetIds).map((uid) =>
        setDoc(
          doc(db, 'users', uid),
          cleanFirestorePayload({
            uid,
            email: cleanEmail || eduRecord?.email || '',
            role: 'revoked',
            status: 'deleted',
            assignedServices: [],
            registeredServices: [],
            registeredPlatforms: [],
            adminService: '',
            deletedAt: nowIso,
            deletedBy: verifiedUid,
            updatedAt: nowIso,
          }),
          { merge: true }
        ).catch((err) => {
          console.warn(`Could not write revocation tombstone for users/${uid}:`, err?.code || 'tombstone-warning');
        })
      )
    );

    // 4. Unassign deleted educator from every course and course unit (lesson)
    const matchesDeletedEducator = (instId?: string, instEmail?: string): boolean => {
      if (instId && targetIds.has(instId)) return true;
      if (cleanEmail && instEmail && instEmail.toLowerCase().trim() === cleanEmail) return true;
      return false;
    };

    try {
      const coursesSnap = await getDocs(collection(db, 'courses'));
      for (const courseDoc of coursesSnap.docs) {
        const courseData = courseDoc.data() as Course;
        if (matchesDeletedEducator(courseData.instructorId, courseData.instructorEmail)) {
          await setDoc(
            doc(db, 'courses', courseDoc.id),
            cleanFirestorePayload({
              instructorId: '',
              instructorName: '',
              instructorRole: '',
              instructorEmail: '',
              updatedAt: nowIso,
            }),
            { merge: true }
          ).catch(() => {});
        }

        const lessonsSnap = await getDocs(collection(db, 'courses', courseDoc.id, 'lessons')).catch(() => null);
        if (lessonsSnap && !lessonsSnap.empty) {
          for (const lessonDoc of lessonsSnap.docs) {
            const lessonData = lessonDoc.data() as Lesson;
            if (matchesDeletedEducator(lessonData.instructorId, lessonData.instructorEmail)) {
              await setDoc(
                doc(db, 'courses', courseDoc.id, 'lessons', lessonDoc.id),
                cleanFirestorePayload({
                  instructorId: '',
                  instructorName: '',
                  instructorRole: '',
                  instructorEmail: '',
                  updatedAt: nowIso,
                }),
                { merge: true }
              ).catch(() => {});
            }
          }
        }
      }
    } catch (courseCleanupErr) {
      console.warn('Warning while unlinking deleted educator from courses/units:', courseCleanupErr);
    }

    // 5. Reassign deleted educator out of live_sessions while preserving schema rule (non-empty instructorId <= 128)
    try {
      const liveSnap = await getDocs(collection(db, 'live_sessions'));
      for (const sDoc of liveSnap.docs) {
        const sData = sDoc.data() as LiveLectureSession;
        if (matchesDeletedEducator(sData.instructorId, sData.instructorEmail)) {
          await setDoc(
            doc(db, 'live_sessions', sDoc.id),
            cleanFirestorePayload({
              instructorId: verifiedUid,
              instructorName: 'Unassigned (Pending Reassignment)',
              instructorEmail: '',
              updatedAt: nowIso,
            }),
            { merge: true }
          ).catch(() => {});
        }
      }
    } catch (liveCleanupErr) {
      console.warn('Warning while updating live_sessions after educator deletion:', liveCleanupErr);
    }

    // 6. Scrub in-memory and localStorage caches
    sessionEducatorsCache = sessionEducatorsCache.filter(
      (e) => !targetIds.has(e.id) && (!e.uid || !targetIds.has(e.uid))
    );
    if (typeof window !== 'undefined') {
      safeStorageRemove('sportech_courses_cache');
      safeStorageRemove('sportech_live_sessions_cache');
      try {
        for (let i = window.localStorage.length - 1; i >= 0; i--) {
          const key = window.localStorage.key(i);
          if (key && key.startsWith('sportech_lessons_')) {
            safeStorageRemove(key);
          }
        }
      } catch {}
      window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
    }
  },

  async findEducatorByUsername(username: string): Promise<EducatorAccount | null> {
    scrubLegacySensitiveServiceCaches();
    const cleanUser = (username || '').toLowerCase().trim();
    if (!cleanUser) return null;

    // 1. Targeted username lookup document (works safely before Firebase Auth sign-in without listing /educators)
    const validKey = normalizeEducatorUsernameKey(cleanUser);
    if (validKey) {
      try {
        const idxSnap = await getDoc(doc(db, 'educator_usernames', validKey));
        if (idxSnap.exists()) {
          const idxData = idxSnap.data() as {
            uid?: string;
            username?: string;
            email?: string;
            displayName?: string;
            status?: string;
            updatedAt?: string;
          };
          if (idxData?.status !== 'deleted' && idxData?.email) {
            return {
              id: idxData.uid || validKey,
              uid: idxData.uid || validKey,
              username: idxData.username || validKey,
              email: idxData.email,
              displayName: idxData.displayName || validKey,
              title: 'Course Educator',
              assignedServices: [],
              status: idxData.status === 'suspended' ? 'suspended' : 'active',
              createdAt: idxData.updatedAt || new Date().toISOString(),
              createdBy: 'system',
            };
          }
        }
      } catch {
        // Fallback below if index entry is unavailable
      }
    }

    // 2. Only list /educators when already authenticated (e.g., Admin uniqueness checks); unauthenticated callers never list PII
    if (auth.currentUser) {
      try {
        const q = query(collection(db, 'educators'), where('username', '==', cleanUser));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          const activeDoc = snapshot.docs.find((d) => (d.data()?.status as string) !== 'deleted');
          if (activeDoc) {
            return { ...(activeDoc.data() as EducatorAccount), id: activeDoc.id };
          }
        }
      } catch {
        // Ignore unauthorized collection list calls for learners
      }
    }

    const found = sessionEducatorsCache.find(
      (e) => (e.status as string) !== 'deleted' && (e.username || '').toLowerCase().trim() === cleanUser
    );
    if (found) return found;
    const initialFound = INITIAL_EDUCATORS.find(
      e => (e.username || '').toLowerCase().trim() === cleanUser || (e.email || '').toLowerCase().trim() === cleanUser
    );
    if (initialFound) return initialFound;
    return null;
  },

  async findEducatorByEmail(
    email: string,
    options?: { skipRemoteListIfUnauthorized?: boolean }
  ): Promise<EducatorAccount | null> {
    scrubLegacySensitiveServiceCaches();
    const cleanEmail = (email || '').toLowerCase().trim();
    if (!cleanEmail) return null;
    if (auth.currentUser && !options?.skipRemoteListIfUnauthorized) {
      try {
        const q = query(collection(db, 'educators'), where('email', '==', cleanEmail));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          const activeDoc = snapshot.docs.find((d) => (d.data()?.status as string) !== 'deleted');
          if (activeDoc) {
            return { ...(activeDoc.data() as EducatorAccount), id: activeDoc.id };
          }
        }
        // Fallback case-insensitive check across educators collection when signed in
        const allSnap = await getDocs(collection(db, 'educators'));
        const matched = allSnap.docs.find((d) => {
          const data = d.data() as EducatorAccount;
          return (data.status as string) !== 'deleted' && (data.email || '').toLowerCase().trim() === cleanEmail;
        });
        if (matched) {
          return { ...(matched.data() as EducatorAccount), id: matched.id };
        }
      } catch {
        // Unauthenticated users cannot list educators; fallback to session cache / seed below
      }
    }
    const found = sessionEducatorsCache.find(
      (e) => (e.status as string) !== 'deleted' && (e.email || '').toLowerCase().trim() === cleanEmail
    );
    if (found) return found;
    const initialFound = INITIAL_EDUCATORS.find(
      (e) => (e.email || '').toLowerCase().trim() === cleanEmail
    );
    if (initialFound) return initialFound;
    return null;
  },

  async findExistingAccountPrivilegeByEmail(
    email: string,
    excludeUid?: string
  ): Promise<{ privilege: 'admin' | 'educator' | 'learner' | 'revoked'; uid?: string; source?: string } | null> {
    const cleanEmail = (email || '').toLowerCase().trim();
    if (!cleanEmail) return null;

    if (cleanEmail === 'sportechinnovationsug@gmail.com') {
      return { privilege: 'admin', source: 'default_admin' };
    }

    // 1. Check admins collection (available when signed in as admin)
    try {
      const adminSnap = await getDocs(collection(db, 'admins'));
      const matchedAdmin = adminSnap.docs.find(
        (d) =>
          d.id !== excludeUid &&
          ((d.data()?.status as string) || 'active') !== 'deleted' &&
          ((d.data()?.email as string) || '').toLowerCase().trim() === cleanEmail
      );
      if (matchedAdmin) {
        return { privilege: 'admin', uid: matchedAdmin.id, source: 'admins' };
      }
    } catch {
      // Non-admin users cannot list admins collection
    }

    // 2. Check educators collection / cache / seed
    const existingEdu = await this.findEducatorByEmail(cleanEmail);
    if (existingEdu && existingEdu.uid !== excludeUid && existingEdu.id !== excludeUid) {
      return { privilege: 'educator', uid: existingEdu.uid || existingEdu.id, source: 'educators' };
    }

    // 3. Check users collection (available to admins/educators) — prioritize active accounts over revoked tombstones
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      const emailMatches = usersSnap.docs.filter(
        (d) =>
          d.id !== excludeUid &&
          ((d.data()?.email as string) || '').toLowerCase().trim() === cleanEmail
      );
      if (emailMatches.length > 0) {
        const activeUser = emailMatches.find((d) => {
          const rawRole = ((d.data()?.role as string) || 'learner').toLowerCase().trim();
          const rawStatus = ((d.data()?.status as string) || 'active').toLowerCase().trim();
          return rawRole !== 'revoked' && rawStatus !== 'deleted';
        });
        const matchedUser = activeUser || emailMatches[0];
        const rawRole = ((matchedUser.data()?.role as string) || 'learner').toLowerCase().trim();
        const rawStatus = ((matchedUser.data()?.status as string) || 'active').toLowerCase().trim();
        if (rawRole === 'revoked' || rawStatus === 'deleted') {
          return { privilege: 'revoked', uid: matchedUser.id, source: 'users' };
        }
        const normalized: 'admin' | 'educator' | 'learner' =
          rawRole === 'admin'
            ? 'admin'
            : rawRole === 'educator' || rawRole === 'instructor'
            ? 'educator'
            : 'learner';
        return { privilege: normalized, uid: matchedUser.id, source: 'users' };
      }
    } catch {
      // Learners/unauthenticated users cannot list users collection
    }

    return null;
  },

  /**
   * Called ONLY after Firebase Authentication confirms no Auth user existed for `cleanEmail`
   * (i.e., `createUserWithEmailAndPassword` succeeded with `newUid`). Purges any stale
   * Firestore documents left behind when the previous account was deleted in Firebase Console.
   */
  async cleanupOrphanedRecordsForRecreatedAccount(
    cleanEmail: string,
    newUid: string,
    options?: { cleanAdminDocs?: boolean; cleanUsername?: string }
  ): Promise<void> {
    scrubLegacySensitiveServiceCaches();
    const targetEmail = (cleanEmail || '').toLowerCase().trim();
    const targetUsername = (options?.cleanUsername || '').toLowerCase().trim();
    if (!targetEmail || !newUid) return;

    const nowIso = new Date().toISOString();
    const orphanedIds = new Set<string>();

    // 1. Clean orphaned /educators docs for this email (or matching deleted email/username pair)
    try {
      const eduSnap = await getDocs(collection(db, 'educators'));
      for (const d of eduSnap.docs) {
        if (d.id === newUid) continue;
        const dData = d.data() as Partial<EducatorAccount>;
        const dEmail = (dData.email || '').toLowerCase().trim();
        const dUser = (dData.username || '').toLowerCase().trim();
        if (dEmail === targetEmail || (targetUsername && dUser === targetUsername && dEmail === targetEmail)) {
          orphanedIds.add(d.id);
          if (dData.uid && dData.uid !== newUid) orphanedIds.add(dData.uid);
          if (dData.username) {
            await this.deleteEducatorUsernameIndex(dData.username);
          }
          await deleteDoc(doc(db, 'educators', d.id)).catch(() => {});
        }
      }
    } catch {
      // Ignore if collection read unavailable
    }

    sessionEducatorsCache = sessionEducatorsCache.filter(
      (e) => e.id === newUid || (e.email || '').toLowerCase().trim() !== targetEmail
    );

    // 2. Clean orphaned /admins docs when Super Admin provisions a recreated Admin
    if (options?.cleanAdminDocs) {
      try {
        const adminSnap = await getDocs(collection(db, 'admins'));
        for (const d of adminSnap.docs) {
          if (d.id === newUid) continue;
          const dEmail = ((d.data()?.email as string) || '').toLowerCase().trim();
          if (dEmail === targetEmail) {
            orphanedIds.add(d.id);
            await deleteDoc(doc(db, 'admins', d.id)).catch(() => {});
          }
        }
      } catch {
        // Ignore if not Super Admin
      }
    }

    // 3. Clean orphaned /users docs for this email
    try {
      const usersSnap = await getDocs(collection(db, 'users'));
      for (const d of usersSnap.docs) {
        if (d.id === newUid) continue;
        const uData = d.data() as Partial<UserProfile>;
        const uEmail = (uData.email || '').toLowerCase().trim();
        if (uEmail !== targetEmail) continue;
        const uRole = String(uData.role || '').toLowerCase().trim();
        if (uRole === 'admin' && !options?.cleanAdminDocs) continue;

        orphanedIds.add(d.id);
        let deletedOk = false;
        try {
          await deleteDoc(doc(db, 'users', d.id));
          deletedOk = true;
        } catch {
          deletedOk = false;
        }
        if (!deletedOk) {
          await setDoc(
            doc(db, 'users', d.id),
            cleanFirestorePayload({
              uid: d.id,
              email: '',
              username: '',
              role: 'revoked',
              status: 'deleted',
              assignedServices: [],
              registeredServices: [],
              registeredPlatforms: [],
              adminService: '',
              replacedByUid: newUid,
              updatedAt: nowIso,
            }),
            { merge: true }
          ).catch(() => {});
        }
      }
    } catch {
      // Ignore if users list unavailable
    }

    // 4. Unassign any stale references in courses, lessons, and live_sessions belonging to orphaned old UIDs
    if (orphanedIds.size > 0) {
      const matchesOrphan = (instId?: string, instEmail?: string): boolean => {
        if (instId && orphanedIds.has(instId)) return true;
        if (instEmail && instEmail.toLowerCase().trim() === targetEmail) return true;
        return false;
      };

      try {
        const coursesSnap = await getDocs(collection(db, 'courses'));
        for (const cDoc of coursesSnap.docs) {
          const cData = cDoc.data() as Course;
          if (matchesOrphan(cData.instructorId, cData.instructorEmail)) {
            await setDoc(
              doc(db, 'courses', cDoc.id),
              cleanFirestorePayload({
                instructorId: '',
                instructorName: '',
                instructorRole: '',
                instructorEmail: '',
                updatedAt: nowIso,
              }),
              { merge: true }
            ).catch(() => {});
          }
          const lessonsSnap = await getDocs(collection(db, 'courses', cDoc.id, 'lessons')).catch(() => null);
          if (lessonsSnap && !lessonsSnap.empty) {
            for (const lDoc of lessonsSnap.docs) {
              const lData = lDoc.data() as Lesson;
              if (matchesOrphan(lData.instructorId, lData.instructorEmail)) {
                await setDoc(
                  doc(db, 'courses', cDoc.id, 'lessons', lDoc.id),
                  cleanFirestorePayload({
                    instructorId: '',
                    instructorName: '',
                    instructorRole: '',
                    instructorEmail: '',
                    updatedAt: nowIso,
                  }),
                  { merge: true }
                ).catch(() => {});
              }
            }
          }
        }
      } catch {
        // Ignore partial cleanup warnings
      }

      if (typeof window !== 'undefined') {
        safeStorageRemove('sportech_courses_cache');
        safeStorageRemove('sportech_live_sessions_cache');
        try {
          for (let i = window.localStorage.length - 1; i >= 0; i--) {
            const key = window.localStorage.key(i);
            if (key && key.startsWith('sportech_lessons_')) {
              safeStorageRemove(key);
            }
          }
        } catch {}
        window.dispatchEvent(new CustomEvent('sportech_courses_changed'));
      }
    }
  },

  // ==========================================
  // SUPER ADMIN: ADMIN ACCOUNTS & CREDENTIAL VAULT
  // ==========================================
  async getAdmins(): Promise<AdminAccount[]> {
    try {
      const snapshot = await getDocs(collection(db, 'admins'));
      const list = snapshot.docs.map((d) => {
        const data = d.data() as Partial<AdminAccount>;
        const cleanEmail = (data.email || '').trim();
        const isRoot = cleanEmail.toLowerCase() === 'sportechinnovationsug@gmail.com';
        return {
          id: d.id,
          uid: data.uid || d.id,
          email: cleanEmail,
          displayName: data.displayName || (isRoot ? 'Overall Super Admin' : cleanEmail.split('@')[0] || 'Administrator'),
          title: data.title || (isRoot ? 'Overall Super Administrator' : 'Platform Administrator'),
          adminTier: isRoot ? 'super_admin' : data.adminTier || 'admin',
          status: data.status || 'active',
          assignedServices: data.assignedServices && data.assignedServices.length > 0 ? data.assignedServices : ['all'],
          assignedPlatforms:
            data.assignedPlatforms && data.assignedPlatforms.length > 0
              ? data.assignedPlatforms
              : isRoot
              ? ['all']
              : ['sportech-education'],
          createdBy: data.createdBy || (isRoot ? 'system_root' : 'sportechinnovationsug@gmail.com'),
          createdByUid: data.createdByUid,
          grantedAt: data.grantedAt,
          createdAt: data.createdAt || data.grantedAt || new Date().toISOString(),
          updatedAt: data.updatedAt,
          credentialsSentAt: data.credentialsSentAt,
          credentialsSentTo: data.credentialsSentTo,
          credentialsSentBy: data.credentialsSentBy,
          credentialsSentChannel: data.credentialsSentChannel,
        } as AdminAccount;
      });
      return list.sort((a, b) => {
        if (a.adminTier === 'super_admin' && b.adminTier !== 'super_admin') return -1;
        if (b.adminTier === 'super_admin' && a.adminTier !== 'super_admin') return 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    } catch (err) {
      console.warn('Could not fetch admin accounts:', err);
      return [];
    }
  },

  async getAdminCredentials(): Promise<Record<string, AdminCredentialVaultRecord>> {
    // Plaintext admin credential vaulting is permanently disabled for security compliance.
    return {};
  },

  async saveAdminAccount(adminRecord: AdminAccount): Promise<void> {
    requireAuthUid('save admin account');
    const ref = doc(db, 'admins', adminRecord.id);
    const payload = cleanFirestorePayload({
      id: adminRecord.id,
      uid: adminRecord.uid || adminRecord.id,
      email: adminRecord.email.trim().toLowerCase(),
      displayName: adminRecord.displayName.trim(),
      title: adminRecord.title.trim(),
      adminTier: adminRecord.adminTier,
      status: adminRecord.status,
      mfaEnrolled: adminRecord.mfaEnrolled,
      assignedServices: adminRecord.assignedServices,
      assignedPlatforms: adminRecord.assignedPlatforms,
      createdBy: adminRecord.createdBy,
      createdByUid: adminRecord.createdByUid,
      grantedAt: adminRecord.grantedAt || adminRecord.createdAt,
      createdAt: adminRecord.createdAt,
      updatedAt: new Date().toISOString(),
      passwordResetRequestedAt: adminRecord.passwordResetRequestedAt,
      credentialsSentAt: adminRecord.credentialsSentAt,
      credentialsSentTo: adminRecord.credentialsSentTo,
      credentialsSentBy: adminRecord.credentialsSentBy,
      credentialsSentChannel: adminRecord.credentialsSentChannel,
    });
    await setDoc(ref, payload, { merge: true });
  },

  async saveAdminCredentialVault(_record: AdminCredentialVaultRecord): Promise<void> {
    // Disabled: passwords must never be persisted outside Firebase Authentication's scrypt store.
    return;
  },

  async updateAdminStatus(adminId: string, status: 'active' | 'suspended'): Promise<void> {
    requireAuthUid('update admin status');
    const nowIso = new Date().toISOString();
    await setDoc(
      doc(db, 'admins', adminId),
      { status, updatedAt: nowIso },
      { merge: true }
    );
    try {
      await setDoc(
        doc(db, 'users', adminId),
        { status, updatedAt: nowIso },
        { merge: true }
      );
    } catch {
      // Ignore if user doc not yet initialized
    }
  },

  async updateAdminScope(
    adminId: string,
    assignedPlatforms: string[],
    assignedServices: (ServiceId | 'all')[]
  ): Promise<void> {
    requireAuthUid('update admin permissions scope');
    const nowIso = new Date().toISOString();
    const safePlatforms = assignedPlatforms.length > 0 ? assignedPlatforms : ['sportech-education'];
    const safeServices = assignedServices.length > 0 ? assignedServices : ['all'];
    await setDoc(
      doc(db, 'admins', adminId),
      cleanFirestorePayload({
        assignedPlatforms: safePlatforms,
        assignedServices: safeServices,
        updatedAt: nowIso,
      }),
      { merge: true }
    );
    try {
      await setDoc(
        doc(db, 'users', adminId),
        cleanFirestorePayload({
          assignedPlatforms: safePlatforms,
          assignedServices: safeServices,
          targetService: safeServices.includes('all') || safeServices.length > 1 ? 'all' : safeServices[0],
          adminService: safeServices.includes('all') || safeServices.length > 1 ? 'all' : safeServices[0],
          updatedAt: nowIso,
        }),
        { merge: true }
      );
    } catch {
      // Ignore if user doc not yet initialized
    }
  },

  async revokeAdminAccount(adminId: string): Promise<void> {
    requireAuthUid('revoke admin account');
    await deleteDoc(doc(db, 'admins', adminId));
    try {
      await deleteDoc(doc(db, 'admin_credentials', adminId));
    } catch {
      // Ignore if no vault record exists
    }
    try {
      await setDoc(
        doc(db, 'users', adminId),
        {
          role: 'learner',
          adminTier: '',
          assignedPlatforms: [],
          assignedServices: [],
          updatedAt: new Date().toISOString(),
        },
        { merge: true }
      );
    } catch {
      // Ignore if user doc does not exist
    }
  },

  // ==========================================
  // LEARNING MATERIALS CRUD (Educators & Admins)
  // ==========================================
  async getLearningMaterials(
    courseId?: string,
    options?: { includeDraftsForStaff?: boolean; isAdmin?: boolean }
  ): Promise<LearningMaterial[]> {
    const includeDraftsForStaff = Boolean(options?.includeDraftsForStaff);
    const isAdminCaller = Boolean(options?.isAdmin);
    try {
      let materials: LearningMaterial[] = [];
      if (includeDraftsForStaff && auth.currentUser?.uid) {
        if (isAdminCaller) {
          const snapshot = await getDocs(collection(db, 'learning_materials'));
          if (!snapshot.empty) {
            materials = snapshot.docs
              .map((d) => ({ id: d.id, ...d.data() }) as LearningMaterial)
              .filter((m) => !m.id.startsWith('mat-') || m.id.length > 10);
            safeWriteCachedJson('sportech_materials_cache', materials);
          }
        } else {
          // Educators query directly with the exact scopes permitted by Firestore rules
          const [pubSnap, ownSnap] = await Promise.all([
            getDocs(query(collection(db, 'learning_materials'), where('publicationStatus', '==', 'published'))),
            getDocs(query(collection(db, 'learning_materials'), where('submittedById', '==', auth.currentUser.uid))),
          ]);
          const merged = new Map<string, LearningMaterial>();
          [...pubSnap.docs, ...ownSnap.docs].forEach((d) => {
            const mat = { id: d.id, ...d.data() } as LearningMaterial;
            if (!mat.id.startsWith('mat-') || mat.id.length > 10) {
              merged.set(mat.id, mat);
            }
          });
          materials = Array.from(merged.values());
        }
        // Quiz answers are kept out of the materials table (task 4.6); staff
        // read them separately so editors and graders still see them.
        materials = await attachQuizAnswerKeys(materials);
      } else {
        const q = query(collection(db, 'learning_materials'), where('publicationStatus', '==', 'published'));
        const snapshot = await getDocs(q);
        if (!snapshot.empty) {
          materials = snapshot.docs
            .map((d) => ({ id: d.id, ...d.data() }) as LearningMaterial)
            .filter((m) => (!m.id.startsWith('mat-') || m.id.length > 10) && isMaterialVisibleToLearner(m));
        }
      }

      if (courseId) {
        return materials.filter((m) => m.courseId === courseId);
      }
      return materials;
    } catch (err) {
      console.warn('Could not fetch materials, using cache fallback:', err);
      const cached = safeReadCachedArray<LearningMaterial>('sportech_materials_cache', []);
      const filtered = includeDraftsForStaff
        ? cached
        : cached.filter((m) => isMaterialVisibleToLearner(m));
      return courseId ? filtered.filter((m) => m.courseId === courseId) : filtered;
    }
  },

  // Learner Enrolment Material Filter: Learner should ONLY view materials of enrolled courses
  async getLearnerEnrolledMaterials(userId: string, courseId?: string): Promise<LearningMaterial[]> {
    try {
      const userEnrolments = await this.getUserEnrolments(userId);
      const activeCourseIds = new Set(userEnrolments.filter(e => e.status === 'active').map(e => e.courseId));
      if (activeCourseIds.size === 0) {
        return [];
      }
      const materials = await this.getLearningMaterials(courseId, { includeDraftsForStaff: false });
      return materials.filter(m => activeCourseIds.has(m.courseId) && isMaterialVisibleToLearner(m));
    } catch (err) {
      console.warn('Error fetching learner enrolled materials:', err);
      return [];
    }
  },

  async getMaterialById(id: string): Promise<LearningMaterial | null> {
    try {
      const docRef = doc(db, 'learning_materials', id);
      const snapshot = await getDoc(docRef);
      if (snapshot.exists()) {
        return { id: snapshot.id, ...snapshot.data() } as LearningMaterial;
      }
    } catch (err) {
      console.warn('Error fetching material by id:', err);
    }
    const materials = safeReadCachedArray<LearningMaterial>('sportech_materials_cache', []);
    return materials.find(m => m.id === id) || null;
  },

  async saveLearningMaterial(material: LearningMaterial): Promise<void> {
    requireAuthUid('save learning material');
    const materialId = material.id || 'mat_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6);
    const data = cleanFirestorePayload({
      ...material,
      id: materialId,
      updatedAt: new Date().toISOString(),
      createdAt: material.createdAt || new Date().toISOString(),
    });
    // A field that is left out keeps its old value. When the place changes, the old place must go.
    const place = Object.fromEntries(
      (['lessonId', 'lessonTitle', 'moduleId', 'topicId', 'topicTitle', 'subtopicId', 'subtopicTitle'] as const).map((k) => [k, material[k] || null])
    );

    try {
      const docRef = doc(db, 'learning_materials', materialId);
      await setDoc(docRef, { ...data, ...place }, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `learning_materials/${materialId}`);
    }

    // Keep localStorage cache synced
    const list = safeReadCachedArray<LearningMaterial>('sportech_materials_cache', []);
    const index = list.findIndex(m => m.id === materialId);
    if (index >= 0) {
      list[index] = data;
    } else {
      list.unshift(data);
    }
    safeWriteCachedJson('sportech_materials_cache', list);
  },

  async deleteLearningMaterial(id: string): Promise<void> {
    requireAuthUid('delete learning material');
    try {
      await deleteDoc(doc(db, 'learning_materials', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `learning_materials/${id}`);
    }

    const list = safeReadCachedArray<LearningMaterial>('sportech_materials_cache', []);
    if (list.length > 0) {
      const filtered = list.filter(m => m.id !== id);
      safeWriteCachedJson('sportech_materials_cache', filtered);
    }
  },

  async reviewLearningMaterial(
    materialId: string,
    decision: 'approved' | 'rejected',
    adminInfo: { uid: string; name: string },
    notes?: string
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, adminInfo.uid, 'review learning material');
    const nowIso = new Date().toISOString();
    const updatePayload = cleanFirestorePayload({
      approvalStatus: decision as ApprovalStatus,
      publicationStatus: decision === 'approved' ? ('published' as const) : ('draft' as const),
      approvalNotes: notes?.trim() || undefined,
      reviewedById: verifiedUid,
      reviewedByName: adminInfo.name,
      reviewedAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      await updateDoc(doc(db, 'learning_materials', materialId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `learning_materials/${materialId}`);
    }

    const list = safeReadCachedArray<LearningMaterial>('sportech_materials_cache', []);
    if (list.length > 0) {
      const updated = list.map((m) => (m.id === materialId ? { ...m, ...updatePayload } : m));
      safeWriteCachedJson('sportech_materials_cache', updated);
    }
  },

  // ==========================================
  // LEARNER SUBMISSIONS & GRADING (Educator)
  // ==========================================
  async getSubmissions(filters?: { courseId?: string; materialId?: string; userId?: string; serviceIds?: (ServiceId | 'all')[] }): Promise<Submission[]> {
    scrubLegacySensitiveServiceCaches();
    try {
      const submissionsCol = collection(db, 'submissions');
      const scopedServices = (filters?.serviceIds || []).filter((id): id is ServiceId => id !== 'all');
      let snapshot;
      if (filters?.userId) {
        snapshot = await getDocs(query(submissionsCol, where('userId', '==', filters.userId)));
      } else if (filters?.serviceIds && !filters.serviceIds.includes('all')) {
        if (scopedServices.length === 0) return [];
        snapshot = await getDocs(query(submissionsCol, where('serviceId', 'in', scopedServices.slice(0, 10))));
      } else {
        snapshot = await getDocs(submissionsCol);
      }
      let list: Submission[] = [];
      if (!snapshot.empty) {
        list = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }) as Submission);
        if (!filters?.courseId && !filters?.materialId && !filters?.userId) {
          sessionSubmissionsCache = list;
        }
      } else {
        list = [...sessionSubmissionsCache];
      }

      if (filters?.courseId) {
        list = list.filter(s => s.courseId === filters.courseId);
      }
      if (filters?.materialId) {
        list = list.filter(s => s.materialId === filters.materialId);
      }
      if (filters?.userId) {
        list = list.filter(s => s.userId === filters.userId);
      }
      return list.sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
    } catch (err: any) {
      console.warn('Could not fetch submissions:', err?.code || 'offline-fallback');
      let list = [...sessionSubmissionsCache];
      if (filters?.courseId) {
        list = list.filter(s => s.courseId === filters.courseId);
      }
      if (filters?.materialId) {
        list = list.filter(s => s.materialId === filters.materialId);
      }
      if (filters?.userId) {
        list = list.filter(s => s.userId === filters.userId);
      }
      return list.sort((a, b) => (b.submittedAt || '').localeCompare(a.submittedAt || ''));
    }
  },

  /** The database marks the quiz and saves the graded submission (task 4.6). */
  async submitQuiz(materialId: string, answers: Record<string, number>): Promise<QuizResult> {
    const result = await callFunction<QuizResult>('submit_quiz', {
      p_material_id: materialId,
      p_answers: answers,
    });
    if (!result || typeof result.score !== 'number') {
      throw new Error('The quiz could not be marked. Please try again.');
    }
    return result;
  },

  async saveSubmission(submission: Submission): Promise<void> {
    scrubLegacySensitiveServiceCaches();
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, submission.userId, 'submit assessment');
    const subId = submission.id || 'sub_' + Date.now();
    const data = cleanFirestorePayload({
      ...submission,
      id: subId,
      userId: verifiedUid,
    });

    try {
      const docRef = doc(db, 'submissions', subId);
      await setDoc(docRef, data, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `submissions/${subId}`);
    }

    const list = [...sessionSubmissionsCache];
    const index = list.findIndex(s => s.id === subId);
    if (index >= 0) {
      list[index] = data;
    } else {
      list.unshift(data);
    }
    sessionSubmissionsCache = list;
  },

  async gradeSubmission(
    submissionId: string,
    gradeData: {
      score: number;
      maxScore: number;
      feedback: string;
      gradedBy: string;
      gradedByName: string;
      gradeLetter?: 'A' | 'B' | 'C' | 'D' | 'F';
      status?: 'graded' | 'revision_requested';
      isAdmin?: boolean;
    }
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, gradeData.gradedBy, 'grade submission');
    const rawMax = safeFiniteNumber(gradeData.maxScore, 100);
    const safeMaxScore = rawMax > 0 ? rawMax : 100;
    const safeScore = Math.max(0, Math.min(safeMaxScore, safeFiniteNumber(gradeData.score, 0)));
    const percentage = safePercentage(safeScore, safeMaxScore);
    const calculatedLetter: 'A' | 'B' | 'C' | 'D' | 'F' =
      gradeData.gradeLetter ||
      (percentage >= 85 ? 'A' : percentage >= 70 ? 'B' : percentage >= 55 ? 'C' : percentage >= 40 ? 'D' : 'F');

    const nowIso = new Date().toISOString();
    const updatePayload = cleanFirestorePayload({
      score: safeScore,
      maxScore: safeMaxScore,
      percentage,
      gradeLetter: calculatedLetter,
      feedback: gradeData.feedback,
      gradedBy: verifiedUid,
      gradedByName: gradeData.gradedByName,
      gradedAt: nowIso,
      status: gradeData.status || 'graded',
      gradeApprovalStatus: (gradeData.isAdmin ? 'approved' : 'pending_approval') as ApprovalStatus,
      ...(gradeData.isAdmin
        ? {
            gradeReviewedById: verifiedUid,
            gradeReviewedByName: gradeData.gradedByName,
            gradeReviewedAt: nowIso,
          }
        : {}),
    });

    try {
      const docRef = doc(db, 'submissions', submissionId);
      await updateDoc(docRef, updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `submissions/${submissionId}`);
    }

    if (sessionSubmissionsCache.length > 0) {
      sessionSubmissionsCache = sessionSubmissionsCache.map((s) =>
        s.id === submissionId ? { ...s, ...updatePayload } : s
      );
    }
  },

  async reviewSubmissionGrade(
    submissionId: string,
    decision: 'approved' | 'rejected',
    adminInfo: { uid: string; name: string },
    notes?: string
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, adminInfo.uid, 'review submission grade');
    const nowIso = new Date().toISOString();
    const updatePayload = cleanFirestorePayload({
      gradeApprovalStatus: decision as ApprovalStatus,
      gradeReviewNotes: notes?.trim() || undefined,
      gradeReviewedById: verifiedUid,
      gradeReviewedByName: adminInfo.name,
      gradeReviewedAt: nowIso,
    });

    try {
      await updateDoc(doc(db, 'submissions', submissionId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `submissions/${submissionId}`);
    }

    if (sessionSubmissionsCache.length > 0) {
      sessionSubmissionsCache = sessionSubmissionsCache.map((s) =>
        s.id === submissionId ? { ...s, ...updatePayload } : s
      );
    }
  },

  // ==========================================
  // IN-COURSE STUDENT ↔ INSTRUCTOR INTERACTIONS & SENTIMENT
  // ==========================================
  async getCourseInteractions(filters?: {
    courseId?: string;
    lessonId?: string;
    studentId?: string;
    instructorId?: string;
    instructorEmail?: string;
    serviceId?: string;
  }): Promise<CourseInteraction[]> {
    const cacheKey = 'sportech_course_interactions_cache';
    let list: CourseInteraction[] = [];

    const readCache = (): CourseInteraction[] => {
      return safeReadCachedArray<CourseInteraction>(cacheKey, []);
    };

    const isFilteredQuery = Boolean(
      filters?.studentId || filters?.instructorId || filters?.instructorEmail
    );

    try {
      const col = collection(db, 'course_interactions');
      let remote: CourseInteraction[] = [];

      if (filters?.studentId) {
        const snapshot = await getDocs(query(col, where('studentId', '==', filters.studentId)));
        remote = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as CourseInteraction);
      } else if (filters?.instructorId || filters?.instructorEmail) {
        const queriesToRun: Promise<any>[] = [];
        if (filters.instructorId) {
          queriesToRun.push(
            getDocs(query(col, where('instructorId', '==', filters.instructorId))).catch(() => null)
          );
        }
        if (filters.instructorEmail) {
          queriesToRun.push(
            getDocs(query(col, where('instructorEmail', '==', filters.instructorEmail))).catch(() => null)
          );
          const lowerEmail = filters.instructorEmail.toLowerCase();
          if (lowerEmail !== filters.instructorEmail) {
            queriesToRun.push(
              getDocs(query(col, where('instructorEmail', '==', lowerEmail))).catch(() => null)
            );
          }
        }
        const snapshots = await Promise.all(queriesToRun);
        const deduped = new Map<string, CourseInteraction>();
        snapshots.forEach((snap) => {
          if (!snap) return;
          snap.docs.forEach((d: any) => {
            deduped.set(d.id, { id: d.id, ...d.data() } as CourseInteraction);
          });
        });
        remote = Array.from(deduped.values());
      } else {
        const snapshot = await getDocs(col);
        remote = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as CourseInteraction);
      }

      if (remote.length > 0) {
        // Merge with any local cached items created during offline/transient states
        const cached = readCache();
        const mergedMap = new Map<string, CourseInteraction>();
        cached.forEach((item) => mergedMap.set(item.id, item));
        remote.forEach((item) => mergedMap.set(item.id, item));
        list = Array.from(mergedMap.values());
          if (!isFilteredQuery) {
            safeWriteCachedJson(cacheKey, list);
          }
      } else {
        list = readCache();
      }
    } catch (err) {
      console.warn('Could not fetch course_interactions, using local cache fallback:', err);
      list = readCache();
    }

    if (filters?.courseId) {
      list = list.filter((i) => i.courseId === filters.courseId);
    }
    if (filters?.lessonId) {
      list = list.filter((i) => i.lessonId === filters.lessonId);
    }
    if (filters?.studentId) {
      list = list.filter((i) => i.studentId === filters.studentId);
    }
    if (filters?.instructorId || filters?.instructorEmail) {
      const targetEmail = (filters.instructorEmail || '').trim().toLowerCase();
      list = list.filter(
        (i) =>
          (filters.instructorId && i.instructorId === filters.instructorId) ||
          (targetEmail && (i.instructorEmail || '').trim().toLowerCase() === targetEmail)
      );
    }
    if (filters?.serviceId && filters.serviceId !== 'all') {
      list = list.filter((i) => i.serviceId === filters.serviceId);
    }

    return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  },

  async createCourseInteraction(
    input: Omit<CourseInteraction, 'id' | 'status' | 'createdAt' | 'updatedAt'>
  ): Promise<CourseInteraction> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, input.studentId, 'submit course interaction');
    const interactionId = `int_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();

    const record: CourseInteraction = cleanFirestorePayload({
      ...input,
      id: interactionId,
      studentId: verifiedUid,
      courseId: (input.courseId || '').trim().slice(0, 128) || 'general_course',
      lessonId: (input.lessonId || '').trim().slice(0, 128) || 'unit_general',
      instructorName: (input.instructorName || '').trim().slice(0, 120) || 'Sportech Faculty Instructor',
      thumbsUp: Boolean(input.thumbsUp),
      message: (input.message || '').trim().slice(0, 2000),
      status: input.type === 'praise' && !input.message?.trim() ? 'acknowledged' : 'open',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      const ref = doc(db, 'course_interactions', interactionId);
      await setDoc(ref, record);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `course_interactions/${interactionId}`);
    }

    {
      const cacheKey = 'sportech_course_interactions_cache';
      const cached = safeReadCachedArray<CourseInteraction>(cacheKey, []);
      safeWriteCachedJson(cacheKey, [record, ...cached.filter((i) => i.id !== interactionId)]);
    }

    return record;
  },

  async replyToCourseInteraction(
    interactionId: string,
    replyData: {
      replyText: string;
      repliedById: string;
      repliedByName: string;
      status?: 'replied' | 'acknowledged' | 'resolved';
      isAdmin?: boolean;
    }
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, replyData.repliedById, 'reply to course interaction');
    const nowIso = new Date().toISOString();
    const targetStatus = replyData.status || 'replied';
    const updatePayload = cleanFirestorePayload(
      replyData.isAdmin
        ? {
            instructorReply: replyData.replyText.trim(),
            repliedById: verifiedUid,
            repliedByName: replyData.repliedByName,
            repliedAt: nowIso,
            status: targetStatus,
            replyApprovalStatus: 'approved' as ApprovalStatus,
            replyReviewedById: verifiedUid,
            replyReviewedByName: replyData.repliedByName,
            replyReviewedAt: nowIso,
            updatedAt: nowIso,
          }
        : {
            instructorReply: replyData.replyText.trim(),
            repliedById: verifiedUid,
            repliedByName: replyData.repliedByName,
            repliedAt: nowIso,
            pendingStatus: targetStatus,
            replyApprovalStatus: 'pending_approval' as ApprovalStatus,
            updatedAt: nowIso,
          }
    );

    try {
      const ref = doc(db, 'course_interactions', interactionId);
      await updateDoc(ref, updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `course_interactions/${interactionId}`);
    }

    {
      const cacheKey = 'sportech_course_interactions_cache';
      const list = safeReadCachedArray<CourseInteraction>(cacheKey, []);
      if (list.length > 0) {
        const updated = list.map((item) =>
          item.id === interactionId ? { ...item, ...updatePayload } : item
        );
        safeWriteCachedJson(cacheKey, updated);
      }
    }
  },

  async updateCourseInteractionStatus(
    interactionId: string,
    status: CourseInteraction['status'],
    actor?: { uid: string; name: string; isAdmin?: boolean }
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, actor?.uid, 'update course interaction status');
    const nowIso = new Date().toISOString();
    const isAdminActor = actor?.isAdmin !== false;
    const updatePayload = cleanFirestorePayload(
      isAdminActor
        ? {
            status,
            replyApprovalStatus: 'approved' as ApprovalStatus,
            ...(actor ? { replyReviewedById: verifiedUid, replyReviewedByName: actor.name, replyReviewedAt: nowIso } : {}),
            updatedAt: nowIso,
          }
        : {
            pendingStatus: status === 'open' ? 'acknowledged' : status,
            replyApprovalStatus: 'pending_approval' as ApprovalStatus,
            repliedById: verifiedUid,
            repliedByName: actor?.name,
            repliedAt: nowIso,
            updatedAt: nowIso,
          }
    );

    try {
      const ref = doc(db, 'course_interactions', interactionId);
      await updateDoc(ref, updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `course_interactions/${interactionId}`);
    }

    {
      const cacheKey = 'sportech_course_interactions_cache';
      const list = safeReadCachedArray<CourseInteraction>(cacheKey, []);
      if (list.length > 0) {
        const updated = list.map((item) =>
          item.id === interactionId ? { ...item, ...updatePayload } : item
        );
        safeWriteCachedJson(cacheKey, updated);
      }
    }
  },

  async reviewCourseInteractionReply(
    interactionId: string,
    decision: 'approved' | 'rejected',
    adminInfo: { uid: string; name: string },
    pendingStatus?: 'replied' | 'acknowledged' | 'resolved',
    notes?: string
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, adminInfo.uid, 'review course interaction reply');
    const nowIso = new Date().toISOString();
    const updatePayload = cleanFirestorePayload({
      replyApprovalStatus: decision as ApprovalStatus,
      ...(decision === 'approved' ? { status: pendingStatus || 'replied' } : {}),
      replyReviewNotes: notes?.trim() || undefined,
      replyReviewedById: verifiedUid,
      replyReviewedByName: adminInfo.name,
      replyReviewedAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      await updateDoc(doc(db, 'course_interactions', interactionId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `course_interactions/${interactionId}`);
    }

    {
      const cacheKey = 'sportech_course_interactions_cache';
      const list = safeReadCachedArray<CourseInteraction>(cacheKey, []);
      if (list.length > 0) {
        const updated = list.map((item) =>
          item.id === interactionId ? { ...item, ...updatePayload } : item
        );
        safeWriteCachedJson(cacheKey, updated);
      }
    }
  },

  async updateCourseInteractionReplyByAdmin(
    interactionId: string,
    updates: {
      instructorReply: string;
      pendingStatus?: 'replied' | 'acknowledged' | 'resolved';
      approveImmediately?: boolean;
      notes?: string;
    },
    adminInfo: { uid: string; name: string }
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, adminInfo.uid, 'edit course interaction reply');
    const nowIso = new Date().toISOString();
    const targetStatus = updates.pendingStatus || 'replied';
    const updatePayload = cleanFirestorePayload({
      instructorReply: updates.instructorReply.trim(),
      pendingStatus: targetStatus,
      replyReviewNotes: updates.notes?.trim() || undefined,
      ...(updates.approveImmediately
        ? {
            replyApprovalStatus: 'approved' as ApprovalStatus,
            status: targetStatus,
            replyReviewedById: verifiedUid,
            replyReviewedByName: adminInfo.name,
            replyReviewedAt: nowIso,
          }
        : {}),
      updatedAt: nowIso,
    });

    try {
      await updateDoc(doc(db, 'course_interactions', interactionId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `course_interactions/${interactionId}`);
    }

    {
      const cacheKey = 'sportech_course_interactions_cache';
      const list = safeReadCachedArray<CourseInteraction>(cacheKey, []);
      if (list.length > 0) {
        const updated = list.map((item) =>
          item.id === interactionId ? { ...item, ...updatePayload } : item
        );
        safeWriteCachedJson(cacheKey, updated);
      }
    }
  },

  // ==========================================
  // EDUCATOR COURSE / MATERIAL SUGGESTIONS (Admin Approval Required)
  // ==========================================
  async getCourseSuggestions(filters?: {
    educatorId?: string;
    serviceId?: string;
    courseId?: string;
  }): Promise<CourseSuggestion[]> {
    const cacheKey = 'sportech_course_suggestions_cache';
    let list: CourseSuggestion[] = [];
    try {
      const col = collection(db, 'course_suggestions');
      const snapshot = filters?.educatorId
        ? await getDocs(query(col, where('educatorId', '==', filters.educatorId)))
        : await getDocs(col);

      if (!snapshot.empty) {
        list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }) as CourseSuggestion);
        if (!filters?.educatorId) {
          safeWriteCachedJson(cacheKey, list);
        }
      } else {
        list = safeReadCachedArray<CourseSuggestion>(cacheKey, []);
      }
    } catch (err) {
      console.warn('Could not fetch course_suggestions, using cache fallback:', err);
      list = safeReadCachedArray<CourseSuggestion>(cacheKey, []);
    }

    if (filters?.educatorId) {
      list = list.filter((s) => s.educatorId === filters.educatorId);
    }
    if (filters?.serviceId && filters.serviceId !== 'all') {
      list = list.filter((s) => s.serviceId === filters.serviceId);
    }
    if (filters?.courseId) {
      list = list.filter((s) => s.courseId === filters.courseId);
    }

    return list.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  },

  async createCourseSuggestion(
    input: Omit<CourseSuggestion, 'id' | 'status' | 'createdAt' | 'updatedAt'>
  ): Promise<CourseSuggestion> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, input.educatorId, 'create course suggestion');
    const suggestionId = `sug_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();
    const record: CourseSuggestion = cleanFirestorePayload({
      ...input,
      id: suggestionId,
      educatorId: verifiedUid,
      subject: (input.subject || '').trim().slice(0, 180),
      message: (input.message || '').trim().slice(0, 2500),
      status: 'pending_approval',
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, 'course_suggestions', suggestionId), record);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `course_suggestions/${suggestionId}`);
    }

    {
      const cacheKey = 'sportech_course_suggestions_cache';
      const cached = safeReadCachedArray<CourseSuggestion>(cacheKey, []);
      safeWriteCachedJson(cacheKey, [record, ...cached.filter((s) => s.id !== suggestionId)]);
    }

    return record;
  },

  async reviewCourseSuggestion(
    suggestionId: string,
    decision: 'approved' | 'implemented' | 'rejected',
    adminInfo: { uid: string; name: string },
    adminNotes?: string
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, adminInfo.uid, 'review course suggestion');
    const nowIso = new Date().toISOString();
    const updatePayload = cleanFirestorePayload({
      status: decision,
      adminNotes: adminNotes?.trim() || undefined,
      reviewedById: verifiedUid,
      reviewedByName: adminInfo.name,
      reviewedAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      await updateDoc(doc(db, 'course_suggestions', suggestionId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `course_suggestions/${suggestionId}`);
    }

    {
      const cacheKey = 'sportech_course_suggestions_cache';
      const list = safeReadCachedArray<CourseSuggestion>(cacheKey, []);
      if (list.length > 0) {
        const updated = list.map((item) =>
          item.id === suggestionId ? { ...item, ...updatePayload } : item
        );
        safeWriteCachedJson(cacheKey, updated);
      }
    }
  },

  async updateCourseSuggestionByAdmin(
    suggestionId: string,
    updates: {
      subject: string;
      message: string;
      suggestionType: 'addition' | 'correction' | 'suggestion';
      adminNotes?: string;
    },
    adminInfo: { uid: string; name: string }
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, adminInfo.uid, 'edit course suggestion');
    const nowIso = new Date().toISOString();
    const updatePayload = cleanFirestorePayload({
      subject: updates.subject.trim().slice(0, 180),
      message: updates.message.trim().slice(0, 2500),
      suggestionType: updates.suggestionType,
      adminNotes: updates.adminNotes?.trim() || undefined,
      reviewedById: verifiedUid,
      reviewedByName: adminInfo.name,
      updatedAt: nowIso,
    });

    try {
      await updateDoc(doc(db, 'course_suggestions', suggestionId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `course_suggestions/${suggestionId}`);
    }

    {
      const cacheKey = 'sportech_course_suggestions_cache';
      const list = safeReadCachedArray<CourseSuggestion>(cacheKey, []);
      if (list.length > 0) {
        const updated = list.map((item) =>
          item.id === suggestionId ? { ...item, ...updatePayload } : item
        );
        safeWriteCachedJson(cacheKey, updated);
      }
    }
  },

  // ==========================================
  // BENCHMARK & PARTNER LOGOS CRUD (Homepage Marquee & Admin Console)
  // ==========================================
  async getPartnerLogos(includeInactive = false): Promise<PartnerLogo[]> {
    const cacheKey = 'sportech_partner_logos_cache';
    try {
      const snapshot = await getDocs(collection(db, 'partner_logos'));
      const list = snapshot.docs
        .map((d) => ({ ...d.data(), id: d.id }) as PartnerLogo)
        .sort((a, b) => {
          const orderDiff = (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
          if (orderDiff !== 0) return orderDiff;
          return (a.createdAt || '').localeCompare(b.createdAt || '');
        });
      safeWriteCachedJson(cacheKey, list);
      return includeInactive ? list : list.filter((item) => item.isActive !== false);
    } catch (err) {
      console.warn('Could not fetch partner_logos, using cache fallback:', err);
      const cached = safeReadCachedArray<PartnerLogo>(cacheKey, []).sort(
        (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)
      );
      return includeInactive ? cached : cached.filter((item) => item.isActive !== false);
    }
  },

  async savePartnerLogo(
    input: Omit<PartnerLogo, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<PartnerLogo> {
    requireAuthUid('save partner logo');
    const logoId =
      input.id && /^[a-zA-Z0-9_-]+$/.test(input.id)
        ? input.id.slice(0, 128)
        : `logo_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();

    const record: PartnerLogo = cleanFirestorePayload({
      id: logoId,
      name: (input.name || '').trim().slice(0, 120),
      logoUrl: (input.logoUrl || '').trim().slice(0, 250000),
      sortOrder: Number.isFinite(input.sortOrder) ? Math.max(0, Math.min(10000, Math.round(input.sortOrder))) : 1,
      isActive: input.isActive !== false,
      logoScale: clampLogoScale(input.logoScale, 1),
      offsetX: clampLogoOffset(input.offsetX, 0),
      offsetY: clampLogoOffset(input.offsetY, 0),
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      const ref = doc(db, 'partner_logos', logoId);
      await setDoc(ref, record);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `partner_logos/${logoId}`);
    }

    {
      const cacheKey = 'sportech_partner_logos_cache';
      const cached = safeReadCachedArray<PartnerLogo>(cacheKey, []);
      const updated = [...cached.filter((l) => l.id !== logoId), record].sort(
        (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)
      );
      safeWriteCachedJson(cacheKey, updated);
    }

    return record;
  },

  async updatePartnerLogo(
    logoId: string,
    updates: Partial<
      Pick<PartnerLogo, 'name' | 'logoUrl' | 'sortOrder' | 'isActive' | 'logoScale' | 'offsetX' | 'offsetY'>
    >
  ): Promise<void> {
    requireAuthUid('update partner logo');
    const nowIso = new Date().toISOString();
    const updatePayload = cleanFirestorePayload({
      ...(updates.name !== undefined ? { name: updates.name.trim().slice(0, 120) } : {}),
      ...(updates.logoUrl !== undefined ? { logoUrl: updates.logoUrl.trim().slice(0, 250000) } : {}),
      ...(updates.sortOrder !== undefined
        ? {
            sortOrder: Number.isFinite(updates.sortOrder)
              ? Math.max(0, Math.min(10000, Math.round(updates.sortOrder)))
              : 1,
          }
        : {}),
      ...(updates.isActive !== undefined ? { isActive: Boolean(updates.isActive) } : {}),
      ...(updates.logoScale !== undefined ? { logoScale: clampLogoScale(updates.logoScale, 1) } : {}),
      ...(updates.offsetX !== undefined ? { offsetX: clampLogoOffset(updates.offsetX, 0) } : {}),
      ...(updates.offsetY !== undefined ? { offsetY: clampLogoOffset(updates.offsetY, 0) } : {}),
      updatedAt: nowIso,
    });

    try {
      const ref = doc(db, 'partner_logos', logoId);
      await updateDoc(ref, updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `partner_logos/${logoId}`);
    }

    {
      const cacheKey = 'sportech_partner_logos_cache';
      const cached = safeReadCachedArray<PartnerLogo>(cacheKey, []);
      if (cached.length > 0) {
        const next = cached
          .map((item) => (item.id === logoId ? { ...item, ...updatePayload } : item))
          .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
        safeWriteCachedJson(cacheKey, next);
      }
    }
  },

  async deletePartnerLogo(logoId: string): Promise<void> {
    requireAuthUid('delete partner logo');
    try {
      await deleteDoc(doc(db, 'partner_logos', logoId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `partner_logos/${logoId}`);
    }

    {
      const cacheKey = 'sportech_partner_logos_cache';
      const cached = safeReadCachedArray<PartnerLogo>(cacheKey, []);
      if (cached.length > 0) {
        safeWriteCachedJson(cacheKey, cached.filter((item) => item.id !== logoId));
      }
    }
  },

  // ==========================================
  // SPORTS OFFER LOGOS CRUD (Homepage Marquee & Admin Console)
  // ==========================================
  async getSportLogos(includeInactive = false): Promise<SportLogo[]> {
    const cacheKey = 'sportech_sport_logos_cache';
    try {
      const snapshot = await getDocs(collection(db, 'sport_logos'));
      const list = snapshot.docs
        .map((d) => ({ ...d.data(), id: d.id }) as SportLogo)
        .sort((a, b) => {
          const orderDiff = (a.sortOrder ?? 999) - (b.sortOrder ?? 999);
          if (orderDiff !== 0) return orderDiff;
          return (a.createdAt || '').localeCompare(b.createdAt || '');
        });
      safeWriteCachedJson(cacheKey, list);
      return includeInactive ? list : list.filter((item) => item.isActive !== false);
    } catch (err) {
      console.warn('Could not fetch sport_logos, using cache fallback:', err);
      const cached = safeReadCachedArray<SportLogo>(cacheKey, []).sort(
        (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)
      );
      return includeInactive ? cached : cached.filter((item) => item.isActive !== false);
    }
  },

  async saveSportLogo(
    input: Omit<SportLogo, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ): Promise<SportLogo> {
    requireAuthUid('save sport logo');
    const logoId =
      input.id && /^[a-zA-Z0-9_-]+$/.test(input.id)
        ? input.id.slice(0, 128)
        : `sport_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();

    const record: SportLogo = cleanFirestorePayload({
      id: logoId,
      name: (input.name || '').trim().slice(0, 120),
      logoUrl: (input.logoUrl || '').trim().slice(0, 250000),
      sortOrder: Number.isFinite(input.sortOrder) ? Math.max(0, Math.min(10000, Math.round(input.sortOrder))) : 1,
      isActive: input.isActive !== false,
      logoScale: clampLogoScale(input.logoScale, 1),
      offsetX: clampLogoOffset(input.offsetX, 0),
      offsetY: clampLogoOffset(input.offsetY, 0),
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    try {
      const ref = doc(db, 'sport_logos', logoId);
      await setDoc(ref, record);
      sportsChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `sport_logos/${logoId}`);
    }

    {
      const cacheKey = 'sportech_sport_logos_cache';
      const cached = safeReadCachedArray<SportLogo>(cacheKey, []);
      const updated = [...cached.filter((l) => l.id !== logoId), record].sort(
        (a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999)
      );
      safeWriteCachedJson(cacheKey, updated);
    }

    return record;
  },

  async updateSportLogo(
    logoId: string,
    updates: Partial<
      Pick<SportLogo, 'name' | 'logoUrl' | 'sortOrder' | 'isActive' | 'logoScale' | 'offsetX' | 'offsetY'>
    >
  ): Promise<void> {
    requireAuthUid('update sport logo');
    const nowIso = new Date().toISOString();
    const updatePayload = cleanFirestorePayload({
      ...(updates.name !== undefined ? { name: updates.name.trim().slice(0, 120) } : {}),
      ...(updates.logoUrl !== undefined ? { logoUrl: updates.logoUrl.trim().slice(0, 250000) } : {}),
      ...(updates.sortOrder !== undefined
        ? {
            sortOrder: Number.isFinite(updates.sortOrder)
              ? Math.max(0, Math.min(10000, Math.round(updates.sortOrder)))
              : 1,
          }
        : {}),
      ...(updates.isActive !== undefined ? { isActive: Boolean(updates.isActive) } : {}),
      ...(updates.logoScale !== undefined ? { logoScale: clampLogoScale(updates.logoScale, 1) } : {}),
      ...(updates.offsetX !== undefined ? { offsetX: clampLogoOffset(updates.offsetX, 0) } : {}),
      ...(updates.offsetY !== undefined ? { offsetY: clampLogoOffset(updates.offsetY, 0) } : {}),
      updatedAt: nowIso,
    });

    try {
      const ref = doc(db, 'sport_logos', logoId);
      await updateDoc(ref, updatePayload);
      sportsChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `sport_logos/${logoId}`);
    }

    {
      const cacheKey = 'sportech_sport_logos_cache';
      const cached = safeReadCachedArray<SportLogo>(cacheKey, []);
      if (cached.length > 0) {
        const next = cached
          .map((item) => (item.id === logoId ? { ...item, ...updatePayload } : item))
          .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
        safeWriteCachedJson(cacheKey, next);
      }
    }
  },

  async deleteSportLogo(logoId: string): Promise<void> {
    requireAuthUid('delete sport logo');
    try {
      await deleteDoc(doc(db, 'sport_logos', logoId));
      sportsChanged();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `sport_logos/${logoId}`);
    }

    {
      const cacheKey = 'sportech_sport_logos_cache';
      const cached = safeReadCachedArray<SportLogo>(cacheKey, []);
      if (cached.length > 0) {
        safeWriteCachedJson(cacheKey, cached.filter((item) => item.id !== logoId));
      }
    }
  },

  // ==========================================
  // LIVE STREAMING & SCHEDULED LECTURES
  // ==========================================
  async getLiveLectureSessions(filters?: {
    serviceId?: string;
    courseId?: string;
    instructorId?: string;
  }): Promise<LiveLectureSession[]> {
    const cacheKey = 'sportech_live_sessions_cache';
    let list: LiveLectureSession[] = [];
    try {
      const snapshot = await getDocs(collection(db, 'live_sessions'));
      list = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as LiveLectureSession);
      safeWriteCachedJson(cacheKey, list);
    } catch (err) {
      console.warn('Could not fetch live_sessions, using cache fallback:', err);
      list = safeReadCachedArray<LiveLectureSession>(cacheKey, []);
    }

    if (filters?.serviceId && filters.serviceId !== 'all') {
      list = list.filter((s) => s.serviceId === filters.serviceId);
    }
    if (filters?.courseId) {
      list = list.filter((s) => s.courseId === filters.courseId);
    }
    if (filters?.instructorId) {
      list = list.filter((s) => s.instructorId === filters.instructorId || s.createdBy === filters.instructorId);
    }

    return sortLiveSessions(list);
  },

  subscribeLiveLectureSessions(
    callback: (sessions: LiveLectureSession[]) => void,
    filters?: { serviceId?: string; courseId?: string; courseIds?: string[]; instructorId?: string }
  ): Unsubscribe {
    const cacheKey = 'sportech_live_sessions_cache';
    const applyFilter = (items: LiveLectureSession[]) => {
      let filtered = [...items];
      if (filters?.serviceId && filters.serviceId !== 'all') {
        filtered = filtered.filter((s) => s.serviceId === filters.serviceId);
      }
      if (filters?.courseId) {
        filtered = filtered.filter((s) => s.courseId === filters.courseId);
      }
      if (filters?.courseIds) {
        const set = new Set(filters.courseIds);
        filtered = filtered.filter((s) => set.has(s.courseId));
      }
      if (filters?.instructorId) {
        filtered = filtered.filter(
          (s) => s.instructorId === filters.instructorId || s.createdBy === filters.instructorId
        );
      }
      return sortLiveSessions(filtered);
    };

    try {
      return onSnapshot(
        collection(db, 'live_sessions'),
        (snapshot) => {
          const list = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as LiveLectureSession);
          safeWriteCachedJson(cacheKey, list);
          callback(applyFilter(list));
        },
        (err) => {
          console.warn('Live sessions onSnapshot error:', err);
          reportSnapshotIssue('live_sessions.subscribe', err);
          const cached = safeReadCachedArray<LiveLectureSession>(cacheKey, []);
          callback(applyFilter(cached));
        }
      );
    } catch (err) {
      console.warn('Live sessions subscribe failed:', err);
      const cached = safeReadCachedArray<LiveLectureSession>(cacheKey, []);
      callback(applyFilter(cached));
      return () => {};
    }
  },

  subscribeLiveSessionById(
    sessionId: string,
    callback: (session: LiveLectureSession | null) => void
  ): Unsubscribe {
    try {
      return onSnapshot(
        doc(db, 'live_sessions', sessionId),
        (snapshot) => {
          if (snapshot.exists()) {
            callback({ ...snapshot.data(), id: snapshot.id } as LiveLectureSession);
          } else {
            callback(null);
          }
        },
        (err) => {
          console.warn('Live session doc listener warning:', err);
          reportSnapshotIssue('live_sessions.doc', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async saveLiveLectureSession(
    input: Omit<LiveLectureSession, 'id' | 'createdAt' | 'updatedAt'> & { id?: string; createdAt?: string }
  ): Promise<LiveLectureSession> {
    requireAuthUid('save live lecture session');
    const sessionId =
      input.id && /^[a-zA-Z0-9_-]+$/.test(input.id)
        ? input.id.slice(0, 128)
        : `live_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const nowIso = new Date().toISOString();
    const normalizedRecordStreamUrl = input.streamUrl ? normalizeExternalStreamUrl(input.streamUrl) : undefined;
    const normalizedRecordingUrl = input.recordingUrl ? normalizeExternalStreamUrl(input.recordingUrl) : undefined;
    const normalizedChannelUrl = input.youtubeChannelUrl
      ? normalizeExternalStreamUrl(input.youtubeChannelUrl).slice(0, 500)
      : undefined;
    const record: LiveLectureSession = cleanFirestorePayload({
      ...input,
      id: sessionId,
      title: (input.title || '').trim().slice(0, 200),
      description: (input.description || '').trim().slice(0, 2500),
      streamUrl: normalizedRecordStreamUrl || undefined,
      recordingUrl: normalizedRecordingUrl || undefined,
      youtubeChannelUrl: normalizedChannelUrl || undefined,
      topicId: input.topicId?.trim() || undefined,
      topicTitle: input.topicTitle?.trim()?.slice(0, 200) || undefined,
      subtopicId: input.subtopicId?.trim() || undefined,
      subtopicTitle: input.subtopicTitle?.trim()?.slice(0, 200) || undefined,
      qaDeliveryAck: input.qaDeliveryAck || undefined,
      durationMinutes: Math.max(5, Math.min(600, Math.round(Number(input.durationMinutes) || 60))),
      jitsiRoomName: input.jitsiRoomName || `SportechLive-${sessionId}`,
      createdAt: input.createdAt || nowIso,
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, 'live_sessions', sessionId), record, { merge: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `live_sessions/${sessionId}`);
    }

    {
      const cacheKey = 'sportech_live_sessions_cache';
      const cached = safeReadCachedArray<LiveLectureSession>(cacheKey, []);
      const next = [record, ...cached.filter((s) => s.id !== sessionId)];
      safeWriteCachedJson(cacheKey, next);
    }

    return record;
  },

  async updateLiveLectureStatus(
    sessionId: string,
    status: LiveSessionStatus,
    extras?: Partial<
      Pick<
        LiveLectureSession,
        | 'recordingUrl'
        | 'streamUrl'
        | 'streamMode'
        | 'startedAt'
        | 'endedAt'
        | 'lessonId'
        | 'lessonTitle'
        | 'topicId'
        | 'topicTitle'
        | 'subtopicId'
        | 'subtopicTitle'
        | 'qaDeliveryAck'
        | 'archivedMaterialId'
        | 'autoStartOnYouTubeLive'
        | 'youtubeChannelUrl'
        | 'listeningStartedAt'
        | 'youtubeDetectedVideoId'
      >
    >
  ): Promise<void> {
    requireAuthUid('update live lecture status');
    const nowIso = new Date().toISOString();
    const normalizedExtras = extras
      ? {
          ...extras,
          ...(extras.streamUrl !== undefined
            ? { streamUrl: extras.streamUrl ? normalizeExternalStreamUrl(extras.streamUrl) : undefined }
            : {}),
          ...(extras.recordingUrl !== undefined
            ? { recordingUrl: extras.recordingUrl ? normalizeExternalStreamUrl(extras.recordingUrl) : undefined }
            : {}),
          ...(extras.youtubeChannelUrl !== undefined
            ? {
                youtubeChannelUrl: extras.youtubeChannelUrl
                  ? normalizeExternalStreamUrl(extras.youtubeChannelUrl).slice(0, 500)
                  : undefined,
              }
            : {}),
        }
      : {};
    const updatePayload = cleanFirestorePayload({
      status,
      ...(status === 'live' && !extras?.startedAt ? { startedAt: nowIso } : {}),
      ...(status === 'ended' && !extras?.endedAt ? { endedAt: nowIso } : {}),
      ...normalizedExtras,
      updatedAt: nowIso,
    });

    try {
      await updateDoc(doc(db, 'live_sessions', sessionId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `live_sessions/${sessionId}`);
    }

    {
      const cacheKey = 'sportech_live_sessions_cache';
      const cached = safeReadCachedArray<LiveLectureSession>(cacheKey, []);
      if (cached.length > 0) {
        const next = cached.map((s) => (s.id === sessionId ? { ...s, ...updatePayload } : s));
        safeWriteCachedJson(cacheKey, next);
      }
    }
  },

  /**
   * Ends a live lecture and automatically archives its YouTube/video link into the targeted Course Unit & Topic
   * as structured official Course Material so learners can watch the recorded lecture anytime inside the app.
   */
  async endLiveLectureAndArchiveVideo(params: {
    session: LiveLectureSession;
    recordingUrl?: string;
    saveToCourseMaterials?: boolean;
    targetLessonId?: string;
    targetLessonTitle?: string;
    targetTopicId?: string;
    targetTopicTitle?: string;
    targetSubtopicId?: string;
    targetSubtopicTitle?: string;
    courseMeta?: Pick<Course, 'title' | 'serviceId' | 'category' | 'subcategoryId' | 'subcategory' | 'year' | 'semester'>;
    actor: {
      uid: string;
      name: string;
      isAdmin: boolean;
    };
  }): Promise<{
    recordingUrl?: string;
    archivedMaterialId?: string;
    archivedMaterial?: LearningMaterial;
  }> {
    const { session, actor, courseMeta } = params;
    const rawEffectiveUrl = (params.recordingUrl ?? session.recordingUrl ?? session.streamUrl ?? '').trim();
    const effectiveUrl = rawEffectiveUrl ? normalizeExternalStreamUrl(rawEffectiveUrl) : '';
    const shouldArchive = params.saveToCourseMaterials !== false && effectiveUrl.length > 0;
    const effectiveLessonId =
      params.targetLessonId !== undefined ? params.targetLessonId || undefined : session.lessonId;
    const effectiveLessonTitle =
      params.targetLessonTitle !== undefined ? params.targetLessonTitle || undefined : session.lessonTitle;
    const effectiveTopicId =
      params.targetTopicId !== undefined ? params.targetTopicId || undefined : session.topicId;
    const effectiveTopicTitle =
      params.targetTopicTitle !== undefined ? params.targetTopicTitle || undefined : session.topicTitle;
    const effectiveSubtopicId =
      params.targetSubtopicId !== undefined ? params.targetSubtopicId || undefined : session.subtopicId;
    const effectiveSubtopicTitle =
      params.targetSubtopicTitle !== undefined
        ? params.targetSubtopicTitle || undefined
        : session.subtopicTitle;

    const cleanSessionId = session.id.replace(/[^a-zA-Z0-9_-]/g, '');
    const deterministicMatId =
      session.archivedMaterialId || `mat_live_${cleanSessionId}`.slice(0, 128);
    const nowIso = new Date().toISOString();

    await this.updateLiveLectureStatus(session.id, 'ended', {
      recordingUrl: effectiveUrl || undefined,
      lessonId: effectiveLessonId,
      lessonTitle: effectiveLessonTitle,
      topicId: effectiveTopicId,
      topicTitle: effectiveTopicTitle,
      subtopicId: effectiveSubtopicId,
      subtopicTitle: effectiveSubtopicTitle,
      archivedMaterialId: shouldArchive ? deterministicMatId : session.archivedMaterialId,
      endedAt: nowIso,
    });

    if (!shouldArchive) {
      return { recordingUrl: effectiveUrl || undefined };
    }

    const baseTitle = session.title.trim();
    const materialTitle = /\(Recorded Live Lecture\)$/i.test(baseTitle)
      ? baseTitle.slice(0, 200)
      : `${baseTitle} (Recorded Live Lecture)`.slice(0, 200);

    const scheduleLabel = safeFormatDateTime(session.scheduledStart, undefined, session.scheduledStart || 'Scheduled Session');

    const topicInfoLine = effectiveSubtopicTitle
      ? `Topic: ${effectiveTopicTitle || 'Module'} • Subtopic: ${effectiveSubtopicTitle}`
      : effectiveTopicTitle
      ? `Topic: ${effectiveTopicTitle}`
      : effectiveLessonTitle
      ? `Module: ${effectiveLessonTitle}`
      : 'Course General Lecture';

    const materialRecord: LearningMaterial = cleanFirestorePayload({
      id: deterministicMatId,
      courseId: session.courseId,
      courseTitle: courseMeta?.title || session.courseTitle,
      serviceId: courseMeta?.serviceId || session.serviceId,
      category: courseMeta?.category,
      subcategoryId: courseMeta?.subcategoryId,
      subcategory: courseMeta?.subcategory,
      year: courseMeta?.year,
      semester: courseMeta?.semester,
      lessonId: effectiveLessonId,
      lessonTitle: effectiveLessonTitle,
      topicId: effectiveTopicId,
      topicTitle: effectiveTopicTitle,
      subtopicId: effectiveSubtopicId,
      subtopicTitle: effectiveSubtopicTitle,
      title: materialTitle,
      type: 'video',
      format: 'video',
      mediaUrl: effectiveUrl,
      isGradable: false,
      totalPoints: 0,
      duration: `${session.durationMinutes} mins`,
      description:
        session.description?.trim() ||
        `Recorded YouTube Live lecture by ${session.instructorName} (${scheduleLabel} • ${topicInfoLine}).`,
      content: [
        session.description?.trim(),
        `Recorded Live Lecture Archive`,
        `Lecturer: ${session.instructorName}`,
        `Delivered: ${scheduleLabel} (${session.durationMinutes} mins)`,
        effectiveLessonTitle ? `Module: ${effectiveLessonTitle}` : undefined,
        effectiveTopicTitle ? `Topic: ${effectiveTopicTitle}` : undefined,
        effectiveSubtopicTitle ? `Subtopic: ${effectiveSubtopicTitle}` : undefined,
      ]
        .filter(Boolean)
        .join('\n'),
      publicationStatus: 'published',
      approvalStatus: 'approved',
      submittedByRole: actor.isAdmin ? 'admin' : 'educator',
      submittedById: actor.uid,
      submittedByName: actor.name,
      createdBy: session.instructorId || actor.uid,
      createdByName: session.instructorName || actor.name,
      liveSessionId: session.id,
      qaDeliveryAck: session.qaDeliveryAck,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    await this.saveLearningMaterial(materialRecord);

    return {
      recordingUrl: effectiveUrl,
      archivedMaterialId: deterministicMatId,
      archivedMaterial: materialRecord,
    };
  },

  async deleteLiveLectureSession(sessionId: string): Promise<void> {
    requireAuthUid('delete live lecture session');
    try {
      await deleteDoc(doc(db, 'live_sessions', sessionId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `live_sessions/${sessionId}`);
    }

    try {
      const cacheKey = 'sportech_live_sessions_cache';
      const cached = safeReadCachedArray<LiveLectureSession>(cacheKey, []);
      if (cached.length > 0) {
        safeWriteCachedJson(cacheKey, cached.filter((s) => s.id !== sessionId));
      }
    } catch {}
  },

  subscribeLiveLectureMessages(
    sessionId: string,
    callback: (messages: LiveLectureMessage[]) => void
  ): Unsubscribe {
    if (!auth.currentUser) {
      callback([]);
      return () => {};
    }
    try {
      const q = query(collection(db, 'live_sessions', sessionId, 'messages'), orderBy('createdAt', 'asc'));
      return onSnapshot(
        q,
        (snapshot) => {
          const list = snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as LiveLectureMessage);
          callback(list);
        },
        (err) => {
          console.warn('Live chat listener error:', err);
          reportSnapshotIssue('live_sessions.messages', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async sendLiveLectureMessage(
    sessionId: string,
    input: Omit<LiveLectureMessage, 'id' | 'sessionId' | 'createdAt'>
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, input.userId, 'send live lecture message');
    const messageId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const payload: LiveLectureMessage = cleanFirestorePayload({
      ...input,
      id: messageId,
      userId: verifiedUid,
      sessionId,
      text: (input.text || '').trim().slice(0, 1500),
      createdAt: new Date().toISOString(),
    });
    if (!payload.text) return;

    try {
      await setDoc(doc(db, 'live_sessions', sessionId, 'messages', messageId), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `live_sessions/${sessionId}/messages/${messageId}`);
    }
  },

  async updateLiveLectureMessage(
    sessionId: string,
    messageId: string,
    updates: Partial<Pick<LiveLectureMessage, 'isAnswered' | 'isPinned'>>
  ): Promise<void> {
    requireAuthUid('update live lecture message');
    try {
      await updateDoc(
        doc(db, 'live_sessions', sessionId, 'messages', messageId),
        cleanFirestorePayload(updates)
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `live_sessions/${sessionId}/messages/${messageId}`);
    }
  },

  async deleteLiveLectureMessage(sessionId: string, messageId: string): Promise<void> {
    requireAuthUid('delete live lecture message');
    try {
      await deleteDoc(doc(db, 'live_sessions', sessionId, 'messages', messageId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `live_sessions/${sessionId}/messages/${messageId}`);
    }
  },

  subscribeLiveLectureParticipants(
    sessionId: string,
    callback: (participants: LiveLectureParticipant[]) => void
  ): Unsubscribe {
    if (!auth.currentUser) {
      callback([]);
      return () => {};
    }
    try {
      return onSnapshot(
        collection(db, 'live_sessions', sessionId, 'participants'),
        (snapshot) => {
          const list = snapshot.docs
            .map((d) => ({ ...d.data(), userId: d.id }) as LiveLectureParticipant)
            .sort((a, b) => {
              if (a.handRaised !== b.handRaised) return a.handRaised ? -1 : 1;
              return (a.displayName || '').localeCompare(b.displayName || '');
            });
          callback(list);
        },
        (err) => {
          console.warn('Live participants listener error:', err);
          reportSnapshotIssue('live_sessions.participants', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async upsertLiveLectureParticipant(
    sessionId: string,
    participant: LiveLectureParticipant
  ): Promise<void> {
    if (!auth.currentUser?.uid || auth.currentUser.uid !== participant.userId) return;
    const verifiedUid = auth.currentUser.uid;
    const nowIso = new Date().toISOString();
    try {
      await setDoc(
        doc(db, 'live_sessions', sessionId, 'participants', verifiedUid),
        cleanFirestorePayload({
          ...participant,
          userId: verifiedUid,
          lastSeenAt: nowIso,
        }),
        { merge: true }
      );
    } catch (err) {
      console.warn('Non-blocking participant presence warning:', err);
    }
  },

  async heartbeatLiveLectureParticipant(
    sessionId: string,
    participant: Omit<LiveLectureParticipant, 'handRaised' | 'handRaisedAt'>
  ): Promise<void> {
    if (!auth.currentUser?.uid || auth.currentUser.uid !== participant.userId) return;
    const verifiedUid = auth.currentUser.uid;
    const nowIso = new Date().toISOString();
    try {
      await setDoc(
        doc(db, 'live_sessions', sessionId, 'participants', verifiedUid),
        cleanFirestorePayload({
          userId: verifiedUid,
          displayName: participant.displayName,
          role: participant.role,
          isOnline: participant.isOnline,
          joinedAt: participant.joinedAt,
          lastSeenAt: nowIso,
        }),
        { merge: true }
      );
    } catch (err) {
      console.warn('Non-blocking participant heartbeat warning:', err);
    }
  },

  async updateParticipantHandRaised(
    sessionId: string,
    userId: string,
    handRaised: boolean
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, userId, 'update hand raised state');
    const nowIso = new Date().toISOString();
    try {
      await setDoc(
        doc(db, 'live_sessions', sessionId, 'participants', verifiedUid),
        cleanFirestorePayload({
          userId: verifiedUid,
          handRaised,
          handRaisedAt: handRaised ? nowIso : undefined,
          lastSeenAt: nowIso,
        }),
        { merge: true }
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `live_sessions/${sessionId}/participants/${verifiedUid}`);
    }
  },

  subscribeAllRtcPeers(
    sessionId: string,
    callback: (peers: WebRtcPeerSignal[]) => void
  ): Unsubscribe {
    if (!auth.currentUser) {
      callback([]);
      return () => {};
    }
    try {
      return onSnapshot(
        collection(db, 'live_sessions', sessionId, 'rtc_peers'),
        (snapshot) => {
          const peers = snapshot.docs.map((d) => ({ ...d.data(), viewerId: d.id }) as WebRtcPeerSignal);
          callback(peers);
        },
        (err) => {
          console.warn('WebRTC host signaling listener error:', err);
          reportSnapshotIssue('live_sessions.rtc_peers', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  subscribeViewerRtcPeer(
    sessionId: string,
    viewerId: string,
    callback: (peer: WebRtcPeerSignal | null) => void
  ): Unsubscribe {
    if (!auth.currentUser) {
      callback(null);
      return () => {};
    }
    try {
      return onSnapshot(
        doc(db, 'live_sessions', sessionId, 'rtc_peers', viewerId),
        (snapshot) => {
          if (snapshot.exists()) {
            callback({ ...snapshot.data(), viewerId: snapshot.id } as WebRtcPeerSignal);
          } else {
            callback(null);
          }
        },
        (err) => {
          console.warn('WebRTC viewer signaling listener error:', err);
          reportSnapshotIssue('live_sessions.rtc_peer_viewer', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async upsertViewerRtcPeer(
    sessionId: string,
    viewerId: string,
    data: Partial<WebRtcPeerSignal>
  ): Promise<void> {
    try {
      await setDoc(
        doc(db, 'live_sessions', sessionId, 'rtc_peers', viewerId),
        cleanFirestorePayload({
          viewerId,
          ...data,
          updatedAt: new Date().toISOString(),
        }),
        { merge: true }
      );
    } catch (err) {
      console.warn('WebRTC signaling write warning:', err);
    }
  },

  async deleteViewerRtcPeer(sessionId: string, viewerId: string): Promise<void> {
    try {
      await deleteDoc(doc(db, 'live_sessions', sessionId, 'rtc_peers', viewerId));
    } catch {
      // Ignore cleanup errors on exit
    }
  },

  // ==========================================
  // SITE PAGES CMS CONTENT (Home, About Us, Contact Us, Sportech Innovations, Sportech Podcast)
  // ==========================================
  async getSitePageContent<K extends SitePageId>(pageId: K): Promise<SitePageContentMap[K]> {
    const cached = getCachedSiteContent();
    try {
      const snap = await getDoc(doc(db, 'site_content', pageId));
      if (!snap.exists()) {
        return cached[pageId];
      }
      const rawData = snap.data()?.data;
      const merged = (
        pageId === 'home'
          ? mergeHomeContent(rawData)
          : pageId === 'about'
          ? mergeAboutContent(rawData)
          : pageId === 'contact'
          ? mergeContactContent(rawData)
          : pageId === 'podcast'
          ? mergePodcastContent(rawData)
          : mergeInnovationsContent(rawData)
      ) as SitePageContentMap[K];
      saveCachedSitePage(pageId, merged);
      return merged;
    } catch (err) {
      console.warn(`Could not fetch site_content/${pageId}, using cached content:`, err);
      return cached[pageId];
    }
  },

  async getAllSitePagesContent(): Promise<SitePageContentMap> {
    const cached = getCachedSiteContent();
    try {
      const snapshot = await getDocs(collection(db, 'site_content'));
      if (snapshot.empty) {
        return cached;
      }
      const partial: Partial<SitePageContentMap> = {};
      snapshot.docs.forEach((d) => {
        const rawData = d.data()?.data;
        if (d.id === 'home' && rawData) partial.home = mergeHomeContent(rawData);
        if (d.id === 'about' && rawData) partial.about = mergeAboutContent(rawData);
        if (d.id === 'contact' && rawData) partial.contact = mergeContactContent(rawData);
        if (d.id === 'innovations' && rawData) partial.innovations = mergeInnovationsContent(rawData);
        if (d.id === 'podcast' && rawData) partial.podcast = mergePodcastContent(rawData);
      });
      return saveAllCachedSiteContent(partial);
    } catch (err) {
      console.warn('Could not fetch site_content, using cache fallback:', err);
      return cached;
    }
  },

  subscribeAllSitePagesContent(
    callback: (content: SitePageContentMap) => void
  ): Unsubscribe {
    try {
      return onSnapshot(
        collection(db, 'site_content'),
        (snapshot) => {
          const partial: Partial<SitePageContentMap> = {
            home: DEFAULT_SITE_CONTENT.home,
            about: DEFAULT_SITE_CONTENT.about,
            contact: DEFAULT_SITE_CONTENT.contact,
            innovations: DEFAULT_SITE_CONTENT.innovations,
            podcast: DEFAULT_SITE_CONTENT.podcast,
          };
          snapshot.docs.forEach((d) => {
            const rawData = d.data()?.data;
            if (d.id === 'home' && rawData) partial.home = mergeHomeContent(rawData);
            if (d.id === 'about' && rawData) partial.about = mergeAboutContent(rawData);
            if (d.id === 'contact' && rawData) partial.contact = mergeContactContent(rawData);
            if (d.id === 'innovations' && rawData) partial.innovations = mergeInnovationsContent(rawData);
            if (d.id === 'podcast' && rawData) partial.podcast = mergePodcastContent(rawData);
          });
          const mergedAll = saveAllCachedSiteContent(partial);
          callback(mergedAll);
        },
        (err) => {
          console.warn('Site content live listener warning:', err);
          reportSnapshotIssue('site_content.subscribe', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async saveSitePageContent<K extends SitePageId>(
    pageId: K,
    data: SitePageContentMap[K],
    updatedBy?: string
  ): Promise<SitePageContentMap[K]> {
    requireAuthUid('save site page content');
    const normalized = (
      pageId === 'home'
        ? mergeHomeContent(data as HomePageContent)
        : pageId === 'about'
        ? mergeAboutContent(data as AboutUsPageContent)
        : pageId === 'contact'
        ? mergeContactContent(data as ContactUsPageContent)
        : pageId === 'podcast'
        ? mergePodcastContent(data as SportechPodcastPageContent)
        : mergeInnovationsContent(data as SportechInnovationsPageContent)
    ) as SitePageContentMap[K];

    const payload = cleanFirestorePayload({
      pageId,
      data: normalized,
      updatedAt: new Date().toISOString(),
      updatedBy: updatedBy ? String(updatedBy).slice(0, 128) : undefined,
    });

    try {
      await setDoc(doc(db, 'site_content', pageId), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `site_content/${pageId}`);
    }

    saveCachedSitePage(pageId, normalized);
    return normalized;
  },

  async resetSitePageContent<K extends SitePageId>(
    pageId: K,
    updatedBy?: string
  ): Promise<SitePageContentMap[K]> {
    const defaults = DEFAULT_SITE_CONTENT[pageId] as SitePageContentMap[K];
    return this.saveSitePageContent(pageId, defaults, updatedBy);
  },

  // ==========================================
  // SPORTECH INNOVATIONS 3-LINE NAV MENU CRUD
  // ==========================================
  async getInnovationsNavItems(): Promise<InnovationsNavItem[]> {
    try {
      const snap = await getDocs(collection(db, 'innovations_nav'));
      if (!snap.empty) {
        const list = sanitizeInnovationsNavList(
          snap.docs.map((d) => ({ ...d.data(), id: d.id }) as InnovationsNavItem)
        );
        try {
          localStorage.setItem(INNOVATIONS_NAV_STORAGE_KEY, JSON.stringify(list));
        } catch {}
        return list;
      }
      const cachedRaw = localStorage.getItem(INNOVATIONS_NAV_STORAGE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (Array.isArray(parsed)) return sanitizeInnovationsNavList(parsed);
      }
      return DEFAULT_INNOVATIONS_NAV_ITEMS;
    } catch (err) {
      console.warn('Could not fetch innovations_nav, using cache/defaults:', err);
      try {
        const cachedRaw = localStorage.getItem(INNOVATIONS_NAV_STORAGE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed)) return sanitizeInnovationsNavList(parsed);
        }
      } catch {}
      return DEFAULT_INNOVATIONS_NAV_ITEMS;
    }
  },

  subscribeInnovationsNavItems(
    callback: (items: InnovationsNavItem[], isCloudSeeded: boolean) => void
  ): Unsubscribe {
    try {
      return onSnapshot(
        collection(db, 'innovations_nav'),
        (snapshot) => {
          if (!snapshot.empty) {
            const list = sanitizeInnovationsNavList(
              snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as InnovationsNavItem)
            );
            try {
              localStorage.setItem(INNOVATIONS_NAV_STORAGE_KEY, JSON.stringify(list));
            } catch {}
            callback(list, true);
          } else {
            let fallback = DEFAULT_INNOVATIONS_NAV_ITEMS;
            try {
              const cachedRaw = localStorage.getItem(INNOVATIONS_NAV_STORAGE_KEY);
              if (cachedRaw) {
                const parsed = JSON.parse(cachedRaw);
                if (Array.isArray(parsed)) fallback = sanitizeInnovationsNavList(parsed);
              }
            } catch {}
            callback(fallback, false);
          }
        },
        (err) => {
          console.warn('Innovations nav listener warning:', err);
          reportSnapshotIssue('innovations_nav.subscribe', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async ensureInnovationsNavSeeded(): Promise<InnovationsNavItem[]> {
    const snap = await getDocs(collection(db, 'innovations_nav'));
    if (!snap.empty) {
      return snap.docs
        .map((d) => hydrateInnovationsNavItemVisuals({ ...d.data(), id: d.id } as InnovationsNavItem))
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
    }
    const nowIso = new Date().toISOString();
    await Promise.all(
      DEFAULT_INNOVATIONS_NAV_ITEMS.map((item) =>
        setDoc(
          doc(db, 'innovations_nav', item.id),
          cleanFirestorePayload({ ...item, createdAt: nowIso, updatedAt: nowIso })
        )
      )
    );
    try {
      localStorage.setItem(INNOVATIONS_NAV_STORAGE_KEY, JSON.stringify(DEFAULT_INNOVATIONS_NAV_ITEMS));
    } catch {}
    return DEFAULT_INNOVATIONS_NAV_ITEMS;
  },

  async saveInnovationsNavItem(
    input: Omit<InnovationsNavItem, 'id' | 'slug'> & { id?: string; slug?: string }
  ): Promise<InnovationsNavItem> {
    requireAuthUid('save navigation menu item');

    const id =
      (input.id && input.id.trim()) ||
      `nav-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const cleanLabel = (input.label || 'Menu Item').trim().slice(0, 60);
    const slug =
      (input.slug && input.slug.trim()) ||
      cleanLabel
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 64) ||
      id;
    const nowIso = new Date().toISOString();

    const sanitizedGallerySlides = Array.isArray(input.gallerySlides)
      ? input.gallerySlides.slice(0, 12).map((s, idx) =>
          cleanFirestorePayload({
            id: (s.id || `slide-${idx + 1}`).trim().slice(0, 64),
            title: (s.title || cleanLabel).trim().slice(0, 140),
            caption: (s.caption || '').trim().slice(0, 320),
            metaLabel: s.metaLabel ? s.metaLabel.trim().slice(0, 80) : undefined,
            imageUrl: s.imageUrl ? String(s.imageUrl).slice(0, 260000) : '',
            ctaLabel: s.ctaLabel ? s.ctaLabel.trim().slice(0, 50) : undefined,
            ctaAction: s.ctaAction || undefined,
            targetUrl: s.targetUrl ? s.targetUrl.trim().slice(0, 400) : undefined,
          })
        )
      : undefined;

    const sanitizedVisualCards = Array.isArray(input.visualCards)
      ? input.visualCards.slice(0, 12).map((c, idx) =>
          cleanFirestorePayload({
            id: (c.id || `card-${idx + 1}`).trim().slice(0, 64),
            title: (c.title || 'Highlight').trim().slice(0, 100),
            caption: (c.caption || '').trim().slice(0, 260),
            metricValue: c.metricValue ? c.metricValue.trim().slice(0, 32) : undefined,
            imageUrl: c.imageUrl ? String(c.imageUrl).slice(0, 220000) : undefined,
          })
        )
      : undefined;

    const validSubActions = new Set(['enter_education', 'enter_podcast', 'enter_shop', 'nav_page', 'enquiry', 'external_url']);
    const sanitizedSubItems = Array.isArray(input.subItems)
      ? input.subItems.slice(0, 20).map((sub, idx) =>
          cleanFirestorePayload({
            id: (sub.id || `sub-${idx + 1}`).trim().slice(0, 64),
            label: (sub.label || 'Item').trim().slice(0, 60),
            actionType: validSubActions.has(sub.actionType) ? sub.actionType : 'nav_page',
            targetValue: sub.targetValue ? sub.targetValue.trim().slice(0, 300) : undefined,
            sortOrder: Number.isFinite(Number(sub.sortOrder)) ? Number(sub.sortOrder) : idx + 1,
          })
        )
      : undefined;

    const payload: InnovationsNavItem = cleanFirestorePayload({
      id,
      label: cleanLabel,
      slug,
      eyebrow: (input.eyebrow || '').trim().slice(0, 120),
      headline: (input.headline || '').trim().slice(0, 200),
      summary: (input.summary || '').trim().slice(0, 500),
      body: (input.body || '').trim().slice(0, 4000),
      heroImageUrl: input.heroImageUrl ? String(input.heroImageUrl).slice(0, 450000) : undefined,
      subItems: sanitizedSubItems,
      gallerySlides: sanitizedGallerySlides,
      visualCards: sanitizedVisualCards,
      ctaLabel: (input.ctaLabel || '').trim().slice(0, 60),
      actionType: input.actionType || 'section',
      targetValue: (input.targetValue || slug).trim().slice(0, 300),
      sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : 99,
      isActive: input.isActive !== false,
      createdAt: input.createdAt || nowIso,
      updatedAt: nowIso,
    });

    const approxBytes = JSON.stringify(payload).length;
    if (approxBytes > 920000) {
      throw new Error(
        'This page has too many large embedded images (~920 KB limit per page). Please remove an uploaded photo or use lighter/preset imagery.'
      );
    }

    try {
      await setDoc(doc(db, 'innovations_nav', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `innovations_nav/${id}`);
    }
    return payload;
  },

  async deleteInnovationsNavItem(id: string): Promise<void> {
    requireAuthUid('delete navigation menu item');
    try {
      const existingSnap = await getDocs(collection(db, 'innovations_nav'));
      if (existingSnap.empty) {
        try {
          const cachedRaw = localStorage.getItem(INNOVATIONS_NAV_STORAGE_KEY);
          const base = cachedRaw ? (JSON.parse(cachedRaw) as InnovationsNavItem[]) : DEFAULT_INNOVATIONS_NAV_ITEMS;
          const remaining = Array.isArray(base) ? base.filter((item) => item.id !== id) : [];
          localStorage.setItem(INNOVATIONS_NAV_STORAGE_KEY, JSON.stringify(remaining));
        } catch {}
        return;
      }
      await deleteDoc(doc(db, 'innovations_nav', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `innovations_nav/${id}`);
    }
  },

  async restoreDefaultInnovationsNavItems(): Promise<InnovationsNavItem[]> {
    requireAuthUid('restore default navigation menu items');
    try {
      const snap = await getDocs(collection(db, 'innovations_nav'));
      const defaultIds = new Set(DEFAULT_INNOVATIONS_NAV_ITEMS.map((d) => d.id));
      await Promise.all(
        snap.docs
          .filter((d) => !defaultIds.has(d.id))
          .map((d) => deleteDoc(doc(db, 'innovations_nav', d.id)))
      );
      const nowIso = new Date().toISOString();
      await Promise.all(
        DEFAULT_INNOVATIONS_NAV_ITEMS.map((item) =>
          setDoc(
            doc(db, 'innovations_nav', item.id),
            cleanFirestorePayload({ ...item, createdAt: nowIso, updatedAt: nowIso })
          )
        )
      );
      try {
        localStorage.setItem(INNOVATIONS_NAV_STORAGE_KEY, JSON.stringify(DEFAULT_INNOVATIONS_NAV_ITEMS));
      } catch {}
      return DEFAULT_INNOVATIONS_NAV_ITEMS;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'innovations_nav');
    }
  },

  // ==========================================
  // SPORTECH INNOVATIONS SERVICES CRUD
  // ==========================================
  async getInnovationsServices(): Promise<InnovationsServiceItem[]> {
    try {
      const snap = await getDocs(collection(db, 'innovations_services'));
      const list = !snap.empty
        ? sanitizeInnovationsServicesList(
            snap.docs.map((d) => ({ ...d.data(), id: d.id }) as InnovationsServiceItem)
          )
        : [];
      try {
        localStorage.setItem(INNOVATIONS_SERVICES_STORAGE_KEY, JSON.stringify(list));
      } catch {}
      return list;
    } catch (err) {
      console.warn('Could not fetch innovations_services, using cache fallback:', err);
      try {
        const cachedRaw = localStorage.getItem(INNOVATIONS_SERVICES_STORAGE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed)) return sanitizeInnovationsServicesList(parsed);
        }
      } catch {}
      return [];
    }
  },

  subscribeInnovationsServices(
    callback: (services: InnovationsServiceItem[]) => void
  ): Unsubscribe {
    try {
      return onSnapshot(
        collection(db, 'innovations_services'),
        (snapshot) => {
          const list = !snapshot.empty
            ? sanitizeInnovationsServicesList(
                snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as InnovationsServiceItem)
              )
            : [];
          try {
            localStorage.setItem(INNOVATIONS_SERVICES_STORAGE_KEY, JSON.stringify(list));
          } catch {}
          callback(list);
        },
        (err) => {
          console.warn('Innovations services listener warning:', err);
          reportSnapshotIssue('innovations_services.subscribe', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async ensureInnovationsServicesSeeded(): Promise<InnovationsServiceItem[]> {
    const snap = await getDocs(collection(db, 'innovations_services'));
    if (!snap.empty) {
      return snap.docs
        .map((d) => ({ ...d.data(), id: d.id }) as InnovationsServiceItem)
        .sort((a, b) => (a.sortOrder ?? 999) - (b.sortOrder ?? 999));
    }
    return [];
  },

  async saveInnovationsService(
    input: Omit<InnovationsServiceItem, 'id'> & { id?: string }
  ): Promise<InnovationsServiceItem> {
    requireAuthUid('save innovations service');
    const id =
      (input.id && input.id.trim()) ||
      `svc-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const payload: InnovationsServiceItem = cleanFirestorePayload({
      id,
      title: (input.title || '').trim().slice(0, 120) || 'Untitled Service',
      tagline: (input.tagline || '').trim().slice(0, 160),
      description: (input.description || '').trim().slice(0, 1500),
      badgeText: (input.badgeText || '').trim().slice(0, 40),
      status: input.status || 'live',
      imageUrl: input.imageUrl ? String(input.imageUrl).slice(0, 450000) : undefined,
      ctaLabel: (input.ctaLabel || 'Open').trim().slice(0, 60),
      actionType: input.actionType || 'open_details',
      targetUrl: input.targetUrl ? input.targetUrl.trim().slice(0, 500) : undefined,
      isFeatured: Boolean(input.isFeatured),
      sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : 99,
      isActive: input.isActive !== false,
      createdAt: input.createdAt || nowIso,
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, 'innovations_services', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `innovations_services/${id}`);
    }
    return payload;
  },

  async deleteInnovationsService(id: string): Promise<void> {
    requireAuthUid('delete innovations service');
    try {
      const existingSnap = await getDocs(collection(db, 'innovations_services'));
      if (existingSnap.empty) {
        try {
          localStorage.setItem(INNOVATIONS_SERVICES_STORAGE_KEY, JSON.stringify([]));
        } catch {}
        return;
      }
      await deleteDoc(doc(db, 'innovations_services', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `innovations_services/${id}`);
    }
  },

  // ==========================================
  // SPORTECH NEWSROOM: CATEGORIES & ARTICLES CRUD
  // ==========================================
  async getNewsCategories(): Promise<NewsCategory[]> {
    try {
      const snap = await getDocs(collection(db, 'news_categories'));
      if (!snap.empty) {
        const list = sanitizeNewsCategories(
          snap.docs.map((d) => ({ ...d.data(), id: d.id }) as NewsCategory)
        );
        const resolved = isLegacySeededNewsCategories(list) ? DEFAULT_NEWS_CATEGORIES : list;
        try {
          localStorage.setItem(NEWS_CATEGORIES_STORAGE_KEY, JSON.stringify(resolved));
        } catch {}
        return resolved;
      }
      const cachedRaw = localStorage.getItem(NEWS_CATEGORIES_STORAGE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (Array.isArray(parsed)) {
          const clean = sanitizeNewsCategories(parsed);
          if (!isLegacySeededNewsCategories(clean) && clean.length > 0) return clean;
        }
      }
      return DEFAULT_NEWS_CATEGORIES;
    } catch (err) {
      console.warn('Could not fetch news_categories, using cache/defaults:', err);
      try {
        const cachedRaw = localStorage.getItem(NEWS_CATEGORIES_STORAGE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed)) {
            const clean = sanitizeNewsCategories(parsed);
            if (!isLegacySeededNewsCategories(clean) && clean.length > 0) return clean;
          }
        }
      } catch {}
      return DEFAULT_NEWS_CATEGORIES;
    }
  },

  subscribeNewsCategories(
    callback: (categories: NewsCategory[], isCloudSeeded: boolean) => void
  ): Unsubscribe {
    try {
      return onSnapshot(
        collection(db, 'news_categories'),
        (snapshot) => {
          if (!snapshot.empty) {
            const list = sanitizeNewsCategories(
              snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as NewsCategory)
            );
            const isLegacy = isLegacySeededNewsCategories(list);
            const resolved = isLegacy ? DEFAULT_NEWS_CATEGORIES : list;
            try {
              localStorage.setItem(NEWS_CATEGORIES_STORAGE_KEY, JSON.stringify(resolved));
            } catch {}
            callback(resolved, !isLegacy);
          } else {
            let fallback = DEFAULT_NEWS_CATEGORIES;
            try {
              const cachedRaw = localStorage.getItem(NEWS_CATEGORIES_STORAGE_KEY);
              if (cachedRaw) {
                const parsed = JSON.parse(cachedRaw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  const clean = sanitizeNewsCategories(parsed);
                  if (!isLegacySeededNewsCategories(clean) && clean.length > 0) {
                    fallback = clean;
                  }
                }
              }
            } catch {}
            callback(fallback, false);
          }
        },
        (err) => {
          console.warn('News categories listener warning:', err);
          reportSnapshotIssue('news_categories.subscribe', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async ensureNewsCategoriesSeeded(): Promise<NewsCategory[]> {
    const snap = await getDocs(collection(db, 'news_categories'));
    const existingList = sanitizeNewsCategories(
      snap.docs.map((d) => ({ ...d.data(), id: d.id }) as NewsCategory)
    );
    if (!snap.empty && !isLegacySeededNewsCategories(existingList)) {
      return existingList;
    }
    if (!snap.empty) {
      await Promise.all(
        snap.docs.map((d) => deleteDoc(doc(db, 'news_categories', d.id)))
      );
    }
    const nowIso = new Date().toISOString();
    await Promise.all(
      DEFAULT_NEWS_CATEGORIES.map((cat) =>
        setDoc(
          doc(db, 'news_categories', cat.id),
          cleanFirestorePayload({ ...cat, createdAt: nowIso, updatedAt: nowIso })
        )
      )
    );
    try {
      localStorage.setItem(NEWS_CATEGORIES_STORAGE_KEY, JSON.stringify(DEFAULT_NEWS_CATEGORIES));
    } catch {}
    return DEFAULT_NEWS_CATEGORIES;
  },

  async saveNewsCategory(
    input: Omit<NewsCategory, 'id' | 'slug'> & { id?: string; slug?: string }
  ): Promise<NewsCategory> {
    requireAuthUid('save news category');
    const id =
      (input.id && input.id.trim()) ||
      `news-cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const cleanName = (input.name || 'News Section').trim().slice(0, 60);
    const slug = (input.slug && input.slug.trim()) || slugifyNewsText(cleanName) || id;
    const nowIso = new Date().toISOString();

    const payload: NewsCategory = cleanFirestorePayload({
      id,
      name: cleanName,
      slug: slug.slice(0, 64),
      description: input.description ? input.description.trim().slice(0, 260) : undefined,
      sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : 99,
      isActive: input.isActive !== false,
      createdAt: input.createdAt || nowIso,
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, 'news_categories', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `news_categories/${id}`);
    }
    return payload;
  },

  async deleteNewsCategory(id: string): Promise<void> {
    requireAuthUid('delete news category');
    try {
      const existingSnap = await getDocs(collection(db, 'news_categories'));
      if (existingSnap.empty) {
        try {
          const cachedRaw = localStorage.getItem(NEWS_CATEGORIES_STORAGE_KEY);
          const base = cachedRaw ? (JSON.parse(cachedRaw) as NewsCategory[]) : DEFAULT_NEWS_CATEGORIES;
          const remaining = Array.isArray(base) ? base.filter((c) => c.id !== id) : [];
          localStorage.setItem(NEWS_CATEGORIES_STORAGE_KEY, JSON.stringify(remaining));
        } catch {}
        return;
      }
      await deleteDoc(doc(db, 'news_categories', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `news_categories/${id}`);
    }
  },

  async restoreDefaultNewsCategories(): Promise<NewsCategory[]> {
    requireAuthUid('restore default news categories');
    try {
      const snap = await getDocs(collection(db, 'news_categories'));
      const defaultIds = new Set(DEFAULT_NEWS_CATEGORIES.map((c) => c.id));
      await Promise.all(
        snap.docs
          .filter((d) => !defaultIds.has(d.id))
          .map((d) => deleteDoc(doc(db, 'news_categories', d.id)))
      );
      const nowIso = new Date().toISOString();
      await Promise.all(
        DEFAULT_NEWS_CATEGORIES.map((cat) =>
          setDoc(
            doc(db, 'news_categories', cat.id),
            cleanFirestorePayload({ ...cat, createdAt: nowIso, updatedAt: nowIso })
          )
        )
      );
      try {
        localStorage.setItem(NEWS_CATEGORIES_STORAGE_KEY, JSON.stringify(DEFAULT_NEWS_CATEGORIES));
      } catch {}
      return DEFAULT_NEWS_CATEGORIES;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'news_categories');
    }
  },

  async getNewsArticles(includeDrafts = false): Promise<NewsArticle[]> {
    try {
      const ref = includeDrafts
        ? collection(db, 'news_articles')
        : query(collection(db, 'news_articles'), where('publicationStatus', '==', 'published'));
      const snap = await getDocs(ref);
      const list = !snap.empty
        ? sanitizeNewsArticles(
            snap.docs.map((d) => ({ ...d.data(), id: d.id }) as NewsArticle)
          )
        : [];
      try {
        if (includeDrafts) {
          localStorage.setItem(NEWS_ARTICLES_STORAGE_KEY, JSON.stringify(list));
        }
      } catch {}
      return list;
    } catch (err) {
      console.warn('Could not fetch news_articles, using cache fallback:', err);
      try {
        const cachedRaw = localStorage.getItem(NEWS_ARTICLES_STORAGE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed)) {
            const clean = sanitizeNewsArticles(parsed);
            return includeDrafts ? clean : clean.filter((a) => a.publicationStatus === 'published');
          }
        }
      } catch {}
      return [];
    }
  },

  subscribeNewsArticles(
    includeDrafts: boolean,
    callback: (articles: NewsArticle[], isCloudSeeded: boolean) => void
  ): Unsubscribe {
    try {
      const ref = includeDrafts
        ? collection(db, 'news_articles')
        : query(collection(db, 'news_articles'), where('publicationStatus', '==', 'published'));
      return onSnapshot(
        ref,
        (snapshot) => {
          const list = !snapshot.empty
            ? sanitizeNewsArticles(
                snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as NewsArticle)
              )
            : [];
          try {
            if (includeDrafts) {
              localStorage.setItem(NEWS_ARTICLES_STORAGE_KEY, JSON.stringify(list));
            }
          } catch {}
          callback(list, !snapshot.empty);
        },
        (err) => {
          console.warn('News articles listener warning:', err);
          reportSnapshotIssue('news_articles.subscribe', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async ensureNewsArticlesSeeded(): Promise<NewsArticle[]> {
    const snap = await getDocs(collection(db, 'news_articles'));
    if (!snap.empty) {
      return sanitizeNewsArticles(
        snap.docs.map((d) => ({ ...d.data(), id: d.id }) as NewsArticle)
      );
    }
    return [];
  },

  async saveNewsArticle(
    input: Omit<NewsArticle, 'id' | 'slug'> & { id?: string; slug?: string }
  ): Promise<NewsArticle> {
    requireAuthUid('save news article');
    const id =
      (input.id && input.id.trim()) ||
      `news-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const cleanTitle = (input.title || '').trim().slice(0, 180) || 'Untitled Article';
    const slug = (input.slug && input.slug.trim()) || slugifyNewsText(cleanTitle) || id;
    const nowIso = new Date().toISOString();
    const cleanHighlights = Array.isArray(input.highlights)
      ? input.highlights
          .map((h) => String(h || '').trim().slice(0, 200))
          .filter(Boolean)
          .slice(0, 8)
      : undefined;

    const cleanBody = (input.body || '').trim().slice(0, 12000);
    const cleanSummary = (input.summary || '').trim().slice(0, 500);

    const resolvedCategory = resolveNewsSectionCategory(
      input.categoryId,
      input.categoryName,
      input.templateType
    );

    const payload: NewsArticle = cleanFirestorePayload({
      id,
      title: cleanTitle,
      slug: slug.slice(0, 80),
      templateType: input.templateType || 'press_release',
      categoryId: resolvedCategory.categoryId,
      categoryName: resolvedCategory.categoryName,
      eyebrow: input.eyebrow ? input.eyebrow.trim().slice(0, 80) : undefined,
      summary: cleanSummary,
      body: cleanBody,
      pullQuote: input.pullQuote ? input.pullQuote.trim().slice(0, 400) : undefined,
      highlights: cleanHighlights && cleanHighlights.length > 0 ? cleanHighlights : undefined,
      coverImageUrl: input.coverImageUrl ? String(input.coverImageUrl).slice(0, 450000) : undefined,
      imageCaption: input.imageCaption ? input.imageCaption.trim().slice(0, 240) : undefined,
      authorName: (input.authorName || '').trim().slice(0, 80),
      authorRole: input.authorRole ? input.authorRole.trim().slice(0, 100) : undefined,
      readTimeMinutes:
        Number.isFinite(Number(input.readTimeMinutes)) && Number(input.readTimeMinutes) >= 1
          ? Math.min(30, Math.round(Number(input.readTimeMinutes)))
          : estimateReadTimeMinutes(cleanBody, cleanSummary),
      publishedAtLabel:
        (input.publishedAtLabel || '').trim().slice(0, 40) ||
        new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: '2-digit',
          year: 'numeric',
        }),
      targetPlatform: input.targetPlatform || 'education',
      ctaLabel: input.ctaLabel ? input.ctaLabel.trim().slice(0, 60) : undefined,
      externalUrl: input.externalUrl ? input.externalUrl.trim().slice(0, 400) : undefined,
      isFeatured: Boolean(input.isFeatured),
      isBreaking: Boolean(input.isBreaking),
      publicationStatus: input.publicationStatus === 'draft' ? 'draft' : 'published',
      sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : 99,
      createdBy: input.createdBy ? String(input.createdBy).slice(0, 128) : undefined,
      createdAt: input.createdAt || nowIso,
      updatedAt: nowIso,
    });

    const approxBytes = JSON.stringify(payload).length;
    if (approxBytes > 900000) {
      throw new Error(
        'This article exceeds the ~900 KB size limit. Please upload a smaller cover photo.'
      );
    }

    try {
      await setDoc(doc(db, 'news_articles', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `news_articles/${id}`);
    }
    return payload;
  },

  async deleteNewsArticle(id: string): Promise<void> {
    requireAuthUid('delete news article');
    try {
      const existingSnap = await getDocs(collection(db, 'news_articles'));
      if (existingSnap.empty) {
        try {
          localStorage.setItem(NEWS_ARTICLES_STORAGE_KEY, JSON.stringify([]));
        } catch {}
        return;
      }
      await deleteDoc(doc(db, 'news_articles', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `news_articles/${id}`);
    }
  },

  async restoreDefaultNewsArticles(): Promise<NewsArticle[]> {
    requireAuthUid('clear news articles');
    try {
      const snap = await getDocs(collection(db, 'news_articles'));
      await Promise.all(snap.docs.map((d) => deleteDoc(doc(db, 'news_articles', d.id))));
      try {
        localStorage.setItem(NEWS_ARTICLES_STORAGE_KEY, JSON.stringify([]));
      } catch {}
      return [];
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'news_articles');
    }
  },

  // ==========================================
  // SPORTECH COMPANY PORTAL: SUB-TABS & ENTRIES CRUD (SUPER ADMIN)
  // ==========================================
  async getCompanyCategories(): Promise<CompanyCategory[]> {
    try {
      const snap = await getDocs(collection(db, 'company_categories'));
      if (!snap.empty) {
        const list = sanitizeCompanyCategories(
          snap.docs.map((d) => ({ ...d.data(), id: d.id }) as CompanyCategory)
        );
        try {
          localStorage.setItem(COMPANY_CATEGORIES_STORAGE_KEY, JSON.stringify(list));
        } catch {}
        return list;
      }
      const cachedRaw = localStorage.getItem(COMPANY_CATEGORIES_STORAGE_KEY);
      if (cachedRaw) {
        const parsed = JSON.parse(cachedRaw);
        if (Array.isArray(parsed) && parsed.length > 0) return sanitizeCompanyCategories(parsed);
      }
      return DEFAULT_COMPANY_CATEGORIES;
    } catch (err) {
      console.warn('Could not fetch company_categories, using cache/defaults:', err);
      try {
        const cachedRaw = localStorage.getItem(COMPANY_CATEGORIES_STORAGE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed) && parsed.length > 0) return sanitizeCompanyCategories(parsed);
        }
      } catch {}
      return DEFAULT_COMPANY_CATEGORIES;
    }
  },

  subscribeCompanyCategories(
    callback: (categories: CompanyCategory[], isCloudSeeded: boolean) => void
  ): Unsubscribe {
    try {
      return onSnapshot(
        collection(db, 'company_categories'),
        (snapshot) => {
          if (!snapshot.empty) {
            const list = sanitizeCompanyCategories(
              snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as CompanyCategory)
            );
            try {
              localStorage.setItem(COMPANY_CATEGORIES_STORAGE_KEY, JSON.stringify(list));
            } catch {}
            callback(list, true);
          } else {
            let fallback = DEFAULT_COMPANY_CATEGORIES;
            try {
              const cachedRaw = localStorage.getItem(COMPANY_CATEGORIES_STORAGE_KEY);
              if (cachedRaw) {
                const parsed = JSON.parse(cachedRaw);
                if (Array.isArray(parsed) && parsed.length > 0) {
                  fallback = sanitizeCompanyCategories(parsed);
                }
              }
            } catch {}
            callback(fallback, false);
          }
        },
        (err) => {
          console.warn('Company categories listener warning:', err);
          reportSnapshotIssue('company_categories.subscribe', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async ensureCompanyCategoriesSeeded(): Promise<CompanyCategory[]> {
    const snap = await getDocs(collection(db, 'company_categories'));
    if (!snap.empty) {
      return sanitizeCompanyCategories(
        snap.docs.map((d) => ({ ...d.data(), id: d.id }) as CompanyCategory)
      );
    }
    const nowIso = new Date().toISOString();
    await Promise.all(
      DEFAULT_COMPANY_CATEGORIES.map((cat) =>
        setDoc(
          doc(db, 'company_categories', cat.id),
          cleanFirestorePayload({ ...cat, createdAt: nowIso, updatedAt: nowIso })
        )
      )
    );
    try {
      localStorage.setItem(COMPANY_CATEGORIES_STORAGE_KEY, JSON.stringify(DEFAULT_COMPANY_CATEGORIES));
    } catch {}
    return DEFAULT_COMPANY_CATEGORIES;
  },

  async saveCompanyCategory(
    input: Omit<CompanyCategory, 'id' | 'slug'> & { id?: string; slug?: string }
  ): Promise<CompanyCategory> {
    requireAuthUid('save company portal category');
    const id =
      (input.id && input.id.trim()) ||
      `cmp-cat-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const cleanName = (input.name || 'Company Section').trim().slice(0, 80);
    const slug = (input.slug && input.slug.trim()) || slugifyCompanyText(cleanName) || id;
    const nowIso = new Date().toISOString();

    const payload: CompanyCategory = cleanFirestorePayload({
      id,
      name: cleanName,
      slug: slug.slice(0, 64),
      eyebrow: input.eyebrow ? input.eyebrow.trim().slice(0, 80) : undefined,
      headline: input.headline ? input.headline.trim().slice(0, 160) : undefined,
      description: input.description ? input.description.trim().slice(0, 400) : undefined,
      sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : 99,
      isActive: input.isActive !== false,
      createdAt: input.createdAt || nowIso,
      updatedAt: nowIso,
    });

    try {
      await setDoc(doc(db, 'company_categories', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `company_categories/${id}`);
    }
    return payload;
  },

  async deleteCompanyCategory(id: string): Promise<void> {
    requireAuthUid('delete company portal category');
    try {
      const existingSnap = await getDocs(collection(db, 'company_categories'));
      if (existingSnap.empty) {
        try {
          const cachedRaw = localStorage.getItem(COMPANY_CATEGORIES_STORAGE_KEY);
          const base = cachedRaw ? (JSON.parse(cachedRaw) as CompanyCategory[]) : DEFAULT_COMPANY_CATEGORIES;
          const remaining = Array.isArray(base) ? base.filter((c) => c.id !== id) : [];
          localStorage.setItem(COMPANY_CATEGORIES_STORAGE_KEY, JSON.stringify(remaining));
        } catch {}
        return;
      }
      await deleteDoc(doc(db, 'company_categories', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `company_categories/${id}`);
    }
  },

  async restoreDefaultCompanyCategories(): Promise<CompanyCategory[]> {
    requireAuthUid('restore default company portal categories');
    try {
      const snap = await getDocs(collection(db, 'company_categories'));
      const defaultIds = new Set(DEFAULT_COMPANY_CATEGORIES.map((c) => c.id));
      await Promise.all(
        snap.docs
          .filter((d) => !defaultIds.has(d.id))
          .map((d) => deleteDoc(doc(db, 'company_categories', d.id)))
      );
      const nowIso = new Date().toISOString();
      await Promise.all(
        DEFAULT_COMPANY_CATEGORIES.map((cat) =>
          setDoc(
            doc(db, 'company_categories', cat.id),
            cleanFirestorePayload({ ...cat, createdAt: nowIso, updatedAt: nowIso })
          )
        )
      );
      try {
        localStorage.setItem(COMPANY_CATEGORIES_STORAGE_KEY, JSON.stringify(DEFAULT_COMPANY_CATEGORIES));
      } catch {}
      return DEFAULT_COMPANY_CATEGORIES;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'company_categories');
    }
  },

  async getCompanyEntries(includeDrafts = false): Promise<CompanyEntry[]> {
    try {
      const ref = includeDrafts
        ? collection(db, 'company_entries')
        : query(collection(db, 'company_entries'), where('publicationStatus', '==', 'published'));
      const snap = await getDocs(ref);
      const list = !snap.empty
        ? sanitizeCompanyEntries(
            snap.docs.map((d) => ({ ...d.data(), id: d.id }) as CompanyEntry)
          )
        : [];
      try {
        if (includeDrafts) {
          localStorage.setItem(COMPANY_ENTRIES_STORAGE_KEY, JSON.stringify(list));
        }
      } catch {}
      return list;
    } catch (err) {
      console.warn('Could not fetch company_entries, using cache fallback:', err);
      try {
        const cachedRaw = localStorage.getItem(COMPANY_ENTRIES_STORAGE_KEY);
        if (cachedRaw) {
          const parsed = JSON.parse(cachedRaw);
          if (Array.isArray(parsed)) {
            const clean = sanitizeCompanyEntries(parsed);
            return includeDrafts ? clean : clean.filter((e) => e.publicationStatus === 'published');
          }
        }
      } catch {}
      return [];
    }
  },

  subscribeCompanyEntries(
    includeDrafts: boolean,
    callback: (entries: CompanyEntry[], isCloudSeeded: boolean) => void
  ): Unsubscribe {
    try {
      const ref = includeDrafts
        ? collection(db, 'company_entries')
        : query(collection(db, 'company_entries'), where('publicationStatus', '==', 'published'));
      return onSnapshot(
        ref,
        (snapshot) => {
          const list = !snapshot.empty
            ? sanitizeCompanyEntries(
                snapshot.docs.map((d) => ({ ...d.data(), id: d.id }) as CompanyEntry)
              )
            : [];
          try {
            if (includeDrafts) {
              localStorage.setItem(COMPANY_ENTRIES_STORAGE_KEY, JSON.stringify(list));
            }
          } catch {}
          callback(list, !snapshot.empty);
        },
        (err) => {
          console.warn('Company entries listener warning:', err);
          reportSnapshotIssue('company_entries.subscribe', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async ensureCompanyEntriesSeeded(): Promise<CompanyEntry[]> {
    const snap = await getDocs(collection(db, 'company_entries'));
    if (!snap.empty) {
      return sanitizeCompanyEntries(
        snap.docs.map((d) => ({ ...d.data(), id: d.id }) as CompanyEntry)
      );
    }
    return [];
  },

  async saveCompanyEntry(
    input: Omit<CompanyEntry, 'id'> & { id?: string }
  ): Promise<CompanyEntry> {
    requireAuthUid('save company portal entry');
    const id =
      (input.id && input.id.trim()) ||
      `cmp-ent-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const cleanHighlights = Array.isArray(input.highlights)
      ? input.highlights
          .map((h) => String(h || '').trim().slice(0, 220))
          .filter(Boolean)
          .slice(0, 12)
      : undefined;

    const payload: CompanyEntry = cleanFirestorePayload({
      id,
      categoryId: (input.categoryId || 'cmp-cat-about-story').trim().slice(0, 64),
      categoryName: (input.categoryName || 'About Us / Our Story').trim().slice(0, 80),
      categorySlug: (input.categorySlug || 'about-us-our-story').trim().slice(0, 64),
      title: (input.title || '').trim().slice(0, 160) || 'Untitled Entry',
      subtitle: input.subtitle ? input.subtitle.trim().slice(0, 160) : undefined,
      badgeLabel: input.badgeLabel ? input.badgeLabel.trim().slice(0, 60) : undefined,
      metaText: input.metaText ? input.metaText.trim().slice(0, 120) : undefined,
      summary: (input.summary || '').trim().slice(0, 500),
      body: (input.body || '').trim().slice(0, 8000),
      highlights: cleanHighlights && cleanHighlights.length > 0 ? cleanHighlights : undefined,
      imageUrl: input.imageUrl ? String(input.imageUrl).slice(0, 450000) : undefined,
      contactEmail: input.contactEmail ? input.contactEmail.trim().slice(0, 120) : undefined,
      contactPhone: input.contactPhone ? input.contactPhone.trim().slice(0, 60) : undefined,
      locationLabel: input.locationLabel ? input.locationLabel.trim().slice(0, 180) : undefined,
      ctaLabel: input.ctaLabel ? input.ctaLabel.trim().slice(0, 60) : undefined,
      actionType: input.actionType || 'none',
      actionUrl: input.actionUrl ? input.actionUrl.trim().slice(0, 400) : undefined,
      isFeatured: Boolean(input.isFeatured),
      publicationStatus: input.publicationStatus === 'draft' ? 'draft' : 'published',
      sortOrder: Number.isFinite(Number(input.sortOrder)) ? Number(input.sortOrder) : 99,
      createdBy: input.createdBy ? String(input.createdBy).slice(0, 128) : undefined,
      createdAt: input.createdAt || nowIso,
      updatedAt: nowIso,
    });

    const approxBytes = JSON.stringify(payload).length;
    if (approxBytes > 900000) {
      throw new Error(
        'This Company entry exceeds the ~900 KB size limit. Please upload a smaller image.'
      );
    }

    try {
      await setDoc(doc(db, 'company_entries', id), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `company_entries/${id}`);
    }
    return payload;
  },

  async deleteCompanyEntry(id: string): Promise<void> {
    requireAuthUid('delete company portal entry');
    try {
      const existingSnap = await getDocs(collection(db, 'company_entries'));
      if (existingSnap.empty) {
        try {
          localStorage.setItem(COMPANY_ENTRIES_STORAGE_KEY, JSON.stringify([]));
        } catch {}
        return;
      }
      await deleteDoc(doc(db, 'company_entries', id));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `company_entries/${id}`);
    }
  },

  async restoreDefaultCompanyEntries(): Promise<CompanyEntry[]> {
    requireAuthUid('clear company portal entries');
    try {
      const snap = await getDocs(collection(db, 'company_entries'));
      await Promise.all(snap.docs.map((d) => deleteDoc(doc(db, 'company_entries', d.id))));
      try {
        localStorage.setItem(COMPANY_ENTRIES_STORAGE_KEY, JSON.stringify([]));
      } catch {}
      return [];
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'company_entries');
    }
  },

  // ==========================================
  // AUTHORITATIVE GLOBAL & ACADEMY BRANDING (Logos, Titles, Slogans)
  // ==========================================
  async getSiteBranding(): Promise<Partial<BrandingConfig>> {
    const remoteMap: Partial<BrandingConfig> = {};
    try {
      let snapshot;
      try {
        snapshot = await getDocsFromServer(collection(db, 'site_branding'));
      } catch {
        snapshot = await getDocs(collection(db, 'site_branding'));
      }
      snapshot.docs.forEach((d) => {
        if (!isValidBrandingKey(d.id)) return;
        const data = d.data() as Partial<ServiceBranding>;
        remoteMap[d.id] = normalizeBrandingEntry(d.id, data);
      });
      applyRemoteBrandingSnapshot(remoteMap);
      return remoteMap;
    } catch (err) {
      console.warn('Could not fetch site_branding, using local cache:', err);
      return remoteMap;
    }
  },

  subscribeSiteBranding(
    callback: (remoteMap: Partial<BrandingConfig>, mergedConfig: BrandingConfig) => void
  ): Unsubscribe {
    try {
      return onSnapshot(
        collection(db, 'site_branding'),
        (snapshot) => {
          const remoteMap: Partial<BrandingConfig> = {};
          snapshot.docs.forEach((d) => {
            if (!isValidBrandingKey(d.id)) return;
            const data = d.data() as Partial<ServiceBranding>;
            remoteMap[d.id] = normalizeBrandingEntry(d.id, data);
          });
          const merged = applyRemoteBrandingSnapshot(remoteMap);
          callback(remoteMap, merged);
        },
        (err) => {
          console.warn('Site branding live listener warning:', err);
          reportSnapshotIssue('site_branding.subscribe', err);
        }
      );
    } catch {
      return () => {};
    }
  },

  async saveSiteBrandingEntry(
    key: string,
    entry: ServiceBranding,
    updatedBy?: string
  ): Promise<ServiceBranding> {
    requireAuthUid('save site branding');
    if (!isValidBrandingKey(key)) {
      throw new Error(`Invalid branding target key: ${key}`);
    }

    const normalized = normalizeBrandingEntry(key, entry);
    if (normalized.logoUrl.length > 450000) {
      throw new Error(
        'Logo image exceeds the 450 KB limit. Please upload a smaller image or provide an image URL.'
      );
    }

    const nowIso = new Date().toISOString();
    const payload = cleanFirestorePayload({
      id: key,
      logoUrl: normalized.logoUrl || DEFAULT_BRANDING[key]?.logoUrl || '/assets/sportech_coach_logo.svg',
      mainTitle: normalized.mainTitle || DEFAULT_BRANDING[key]?.mainTitle || 'SPORTECH',
      serviceText: normalized.serviceText || DEFAULT_BRANDING[key]?.serviceText || 'EDUCATION',
      slogan: normalized.slogan || DEFAULT_BRANDING[key]?.slogan || '“Lets Transform Players Together”',
      objectFit: normalized.objectFit || 'contain',
      logoScale: clampLogoScale(normalized.logoScale, 1),
      offsetX: clampLogoOffset(normalized.offsetX, 0),
      offsetY: clampLogoOffset(normalized.offsetY, 0),
      ...(typeof normalized.darkInvert === 'boolean' ? { darkInvert: normalized.darkInvert } : {}),
      updatedAt: nowIso,
      updatedBy: updatedBy ? String(updatedBy).slice(0, 128) : undefined,
    });

    try {
      await setDoc(doc(db, 'site_branding', key), payload);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `site_branding/${key}`);
    }

    const savedEntry = normalizeBrandingEntry(key, payload);
    markCloudBrandingMigrated();
    saveCustomBranding({ [key]: savedEntry });
    return savedEntry;
  },

  async deleteSiteBrandingEntry(key: string): Promise<void> {
    requireAuthUid('reset site branding');
    if (!isValidBrandingKey(key)) {
      throw new Error(`Invalid branding target key: ${key}`);
    }

    try {
      await deleteDoc(doc(db, 'site_branding', key));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `site_branding/${key}`);
    }

    markCloudBrandingMigrated();
    resetCustomBranding(key);
  },

  // ==========================================
  // AUTHORITATIVE CERTIFICATE REGISTRY & QR VERIFICATION
  // ==========================================
  async issueOrGetCanonicalCertificate(input: {
    course: Course;
    userId: string;
    recipientName: string;
    completedUnitsCount?: number;
    totalUnitsCount?: number;
    approvedScorePercent?: number | null;
    approvedGradeLetter?: string | null;
    issuedAtIso?: string;
    issuedBy?: 'system_completion' | 'admin';
    issuedByUid?: string;
  }): Promise<{ certificate: IssuedCertificate; alreadyExisted: boolean }> {
    const verifiedUserId =
      input.issuedBy === 'admin'
        ? (requireAuthUid('issue certificate as admin'), input.userId)
        : assertAuthenticatedUidMatch(auth.currentUser?.uid, input.userId, 'issue certificate');
    const { course } = input;
    const verificationId = buildCertificateVerificationId(course.serviceId, verifiedUserId, course.id);
    const certRef = doc(db, 'certificates', verificationId);

    // 1. Always look up canonical record first so a learner can NEVER create a duplicate
    try {
      let existingSnap;
      try {
        existingSnap = await getDocFromServer(certRef);
      } catch {
        existingSnap = await getDoc(certRef);
      }
      if (existingSnap.exists()) {
        const existingCert = {
          ...existingSnap.data(),
          id: existingSnap.id,
        } as IssuedCertificate;
        return { certificate: existingCert, alreadyExisted: true };
      }
    } catch {
      // Proceed to create if document does not exist or offline read missed
    }

    const issuedAt = (input.issuedAtIso || new Date().toISOString()).slice(0, 64);
    const cleanRecipient =
      (input.recipientName || 'Sportech Scholar').trim().slice(0, 120) || 'Sportech Scholar';
    const securityFingerprint = computeCertificateSecurityFingerprint({
      verificationId,
      userId: verifiedUserId,
      courseId: course.id,
      serviceId: course.serviceId,
      recipientName: cleanRecipient,
      issuedAt,
    });

    const newCert: IssuedCertificate = cleanFirestorePayload({
      id: verificationId,
      verificationId,
      userId: verifiedUserId,
      recipientName: cleanRecipient,
      courseId: course.id,
      courseTitle: (course.title || 'Sportech Course').trim().slice(0, 200),
      serviceId: course.serviceId,
      category: course.category ? course.category.trim().slice(0, 100) : undefined,
      subcategory: course.subcategory ? course.subcategory.trim().slice(0, 120) : undefined,
      sportId: course.sportId ? course.sportId.trim().slice(0, 64) : undefined,
      level: course.level ? String(course.level).slice(0, 40) : undefined,
      duration: course.duration ? course.duration.trim().slice(0, 60) : undefined,
      instructorName: course.instructorName ? course.instructorName.trim().slice(0, 120) : undefined,
      instructorRole: course.instructorRole ? course.instructorRole.trim().slice(0, 120) : undefined,
      completedUnitsCount:
        typeof input.completedUnitsCount === 'number' && Number.isFinite(input.completedUnitsCount)
          ? Math.max(0, Math.min(500, Math.round(input.completedUnitsCount)))
          : undefined,
      totalUnitsCount:
        typeof input.totalUnitsCount === 'number' && Number.isFinite(input.totalUnitsCount)
          ? Math.max(0, Math.min(500, Math.round(input.totalUnitsCount)))
          : undefined,
      approvedScorePercent:
        typeof input.approvedScorePercent === 'number' && Number.isFinite(input.approvedScorePercent)
          ? Math.max(0, Math.min(100, Number(input.approvedScorePercent.toFixed(1))))
          : undefined,
      approvedGradeLetter: input.approvedGradeLetter
        ? String(input.approvedGradeLetter).trim().slice(0, 8)
        : undefined,
      status: 'active',
      issuedAt,
      issuedBy: input.issuedBy || 'system_completion',
      issuedByUid: input.issuedByUid ? input.issuedByUid.slice(0, 128) : undefined,
      securityFingerprint,
      updatedAt: new Date().toISOString(),
    });

    try {
      await setDoc(certRef, newCert);
      return { certificate: newCert, alreadyExisted: false };
    } catch (err) {
      // Handle race condition cleanly if canonical doc was created simultaneously
      try {
        const retrySnap = await getDoc(certRef);
        if (retrySnap.exists()) {
          return {
            certificate: { ...retrySnap.data(), id: retrySnap.id } as IssuedCertificate,
            alreadyExisted: true,
          };
        }
      } catch {
        // Fall through to structured Firestore error handler
      }
      handleFirestoreError(err, OperationType.CREATE, `certificates/${verificationId}`);
    }
  },

  /**
   * The certificate of one finished module. The database makes it from its own records, and refuses when something in the
   * module is still to do. Asking again gives the same certificate.
   */
  async requestModuleCertificate(courseId: string, moduleId: string): Promise<IssuedCertificate> {
    requireAuthUid('ask for a module certificate');
    const row = await callFunction<Record<string, unknown> | Record<string, unknown>[]>('issue_module_certificate', { p_course_id: courseId, p_module_id: moduleId });
    const one = Array.isArray(row) ? row[0] : row;
    return fromRow<IssuedCertificate>(resolveCollection(['certificates']).spec, one);
  },

  async verifyCertificateById(
    rawInput: string,
    verifierType: CertificateVerificationLog['verifierType'] = 'manual_id'
  ): Promise<CertificateVerificationResult> {
    const cleanId = normalizeCertificateId(rawInput);

    if (!cleanId || !isValidCertificateIdFormat(cleanId)) {
      return {
        status: 'invalid_format',
        certificate: null,
        checkedId: cleanId || (rawInput || '').trim(),
        integrityValid: false,
        message:
          'Invalid Certificate ID format. Authentic Sportech Education credentials follow the SPT-XXX-XXXXXXXX-XXXXXXXX pattern.',
      };
    }

    const certRef = doc(db, 'certificates', cleanId);
    let snap;
    try {
      try {
        snap = await getDocFromServer(certRef);
      } catch {
        snap = await getDoc(certRef);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `certificates/${cleanId}`);
    }

    if (!snap.exists()) {
      return {
        status: 'not_found',
        certificate: null,
        checkedId: cleanId,
        integrityValid: false,
        message:
          'No certificate matching this ID exists in the official Sportech Education records. It may be forged, unissued, or typed incorrectly.',
      };
    }

    const cert = { ...snap.data(), id: snap.id } as IssuedCertificate;
    const expectedCanonicalId = buildCertificateVerificationId(
      cert.serviceId,
      cert.userId,
      cert.courseId
    );
    const expectedFingerprint = computeCertificateSecurityFingerprint({
      verificationId: cert.verificationId,
      userId: cert.userId,
      courseId: cert.courseId,
      serviceId: cert.serviceId,
      recipientName: cert.recipientName,
      issuedAt: cert.issuedAt,
    });

    // A module certificate can only be made by the database itself, so finding it under its random number is the proof.
    const integrityValid =
      cert.id === cleanId &&
      cert.verificationId === cleanId &&
      (Boolean(cert.moduleId) || (expectedCanonicalId === cleanId && cert.securityFingerprint === expectedFingerprint));

    if (!integrityValid) {
      return {
        status: 'tampered',
        certificate: cert,
        checkedId: cleanId,
        integrityValid: false,
        message:
          'Security checksum mismatch detected. This record failed Sportech anti-tamper verification.',
      };
    }

    // Best-effort immutable verification audit log (non-blocking)
    try {
      const logId = `ver_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const logPayload: CertificateVerificationLog = {
        id: logId,
        certId: cleanId,
        verifiedAt: new Date().toISOString(),
        outcome: cert.status === 'revoked' ? 'revoked' : 'active',
        verifierType,
      };
      void setDoc(doc(db, 'certificates', cleanId, 'verifications', logId), logPayload).catch(() => {});
    } catch {
      // Ignore audit log write failure so public verification never breaks
    }

    if (cert.status === 'revoked') {
      return {
        status: 'revoked',
        certificate: cert,
        checkedId: cleanId,
        integrityValid: true,
        message:
          cert.revokedReason ||
          'This credential has been officially revoked by Sportech Education Administration.',
      };
    }

    return {
      status: 'valid',
      certificate: cert,
      checkedId: cleanId,
      integrityValid: true,
      message:
        'Authentic & active credential confirmed in the official Sportech Education registry.',
    };
  },

  async getUserCertificates(userId: string): Promise<IssuedCertificate[]> {
    const authUid = auth.currentUser?.uid;
    if (!authUid || authUid !== userId) return [];
    try {
      const q = query(collection(db, 'certificates'), where('userId', '==', authUid));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => ({ ...d.data(), id: d.id }) as IssuedCertificate)
        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
    } catch (err) {
      console.warn('Could not fetch user certificates:', err);
      return [];
    }
  },

  async getAllCertificates(): Promise<IssuedCertificate[]> {
    requireAuthUid('list all certificates');
    try {
      const snap = await getDocs(collection(db, 'certificates'));
      return snap.docs
        .map((d) => ({ ...d.data(), id: d.id }) as IssuedCertificate)
        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'certificates');
    }
  },

  async getCertificateVerificationLogs(certId: string): Promise<CertificateVerificationLog[]> {
    if (!certId) return [];
    try {
      const snap = await getDocs(collection(db, 'certificates', certId, 'verifications'));
      return snap.docs
        .map((d) => ({ ...d.data(), id: d.id }) as CertificateVerificationLog)
        .sort((a, b) => (b.verifiedAt || '').localeCompare(a.verifiedAt || ''));
    } catch (err) {
      console.warn('Could not fetch certificate verification logs:', err);
      return [];
    }
  },

  async revokeCertificate(
    certId: string,
    adminInfo: { uid: string; name: string },
    reason: string
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, adminInfo.uid, 'revoke certificate');
    const nowIso = new Date().toISOString();
    const cleanReason =
      reason.trim().slice(0, 500) ||
      'Revoked by Sportech Education Administration following credential audit.';
    try {
      await updateDoc(
        doc(db, 'certificates', certId),
        cleanFirestorePayload({
          status: 'revoked',
          revokedAt: nowIso,
          revokedByUid: verifiedUid.slice(0, 128),
          revokedByName: adminInfo.name.slice(0, 120),
          revokedReason: cleanReason,
          updatedAt: nowIso,
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `certificates/${certId}`);
    }
  },

  async reinstateCertificate(certId: string): Promise<void> {
    requireAuthUid('reinstate certificate');
    const nowIso = new Date().toISOString();
    try {
      await updateDoc(
        doc(db, 'certificates', certId),
        cleanFirestorePayload({
          status: 'active',
          reinstatedAt: nowIso,
          updatedAt: nowIso,
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `certificates/${certId}`);
    }
  },

  async issueOrGetCanonicalTranscript(
    draft: IssuedTranscript
  ): Promise<{ transcript: IssuedTranscript; alreadyExisted: boolean }> {
    const verifiedUserId =
      draft.issuedBy === 'admin'
        ? (requireAuthUid('issue transcript as admin'), draft.userId)
        : assertAuthenticatedUidMatch(auth.currentUser?.uid, draft.userId, 'issue transcript');
    const verificationId = draft.verificationId;
    const trnRef = doc(db, 'transcripts', verificationId);

    try {
      let existingSnap;
      try {
        existingSnap = await getDocFromServer(trnRef);
      } catch {
        existingSnap = await getDoc(trnRef);
      }
      if (existingSnap.exists()) {
        return {
          transcript: { ...existingSnap.data(), id: existingSnap.id } as IssuedTranscript,
          alreadyExisted: true,
        };
      }
    } catch {
      // Proceed to canonical creation
    }

    const cleanStudentName = (draft.studentName || 'Sportech Scholar').trim().slice(0, 120);
    const issuedAt = draft.issuedAt || new Date().toISOString();
    const securityFingerprint = computeTranscriptSecurityFingerprint({
      verificationId,
      userId: verifiedUserId,
      transcriptType: draft.transcriptType,
      studentName: cleanStudentName,
      issuedAt,
      cgpa: draft.cgpa,
      courses: draft.courses,
    });

    const payload: IssuedTranscript = cleanFirestorePayload({
      ...draft,
      id: verificationId,
      verificationId,
      userId: verifiedUserId,
      studentName: cleanStudentName,
      status: 'active',
      issuedAt,
      issuedBy: draft.issuedBy || 'system_transcript',
      issuedByUid: auth.currentUser?.uid || draft.issuedByUid || verifiedUserId,
      securityFingerprint,
    });

    try {
      await setDoc(trnRef, payload);
      return { transcript: payload, alreadyExisted: false };
    } catch (err) {
      try {
        const retrySnap = await getDocFromServer(trnRef);
        if (retrySnap.exists()) {
          return {
            transcript: { ...retrySnap.data(), id: retrySnap.id } as IssuedTranscript,
            alreadyExisted: true,
          };
        }
      } catch {
        // Fall through
      }
      handleFirestoreError(err, OperationType.CREATE, `transcripts/${verificationId}`);
    }
  },

  async verifyTranscriptById(
    rawInput: string,
    verifierType: TranscriptVerificationLog['verifierType'] = 'manual_id'
  ): Promise<TranscriptVerificationResult> {
    const cleanId = normalizeTranscriptId(rawInput);

    if (!cleanId || !isValidTranscriptIdFormat(cleanId)) {
      return {
        status: 'invalid_format',
        transcript: null,
        checkedId: cleanId || (rawInput || '').trim(),
        integrityValid: false,
        message:
          'Invalid Transcript ID format. Authentic Sportech transcripts follow SPT-TRN-(PRT|FUL)-XXXXXXXX-XXXXXXXX.',
      };
    }

    const trnRef = doc(db, 'transcripts', cleanId);
    let snap;
    try {
      try {
        snap = await getDocFromServer(trnRef);
      } catch {
        snap = await getDoc(trnRef);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `transcripts/${cleanId}`);
    }

    if (!snap.exists()) {
      return {
        status: 'not_found',
        transcript: null,
        checkedId: cleanId,
        integrityValid: false,
        message:
          'No academic transcript matching this ID exists in the official Sportech Education registry.',
      };
    }

    const transcript = { ...snap.data(), id: snap.id } as IssuedTranscript;
    const expectedCanonicalId = buildTranscriptVerificationId({
      transcriptType: transcript.transcriptType,
      userId: transcript.userId,
      scopeCourseId: transcript.scopeCourseId,
      courses: transcript.courses,
    });
    const expectedFingerprint = computeTranscriptSecurityFingerprint({
      verificationId: transcript.verificationId,
      userId: transcript.userId,
      transcriptType: transcript.transcriptType,
      studentName: transcript.studentName,
      issuedAt: transcript.issuedAt,
      cgpa: transcript.cgpa,
      courses: transcript.courses,
    });

    const integrityValid =
      transcript.id === cleanId &&
      transcript.verificationId === cleanId &&
      expectedCanonicalId === cleanId &&
      transcript.securityFingerprint === expectedFingerprint;

    if (!integrityValid) {
      return {
        status: 'tampered',
        transcript,
        checkedId: cleanId,
        integrityValid: false,
        message:
          'Security checksum mismatch detected. This transcript record failed Sportech anti-tamper verification.',
      };
    }

    try {
      const logId = `ver_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
      const logPayload: TranscriptVerificationLog = {
        id: logId,
        transcriptId: cleanId,
        verifiedAt: new Date().toISOString(),
        outcome: transcript.status === 'revoked' ? 'revoked' : 'active',
        verifierType,
      };
      void setDoc(doc(db, 'transcripts', cleanId, 'verifications', logId), logPayload).catch(() => {});
    } catch {
      // Non-blocking audit write
    }

    if (transcript.status === 'revoked') {
      return {
        status: 'revoked',
        transcript,
        checkedId: cleanId,
        integrityValid: true,
        message:
          transcript.revokedReason ||
          'This academic transcript has been officially revoked by Sportech Education Administration.',
      };
    }

    return {
      status: 'valid',
      transcript,
      checkedId: cleanId,
      integrityValid: true,
      message: `Authentic & active ${
        transcript.transcriptType === 'full' ? 'Full' : 'Partial'
      } Academic Transcript confirmed in the official Sportech Education registry.`,
    };
  },

  async getUserTranscripts(userId: string): Promise<IssuedTranscript[]> {
    const authUid = auth.currentUser?.uid;
    if (!authUid || authUid !== userId) return [];
    try {
      const q = query(collection(db, 'transcripts'), where('userId', '==', authUid));
      const snap = await getDocs(q);
      return snap.docs
        .map((d) => ({ ...d.data(), id: d.id }) as IssuedTranscript)
        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
    } catch (err) {
      console.warn('Could not fetch user transcripts:', err);
      return [];
    }
  },

  async getAllTranscripts(): Promise<IssuedTranscript[]> {
    requireAuthUid('list all transcripts');
    try {
      const snap = await getDocs(collection(db, 'transcripts'));
      return snap.docs
        .map((d) => ({ ...d.data(), id: d.id }) as IssuedTranscript)
        .sort((a, b) => (b.issuedAt || '').localeCompare(a.issuedAt || ''));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'transcripts');
    }
  },

  async getTranscriptVerificationLogs(transcriptId: string): Promise<TranscriptVerificationLog[]> {
    if (!transcriptId) return [];
    try {
      const snap = await getDocs(collection(db, 'transcripts', transcriptId, 'verifications'));
      return snap.docs
        .map((d) => ({ ...d.data(), id: d.id }) as TranscriptVerificationLog)
        .sort((a, b) => (b.verifiedAt || '').localeCompare(a.verifiedAt || ''));
    } catch (err) {
      console.warn('Could not fetch transcript verification logs:', err);
      return [];
    }
  },

  async revokeTranscript(
    transcriptId: string,
    adminInfo: { uid: string; name: string },
    reason: string
  ): Promise<void> {
    const verifiedUid = assertAuthenticatedUidMatch(auth.currentUser?.uid, adminInfo.uid, 'revoke transcript');
    const nowIso = new Date().toISOString();
    const cleanReason =
      reason.trim().slice(0, 500) ||
      'Revoked by Sportech Education Administration following academic audit.';
    try {
      await updateDoc(
        doc(db, 'transcripts', transcriptId),
        cleanFirestorePayload({
          status: 'revoked',
          revokedAt: nowIso,
          revokedByUid: verifiedUid.slice(0, 128),
          revokedByName: adminInfo.name.slice(0, 120),
          revokedReason: cleanReason,
          updatedAt: nowIso,
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `transcripts/${transcriptId}`);
    }
  },

  async reinstateTranscript(transcriptId: string): Promise<void> {
    requireAuthUid('reinstate transcript');
    const nowIso = new Date().toISOString();
    try {
      await updateDoc(
        doc(db, 'transcripts', transcriptId),
        cleanFirestorePayload({
          status: 'active',
          reinstatedAt: nowIso,
          updatedAt: nowIso,
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `transcripts/${transcriptId}`);
    }
  },
};

function sortLiveSessions(list: LiveLectureSession[]): LiveLectureSession[] {
  const rank: Record<LiveSessionStatus, number> = {
    live: 0,
    scheduled: 1,
    ended: 2,
    cancelled: 3,
  };
  return [...list].sort((a, b) => {
    const rDiff = (rank[a.status] ?? 9) - (rank[b.status] ?? 9);
    if (rDiff !== 0) return rDiff;
    if (a.status === 'scheduled') {
      return (a.scheduledStart || '').localeCompare(b.scheduledStart || '');
    }
    return (b.scheduledStart || '').localeCompare(a.scheduledStart || '');
  });
}
