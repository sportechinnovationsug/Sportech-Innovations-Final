import { countStep } from '../utils/useCounter';
import { placementLines } from '../utils/educationLevels';
import { normalizeSpecLines } from '../utils/curriculumQuality';
import React, { useEffect, useState } from 'react';
import { applyFreeTrial, freeTrialDaysLeft, isTrialEnrolment, isTrialCourse, NO_FREE_TRIAL, type FreeTrialInfo } from '../utils/freeTrial';
import {
  ArrowLeft,
  Clock,
  BookOpen,
  CheckCircle2,
  Sparkles,
  Shield,
  Layers,
  Check,
  ChevronDown,
  ChevronUp,
  Award,
  FileText,
  GraduationCap,
  Lock,
  Unlock,
  LogIn,
  LogOut,
  Percent,
  RefreshCw,
  Radio,
  Calendar,
  Film,
  Users,
  BarChart3,
  Lightbulb,
  MessageSquare,
} from 'lucide-react';
import { Course, Lesson, Enrolment, LearningMaterial, Progress, LiveLectureSession } from '../types';
import type { AdminTab } from './AdminPage';
import { educationService } from '../services/educationService';
import { OnlinePaymentComingSoon, PaymentTestNotice, useOnlinePayment } from '../components/common/PaymentTestNotice';
import { useAccountRules } from '../hooks/useAccountRules';
import { ChildLimitNote } from '../components/common/ChildLimitNote';
import { startOnlinePayment } from '../services/paymentsService';
import { getReadableErrorMessage } from '../firebase/errors';
import { dispatchRuntimeNotice, safeParseJson, safeStorageGet, safeStorageSet } from '../utils/safeHelpers';
import { useAuth } from '../context/AuthContext';
import {
  hasAcademyAdminAccess,
  hasEducatorCourseAccess,
  RbacContext,
} from '../utils/rbac';
import { LiveLectureClassroomModal } from '../components/live/LiveLectureClassroomModal';
import { formatCountdownUntil, formatScheduledDateTime } from '../utils/streamEmbed';
import { UnitRichContentViewer } from '../components/education/UnitRichContentViewer';
import { useJoinFirst } from '../components/common/JoinServiceDialog';
import { isComingSoon } from '../utils/comingSoon';
import { FreeEnrolDialog } from '../components/education/FreeEnrolDialog';
import { CourseUnitOrderModal } from '../components/education/CourseUnitOrderModal';
import { ConfirmDialogModal } from '../components/ConfirmDialogModal';
import { getCourseCoverImage } from '../utils/courseImages';
import { countModules, courseTerms, groupUnitsByYearAndSemester, modulesLabel, onlyShown, partWord, unitNumber, wordFor } from '../utils/academicStructure';
import { lockedModules, moduleFee, partIds, payableModuleOf, payableModules, shownModules } from '../utils/modulePayment';
import { ModuleHeading } from '../components/courses/ModuleHeading';
import { isMaterialVisibleToLearner } from '../utils/approvalHelpers';
import { resolveCoursePricing, useForexRate } from '../utils/forex';
import {
  getEnrolmentUnitAccess,
  isOwnedUnitSequentiallyUnlocked,
  resolveUnitFeeAllocations,
} from '../utils/unitPricing';
import { buildCourseSharePayload } from '../utils/shareHelpers';
import { ShareButton } from '../components/common/ShareButton';
import { BrandMedallion, MilkTexture, useServiceBrand } from '../components/common/BrandSurfaces';

interface CourseDetailPageProps {
  course: Course;
  onBack: () => void;
  onEnrolSuccess: () => void;
  openAuthModal: () => void;
  setCurrentView: (view: string) => void;
  onOpenEducatorAction?: (tab: AdminTab, course: Course) => void;
}

export const CourseDetailPage: React.FC<CourseDetailPageProps> = ({
  course,
  onBack,
  onEnrolSuccess,
  openAuthModal,
  setCurrentView,
  onOpenEducatorAction,
}) => {
  const {
    user,
    profile,
    isEducator,
    isAdmin,
    isSuperAdmin,
    requiresEmailVerification,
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
  const hasCourseAdminPrivilege = Boolean(user && hasAcademyAdminAccess(rbacCtx, course.serviceId));
  const hasCourseStaffPrivilege = Boolean(
    user && (hasCourseAdminPrivilege || hasEducatorCourseAccess(rbacCtx, course))
  );
  const { rateData, loading: loadingForex, refreshRate } = useForexRate();
  const [lessons, setLessons] = useState<Lesson[]>([]);
  const [loadingLessons, setLoadingLessons] = useState(true);
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [activeEnrolment, setActiveEnrolment] = useState<Enrolment | null>(null);
  // Task 4.1: a paid-course request waiting for payment confirmation (not access).
  const [pendingPaymentRequest, setPendingPaymentRequest] = useState<Enrolment | null>(null);
  const [freeTrial, setFreeTrial] = useState<FreeTrialInfo>(NO_FREE_TRIAL);
  const [reloadKey, setReloadKey] = useState(0);
  const [isEnrolled, setIsEnrolled] = useState(false);
  const [enrolling] = useState(false);
  const [orderModalOpen, setOrderModalOpen] = useState(false);
  const [orderModalMode, setOrderModalMode] = useState<'full' | 'selected_units'>('selected_units');
  const [orderPreselectedUnitIds, setOrderPreselectedUnitIds] = useState<string[]>([]);
  const [unenrolConfirmOpen, setUnenrolConfirmOpen] = useState(false);
  const [unenrolling, setUnenrolling] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!errorMsg) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Course Action Issue',
      message: errorMsg,
      userTaskPrompt: 'Please check your enrolment details or connection and try again.',
      source: 'CourseDetailPage',
      dedupeKey: 'course-detail-error',
    });
    setErrorMsg(null);
  }, [errorMsg]);
  const [expandedLessonId, setExpandedLessonId] = useState<string | null>(null);
  const [courseProgress, setCourseProgress] = useState<Progress[]>([]);
  const [courseLiveSessions, setCourseLiveSessions] = useState<LiveLectureSession[]>([]);
  const [activeLiveSession, setActiveLiveSession] = useState<LiveLectureSession | null>(null);
  const [readMaterialIds, setReadMaterialIds] = useState<Set<string>>(() => {
    const stored = safeStorageGet(`sportech_read_materials_${user?.uid || 'guest'}`);
    const parsed = safeParseJson<string[]>(stored, []);
    return new Set(Array.isArray(parsed) ? parsed : []);
  });
  const [watchedVideoIds, setWatchedVideoIds] = useState<Set<string>>(() => {
    const stored = safeStorageGet(`sportech_watched_videos_${user?.uid || 'guest'}`);
    const parsed = safeParseJson<string[]>(stored, []);
    return new Set(Array.isArray(parsed) ? parsed : []);
  });

  useEffect(() => {
    const loadData = async () => {
      setLoadingLessons(true);
      try {
        const [fetchedLessons, fetchedMaterials] = await Promise.all([
          educationService.getCourseLessons(course.id),
          educationService.getLearningMaterials(course.id, {
            includeDraftsForStaff: hasCourseStaffPrivilege,
            isAdmin: hasCourseAdminPrivilege,
          }),
        ]);
        setLessons(fetchedLessons);
        const visibleMaterials = hasCourseAdminPrivilege
          ? fetchedMaterials
          : hasCourseStaffPrivilege
          ? fetchedMaterials.filter(
              (m) => isMaterialVisibleToLearner(m) || (user?.uid ? m.submittedById === user.uid : false)
            )
          : fetchedMaterials.filter(isMaterialVisibleToLearner);
        setMaterials(visibleMaterials);
        if (fetchedLessons.length > 0) {
          setExpandedLessonId(fetchedLessons[0].id);
        }

        if (user) {
          const [rawEnrolments, progressList, trialInfo] = await Promise.all([
            educationService.getUserEnrolments(user.uid),
            educationService.getUserProgress(user.uid, course.id),
            educationService.getMyFreeTrial(),
          ]);
          setFreeTrial(trialInfo);
          const userEnrolments = applyFreeTrial(rawEnrolments, trialInfo);
          const matchedActive = userEnrolments.find((e) => e.courseId === course.id && e.status === 'active') || null;
          setActiveEnrolment(matchedActive);
          const ownEnrolment = userEnrolments.find((e) => e.courseId === course.id) || null;
          setPendingPaymentRequest(
            ownEnrolment && ownEnrolment.paymentOrders?.some((o) => o.status === 'requested') ? ownEnrolment : null
          );
          setIsEnrolled(Boolean(matchedActive));
          setCourseProgress(progressList);

          const r = safeStorageGet(`sportech_read_materials_${user.uid}`);
          const parsedR = safeParseJson<string[]>(r, []);
          const w = safeStorageGet(`sportech_watched_videos_${user.uid}`);
          const parsedW = safeParseJson<string[]>(w, []);
          const mergedReads = new Set<string>(Array.isArray(parsedR) ? parsedR : []);
          const mergedVideos = new Set<string>(Array.isArray(parsedW) ? parsedW : []);
          progressList.forEach((p) => {
            p.completedMaterialIds?.forEach((id) => mergedReads.add(id));
            p.watchedVideoIds?.forEach((id) => mergedVideos.add(id));
          });
          setReadMaterialIds(mergedReads);
          setWatchedVideoIds(mergedVideos);
        } else {
          setActiveEnrolment(null);
          setIsEnrolled(false);
          setCourseProgress([]);
        }
      } catch (err) {
        console.info('Error loading course details:', err);
      } finally {
        setLoadingLessons(false);
      }
    };

    loadData();
  }, [course.id, user, hasCourseAdminPrivilege, hasCourseStaffPrivilege, reloadKey]);

  useEffect(() => {
    const unsub = educationService.subscribeLiveLectureSessions(
      (list) => setCourseLiveSessions(list.filter((s) => s.status !== 'cancelled')),
      { courseId: course.id }
    );
    return () => unsub();
  }, [course.id]);

  const handleMarkRead = (id: string) => {
    if (isEducator || isAdmin) return;
    setReadMaterialIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      if (user) {
        safeStorageSet(`sportech_read_materials_${user.uid}`, JSON.stringify(Array.from(next)));
        if (expandedLessonId) {
          educationService.syncUnitMaterialCompletion(
            user.uid,
            course.id,
            expandedLessonId,
            Array.from(next),
            Array.from(watchedVideoIds)
          );
        }
      }
      return next;
    });
  };

  const handleMarkVideoWatched = (id: string) => {
    if (isEducator || isAdmin) return;
    setWatchedVideoIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      if (user) {
        safeStorageSet(`sportech_watched_videos_${user.uid}`, JSON.stringify(Array.from(next)));
        if (expandedLessonId) {
          educationService.syncUnitMaterialCompletion(
            user.uid,
            course.id,
            expandedLessonId,
            Array.from(readMaterialIds),
            Array.from(next)
          );
        }
      }
      return next;
    });
  };

  // Somebody from another service or academy joins first; then the step they wanted goes on.
  const { joinFirst, joinDialog } = useJoinFirst(course.serviceId, course.title);

  const openOrderModal = (mode: 'full' | 'selected_units', unitIds: string[] = []) => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (requiresEmailVerification) {
      setErrorMsg('Please verify your email address before enrolling or purchasing modules.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setOrderModalMode(mode);
    setOrderPreselectedUnitIds(unitIds);
    joinFirst(() => setOrderModalOpen(true));
  };

  // Task 8.3: pay for the whole course online with Pesapal. The price comes from the
  // database; the course unlocks only after the server confirms the payment.
  const [payingOnline, setPayingOnline] = useState(false);
  const onlinePayment = useOnlinePayment();
  const { isChild } = useAccountRules();
  const handlePayOnline = async () => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (requiresEmailVerification) {
      setErrorMsg('Please verify your email address before paying for a course.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    joinFirst(() => void payOnlineNow());
  };
  const payOnlineNow = async () => {
    setPayingOnline(true);
    try {
      const url = await startOnlinePayment('course_enrolment', course.id);
      window.location.assign(url);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Online payment is not available right now.');
      setPayingOnline(false);
    }
  };
  const payOnlineLabel = `Pay now online · ${resolveCoursePricing(course).ugxFormatted}`;

  const handleEnrol = async () => {
    countStep('enrol_open');
    if (!user) {
      openAuthModal();
      return;
    }
    openOrderModal('full', []);
  };

  /** After an enrolment or a request for a paid course. */
  const handleEnrolled = (updatedEnrolment: Enrolment | undefined, message: string) => {
    if (updatedEnrolment) {
      if (updatedEnrolment.status === 'active' || isTrialCourse(freeTrial, course.id)) {
        // Reload: the database gives the lessons only after the enrolment.
        setReloadKey((k) => k + 1);
      }
      if (updatedEnrolment.status === 'active') setActiveEnrolment(updatedEnrolment);
      setIsEnrolled(updatedEnrolment.status === 'active');
      setPendingPaymentRequest(
        updatedEnrolment.paymentOrders?.some((o) => o.status === 'requested') ? updatedEnrolment : null
      );
    }
    countStep('enrol_done');
    // A paid-course request shows the "Awaiting payment confirmation" notice instead.
    if (!updatedEnrolment || updatedEnrolment.status === 'active') setSuccessMsg(message);
    onEnrolSuccess();
  };

  const handleConfirmUnenrol = async () => {
    if (!user) return;
    setUnenrolling(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await educationService.unenrolLearner(user.uid, course.id);
      if (res.success) {
        setActiveEnrolment(null);
        setIsEnrolled(false);
        setUnenrolConfirmOpen(false);
        setSuccessMsg(res.message);
        onEnrolSuccess();
      } else {
        setErrorMsg(res.message);
      }
    } catch (err: any) {
      console.info('Unenrol error:', err);
      setErrorMsg(getReadableErrorMessage(err, 'Unable to unenrol from this course. Please try again.'));
    } finally {
      setUnenrolling(false);
    }
  };

  const unitAllocations = resolveUnitFeeAllocations(course, lessons, rateData.ugxPerUsd);
  const isFreeCourse = unitAllocations.coursePricing.isFree;
  const numberAt = (i: number) => (lessons[i] ? unitNumber(lessons[i].id, lessons, course) : String(i + 1));
  const accessInfo = getEnrolmentUnitAccess(activeEnrolment, lessons, hasCourseStaffPrivilege);
  const payable = payableModules(lessons, course);
  const lockedPayable = lockedModules(payable, accessInfo.ownedUnitIds);
  /** The module a part belongs to, with its price, while the learner does not have it. */
  const moduleToUnlock = (unitId: string) => {
    const module = payableModuleOf(unitId, lockedPayable);
    return module && { ...module, fee: moduleFee(module, course, lessons, accessInfo.ownedUnitIds, rateData.ugxPerUsd) };
  };
  const canViewContent = isEnrolled || hasCourseStaffPrivilege;
  /** Somebody who could enrol, if the lessons were there. */
  const soon = isComingSoon(course) && !isEnrolled && !pendingPaymentRequest && !isEducator && !isAdmin;
  // A paid course shows what is inside only to learners who are enrolled, and then step by step.
  const shown = shownModules(payable, course, activeEnrolment, accessInfo.ownedUnitIds, isEducator || isAdmin);
  const shownIds = partIds(shown);
  const outlineHidden = !unitAllocations.coursePricing.isFree && shown.length === 0;
  const moreHidden = !outlineHidden && shown.length < payable.length;

  // Academy logo for the course cover when there is no picture (follows "Logos & Slogans").
  const academyBrand = useServiceBrand(course.serviceId);
  const academyName = course.serviceId === 'code-academy' ? 'Code Academy' : course.serviceId === 'athlete-education' ? 'Athlete Academy' : course.serviceId === 'referees-academy' ? 'Referees Academy' : 'Coaches Academy';


  return (
    <div className="space-y-8 sm:space-y-10 pb-16 sm:pb-20 max-w-[1440px] 3xl:max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 pt-5 sm:pt-8 bg-[#F7F7F3] text-slate-900">
      
      {/* Top Action Strip: Back & Share Course */}
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={onBack}
          type="button"
          className="inline-flex items-center gap-2 text-[14px] font-semibold text-black hover:text-[#245BFF] transition-colors min-h-[40px] px-3 rounded-[12px] hover:bg-[#F3F3EF] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Back to courses</span>
        </button>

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
          label="Share"
          variant="outline"
          size="sm"
          title="Share this course"
        />
      </div>

      {/* Educator Quick Privileges Bar */}
      {hasCourseStaffPrivilege && (
        <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-indigo-950">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0 shadow-xs">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="font-bold text-xs flex items-center gap-2">
                <span>{hasCourseAdminPrivilege ? 'Admin Curriculum Privileges' : 'Instructor & Course Workspace'}</span>
                <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-indigo-100 text-indigo-900 border border-indigo-300">
                  {hasCourseAdminPrivilege ? 'Admin Authority' : 'Educator (Scoped • Approval Gate)'}
                </span>
              </div>
              <p className="text-[11px] text-indigo-800/80 mt-0.5">
                {hasCourseAdminPrivilege
                  ? 'Manage courses, approve educator materials & grades, and evaluate learner submissions.'
                  : 'Submit learning materials, grade learners, reply to directed student concerns, and suggest course updates (pending Administrator approval).'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
            <button
              type="button"
              onClick={() =>
                onOpenEducatorAction
                  ? onOpenEducatorAction('materials', course)
                  : setCurrentView('admin')
              }
              className="flex-1 sm:flex-initial min-w-[140px] px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-xs sm:whitespace-nowrap text-center cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>{hasCourseAdminPrivilege ? 'Materials CRUD' : 'Materials & Videos'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                onOpenEducatorAction
                  ? onOpenEducatorAction('grading', course)
                  : setCurrentView('admin')
              }
              className="flex-1 sm:flex-initial min-w-[140px] px-3.5 py-2 rounded-xl bg-white hover:bg-indigo-100 text-indigo-900 border border-indigo-300 font-semibold text-xs transition-colors flex items-center justify-center gap-1.5 shadow-xs sm:whitespace-nowrap text-center cursor-pointer"
            >
              <Award className="w-3.5 h-3.5 shrink-0" />
              <span>{hasCourseAdminPrivilege ? 'Grading Console' : 'Grade Submissions'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Course Hero Card */}
      <div className="relative rounded-[28px] overflow-hidden bg-white border border-[#E2E2DC]">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          
          {/* Thumbnail & Badges */}
          <div className="lg:col-span-5 relative h-64 lg:h-auto min-h-[300px] bg-[#F3F3EF] overflow-hidden">
            {getCourseCoverImage(course) ? (
              <img
                src={getCourseCoverImage(course)}
                alt={course.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 pt-10" aria-hidden="true">
                <MilkTexture idPrefix="st-course-milk" />
                <BrandMedallion
                  src={academyBrand.logo}
                  zoom={academyBrand.zoom}
                  className="relative w-28 h-28 sm:w-32 sm:h-32 ring-2 ring-[#245BFF] ring-offset-4 ring-offset-[#F3F3EF] shadow-[0_12px_32px_rgba(0,0,0,0.14)]"
                />
                <span className="relative font-scoreboard text-[17px] text-black">{academyName}</span>
              </div>
            )}
            <div className="absolute top-4 left-4 right-4 flex gap-2 flex-wrap">
              <span className="px-2.5 py-1 rounded-full text-[12px] font-semibold bg-white text-black border border-[#E2E2DC]">
                {academyName}
              </span>
              {placementLines(course).map((line) => (
                <span key={line} className="px-2.5 py-1 rounded-2xl text-[12px] font-medium bg-white text-black border border-[#E2E2DC]">
                  {line}
                </span>
              ))}
              {courseTerms(course) && (
                <span className="px-2.5 py-1 rounded-full text-[12px] font-medium bg-white text-black border border-[#E2E2DC]">
                  {courseTerms(course)}
                </span>
              )}
            </div>
          </div>

          {/* Details & Actions */}
          <div className="lg:col-span-7 p-4 sm:p-8 flex flex-col justify-between space-y-5 sm:space-y-6 min-w-0">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                {course.duration && (
                  <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#245BFF] text-[13px] font-semibold">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    {course.duration}
                  </span>
                )}
                {course.level && (
                  <span className="px-2.5 py-1 rounded-full bg-[#F3F3EF] text-black text-[13px] font-medium capitalize">
                    {course.level}
                  </span>
                )}
                {course.deliveryMode && (
                  <span className="px-2.5 py-1 rounded-full bg-[#F3F3EF] text-black text-[13px] font-medium">
                    {course.deliveryMode}
                  </span>
                )}
              </div>

              <h1 className="text-[28px] sm:text-[38px] font-extrabold tracking-tight text-black leading-[1.1]">
                {course.title}
              </h1>

              <p className="text-[15px] sm:text-[16px] text-[#5E6168] leading-relaxed max-w-[65ch]">
                {course.description}
              </p>

              {course.instructorName && (
                <div className="pt-1 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-[#245BFF] text-white flex items-center justify-center font-bold text-[15px] shrink-0" aria-hidden="true">
                    {course.instructorName.charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="text-[12px] text-[#5E6168]">Taught by</div>
                    <div className="font-semibold text-[15px] text-black">{course.instructorName}</div>
                    {course.instructorRole && <div className="text-[12px] text-[#5E6168]">{course.instructorRole}</div>}
                  </div>
                </div>
              )}

              {/* Course Tuition (UGX + Live FOREX USD Equivalent or Free Course) */}
              {(() => {
                const pricing = resolveCoursePricing(course, rateData.ugxPerUsd);
                return (
                  <div
                    className={`p-4 rounded-[18px] border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      pricing.isFree
                        ? 'bg-emerald-50 border-emerald-200'
                        : 'bg-[#F7F7F3] border-[#E2E2DC]'
                    }`}
                  >
                    <div>
                      <div className="text-[13px] text-[#5E6168]">
                        {isEducator || isAdmin ? 'Course Tuition Reference' : 'Course fee'}
                      </div>
                      {pricing.isFree ? (
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-md bg-emerald-700 text-white text-sm font-bold">
                            Free
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2.5 mt-0.5 flex-wrap">
                          <span className="text-[26px] font-extrabold tracking-tight text-black">
                            {pricing.ugxFormatted}
                          </span>
                          <span className="text-[14px] font-semibold text-[#5E6168]">
                            about {pricing.usdFormatted} USD
                          </span>
                        </div>
                      )}
                    </div>

                    {!pricing.isFree && (
                      <div className="flex items-center gap-2 text-[12px] text-[#5E6168]">
                        <span>
                          1 USD = UGX {rateData.ugxPerUsd.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => refreshRate()}
                          disabled={loadingForex}
                          className="p-1.5 rounded-lg bg-white hover:bg-blue-50 text-blue-600 border border-slate-200 cursor-pointer disabled:opacity-50"
                          title="Refresh the exchange rate"
                          aria-label="Refresh the exchange rate"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${loadingForex ? 'animate-spin' : ''}`} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>

            {/* Staff Command Panel OR Learner Enrolment Action Box */}
            <div className="pt-4 border-t border-slate-100 space-y-3">
              {pendingPaymentRequest && !isEducator && !isAdmin && (
                <div className="p-3 rounded-[12px] bg-white border border-[#E6E6E0] border-l-4 border-l-[#245BFF] text-[13px] text-black flex items-start gap-2" role="status">
                  <Clock className="w-4 h-4 shrink-0 text-[#245BFF] mt-0.5" aria-hidden="true" />
                  <span>
                    <strong className="font-semibold">Awaiting payment confirmation.</strong>{' '}
                    {isTrialEnrolment(activeEnrolment)
                      ? `You're studying this course on your free trial (${freeTrialDaysLeft(freeTrial)} ${freeTrialDaysLeft(freeTrial) === 1 ? 'day' : 'days'} left). It stays open after the trial once Sportech Education confirms your payment.`
                      : 'Your enrolment request has been sent. The course unlocks as soon as Sportech Education confirms your payment.'}
                    {onlinePayment === 'open' && !isChild && <span className="block mt-2">
                      <PaymentTestNotice className="mb-2" />
                      <button
                        type="button"
                        onClick={handlePayOnline}
                        disabled={payingOnline}
                        className="btn-primary min-h-[40px] px-4 text-sm"
                      >
                        {payingOnline ? 'Opening Pesapal…' : payOnlineLabel}
                      </button>
                      <span className="block mt-1 text-[12px] text-[#6B6B66]">Mobile money or card through Pesapal. The course opens as soon as the payment is confirmed.</span>
                    </span>}
                  </span>
                </div>
              )}

              {successMsg && (
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                  <span>{successMsg}</span>
                </div>
              )}

              {(isEducator || isAdmin) ? (
                hasCourseStaffPrivilege ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-900">
                        {hasCourseAdminPrivilege
                          ? 'Administrator Course Operations'
                          : 'Educator Teaching Operations for This Course'}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEducatorAction
                            ? onOpenEducatorAction(
                                hasCourseAdminPrivilege ? 'courses' : 'educator-courses',
                                course
                              )
                            : setCurrentView('admin')
                        }
                        className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                      >
                        Open Full Workspace →
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEducatorAction
                            ? onOpenEducatorAction('materials', course)
                            : setCurrentView('admin')
                        }
                        className="px-3 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5 shrink-0" />
                        <span className="min-w-0 wrap-break-word">Materials &amp; Videos</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEducatorAction
                            ? onOpenEducatorAction('live-lectures', course)
                            : setCurrentView('admin')
                        }
                        className="px-3 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5 shrink-0" />
                        <span className="min-w-0 wrap-break-word">Live Lectures</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEducatorAction
                            ? onOpenEducatorAction('grading', course)
                            : setCurrentView('admin')
                        }
                        className="px-3 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span className="min-w-0 wrap-break-word">Grade Learners</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEducatorAction
                            ? onOpenEducatorAction('interactions', course)
                            : setCurrentView('admin')
                        }
                        className="px-3 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
                        <span className="min-w-0 wrap-break-word">Student Q&amp;A</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEducatorAction
                            ? onOpenEducatorAction('progress-reports', course)
                            : setCurrentView('admin')
                        }
                        className="px-3 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <BarChart3 className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="min-w-0 wrap-break-word">Progress Reports</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onOpenEducatorAction
                            ? onOpenEducatorAction('suggestions', course)
                            : setCurrentView('admin')
                        }
                        className="px-3 py-2 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Lightbulb className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        <span className="min-w-0 wrap-break-word">Suggest Update</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="text-xs text-slate-700">
                      <div className="font-bold text-slate-900">Outside Your Assigned Academy</div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        You are viewing this syllabus in read-only faculty preview. Open your Educator Workspace to manage courses in your assigned academy.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setCurrentView('admin')}
                      className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold shrink-0 cursor-pointer"
                    >
                      Open My Workspace
                    </button>
                  </div>
                )
              ) : isEnrolled ? (
                <div className="space-y-2.5">
                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <div className="flex-1 min-h-[48px] px-4 rounded-[12px] bg-emerald-50 border border-emerald-200 text-emerald-800 text-[14px] font-semibold flex items-center justify-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                      <span>
                        {accessInfo.accessScope === 'partial_units'
                          ? `Enrolled: ${payable.length - lockedPayable.length} of ${payable.length} modules unlocked`
                          : 'Enrolled: the whole course is unlocked'}
                      </span>
                    </div>

                    {accessInfo.accessScope === 'partial_units' && accessInfo.remainingUnitsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => openOrderModal('selected_units', [])}
                        className="min-h-[48px] px-4 rounded-[12px] bg-white border border-[#245BFF] text-[#245BFF] hover:bg-[#EEF2FF] font-semibold text-[14px] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Layers className="w-4 h-4" aria-hidden="true" />
                        <span>{lockedPayable.length === 1 ? 'Unlock the last module' : 'Unlock the next module'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setCurrentView('learner-dashboard')}
                      className="btn-primary min-h-[48px] px-5 text-[14px]"
                    >
                      Open in my courses
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[13px] text-[#5E6168]">
                      {accessInfo.accessScope === 'partial_units'
                        ? 'Unlock the next module when you are ready for it, or everything that is left at once.'
                        : 'Everything in this course is open to you.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setUnenrolConfirmOpen(true)}
                      className="min-h-[36px] px-3 rounded-[10px] bg-white hover:bg-red-50 text-red-700 text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Unenrol from course</span>
                    </button>
                  </div>
                </div>
              ) : soon ? (
                <div className="p-4 rounded-[16px] bg-[#EEF2FF] text-black flex items-start gap-3">
                  <Clock className="w-5 h-5 shrink-0 text-[#245BFF] mt-0.5" aria-hidden="true" />
                  <div>
                    <p className="text-[17px] font-bold leading-snug">Coming soon</p>
                    <p className="mt-1 text-[15px] leading-relaxed">The lessons of this course are not ready yet. You can enrol as soon as they are here.</p>
                  </div>
                </div>
              ) : (
                (() => {
                  const offerUnits = !isFreeCourse && lessons.length > 0;
                  const offersTrial = !isFreeCourse && isTrialCourse(freeTrial, course.id) && !pendingPaymentRequest;
                  const paidOffer = !isFreeCourse && !pendingPaymentRequest;
                  const offerPayOnline = paidOffer && onlinePayment === 'open' && !isChild;
                  return (
                    <div className="space-y-2.5">
                      {offerPayOnline && <PaymentTestNotice />}
                      {paidOffer && isChild && <ChildLimitNote about="pay" />}
                      {paidOffer && onlinePayment === 'coming_soon' && !isChild && (
                        <OnlinePaymentComingSoon>
                          {offersTrial
                            ? 'You can start your free trial now. The course stays open after the trial once Sportech Education confirms your payment.'
                            : 'For now, choose “Pay another way” to send a request. The course opens once Sportech Education confirms your payment.'}
                        </OnlinePaymentComingSoon>
                      )}
                      {offerPayOnline && !offersTrial && (
                        <button
                          type="button"
                          onClick={handlePayOnline}
                          disabled={payingOnline || enrolling}
                          className="btn-primary min-h-[44px] w-full gap-2 px-5 text-sm"
                        >
                          {payingOnline ? 'Opening Pesapal…' : payOnlineLabel}
                        </button>
                      )}
                      {offerUnits && (
                        <div className="flex items-center justify-between text-[12px] text-black bg-[#F5F5F0] border border-[#E6E6E0] px-3 py-1.5 rounded-lg font-medium flex-wrap gap-1.5">
                          <span className="flex items-center gap-1.5">
                            <Percent className="w-3.5 h-3.5 text-[#245BFF]" aria-hidden="true" />
                            <span>{isChild ? 'Request' : 'Pay for'} the whole course or module by module ({modulesLabel(lessons, course)})</span>
                          </span>
                        </div>
                      )}

                      <div className={`grid grid-cols-1 gap-2.5 ${offerUnits ? 'sm:grid-cols-2' : ''}`}>
                        {offerUnits && (
                          <button
                            type="button"
                            onClick={() => openOrderModal('selected_units', [])}
                            disabled={enrolling}
                            className="btn-secondary min-h-[44px] w-full gap-2 px-5 text-sm"
                          >
                            <Layers className="w-4 h-4" aria-hidden="true" />
                            <span>{isChild ? 'Request single modules' : 'Pay per module'}</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={handleEnrol}
                          disabled={enrolling}
                          className={`${offerPayOnline && !offersTrial ? 'btn-secondary' : 'btn-primary'} min-h-[44px] w-full gap-2 px-5 text-sm`}
                        >
                          {enrolling ? (
                            <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                          ) : (
                            <span>
                              {isFreeCourse
                                ? 'Enrol for free'
                                : offersTrial
                                  ? 'Start free trial'
                                  : isChild
                                    ? 'Send a request'
                                    : 'Pay another way'}
                            </span>
                          )}
                        </button>
                      </div>
                      {offerPayOnline && offersTrial && (
                        <button
                          type="button"
                          onClick={handlePayOnline}
                          disabled={payingOnline || enrolling}
                          className="btn-secondary min-h-[44px] w-full gap-2 px-5 text-sm"
                        >
                          {payingOnline ? 'Opening Pesapal…' : payOnlineLabel}
                        </button>
                      )}
                      {offerPayOnline && (
                        <p className="text-[12px] text-[#6B6B66]">
                          Pay now with mobile money or card through Pesapal and the course opens straight away. "Pay another way" sends a request, and the course opens once Sportech Education confirms your payment.
                        </p>
                      )}
                      {offersTrial && (
                        <p className="text-[12px] text-[#6B6B66]">
                          Study this course free for the rest of your 7-day trial ({freeTrialDaysLeft(freeTrial)}{' '}
                          {freeTrialDaysLeft(freeTrial) === 1 ? 'day' : 'days'} left). This sends an enrolment request; pay to keep access afterwards.
                        </p>
                      )}
                      {!user && (
                        <p className="text-[12px] text-[#6B6B66]">
                          You'll be asked to sign in or create a free account first.
                        </p>
                      )}
                    </div>
                  );
                })()
              )}
            </div>

          </div>

        </div>
      </div>

      {/* Learning Objectives & Prerequisites */}
      <div className={`grid grid-cols-1 gap-6 ${(course.learningObjectives?.filter((o) => o && o.trim()).length ?? 0) > 0 ? 'md:grid-cols-2' : ''}`}>
        
        {/* Objectives */}
        {(course.learningObjectives?.filter((o) => o && o.trim()).length ?? 0) > 0 && (
        <div className="p-6 rounded-[24px] bg-white border border-[#E2E2DC] space-y-4">
          <h2 className="text-[20px] sm:text-[22px] font-extrabold tracking-tight text-black flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-[#245BFF]" aria-hidden="true" />
            <span>What you'll learn</span>
          </h2>
          <ul className="space-y-2.5 text-[15px] text-black">
            {course.learningObjectives?.filter((o) => o && o.trim()).map((obj, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-[#245BFF] mt-2 shrink-0" aria-hidden="true" />
                <span className="leading-relaxed">{obj}</span>
              </li>
            ))}
          </ul>
        </div>
        )}

        {/* Prerequisites & Requirements */}
        <div className="p-6 rounded-[24px] bg-white border border-[#E2E2DC] space-y-4">
          <h2 className="text-[20px] sm:text-[22px] font-extrabold tracking-tight text-black flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#245BFF]" aria-hidden="true" />
            <span>Before you start</span>
          </h2>
          <p className="text-[15px] text-[#5E6168] leading-relaxed">
            {course.prerequisites || 'No previous experience needed. Open to all students, athletes, and coaches.'}
          </p>
          {normalizeSpecLines(course.learningTools).length > 0 && (
            <div className="space-y-2">
              <h3 className="text-[16px] font-bold text-black">What you need</h3>
              <ul className="space-y-1.5">
                {normalizeSpecLines(course.learningTools).map((item) => (
                  <li key={item} className="flex items-start gap-2.5 text-[15px] leading-relaxed text-[#3A3D44]">
                    <Check className="mt-1 h-4 w-4 shrink-0 text-[#245BFF]" aria-hidden="true" />
                    <span className="min-w-0 wrap-break-word">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(course.deliveryMode || course.duration) && (
            <dl className="grid grid-cols-2 gap-3 text-[14px]">
              {course.deliveryMode && (
                <div className="p-3 rounded-[14px] bg-[#F7F7F3]">
                  <dt className="text-[12px] text-[#5E6168]">How it's taught</dt>
                  <dd className="font-semibold text-black mt-0.5">{course.deliveryMode}</dd>
                </div>
              )}
              {course.duration && (
                <div className="p-3 rounded-[14px] bg-[#F7F7F3]">
                  <dt className="text-[12px] text-[#5E6168]">Time needed</dt>
                  <dd className="font-semibold text-black mt-0.5">{course.duration}</dd>
                </div>
              )}
            </dl>
          )}
        </div>

      </div>

      {/* SCHEDULED & LIVE STREAMING LECTURES FOR THIS COURSE */}
      {courseLiveSessions.length > 0 && (
        <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-4 shadow-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Radio className="w-5 h-5 text-red-600" />
              <span>Scheduled &amp; Live Course Lectures ({courseLiveSessions.length})</span>
            </h3>
            {!canViewContent && !isEducator && !isAdmin && (
              <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-1 rounded-lg">
                Enrol in this course to join live streams
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {courseLiveSessions.map((session) => (
              <div
                key={session.id}
                className={`p-4 rounded-xl border flex flex-col justify-between gap-3 ${
                  session.status === 'live' ? 'bg-red-50/40 border-red-300' : 'bg-slate-50/60 border-slate-200'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    {session.status === 'live' ? (
                      <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                        <span>LIVE NOW</span>
                      </span>
                    ) : session.status === 'scheduled' && session.autoStartOnYouTubeLive ? (
                      <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                        <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping" />
                        <span>STARTING SOON</span>
                      </span>
                    ) : session.status === 'scheduled' ? (
                      <span className="px-2 py-0.5 rounded-md bg-blue-100 text-blue-800 text-[10px] font-bold uppercase tracking-wider">
                        {formatCountdownUntil(session.scheduledStart)}
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 rounded-md bg-slate-200 text-slate-700 text-[10px] font-bold uppercase tracking-wider">
                        Ended
                      </span>
                    )}
                    <span className="text-[11px] text-slate-500 font-medium">{session.durationMinutes} mins</span>
                  </div>

                  <h4 className="text-sm font-bold text-slate-900">{session.title}</h4>
                  {(session.lessonTitle || session.topicTitle) && (session.lessonId ? shownIds.has(session.lessonId) : !outlineHidden) && (
                    <p className="text-[11px] font-semibold text-blue-700">
                      {session.lessonTitle || ''}
                      {session.lessonTitle && session.topicTitle ? ' • ' : ''}
                      {session.topicTitle ? `Topic: ${session.topicTitle}` : ''}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-600">
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-slate-400" />
                      <span>{formatScheduledDateTime(session.scheduledStart)}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      <span>{session.instructorName}</span>
                    </span>
                  </div>
                </div>

                {canViewContent ? (
                  <button
                    type="button"
                    onClick={() => setActiveLiveSession(session)}
                    className={`w-full py-2 px-3 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer ${
                      session.status === 'live'
                        ? 'bg-red-600 hover:bg-red-700 text-white'
                        : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    {session.status === 'ended' ? <Film className="w-3.5 h-3.5" /> : <Radio className="w-3.5 h-3.5" />}
                    <span>
                      {hasCourseStaffPrivilege
                        ? session.status === 'live'
                          ? 'Open Host Studio Room'
                          : session.status === 'scheduled'
                          ? 'Open Broadcast Waiting Room'
                          : session.recordingUrl || session.streamUrl
                          ? 'Inspect Session Replay'
                          : 'View Session Summary'
                        : session.status === 'live'
                        ? 'Join Live Lecture'
                        : session.status === 'scheduled'
                        ? 'Open Waiting Room'
                        : session.recordingUrl || session.streamUrl
                        ? 'Watch Replay'
                        : 'View Transcript'}
                    </span>
                  </button>
                ) : (isEducator || isAdmin) ? (
                  <div className="w-full py-2 px-3 rounded-xl bg-white border border-slate-200 text-slate-600 font-semibold text-xs flex items-center justify-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-slate-400" />
                    <span>Outside Assigned Academy Scope</span>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => (user ? openOrderModal('full', []) : openAuthModal())}
                    className="w-full py-2 px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Lock className="w-3.5 h-3.5" />
                    <span>{user ? 'Enrol to Join Live Lecture' : 'Sign In to Join'}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Protected Content Section: Only visible once the user is signed in */}
      {outlineHidden ? null : !user || soon ? (
        <div className="p-6 sm:p-8 rounded-[24px] bg-white border border-[#E2E2DC] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-[20px] sm:text-[22px] font-extrabold tracking-tight text-black flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#245BFF] shrink-0" aria-hidden="true" />
              <span>What you'll study{lessons.length > 0 ? ` (${modulesLabel(lessons, course)})` : ''}</span>
            </h2>
          </div>
          {loadingLessons ? (
            <div className="py-6 text-center text-xs text-slate-500">Loading the course outline…</div>
          ) : lessons.length > 0 ? (
            <div className="space-y-5">
              {groupUnitsByYearAndSemester(lessons, course).map((yearGroup) =>
                yearGroup.semesters.map((semGroup) => (
                  <div key={`${yearGroup.yearLabel}_${semGroup.semesterLabel}`} className="space-y-3">
                    {Boolean(course.modules?.length) && (
                      <h3 className="text-[15px] font-bold text-[#245BFF]">
                        {yearGroup.yearLabel}, {semGroup.semesterLabel}
                      </h3>
                    )}
                    {semGroup.modules.map((group) => (
                      <div key={group.module?.id || 'other'} className="space-y-2">
                        <ModuleHeading group={group} hasModules={Boolean(course.modules?.length)} />
                        <ol className="divide-y divide-[#E6E6E0] border border-[#E6E6E0] rounded-xl">
                          {group.units.map(({ unit: lesson, number }) => (
                            <li key={lesson.id} className="flex items-center gap-3 px-4 py-3">
                              <span className="min-w-7 h-7 px-1.5 rounded-full bg-[#F5F5F0] text-[12px] font-bold text-black flex items-center justify-center shrink-0">
                                {number}
                              </span>
                              <span className="flex-1 min-w-0 text-[14px] text-black">{lesson.title}</span>
                              <Lock className="w-4 h-4 text-[#6B6B66] shrink-0" aria-label="Locked" />
                            </li>
                          ))}
                        </ol>
                      </div>
                    ))}
                  </div>
                ))
              )}
            </div>
          ) : (
            <p className="text-[14px] text-[#6B6B66]">The module list will appear here once it is published.</p>
          )}
          {!soon && <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-[13px] text-[#6B6B66]">
              Lessons, videos, assignments and quizzes open once you sign in and enrol.
            </p>
            <button type="button" onClick={openAuthModal} className="btn-primary min-h-[44px] shrink-0 gap-2 px-5 text-sm">
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Sign in to start learning</span>
            </button>
          </div>}
        </div>
      ) : (
        <>
          {/* Course Syllabus / Lessons List */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-[20px] sm:text-[22px] font-extrabold tracking-tight text-black flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-[#245BFF] shrink-0" aria-hidden="true" />
                <span>What you'll study ({moreHidden ? `${payable.length - lockedPayable.length} of ${modulesLabel(lessons, course)} open` : modulesLabel(lessons, course)})</span>
              </h2>
              <span className="text-[13px] text-[#5E6168]">Open {partWord(course) === 'module' ? 'a module' : 'a sub-module'} to see what's inside.</span>
            </div>

            {loadingLessons ? (
              <div className="py-8 text-center text-xs text-slate-500">
                <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2" />
                Loading syllabus...
              </div>
            ) : (
              <div className="space-y-6">
                {onlyShown(groupUnitsByYearAndSemester(lessons, course), shownIds).map((yearGroup) => (
                  <div
                    key={yearGroup.yearLabel}
                    className="rounded-[24px] border border-[#E2E2DC] bg-[#F7F7F3] p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex items-baseline gap-2 pb-2 border-b border-[#E2E2DC]">
                      <h3 className="text-[16px] font-bold text-black">{yearGroup.yearLabel}</h3>
                      <span className="text-[13px] text-[#5E6168]">
                        {yearGroup.semesters.length} {yearGroup.semesters.length === 1 ? 'semester' : 'semesters'}
                      </span>
                    </div>

                    <div className="space-y-4">
                      {yearGroup.semesters.map((semGroup) => (
                        <div key={`${yearGroup.yearLabel}_${semGroup.semesterLabel}`} className="space-y-2.5">
                          <div className="flex items-center gap-2">
                            <span className="text-[14px] font-semibold text-black">
                              {semGroup.semesterLabel}
                            </span>
                            <span className="text-[13px] text-[#5E6168]">
                              {countModules(semGroup.modules)} {countModules(semGroup.modules) === 1 ? 'module' : 'modules'}
                            </span>
                          </div>

                          <div className="space-y-3">
                            {semGroup.modules.map((group) => (
                              <React.Fragment key={group.module?.id || 'other'}>
                                {(() => {
                                  const locked = !unitAllocations.coursePricing.isFree && !isEducator && !isAdmin && group.module && !group.direct ? moduleToUnlock(group.units[0].unit.id) : undefined;
                                  return (
                                    <ModuleHeading group={group} hasModules={Boolean(course.modules?.length)} note={locked?.fee.ugxFormatted}>
                                      {locked && (
                                        <button
                                          type="button"
                                          onClick={() => openOrderModal('selected_units', [locked.units[0].id])}
                                          className="btn-secondary min-h-[40px] px-3 gap-1.5 text-[13px]"
                                        >
                                          <Unlock className="w-3.5 h-3.5 text-[#245BFF]" aria-hidden="true" />
                                          <span>Unlock module {group.number}</span>
                                        </button>
                                      )}
                                    </ModuleHeading>
                                  );
                                })()}
                                {group.units.map(({ unit: lesson, globalIndex: idx, number }) => {
                              const isExpanded = expandedLessonId === lesson.id;
                              const toUnlock = moduleToUnlock(lesson.id);
                              const {
                                isOwned,
                                isSequentiallyUnlocked,
                                blockingUnitIndex,
                              } = isOwnedUnitSequentiallyUnlocked(
                                idx,
                                lessons,
                                courseProgress,
                                activeEnrolment,
                                hasCourseStaffPrivilege
                              );
                              const canAccessThisUnit = isOwned && isSequentiallyUnlocked;

                              return (
                                <div
                                  key={lesson.id}
                                  className={`rounded-[18px] bg-white border overflow-hidden transition-colors ${isExpanded ? 'border-[#245BFF]' : 'border-[#E2E2DC]'}`}
                                >
                                  <button
                                    type="button"
                                    aria-expanded={isExpanded}
                                    onClick={() => setExpandedLessonId(isExpanded ? null : lesson.id)}
                                    className="w-full p-4 text-left flex items-center justify-between gap-3 hover:bg-[#FAFAF7] transition-colors cursor-pointer"
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      <span className={`w-8 h-8 rounded-full font-bold text-[13px] flex items-center justify-center shrink-0 ${canAccessThisUnit ? 'bg-[#245BFF] text-white' : 'bg-[#F3F3EF] text-black'}`}>
                                        {number}
                                      </span>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <h4 className="text-[15px] font-semibold text-black">{lesson.title}</h4>
                                          {canAccessThisUnit && isEnrolled && !hasCourseStaffPrivilege && (
                                            <span className="px-2 py-0.5 rounded-full text-[12px] font-semibold bg-emerald-50 text-emerald-800 flex items-center gap-1">
                                              <Unlock className="w-3 h-3" aria-hidden="true" />
                                              <span>Unlocked</span>
                                            </span>
                                          )}
                                          {!canAccessThisUnit && !(isEducator || isAdmin) && (
                                            <span className="px-2 py-0.5 rounded-full text-[12px] font-semibold bg-[#F3F3EF] text-black flex items-center gap-1">
                                              <Lock className="w-3 h-3" aria-hidden="true" />
                                              <span>
                                                {!isOwned
                                                  ? 'Locked'
                                                  : `Finish ${numberAt(blockingUnitIndex ?? idx - 1)} first`}
                                              </span>
                                            </span>
                                          )}
                                          {(isEducator || isAdmin) && (
                                            <span className="px-2 py-0.5 rounded-full text-[12px] font-semibold bg-[#F3F3EF] text-black">
                                              {hasCourseStaffPrivilege ? 'Faculty Access' : 'Read-Only Preview'}
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-2 text-[13px] text-[#5E6168] mt-0.5 flex-wrap">
                                          <span>{lesson.estimatedDuration}</span>
                                          {toUnlock && (!group.module || group.direct) && !unitAllocations.coursePricing.isFree && !isOwned && (
                                            <>
                                              <span aria-hidden="true">·</span>
                                              <span className="font-semibold text-black">{toUnlock.fee.ugxFormatted}</span>
                                            </>
                                          )}
                                          <span aria-hidden="true">·</span>
                                          <span className="capitalize">{lesson.contentType.replace('_', ' ')}</span>
                                          {lesson.instructorName && (
                                            <>
                                              <span aria-hidden="true">·</span>
                                              <span>{lesson.instructorName}</span>
                                            </>
                                          )}
                              {lesson.topics && lesson.topics.length > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#F3F3EF] text-black font-medium text-[12px]">
                                  {lesson.topics.length} topics
                                </span>
                              )}
                              {lesson.videos && lesson.videos.length > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#F3F3EF] text-black font-medium text-[12px]">
                                  {lesson.videos.length} videos
                                </span>
                              )}
                              {lesson.exercises && lesson.exercises.length > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#F3F3EF] text-black font-medium text-[12px]">
                                  {lesson.exercises.length} exercises
                                </span>
                              )}
                              {lesson.quizQuestions && lesson.quizQuestions.length > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#F3F3EF] text-black font-medium text-[12px]">
                                  {lesson.quizQuestions.length} quiz questions
                                </span>
                              )}
                              {lesson.resources && lesson.resources.length > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#F3F3EF] text-black font-medium text-[12px]">
                                  {lesson.resources.length} documents
                                </span>
                              )}
                              {lesson.books && lesson.books.length > 0 && (
                                <span className="px-2 py-0.5 rounded-full bg-[#F3F3EF] text-black font-medium text-[12px]">
                                  {lesson.books.length} books
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="w-5 h-5 text-[#5E6168] shrink-0" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-5 h-5 text-[#5E6168] shrink-0" aria-hidden="true" />
                        )}
                      </button>

                      {isExpanded && (
                        (canAccessThisUnit || isEducator || isAdmin) ? (
                          <div className="px-4 pb-5 pt-4 border-t border-[#E2E2DC] space-y-3">
                            {(isEducator || isAdmin) && !hasCourseStaffPrivilege && (
                              <div className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-600 font-medium">
                                Faculty Syllabus Preview (Read-Only) — This course belongs to another academy outside your assigned teaching scope.
                              </div>
                            )}
                            <UnitRichContentViewer
                              number={number}
                              lesson={lesson}
                              course={course}
                              courseTitle={course.title}
                              materials={materials}
                              currentUser={user ? { uid: user.uid, displayName: user.displayName, email: user.email } : null}
                              readMaterialIds={readMaterialIds}
                              watchedVideoIds={watchedVideoIds}
                              onMarkRead={handleMarkRead}
                              onMarkVideoWatched={handleMarkVideoWatched}
                              isStaffView={Boolean(isEducator || isAdmin)}
                            />
                          </div>
                        ) : !isOwned ? (
                          <div className="px-5 py-4 border-t border-[#E2E2DC] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div className="flex items-start gap-3">
                              <div className="w-9 h-9 rounded-full bg-[#EEF2FF] text-[#245BFF] flex items-center justify-center shrink-0" aria-hidden="true">
                                <Lock className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="font-bold text-black text-[15px]">This {wordFor(number)} is locked</div>
                                <p className="text-[14px] text-[#5E6168] mt-0.5 leading-relaxed">
                                  {toUnlock && !unitAllocations.coursePricing.isFree
                                    ? `It opens with ${toUnlock.title}: ${toUnlock.fee.ugxFormatted} (about ${toUnlock.fee.usdFormatted}) for the whole module. You can also unlock the whole course.`
                                    : 'It opens with its module, or with the whole course.'}
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 flex-wrap">
                              <button
                                type="button"
                                onClick={() => openOrderModal('selected_units', [lesson.id])}
                                className="btn-primary min-h-[44px] px-4 gap-1.5 text-[14px]"
                              >
                                <Unlock className="w-4 h-4" aria-hidden="true" />
                                <span>Unlock this module</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openOrderModal('full', [])}
                                className="btn-secondary min-h-[44px] px-4 gap-1.5 text-[14px]"
                              >
                                <Sparkles className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
                                <span>Unlock the whole course</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="px-5 py-4 border-t border-[#E2E2DC] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div className="flex items-start gap-3">
                              <div className="w-9 h-9 rounded-full bg-[#F3F3EF] text-black flex items-center justify-center shrink-0" aria-hidden="true">
                                <Lock className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="font-bold text-black text-[15px]">
                                  Opens after {numberAt(blockingUnitIndex ?? idx - 1)}
                                </div>
                                <p className="text-[14px] text-[#5E6168] mt-0.5 leading-relaxed">
                                  Inside a module you study in order. Finish {numberAt(blockingUnitIndex ?? idx - 1)} in your study room to open this one.
                                </p>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setCurrentView('learner-dashboard')}
                              className="btn-primary shrink-0 min-h-[44px] px-4 gap-1.5 text-[14px]"
                            >
                              <BookOpen className="w-4 h-4" aria-hidden="true" />
                              <span>Go to my study room</span>
                            </button>
                          </div>
                        )
                      )}
                                    </div>
                                  );
                                })}
                              </React.Fragment>
                            ))}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                {moreHidden && (
                  <p className="text-[14px] text-[#5E6168]">
                    {lockedPayable[0].label} is your next module. The one after it shows here once {lockedPayable[0].label} is open.
                  </p>
                )}
              </div>
            )}
          </div>
        </>
      )}

      {joinDialog}

      {orderModalOpen && isFreeCourse && user && !isEducator && !isAdmin && (
        <FreeEnrolDialog
          course={course}
          lessons={lessons}
          userId={user.uid}
          ugxPerUsd={rateData.ugxPerUsd}
          onClose={() => setOrderModalOpen(false)}
          onSuccess={handleEnrolled}
        />
      )}

      {/* The order window of a paid course: single modules or the whole course (learners only) */}
      {!isFreeCourse && user && !isEducator && !isAdmin && (
        <CourseUnitOrderModal
          isOpen={orderModalOpen}
          course={course}
          lessons={lessons}
          userId={user.uid}
          existingEnrolment={activeEnrolment}
          initialMode={orderModalMode}
          preselectedUnitIds={orderPreselectedUnitIds}
          onClose={() => setOrderModalOpen(false)}
          onSuccess={handleEnrolled}
        />
      )}

      {/* IN-APP LIVE LECTURE CLASSROOM MODAL */}
      <LiveLectureClassroomModal
        isOpen={Boolean(activeLiveSession)}
        session={activeLiveSession}
        courses={[course]}
        onSessionEnded={async () => {
          try {
            const fetchedMaterials = await educationService.getLearningMaterials(course.id, {
              includeDraftsForStaff: hasCourseStaffPrivilege,
              isAdmin: hasCourseAdminPrivilege,
            });
            const visibleMaterials = hasCourseAdminPrivilege
              ? fetchedMaterials
              : hasCourseStaffPrivilege
              ? fetchedMaterials.filter(
                  (m) => isMaterialVisibleToLearner(m) || (user?.uid ? m.submittedById === user.uid : false)
                )
              : fetchedMaterials.filter(isMaterialVisibleToLearner);
            setMaterials(visibleMaterials);
          } catch {}
        }}
        currentUser={
          user
            ? {
                uid: user.uid,
                displayName: user.displayName || user.email?.split('@')[0] || 'Learner',
                email: user.email || undefined,
                role: isAdmin ? 'admin' : isEducator ? 'educator' : 'learner',
              }
            : null
        }
        onClose={() => setActiveLiveSession(null)}
      />

      {/* Learner Course Unenrolment Confirmation Modal */}
      <ConfirmDialogModal
        isOpen={unenrolConfirmOpen}
        title="Unenrol from this course?"
        message={`"${course.title}" will leave My courses. You can enrol again at any time.`}
        confirmLabel="Unenrol"
        cancelLabel="Stay enrolled"
        variant="danger"
        isProcessing={unenrolling}
        onConfirm={handleConfirmUnenrol}
        onClose={() => {
          if (!unenrolling) setUnenrolConfirmOpen(false);
        }}
      />

    </div>
  );
};
