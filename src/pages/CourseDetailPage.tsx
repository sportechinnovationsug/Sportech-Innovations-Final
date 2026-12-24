import React, { useEffect, useState } from 'react';
import { applyFreeTrial, freeTrialDaysLeft, isTrialEnrolment, isTrialCourse, NO_FREE_TRIAL, type FreeTrialInfo } from '../utils/freeTrial';
import {
  ArrowLeft,
  Clock,
  BookOpen,
  CheckCircle2,
  Sparkles,
  User,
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
import { CourseUnitOrderModal } from '../components/education/CourseUnitOrderModal';
import { ConfirmDialogModal } from '../components/ConfirmDialogModal';
import { getCourseCoverImage } from '../utils/courseImages';
import { groupUnitsByYearAndSemester } from '../utils/academicStructure';
import { isMaterialVisibleToLearner } from '../utils/approvalHelpers';
import { resolveCoursePricing, useForexRate } from '../utils/forex';
import {
  getEnrolmentUnitAccess,
  isOwnedUnitSequentiallyUnlocked,
  resolveUnitFeeAllocations,
} from '../utils/unitPricing';
import { buildCourseSharePayload } from '../utils/shareHelpers';
import { ShareButton } from '../components/common/ShareButton';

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

  const openOrderModal = (mode: 'full' | 'selected_units', unitIds: string[] = []) => {
    if (!user) {
      openAuthModal();
      return;
    }
    if (requiresEmailVerification) {
      setErrorMsg('Please verify your email address before enrolling or purchasing course units.');
      return;
    }
    setErrorMsg(null);
    setSuccessMsg(null);
    setOrderModalMode(mode);
    setOrderPreselectedUnitIds(unitIds);
    setOrderModalOpen(true);
  };

  // Task 8.3: pay for the whole course online with Pesapal. The price comes from the
  // database; the course unlocks only after the server confirms the payment.
  const [payingOnline, setPayingOnline] = useState(false);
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
    if (!user) {
      openAuthModal();
      return;
    }
    openOrderModal('full', []);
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
  const accessInfo = getEnrolmentUnitAccess(activeEnrolment, lessons, hasCourseStaffPrivilege);
  const canViewContent = isEnrolled || hasCourseStaffPrivilege;

  const getServiceBadgeClass = () => {
    switch (course.serviceId) {
      case 'code-academy':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      case 'athlete-education':
        return 'bg-indigo-50 text-indigo-700 border-indigo-200';
      case 'coach-education':
        return 'bg-teal-50 text-teal-800 border-teal-200';
      case 'referees-academy':
        return 'bg-amber-50 text-amber-800 border-amber-200';
    }
  };

  return (
    <div className="space-y-8 sm:space-y-10 pb-16 sm:pb-20 max-w-[1440px] 3xl:max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 pt-5 sm:pt-8 bg-white text-slate-900">
      
      {/* Top Action Strip: Back & Share Course */}
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 transition-colors py-1.5 px-3 rounded-lg hover:bg-slate-100 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Course Directory</span>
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
          label="Share Course"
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
      <div className="relative rounded-2xl overflow-hidden bg-white border border-slate-200 shadow-sm">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          
          {/* Thumbnail & Badges */}
          <div className="lg:col-span-5 relative h-64 lg:h-auto min-h-[320px] bg-[#0f172a]">
            {getCourseCoverImage(course) ? (
              <img
                src={getCourseCoverImage(course)}
                alt={course.title}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-black flex items-center justify-center" aria-hidden="true">
                <GraduationCap className="w-14 h-14 text-[#245BFF]" strokeWidth={1.5} />
              </div>
            )}
            <div className="absolute inset-0 bg-linear-to-t from-slate-950/70 via-transparent to-transparent lg:bg-linear-to-r" />
            <div className="absolute top-4 left-4 flex gap-2 flex-wrap">
              <span className={`px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider border shadow-xs ${getServiceBadgeClass()}`}>
                {course.serviceId === 'code-academy' ? 'Code Academy' : course.serviceId === 'athlete-education' ? 'Athlete Education' : course.serviceId === 'referees-academy' ? 'Referees Academy' : 'Coach Education'}
              </span>
              {course.category && (
                <span className="px-2.5 py-1 rounded-md text-[10px] font-semibold bg-white/90 text-slate-800 shadow-xs border border-slate-200">
                  {course.category}
                </span>
              )}
              {course.subcategory && (
                <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-indigo-600 text-white shadow-xs border border-indigo-700">
                  {course.subcategory}
                </span>
              )}
              {(course.year || course.semester) && (
                <span className="px-2.5 py-1 rounded-md text-[10px] font-bold bg-teal-600 text-white shadow-xs border border-teal-700">
                  {course.year || 'Year 1'}{course.semester ? ` • ${course.semester}` : ''}
                </span>
              )}
            </div>
          </div>

          {/* Details & Actions */}
          <div className="lg:col-span-7 p-4 sm:p-8 flex flex-col justify-between space-y-5 sm:space-y-6 min-w-0">
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
                {course.duration && (
                  <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                    <Clock className="w-3.5 h-3.5 text-blue-600" />
                    {course.duration}
                  </span>
                )}
                {course.level && (
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                    Level: {course.level}
                  </span>
                )}
                {course.deliveryMode && (
                  <span className="px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-medium">
                    {course.deliveryMode}
                  </span>
                )}
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 leading-snug">
                {course.title}
              </h1>

              <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                {course.description}
              </p>

              {course.instructorName && (
                <div className="pt-2 flex items-center gap-3 text-xs text-slate-600">
                  <div className="w-8 h-8 rounded-full bg-slate-100 flex items-center justify-center text-slate-700 border border-slate-200 font-bold">
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="font-semibold text-slate-900">{course.instructorName}</div>
                    <div className="text-[11px] text-slate-500">{course.instructorRole}</div>
                  </div>
                </div>
              )}

              {/* Course Tuition (UGX + Live FOREX USD Equivalent or Free Course) */}
              {(() => {
                const pricing = resolveCoursePricing(course, rateData.ugxPerUsd);
                return (
                  <div
                    className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      pricing.isFree
                        ? 'bg-emerald-50 border-emerald-200'
                        : 'bg-slate-50 border-slate-200'
                    }`}
                  >
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                        {isEducator || isAdmin ? 'Course Tuition Reference' : 'Course Tuition Fee'}
                      </div>
                      {pricing.isFree ? (
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className="px-2.5 py-0.5 rounded-md bg-emerald-600 text-white text-sm font-bold">
                            Free
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-baseline gap-2.5 mt-0.5 flex-wrap">
                          <span className="text-xl font-black text-slate-900">
                            {pricing.ugxFormatted}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-extrabold">
                            &asymp; {pricing.usdFormatted} USD
                          </span>
                        </div>
                      )}
                    </div>

                    {!pricing.isFree && (
                      <div className="flex items-center gap-2 text-[11px] text-slate-500">
                        <span>
                          FOREX: 1 USD = UGX {rateData.ugxPerUsd.toLocaleString()}
                        </span>
                        <button
                          type="button"
                          onClick={() => refreshRate()}
                          disabled={loadingForex}
                          className="p-1.5 rounded-lg bg-white hover:bg-blue-50 text-blue-600 border border-slate-200 cursor-pointer disabled:opacity-50"
                          title="Refresh live FOREX rate"
                        >
                          <RefreshCw className={`w-3 h-3 ${loadingForex ? 'animate-spin' : ''}`} />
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
                    <span className="block mt-2">
                      <button
                        type="button"
                        onClick={handlePayOnline}
                        disabled={payingOnline}
                        className="btn-primary min-h-[40px] px-4 text-sm"
                      >
                        {payingOnline ? 'Opening Pesapal…' : payOnlineLabel}
                      </button>
                      <span className="block mt-1 text-[12px] text-[#6B6B66]">Mobile money or card through Pesapal. The course opens as soon as the payment is confirmed.</span>
                    </span>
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
                        <span className="truncate">Materials &amp; Videos</span>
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
                        <span className="truncate">Live Lectures</span>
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
                        <span className="truncate">Grade Learners</span>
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
                        <span className="truncate">Student Q&amp;A</span>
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
                        <span className="truncate">Progress Reports</span>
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
                        <span className="truncate">Suggest Update</span>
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
                    <div className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold flex items-center justify-center gap-2">
                      <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>
                        {accessInfo.accessScope === 'partial_units'
                          ? `Partial Enrolment: ${accessInfo.ownedCount} of ${accessInfo.totalUnitsCount} Units Unlocked`
                          : 'Full Course Enrolled (All Units Unlocked)'}
                      </span>
                    </div>

                    {accessInfo.accessScope === 'partial_units' && accessInfo.remainingUnitsCount > 0 && (
                      <button
                        type="button"
                        onClick={() => openOrderModal('selected_units', [])}
                        className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs transition-colors shadow-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Layers className="w-3.5 h-3.5" />
                        <span>Pay / Unlock More Units ({accessInfo.remainingUnitsCount})</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => setCurrentView('learner-dashboard')}
                      className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider transition-colors shadow-xs cursor-pointer"
                    >
                      Open in Dashboard
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="text-[11px] text-slate-500">
                      {accessInfo.accessScope === 'partial_units'
                        ? 'You can unlock additional units individually or upgrade to all units anytime.'
                        : 'You have active access to all syllabus units in this course.'}
                    </span>
                    <button
                      type="button"
                      onClick={() => setUnenrolConfirmOpen(true)}
                      className="px-3 py-1.5 rounded-lg bg-white hover:bg-red-50 text-red-600 border border-red-200 text-[11px] font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer shrink-0"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Unenrol from Course</span>
                    </button>
                  </div>
                </div>
              ) : (
                (() => {
                  const isFreeCourse = resolveCoursePricing(course, rateData.ugxPerUsd).isFree;
                  const offerUnits = !isFreeCourse && lessons.length > 0;
                  const offersTrial = !isFreeCourse && isTrialCourse(freeTrial, course.id) && !pendingPaymentRequest;
                  const offerPayOnline = !isFreeCourse && !pendingPaymentRequest;
                  return (
                    <div className="space-y-2.5">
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
                            <span>Pay for the whole course or unit by unit ({lessons.length} units)</span>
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
                            <span>Pay per unit</span>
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
        <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-4 shadow-xs">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-600" />
            <span>Learning Objectives</span>
          </h3>
          <ul className="space-y-2.5 text-xs text-slate-600">
            {course.learningObjectives?.filter((o) => o && o.trim()).map((obj, idx) => (
              <li key={idx} className="flex items-start gap-2.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-600 mt-1.5 shrink-0" />
                <span className="leading-relaxed">{obj}</span>
              </li>
            ))}
          </ul>
        </div>
        )}

        {/* Prerequisites & Requirements */}
        <div className="p-6 rounded-2xl bg-white border border-slate-200 space-y-4 shadow-xs">
          <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
            <Shield className="w-5 h-5 text-blue-600" />
            <span>Prerequisites & Requirements</span>
          </h3>
          <p className="text-xs text-slate-600 leading-relaxed">
            {course.prerequisites || 'No previous experience needed. Open to all students, athletes, and coaches.'}
          </p>
          {(course.deliveryMode || course.duration) && (
            <div className="pt-2 p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-1">
              {course.deliveryMode && (
                <>
                  <div className="font-semibold text-slate-800">Delivery Format:</div>
                  <div>{course.deliveryMode}</div>
                </>
              )}
              {course.duration && (
                <>
                  <div className={`font-semibold text-slate-800 ${course.deliveryMode ? 'pt-1' : ''}`}>Estimated Commitment:</div>
                  <div>{course.duration}</div>
                </>
              )}
            </div>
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
                  {(session.lessonTitle || session.topicTitle) && (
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
      {!user ? (
        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-slate-200 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
              <BookOpen className="w-5 h-5 text-[#245BFF] shrink-0" aria-hidden="true" />
              <span>What you'll study{lessons.length > 0 ? ` (${lessons.length} units)` : ''}</span>
            </h3>
          </div>
          {loadingLessons ? (
            <div className="py-6 text-center text-xs text-slate-500">Loading the course outline…</div>
          ) : lessons.length > 0 ? (
            <ol className="divide-y divide-[#E6E6E0] border border-[#E6E6E0] rounded-xl">
              {lessons.map((lesson, idx) => (
                <li key={lesson.id} className="flex items-center gap-3 px-4 py-3">
                  <span className="w-7 h-7 rounded-full bg-[#F5F5F0] text-[12px] font-bold text-black flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <span className="flex-1 min-w-0 text-[14px] text-black">{lesson.title}</span>
                  <Lock className="w-4 h-4 text-[#6B6B66] shrink-0" aria-label="Locked" />
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-[14px] text-[#6B6B66]">The unit list will appear here once it is published.</p>
          )}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <p className="text-[13px] text-[#6B6B66]">
              Lessons, videos, assignments and quizzes open once you sign in and enrol.
            </p>
            <button type="button" onClick={openAuthModal} className="btn-primary min-h-[44px] shrink-0 gap-2 px-5 text-sm">
              <LogIn className="w-4 h-4" aria-hidden="true" />
              <span>Sign in to start learning</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Course Syllabus / Lessons List */}
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-blue-600 shrink-0" />
                <span>Course Syllabus & Units ({lessons.length})</span>
              </h3>
              <span className="text-xs text-slate-500">Expand units to preview summary</span>
            </div>

            {loadingLessons ? (
              <div className="py-8 text-center text-xs text-slate-500">
                <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2" />
                Loading syllabus from the database...
              </div>
            ) : (
              <div className="space-y-6">
                {groupUnitsByYearAndSemester(lessons, course).map((yearGroup) => (
                  <div
                    key={yearGroup.yearLabel}
                    className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                      <div className="flex items-center gap-2">
                        <span className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-xs font-bold">
                          {yearGroup.yearLabel}
                        </span>
                        <span className="text-xs font-semibold text-slate-600">
                          {yearGroup.semesters.length} {yearGroup.semesters.length === 1 ? 'Semester' : 'Semesters'}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-4">
                      {yearGroup.semesters.map((semGroup) => (
                        <div key={`${yearGroup.yearLabel}_${semGroup.semesterLabel}`} className="space-y-2.5">
                          <div className="flex items-center gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-800 border border-blue-200 text-[11px] font-bold">
                              {semGroup.semesterLabel}
                            </span>
                            <span className="text-[11px] text-slate-500">
                              {semGroup.units.length} {semGroup.units.length === 1 ? 'Unit' : 'Units'}
                            </span>
                          </div>

                          <div className="space-y-3">
                            {semGroup.units.map(({ unit: lesson, globalIndex: idx }) => {
                              const isExpanded = expandedLessonId === lesson.id;
                              const unitAlloc = unitAllocations.allocationsByLessonId[lesson.id];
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
                                  className="rounded-xl bg-white border border-slate-200 overflow-hidden transition-all shadow-xs"
                                >
                                  <button
                                    onClick={() => setExpandedLessonId(isExpanded ? null : lesson.id)}
                                    className="w-full p-4 text-left flex items-center justify-between hover:bg-slate-50 transition-colors"
                                  >
                                    <div className="flex items-center gap-3 min-w-0">
                                      <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 font-bold text-xs flex items-center justify-center border border-blue-200 shrink-0">
                                        {idx + 1}
                                      </span>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-2 flex-wrap">
                                          <h4 className="text-sm font-semibold text-slate-900">{lesson.title}</h4>
                                          <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                                            {lesson.year || yearGroup.yearLabel} • {lesson.semester || semGroup.semesterLabel}
                                          </span>
                                          {unitAlloc && (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-amber-50 text-amber-900 border border-amber-200">
                                              {unitAlloc.percentage}% Fee
                                              {!unitAllocations.coursePricing.isFree &&
                                                ` • ${unitAlloc.ugxFormatted} (${unitAlloc.usdFormatted})`}
                                            </span>
                                          )}
                                          {isOwned && isEnrolled && !hasCourseStaffPrivilege && (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-0.5">
                                              <Unlock className="w-2.5 h-2.5" />
                                              <span>Unlocked</span>
                                            </span>
                                          )}
                                          {!canAccessThisUnit && !(isEducator || isAdmin) && (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-0.5">
                                              <Lock className="w-2.5 h-2.5" />
                                              <span>
                                                {!isOwned
                                                  ? 'Unit Not Purchased'
                                                  : `Complete Unit ${(blockingUnitIndex ?? idx - 1) + 1} First`}
                                              </span>
                                            </span>
                                          )}
                                          {(isEducator || isAdmin) && (
                                            <span className="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                              {hasCourseStaffPrivilege ? 'Faculty Access' : 'Read-Only Preview'}
                                            </span>
                                          )}
                                        </div>
                                        <div className="flex items-center gap-2.5 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                                          <span>{lesson.estimatedDuration}</span>
                                          <span>•</span>
                                          <span className="capitalize">{lesson.contentType.replace('_', ' ')}</span>
                                          {lesson.instructorName && (
                                            <>
                                              <span>•</span>
                                              <span className="font-semibold text-blue-700">
                                                Instructor: {lesson.instructorName}
                                              </span>
                                            </>
                                          )}
                              {lesson.topics && lesson.topics.length > 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-blue-50 text-blue-700 font-medium text-[10px] border border-blue-200">
                                  {lesson.topics.length} Topics
                                </span>
                              )}
                              {lesson.videos && lesson.videos.length > 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-red-50 text-red-700 font-medium text-[10px] border border-red-200">
                                  {lesson.videos.length} Videos
                                </span>
                              )}
                              {lesson.exercises && lesson.exercises.length > 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-amber-50 text-amber-800 font-medium text-[10px] border border-amber-200">
                                  {lesson.exercises.length} Exercises
                                </span>
                              )}
                              {lesson.quizQuestions && lesson.quizQuestions.length > 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-emerald-50 text-emerald-700 font-medium text-[10px] border border-emerald-200">
                                  {lesson.quizQuestions.length} MCQs
                                </span>
                              )}
                              {lesson.resources && lesson.resources.length > 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-purple-50 text-purple-700 font-medium text-[10px] border border-purple-200">
                                  {lesson.resources.length} PDFs
                                </span>
                              )}
                              {lesson.books && lesson.books.length > 0 && (
                                <span className="px-1.5 py-0.2 rounded bg-sky-50 text-sky-700 font-medium text-[10px] border border-sky-200">
                                  {lesson.books.length} Books
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        {isExpanded ? (
                          <ChevronUp className="w-4 h-4 text-slate-400" />
                        ) : (
                          <ChevronDown className="w-4 h-4 text-slate-400" />
                        )}
                      </button>

                      {isExpanded && (
                        (canAccessThisUnit || isEducator || isAdmin) ? (
                          <div className="px-4 pb-5 pt-3 border-t border-slate-100 bg-slate-50/50 space-y-3">
                            {(isEducator || isAdmin) && !hasCourseStaffPrivilege && (
                              <div className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-[11px] text-slate-600 font-medium">
                                Faculty Syllabus Preview (Read-Only) — This course belongs to another academy outside your assigned teaching scope.
                              </div>
                            )}
                            <UnitRichContentViewer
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
                          <div className="px-5 py-4 border-t border-slate-100 text-xs bg-amber-50/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div className="flex items-start gap-3">
                              <div className="w-8 h-8 rounded-lg bg-amber-100 text-amber-800 border border-amber-300 flex items-center justify-center shrink-0 mt-0.5">
                                <Lock className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="font-bold text-slate-900 text-xs flex items-center gap-1.5 flex-wrap">
                                  <span>Unit Content Locked</span>
                                  <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-amber-100 text-amber-900 border border-amber-300">
                                    {unitAlloc
                                      ? unitAllocations.coursePricing.isFree
                                        ? `${unitAlloc.percentage}% Share • Free Enrolment`
                                        : `${unitAlloc.percentage}% Share • ${unitAlloc.ugxFormatted} (${unitAlloc.usdFormatted})`
                                      : 'Unit Order Required'}
                                  </span>
                                </div>
                                <p className="text-slate-600 mt-1 leading-relaxed">
                                  Pay flexibly for just this individual course unit, or unlock all units in the course together.
                                </p>
                              </div>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 flex-wrap">
                              <button
                                type="button"
                                onClick={() => openOrderModal('selected_units', [lesson.id])}
                                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                              >
                                <Unlock className="w-3.5 h-3.5" />
                                <span>
                                  {unitAlloc && !unitAllocations.coursePricing.isFree
                                    ? `Unlock This Unit (${unitAlloc.ugxFormatted})`
                                    : 'Unlock This Unit'}
                                </span>
                              </button>
                              <button
                                type="button"
                                onClick={() => openOrderModal('full', [])}
                                className="px-3.5 py-2 rounded-xl bg-white hover:bg-slate-100 text-slate-800 border border-slate-300 font-semibold text-xs flex items-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                                <span>All Units</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="px-5 py-4 border-t border-slate-100 text-xs bg-slate-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                            <div className="flex items-start gap-3">
                              <div className="w-8 h-8 rounded-lg bg-slate-200 text-slate-600 border border-slate-300 flex items-center justify-center shrink-0 mt-0.5">
                                <Lock className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="font-bold text-slate-900 text-xs">
                                  Sequential Unit Progression Locked
                                </div>
                                <p className="text-slate-600 mt-1 leading-relaxed">
                                  Owned units must be studied in order. Complete all materials, videos, and assessments in Unit {(blockingUnitIndex ?? idx - 1) + 1} inside your Learner Dashboard Study Room to unlock this unit.
                                </p>
                              </div>
                            </div>
                            <button
                              onClick={() => setCurrentView('learner-dashboard')}
                              className="shrink-0 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                            >
                              <BookOpen className="w-3.5 h-3.5" />
                              <span>Go to Study Room</span>
                            </button>
                          </div>
                        )
                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
              </div>
            )}
          </div>
        </>
      )}

      {/* Flexible Unit / Full-Course Order Modal (Learners Only) */}
      {user && !isEducator && !isAdmin && (
        <CourseUnitOrderModal
          isOpen={orderModalOpen}
          course={course}
          lessons={lessons}
          userId={user.uid}
          existingEnrolment={activeEnrolment}
          initialMode={orderModalMode}
          preselectedUnitIds={orderPreselectedUnitIds}
          onClose={() => setOrderModalOpen(false)}
          onSuccess={(updatedEnrolment, message) => {
            if (updatedEnrolment) {
              if (updatedEnrolment.status === 'pending_payment' && isTrialCourse(freeTrial, course.id)) {
                // Free trial: reload so the database opens the lessons.
                setReloadKey((k) => k + 1);
              }
              if (updatedEnrolment.status === 'active') setActiveEnrolment(updatedEnrolment);
              setIsEnrolled(updatedEnrolment.status === 'active');
              setPendingPaymentRequest(
                updatedEnrolment.paymentOrders?.some((o) => o.status === 'requested') ? updatedEnrolment : null
              );
            }
            // A paid-course request shows the "Awaiting payment confirmation" notice instead.
            if (!updatedEnrolment || updatedEnrolment.status === 'active') setSuccessMsg(message);
            onEnrolSuccess();
          }}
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
        title="Unenrol from Course"
        message={`Are you sure you want to unenrol from "${course.title}"? Your course access will be deactivated from your dashboard, though you can re-enrol anytime later.`}
        confirmLabel="Confirm Unenrolment"
        cancelLabel="Stay Enrolled"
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
