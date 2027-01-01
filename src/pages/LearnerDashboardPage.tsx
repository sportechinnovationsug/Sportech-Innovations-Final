import { FinalExam } from '../components/education/FinalExam';
import { FinalPanel } from '../components/education/FinalPanel';
import { MyMarks } from '../components/education/MyMarks';
import { finalsService, type FinalPaper, type ModuleFinal } from '../services/finalsService';
import { ModuleProjectPanel } from '../components/education/ModuleProjectPanel';
import { TrainingLetterCard } from '../components/education/TrainingLetterCard';
import type { TrainingLetter } from '../documents/trainingLetterLayout';
import { moduleProject, type ModuleProject } from '../utils/moduleProjects';
import { courseModuleTasks, isModuleFinished, moduleTask, unitChecklist, type ModuleTask } from '../utils/studyParts';
import { ModuleAssessmentPanel } from '../components/education/ModuleAssessmentPanel';
import { lockedModules, moduleFee, partIds, payableModuleOf, payableModules, shownModules } from '../utils/modulePayment';
import { ReadMore } from '../components/common/ReadMore';
import { placementSummary } from '../utils/educationLevels';
import React, { useCallback, useEffect, useState, useMemo, useRef } from 'react';
import { useDialogA11y } from '../hooks/useDialogA11y';
import { applyFreeTrial, freeTrialDaysLeft, isTrialEnrolment, NO_FREE_TRIAL, type FreeTrialInfo } from '../utils/freeTrial';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Award,
  PlayCircle,
  ArrowRight,
  Sparkles,
  Check,
  X,
  FileCheck,
  GraduationCap,
  FileText,
  HelpCircle,
  AlertCircle,
  Lock,
  Unlock,
  LogOut,
  Percent,
  RotateCcw,
  ThumbsUp,
  MessageSquare,
  UserCheck,
  Heart,
  BarChart3,
  Download,
  Radio,
  Calendar,
  Film,
  Users,
  Hammer,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { educationService } from '../services/educationService';
import { getReadableErrorMessage } from '../firebase/errors';
import {
  dispatchRuntimeNotice,
  safeFiniteNumber,
  safeFormatDate,
  safeParseJson,
  safePercentage,
  safeStorageGet,
  safeStorageSet,
} from '../utils/safeHelpers';
import { PopupMessageNotice } from '../components/PopupMessageNotice';
import { Enrolment, Course, CourseInteraction, IssuedCertificate, IssuedTranscript, Lesson, Progress, ServiceId, Submission, LearningMaterial, LiveLectureSession } from '../types';
import { UnitRichContentViewer } from '../components/education/UnitRichContentViewer';
import { getCourseCoverImage } from '../utils/courseImages';
import { BrandMedallion, MilkTexture, useServiceBrand } from '../components/common/BrandSurfaces';

/** Plain academy names for labels (in place of codes such as "code-academy"). */
const ACADEMY_LABELS: Record<string, string> = {
  'code-academy': 'Code Academy',
  'athlete-education': 'Athlete Academy',
  'coach-education': 'Coaches Academy',
  'referees-academy': 'Referees Academy',
};
const academyLabel = (id?: string | null) => (id && ACADEMY_LABELS[id]) || 'Sportech Education';
import { InAppMediaViewerModal, InAppMediaItem } from '../components/education/InAppMediaViewerModal';
import { AssessmentHandInModal } from '../components/education/AssessmentHandInModal';
import { StudyMaterialModal } from '../components/education/StudyMaterialModal';
import { CourseUnitOrderModal } from '../components/education/CourseUnitOrderModal';
import { ConfirmDialogModal } from '../components/ConfirmDialogModal';
import {
  StudentInstructorFeedbackModal,
  InteractionTargetContext,
} from '../components/education/StudentInstructorFeedbackPanel';
import {
  collectAvailableUnitInstructors,
  resolveTargetInstructor,
} from '../utils/instructorResolver';
import {
  calculateEducationalPacing,
  learningSessionTracker,
  LearnerJourneyPosition,
} from '../utils/learningSessionTracker';
import { groupUnitsByYearAndSemester, moduleGroups, moduleHeadings, modulesLabel, onlyShown, partsLabel, partWord, unitNumber, wordFor, unitsInOrder } from '../utils/academicStructure';
import { ModuleHeading } from '../components/courses/ModuleHeading';
import {
  isMaterialVisibleToLearner,
  isGradeApprovedForLearner,
  isGradeRevisionApproved,
  isInteractionReplyApproved,
} from '../utils/approvalHelpers';
import { useForexRate } from '../utils/forex';
import {
  getEnrolmentUnitAccess,
  isOwnedUnitSequentiallyUnlocked,
  resolveUnitFeeAllocations, formatUnitLabel } from '../utils/unitPricing';
import { getCustomBranding, subscribeToBrandingChanges, BrandingConfig } from '../utils/branding';
import { LearnerProgressReportSection } from '../components/progress/LearnerProgressReportSection';
import {
  buildLearnerProgressReport,
  percentageToGradeLetter,
} from '../utils/learnerProgressReporting';
import { LiveLectureClassroomModal } from '../components/live/LiveLectureClassroomModal';
import { formatCountdownUntil, formatScheduledDateTime } from '../utils/streamEmbed';
import { DocumentModal, type TrainingPaper } from '../components/education/DocumentModal';
import { gradeLetter, PASS_MARK } from '../utils/gradeScale';

interface LearnerDashboardPageProps {
  setCurrentView: (view: string) => void;
  setSelectedCourse: (course: Course) => void;
  activePlatform?: ServiceId | null;
  openAuthModal: () => void;
  onSwitchPlatform?: () => void;
  onVerifyCertificate?: (certId: string) => void;
}

export const LearnerDashboardPage: React.FC<LearnerDashboardPageProps> = ({
  setCurrentView,
  activePlatform,
  openAuthModal,
  onVerifyCertificate,
}) => {
  const { user, profile, isEducator, isAdmin, loading: authLoading, requiresEmailVerification } = useAuth();
  
  const [enrolments, setEnrolments] = useState<Enrolment[]>([]);
  const [freeTrial, setFreeTrial] = useState<FreeTrialInfo>(NO_FREE_TRIAL);
  const [coursesMap, setCoursesMap] = useState<Record<string, Course>>({});
  const [progressMap, setProgressMap] = useState<Record<string, Progress[]>>({});
  const [lessonsMap, setLessonsMap] = useState<Record<string, Lesson[]>>({});
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [interactions, setInteractions] = useState<CourseInteraction[]>([]);
  const [feedbackTarget, setFeedbackTarget] = useState<InteractionTargetContext | null>(null);
  const [brandingConfig, setBrandingConfig] = useState<BrandingConfig>(() => getCustomBranding());
  const [loading, setLoading] = useState(true);
  // Academy logos for the header and the course covers (follow "Logos & Slogans").
  const academyBrands: Record<string, { logo: string; zoom: number }> = {
    'code-academy': useServiceBrand('code-academy'),
    'athlete-education': useServiceBrand('athlete-education'),
    'coach-education': useServiceBrand('coach-education'),
    'referees-academy': useServiceBrand('referees-academy'),
    'sportech-education': useServiceBrand('sportech-education'),
  };
  const brandFor = (id?: string | null) => (id && academyBrands[id]) || academyBrands['sportech-education'];
  const { rateData } = useForexRate();

  const [orderModalTarget, setOrderModalTarget] = useState<{
    course: Course;
    lessons: Lesson[];
    enrolment: Enrolment;
    preselectedUnitIds: string[];
    mode: 'full' | 'selected_units';
  } | null>(null);
  const [unenrolTarget, setUnenrolTarget] = useState<{
    courseId: string;
    courseTitle: string;
  } | null>(null);
  const [unenrolling, setUnenrolling] = useState(false);
  const [dashboardNotice, setDashboardNotice] = useState<string | null>(null);
  const [dashboardView, setDashboardView] = useState<'workspace' | 'my-marks' | 'progress-reports' | 'live-lectures'>('workspace');
  const [liveSessions, setLiveSessions] = useState<LiveLectureSession[]>([]);
  const [activeLiveSession, setActiveLiveSession] = useState<LiveLectureSession | null>(null);

  useEffect(() => {
    return subscribeToBrandingChanges((updated) => {
      setBrandingConfig(updated);
    });
  }, []);

  const [activeMaterialToSubmit, setActiveMaterialToSubmit] = useState<LearningMaterial | null>(null);

  // Active study session modal
  const [activeCourseId, setActiveCourseId] = useState<string | null>(null);
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  // The assessment of a whole module that is open in the study room, instead of a sub-module.
  const [openModuleTask, setOpenModuleTask] = useState<{ courseId: string; moduleId: string; isProject?: boolean; isFinal?: boolean } | null>(null);
  const [finals, setFinals] = useState<{ courseId: string; list: ModuleFinal[] } | null>(null);
  const [openPaper, setOpenPaper] = useState<{ paper: FinalPaper; heading: string } | null>(null);
  const [projectChoices, setProjectChoices] = useState<string[]>([]);
  useEffect(() => {
    if (!activeCourseId) setOpenModuleTask(null);
  }, [activeCourseId]);
  const [updatingProgress, setUpdatingProgress] = useState(false);

  // The certificate or transcript that is open. The database makes it when the learner asks.
  const [openDocument, setOpenDocument] = useState<{ certificate?: IssuedCertificate; transcript?: IssuedTranscript; letter?: TrainingLetter; paper?: TrainingPaper } | null>(null);
  const [askingFor, setAskingFor] = useState<string | null>(null);

  // In-App Media Viewer Modal state
  const [activeMediaModal, setActiveMediaModal] = useState<InAppMediaItem | null>(null);

  // Active study material viewer state (for non-assessment learning notes, videos, diagrams)
  const [activeStudyMaterial, setActiveStudyMaterial] = useState<LearningMaterial | null>(null);

  // Tracking for completed readings and watched videos (persisted locally per learner)
  const [readMaterialIds, setReadMaterialIds] = useState<Set<string>>(() => {
    const parsed = safeParseJson<unknown[]>(
      safeStorageGet(`sportech_read_materials_${user?.uid || 'guest'}`),
      []
    );
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []);
  });

  const [watchedVideoIds, setWatchedVideoIds] = useState<Set<string>>(() => {
    const parsed = safeParseJson<unknown[]>(
      safeStorageGet(`sportech_watched_videos_${user?.uid || 'guest'}`),
      []
    );
    return new Set(Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : []);
  });

  const [lockedUnitNotification, setLockedUnitNotification] = useState<string | null>(null);
  const [resumeMaterialId, setResumeMaterialId] = useState<string | null>(null);
  const [lastJourneyPos, setLastJourneyPos] = useState<LearnerJourneyPosition | null>(null);

  useEffect(() => {
    if (!user) return;
    const parsedR = safeParseJson<unknown[]>(safeStorageGet(`sportech_read_materials_${user.uid}`), []);
    if (Array.isArray(parsedR) && parsedR.length > 0) {
      setReadMaterialIds(new Set(parsedR.filter((x): x is string => typeof x === 'string')));
    }
    const parsedW = safeParseJson<unknown[]>(safeStorageGet(`sportech_watched_videos_${user.uid}`), []);
    if (Array.isArray(parsedW) && parsedW.length > 0) {
      setWatchedVideoIds(new Set(parsedW.filter((x): x is string => typeof x === 'string')));
    }
    setLastJourneyPos(learningSessionTracker.getLastPosition(user.uid));
  }, [user]);

  // Refresh resume position banner whenever modals close or unit changes
  useEffect(() => {
    if (!user) return;
    const localPos = learningSessionTracker.getLastPosition(user.uid);
    if (localPos) {
      setLastJourneyPos(localPos);
    } else if (profile?.lastLearningSession) {
      const updatedMs = new Date(profile.lastLearningSession.updatedAt).getTime();
      setLastJourneyPos({
        lastCourseId: profile.lastLearningSession.courseId,
        lastCourseTitle: profile.lastLearningSession.courseTitle,
        lastServiceId: profile.lastLearningSession.serviceId,
        lastLessonId: profile.lastLearningSession.lessonId,
        lastLessonTitle: profile.lastLearningSession.lessonTitle,
        lastMaterialId: profile.lastLearningSession.materialId,
        lastMaterialTitle: profile.lastLearningSession.materialTitle,
        scrollPercent: profile.lastLearningSession.scrollPercent,
        videoTimestamp: profile.lastLearningSession.videoTimestamp,
        timeSpentSeconds: profile.lastLearningSession.timeSpentSeconds,
        lastStudiedAt: Number.isFinite(updatedMs) ? updatedMs : Date.now(),
      });
    }
  }, [user, profile?.lastLearningSession, activeCourseId, activeLessonId, activeMediaModal, activeStudyMaterial]);

  type Place = { courseId?: string; lessonId?: string };
  const unitMaterialsOf = (lesson: Lesson, first: boolean) =>
    materials.filter((m) => (m.lessonId ? m.lessonId === lesson.id : first && !m.moduleId && m.courseId === lesson.courseId));

  /** Saves what is finished in one sub-module, so that it is there on another phone too. */
  const syncFinished = (reads: Set<string>, watched: Set<string>, id: string, place?: Place) => {
    const courseId = place?.courseId || activeCourseId;
    const lessons = courseId ? lessonsMap[courseId] || [] : [];
    const lesson = lessons.find((l) => l.id === (place?.lessonId || (place ? '' : currentLesson?.id)));
    if (!user || !courseId || !lesson) return;
    const list = unitChecklist(lesson, unitMaterialsOf(lesson, lessons[0]?.id === lesson.id));
    const own = new Set([...list.readings, ...list.audios, ...list.practice, ...list.videos, id]);
    educationService.syncUnitMaterialCompletion(user.uid, courseId, lesson.id, [...reads].filter((x) => own.has(x)), [...watched].filter((x) => own.has(x)));
  };

  const handleMarkRead = (id: string, place?: Place) => {
    const next = new Set(readMaterialIds).add(id);
    setReadMaterialIds((prev) => new Set(prev).add(id));
    if (!user) return;
    safeStorageSet(`sportech_read_materials_${user.uid}`, JSON.stringify(Array.from(next)));
    syncFinished(next, watchedVideoIds, id, place);
  };

  const handleMarkVideoWatched = (id: string, place?: Place) => {
    const next = new Set(watchedVideoIds).add(id);
    setWatchedVideoIds((prev) => new Set(prev).add(id));
    if (!user) return;
    safeStorageSet(`sportech_watched_videos_${user.uid}`, JSON.stringify(Array.from(next)));
    syncFinished(readMaterialIds, next, id, place);
  };

  const handleAssessmentSubmitted = (saved: Submission) => {
    setSubmissions((prev) => {
      const idx = prev.findIndex((s) => s.id === saved.id || (s.materialId === saved.materialId && s.userId === saved.userId));
      if (idx >= 0) {
        const updated = [...prev];
        updated[idx] = saved;
        return updated;
      }
      return [saved, ...prev];
    });
  };

  const isAssessmentMaterial = (m: LearningMaterial): boolean => {
    if (m.isGradable === true) return true;
    if (m.isGradable === false) return false;
    return m.type === 'assignment' || m.type === 'quiz' || m.type === 'test' || m.type === 'project';
  };

  const loadLearnerData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [rawEnrolments, trialInfo] = await Promise.all([
        educationService.getUserEnrolments(user.uid),
        educationService.getMyFreeTrial(),
      ]);
      setFreeTrial(trialInfo);
      const userEnrolments = applyFreeTrial(rawEnrolments, trialInfo);
      const activeEnrolments = userEnrolments.filter((e) => e.status === 'active');
      const enrolledCourseIds = new Set(activeEnrolments.map((e) => e.courseId));

      const [userSubs, allMaterials, userInteractions, choices] = await Promise.all([
        educationService.getSubmissions({ userId: user.uid }),
        educationService.getLearningMaterials(),
        educationService.getCourseInteractions({ studentId: user.uid }).catch(() => [] as CourseInteraction[]),
        educationService.getMyProjectChoices().catch(() => [] as string[]),
      ]);
      setProjectChoices(choices);
      setEnrolments(activeEnrolments);
      setInteractions(userInteractions);

      // Learners strictly view approved & published learning materials (admins can inspect drafts)
      const enrolledMaterials = allMaterials.filter(
        (m) =>
          enrolledCourseIds.has(m.courseId) &&
          (isMaterialVisibleToLearner(m) || isAdmin)
      );
      setMaterials(enrolledMaterials);

      // Learners strictly view only their own submissions
      setSubmissions(userSubs.filter((s) => s.userId === user.uid));

      const allCourses = await educationService.getCourses();
      const cMap: Record<string, Course> = {};
      allCourses.forEach((c) => {
        cMap[c.id] = c;
      });
      setCoursesMap(cMap);

      const pMap: Record<string, Progress[]> = {};
      const lMap: Record<string, Lesson[]> = {};

      for (const enr of activeEnrolments) {
        const [progress, lessons] = await Promise.all([
          educationService.getUserProgress(user.uid, enr.courseId),
          educationService.getCourseLessons(enr.courseId),
        ]);
        pMap[enr.courseId] = progress;
        lMap[enr.courseId] = lessons;
      }

      setProgressMap(pMap);
      setLessonsMap(lMap);

      // Hydrate readMaterialIds & watchedVideoIds from Cloud Firestore progress docs
      const firestoreReads = new Set<string>();
      const firestoreVideos = new Set<string>();
      Object.values(pMap).flat().forEach((prog) => {
        prog.completedMaterialIds?.forEach((id) => firestoreReads.add(id));
        prog.watchedVideoIds?.forEach((id) => firestoreVideos.add(id));
      });
      if (firestoreReads.size > 0) {
        setReadMaterialIds((prev) => {
          const merged = new Set([...Array.from(prev), ...Array.from(firestoreReads)]);
          safeStorageSet(`sportech_read_materials_${user.uid}`, JSON.stringify(Array.from(merged)));
          return merged;
        });
      }
      if (firestoreVideos.size > 0) {
        setWatchedVideoIds((prev) => {
          const merged = new Set([...Array.from(prev), ...Array.from(firestoreVideos)]);
          safeStorageSet(`sportech_watched_videos_${user.uid}`, JSON.stringify(Array.from(merged)));
          return merged;
        });
      }
    } catch (err) {
      console.info('Error loading learner dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) {
      loadLearnerData();
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;
    const unsub = educationService.subscribeLiveLectureSessions((list) => {
      setLiveSessions(list);
    });
    return () => unsub();
  }, [user]);

  const loadFinals = useCallback(async (courseId: string) => {
    const list = await finalsService.mine(courseId);
    setFinals({ courseId, list });
  }, []);
  // The marks of a course change when something is handed in or marked, so they are read again each time it is opened.
  useEffect(() => {
    if (activeCourseId && user) loadFinals(activeCourseId).catch(() => setFinals(null));
  }, [activeCourseId, user, submissions, loadFinals]);

  const canAskModuleCertificate = (enrolment: Enrolment | null | undefined, courseId: string, moduleId: string | undefined): boolean =>
    Boolean(user && enrolment && enrolment.status === 'active' && !isTrialEnrolment(enrolment)) &&
    // A module with a final assessment is finished when it is passed.
    !(finals?.courseId === courseId && finals.list.some((f) => f.moduleId === moduleId && !((f.result.percent ?? 0) >= PASS_MARK))) &&
    isModuleFinished(moduleId, { courseId, lessons: lessonsMap[courseId] || [], progress: progressMap[courseId] || [], materials, submissions, userId: user?.uid });

  /** Asks the database for a document and opens it. `key` says which button waits. */
  const askForDocument = async (key: string, ask: () => Promise<{ certificate?: IssuedCertificate; transcript?: IssuedTranscript }>) => {
    if (requiresEmailVerification) {
      dispatchRuntimeNotice({ severity: 'warning', title: 'Confirm your email first', message: 'Then you can get your certificate.', userTaskPrompt: 'Open the email we sent you and press the link in it.', source: 'learner-dashboard' });
      return;
    }
    setAskingFor(key);
    try {
      setOpenDocument(await ask());
    } catch (err) {
      dispatchRuntimeNotice({
        severity: 'warning',
        title: 'Not ready yet',
        message: getReadableErrorMessage(err, 'The document could not be made. Please try again.'),
        userTaskPrompt: 'Finish what is missing and ask again.',
        source: 'learner-dashboard',
      });
    } finally {
      setAskingFor(null);
    }
  };

  /** The button for the certificate of a finished module. */
  const moduleCertificateButton = (course: Course, moduleId: string, label = 'Get module certificate') => (
    <button
      type="button"
      disabled={askingFor === moduleId}
      onClick={() => void askForDocument(moduleId, async () => ({ certificate: await educationService.requestModuleCertificate(course.id, moduleId) }))}
      className="w-full min-h-[44px] px-3.5 py-2 rounded-[14px] border border-emerald-300 bg-emerald-50 text-left text-[14px] font-semibold text-emerald-900 hover:bg-emerald-100 inline-flex items-center gap-2 cursor-pointer disabled:opacity-70"
    >
      <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 wrap-break-word">{askingFor === moduleId ? 'One moment…' : label}</span>
    </button>
  );

  const handleToggleLessonComplete = async (courseId: string, lessonId: string, currentCompleted: boolean) => {
    if (!user) return;
    setUpdatingProgress(true);
    try {
      await educationService.updateLessonProgress(user.uid, courseId, lessonId, !currentCompleted);
      // Reload progress
      const updated = await educationService.getUserProgress(user.uid, courseId);
      setProgressMap((prev) => ({
        ...prev,
        [courseId]: updated,
      }));
    } catch (err) {
      setLockedUnitNotification(getReadableErrorMessage(err, 'This could not be saved. Please try again.'));
      console.info('Error updating lesson progress:', err);
    } finally {
      setUpdatingProgress(false);
    }
  };

  const getCourseCompletionPercentage = (courseId: string): number => {
    const lessons = lessonsMap[courseId] || [];
    if (lessons.length === 0) return 0;
    const progressList = progressMap[courseId] || [];
    const completedCount = progressList.filter((p) => p.completionStatus === 'completed').length;
    // The assessments of whole modules are the last step, so they count too.
    const tasks = courseModuleTasks(coursesMap[courseId], { courseId, lessons, materials, submissions, userId: user?.uid });
    return safePercentage(completedCount + tasks.done, lessons.length + tasks.total);
  };

  // Sequential + Ownership Unit Progression helper
  const isLessonUnlocked = (
    lessonIndex: number,
    lessonsList: Lesson[],
    progressList: Progress[],
    enrolment?: Enrolment | null
  ): boolean => {
    const res = isOwnedUnitSequentiallyUnlocked(
      lessonIndex,
      lessonsList,
      progressList,
      enrolment || null,
      isEducator || isAdmin
    );
    return res.isOwned && res.isSequentiallyUnlocked;
  };

  const handleConfirmUnenrol = async () => {
    if (!user || !unenrolTarget) return;
    setUnenrolling(true);
    try {
      const res = await educationService.unenrolLearner(user.uid, unenrolTarget.courseId);
      if (res.success) {
        setEnrolments((prev) => prev.filter((e) => e.courseId !== unenrolTarget.courseId));
        setMaterials((prev) => prev.filter((m) => m.courseId !== unenrolTarget.courseId));
        if (activeCourseId === unenrolTarget.courseId) {
          setActiveCourseId(null);
          setActiveLessonId(null);
        }
        setDashboardNotice(res.message);
        setUnenrolTarget(null);
      } else {
        dispatchRuntimeNotice({
          severity: 'warning',
          title: 'Course Unenrol Notice',
          message: res.message,
          userTaskPrompt: 'Review your enrolment details and try again if needed.',
          source: 'learner-dashboard',
        });
      }
    } catch (err: any) {
      console.info('Error unenrolling from course:', err);
      dispatchRuntimeNotice({
        severity: 'error',
        title: 'Unable to Unenrol from Course',
        message: getReadableErrorMessage(err, 'Unable to unenrol from course. Please try again.'),
        userTaskPrompt: 'Check your internet connection and retry.',
        source: 'learner-dashboard',
      });
    } finally {
      setUnenrolling(false);
    }
  };

  const activeCourse = activeCourseId ? coursesMap[activeCourseId] : null;
  const activeEnrolment = activeCourseId
    ? enrolments.find((e) => e.courseId === activeCourseId && e.status === 'active') || null
    : null;
  const activeLessons = activeCourseId ? lessonsMap[activeCourseId] || [] : [];
  const activeProgress = activeCourseId ? progressMap[activeCourseId] || [] : [];

  const currentLessonIndex = activeLessons.findIndex((l) => l.id === activeLessonId);
  const effectiveLessonIndex = currentLessonIndex >= 0 ? currentLessonIndex : 0;
  const currentLesson = useMemo(() => {
    if (activeLessons.length === 0) return null;
    const requested = activeLessons[effectiveLessonIndex];
    if (requested && isLessonUnlocked(effectiveLessonIndex, activeLessons, activeProgress, activeEnrolment)) {
      return requested;
    }
    // Otherwise the first open part that is not finished yet
    const open = activeLessons.filter((_, i) => isLessonUnlocked(i, activeLessons, activeProgress, activeEnrolment));
    const next = open.find((l) => !activeProgress.some((p) => p.lessonId === l.id && p.completionStatus === 'completed')) || open[0];
    if (next) return next;
    // Otherwise first owned unit if any
    const accessInfo = getEnrolmentUnitAccess(activeEnrolment, activeLessons, isEducator || isAdmin);
    const firstOwned = activeLessons.find((l) => accessInfo.ownedUnitIds.has(l.id));
    return firstOwned || activeLessons[0];
  }, [activeLessons, effectiveLessonIndex, activeProgress, activeEnrolment, isEducator, isAdmin]);

  const isCurrentLessonCompleted = currentLesson
    ? activeProgress.some((p) => p.lessonId === currentLesson.id && p.completionStatus === 'completed')
    : false;

  // Prerequisite gate calculations for current lesson:
  const currentUnitMaterials = useMemo(() => {
    if (!currentLesson) return [];
    return materials.filter((m) => {
      if (m.lessonId) return m.lessonId === currentLesson.id;
      return !m.moduleId && m.courseId === currentLesson.courseId && activeLessons[0]?.id === currentLesson.id;
    });
  }, [currentLesson, materials, activeLessons]);

  const checklist = useMemo(() => (currentLesson ? unitChecklist(currentLesson, currentUnitMaterials) : null), [currentLesson, currentUnitMaterials]);
  const isEmptyUnit = !checklist || checklist.isEmpty;
  const countIn = (ids: string[], done: Set<string>) => ids.filter((id) => done.has(id)).length;

  const readingsCount = checklist?.readings.length || 0;
  const completedReadingsCount = countIn(checklist?.readings || [], readMaterialIds);
  const readingsCompleted = completedReadingsCount >= readingsCount;

  const videosCount = checklist?.videos.length || 0;
  const watchedVideosCount = countIn(checklist?.videos || [], watchedVideoIds);
  const videosCompleted = watchedVideosCount >= videosCount;

  const audioCount = checklist?.audios.length || 0;
  const completedAudioCount = countIn(checklist?.audios || [], readMaterialIds);
  const audiosCompleted = completedAudioCount >= audioCount;

  // Assessments are handed in. The exercises and the quiz that are written in the sub-module are done in the study room.
  const assessmentsCount = (checklist?.assessments.length || 0) + (checklist?.practice.length || 0);
  const submittedAssessmentsCount =
    (checklist?.assessments || []).filter((a) => submissions.some((s) => s.materialId === a.id && (!user || s.userId === user.uid))).length +
    countIn(checklist?.practice || [], readMaterialIds);
  const assessmentsCompleted = submittedAssessmentsCount >= assessmentsCount;

  // Prerequisite gate: learner can not click the green button before completing all unit material
  const isUnitPrerequisitesMet = !isEmptyUnit && readingsCompleted && videosCompleted && audiosCompleted && assessmentsCompleted;

  const moduleTaskOf = (courseId: string, moduleId: string): ModuleTask | null =>
    moduleTask(moduleId, { courseId, lessons: lessonsMap[courseId] || [], progress: progressMap[courseId] || [], materials, submissions, userId: user?.uid });
  const activeModuleTask = (() => {
    if (!openModuleTask || openModuleTask.isProject || openModuleTask.isFinal || !activeCourse || openModuleTask.courseId !== activeCourse.id) return null;
    const task = moduleTaskOf(activeCourse.id, openModuleTask.moduleId);
    const group = moduleGroups(activeLessons, activeCourse).find((g) => g.module?.id === openModuleTask.moduleId);
    return task && group?.module ? { id: group.module.id, heading: `Module ${group.number}: ${group.module.title}`, parts: group.units.length, task } : null;
  })();

  // The project of a module: one of five, open from the first day of the module.
  const moduleProjectOf = (courseId: string, moduleId: string): ModuleProject | null =>
    moduleProject(moduleId, { courseId, materials, submissions, choices: projectChoices, userId: user?.uid });
  const projectState = (p: ModuleProject) => (p.isDone ? 'Handed in' : p.chosen ? `You chose: ${p.chosen.title}` : `Choose one of ${p.projects.length} projects`);
  const activeModuleProject = (() => {
    if (!openModuleTask?.isProject || !activeCourse || openModuleTask.courseId !== activeCourse.id) return null;
    const project = moduleProjectOf(activeCourse.id, openModuleTask.moduleId);
    const group = moduleGroups(activeLessons, activeCourse).find((g) => g.module?.id === openModuleTask.moduleId);
    return project && group?.module ? { id: group.module.id, heading: `Module ${group.number}: ${group.module.title}`, project } : null;
  })();

  const finalOf = (courseId: string, moduleId: string): ModuleFinal | undefined => (finals?.courseId === courseId ? finals.list.find((f) => f.moduleId === moduleId) : undefined);
  const finalState = (f: ModuleFinal) =>
    typeof f.result.percent === 'number' ? `Module result: ${f.result.percent}%` : f.papers.some((p) => p.state === 'open') ? 'The time is running' : f.result.waits && f.papers[0]?.state === 'handed_in' ? 'Handed in' : f.result.isOpen ? 'Open' : `${f.result.soFar} of the ${f.result.needed} marks you need`;
  const activeModuleFinal = (() => {
    if (!openModuleTask?.isFinal || !activeCourse || openModuleTask.courseId !== activeCourse.id) return null;
    const final = finalOf(activeCourse.id, openModuleTask.moduleId);
    const group = moduleGroups(activeLessons, activeCourse).find((g) => g.module?.id === openModuleTask.moduleId);
    return final && group?.module ? { id: group.module.id, heading: `Module ${group.number}: ${group.module.title}`, final } : null;
  })();

  const isEnrolledInActiveCourse = activeCourseId
    ? enrolments.some((e) => e.courseId === activeCourseId && e.status === 'active') || isEducator || isAdmin
    : false;

  const displayedEnrolments = activePlatform
    ? enrolments.filter((e) => e.serviceId === activePlatform)
    : enrolments;

  const platformTitle = 'My courses';

  const enrolledLiveSessions = useMemo(() => {
    const enrolledCourseIds = new Set(displayedEnrolments.map((e) => e.courseId));
    return liveSessions.filter((s) => {
      if (s.status === 'cancelled') return false;
      if (isAdmin || isEducator) {
        return !activePlatform || s.serviceId === activePlatform;
      }
      return enrolledCourseIds.has(s.courseId);
    });
  }, [liveSessions, displayedEnrolments, isAdmin, isEducator, activePlatform]);

  const liveNowSessions = useMemo(
    () => enrolledLiveSessions.filter((s) => s.status === 'live'),
    [enrolledLiveSessions]
  );

  const startingSoonSessions = useMemo(
    () => enrolledLiveSessions.filter((s) => s.status === 'scheduled' && s.autoStartOnYouTubeLive),
    [enrolledLiveSessions]
  );

  const learnerProgressReport = useMemo(() => {
    const allProgressFlat = Object.values(progressMap).flat();
    return buildLearnerProgressReport({
      userId: user?.uid || 'guest',
      learnerName:
        profile?.displayName ||
        user?.displayName ||
        user?.email?.split('@')[0] ||
        'Sportech Learner',
      learnerEmail: user?.email || '',
      learnerTrack: profile?.learnerCategories,
      enrolments,
      coursesMap,
      lessonsMap,
      progressRecords: allProgressFlat,
      materials,
      submissions,
      includeCancelledEnrolments: false,
      includeLocalBrowserTracking: true,
      filterServiceId: activePlatform || 'all',
    });
  }, [
    user,
    profile,
    enrolments,
    coursesMap,
    lessonsMap,
    progressMap,
    materials,
    submissions,
    activePlatform,
  ]);

  // Study room window: keyboard focus stays inside, Escape closes it (task 10.1j).
  const studyRoomRef = useRef<HTMLDivElement>(null);
  useDialogA11y(studyRoomRef, {
    active: !!(activeCourse && isEnrolledInActiveCourse),
    onClose: () => {
      // Leave the room open when a smaller window (praise, quiz, unlock) is open on top of it.
      const others = Array.from(document.querySelectorAll('[role="dialog"]')).filter((el) => el !== studyRoomRef.current);
      if (others.length > 0) return;
      setActiveCourseId(null);
    },
  });

  if (authLoading) {
    return (
      <div className="py-24 text-center text-xs text-slate-500">
        <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2" />
        Loading your dashboard profile...
      </div>
    );
  }

  if (!user) {
    return (
      <div className="py-24 max-w-md mx-auto px-4 text-center space-y-4">
        <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto border border-blue-200">
          <BookOpen className="w-6 h-6" />
        </div>
        <h2 className="text-xl font-bold text-slate-900">
          Learner Dashboard
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Sign in to access your course enrolments, completed lesson modules, interactive quizzes, and verified graduation certificates.
        </p>
        <button
          onClick={openAuthModal}
          className="px-6 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider transition-all shadow-xs"
        >
          Sign In as Learner
        </button>
      </div>
    );
  }

  const handleInteractionCreated = (created: CourseInteraction) => {
    setInteractions((prev) => [created, ...prev.filter((i) => i.id !== created.id)]);
  };

  const openFeedbackForMaterial = (
    course: Course | undefined,
    unit: Lesson,
    mat: LearningMaterial,
    initialMode: 'question' | 'praise'
  ) => {
    const resolved = resolveTargetInstructor({ material: mat, lesson: unit, course });
    const avail = collectAvailableUnitInstructors({ material: mat, lesson: unit, course });
    setFeedbackTarget({
      courseId: mat.courseId,
      courseTitle: course?.title || mat.courseTitle || 'Enrolled Course',
      serviceId: (mat.serviceId || course?.serviceId || 'coach-education') as ServiceId,
      lessonId: unit.id,
      lessonTitle: unit.title,
      topicId: mat.topicId,
      topicTitle: mat.topicTitle,
      materialId: mat.id,
      materialTitle: mat.title,
      materialType: mat.type,
      instructorId: resolved.instructorId,
      instructorName: resolved.instructorName,
      instructorEmail: resolved.instructorEmail,
      instructorRole: resolved.instructorRole,
      availableInstructors: avail,
      unitTopics: unit.topics || [],
      initialMode,
    });
  };

  const currentService: ServiceId = (activePlatform || profile?.serviceId || profile?.registeredServices?.[0] || 'coach-education') as ServiceId;

  return (
    <div className="space-y-8 sm:space-y-10 pb-20 sm:pb-24 max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 pt-5 sm:pt-8 bg-[#F7F7F3] text-slate-900">
      
      {/* Welcome header: milky brand side with the academy logo, then the learner's name and status. */}
      <div className="rounded-[28px] bg-white border border-[#E2E2DC] overflow-hidden flex flex-col sm:flex-row">
        <div className="relative overflow-hidden bg-[#F3F3EF] border-b sm:border-b-0 sm:border-r border-[#E2E2DC] px-5 py-5 sm:px-8 sm:py-7 flex items-center gap-4 sm:flex-col sm:justify-center sm:text-center sm:w-[15.5rem] shrink-0">
          <MilkTexture idPrefix="st-dash-milk" />
          <BrandMedallion
            src={brandFor(currentService).logo}
            zoom={brandFor(currentService).zoom}
            alt={`${academyLabel(currentService)} logo`}
            className="relative w-16 h-16 sm:w-24 sm:h-24 ring-2 ring-[#245BFF] ring-offset-[3px] ring-offset-[#F3F3EF] shadow-[0_10px_28px_rgba(0,0,0,0.12)]"
          />
          <p className="relative font-scoreboard text-[15px] sm:text-[17px] leading-tight text-black">{academyLabel(currentService)}</p>
        </div>

        <div className="flex-1 min-w-0 p-5 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-[24px] sm:text-[30px] font-extrabold text-black tracking-tight leading-tight wrap-break-word">
              Welcome back, {(profile?.displayName || user.displayName || user.email?.split('@')[0] || '').split(' ')[0]}
            </h1>
            <div className="mt-2 flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[13px] font-semibold bg-[#EEF2FF] text-[#245BFF] capitalize">
                {profile?.role || 'Learner'}
              </span>
              {freeTrial.active && freeTrial.courseIds.length > 0 && (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#245BFF] text-white text-[13px] font-semibold">
                  <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                  Free trial: {freeTrialDaysLeft(freeTrial)} {freeTrialDaysLeft(freeTrial) === 1 ? 'day' : 'days'} left
                </span>
              )}
            </div>
            <p className="mt-2.5 text-[13px] sm:text-[14px] text-[#5E6168] min-w-0 wrap-break-word">
              <span className="text-black font-medium break-all">{user.email}</span>
              {profile?.learnerCategories ? <span className="hidden sm:inline">{`. Track: ${profile.learnerCategories}`}</span> : null}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setCurrentView('courses')}
            className="btn-primary w-full lg:w-auto min-h-[48px] px-6 gap-2 text-[15px] shrink-0"
          >
            <BookOpen className="w-4 h-4" aria-hidden="true" />
            <span>Explore courses</span>
          </button>
        </div>
      </div>

      {/* Educator Alert Bar if logged in as Educator */}
      {(isEducator || isAdmin) && (
        <div className="p-5 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-950 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-xs">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-white text-indigo-600 border border-indigo-200 flex items-center justify-center shrink-0 shadow-xs">
              <GraduationCap className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-bold text-sm text-slate-900">
                  Logged In with Educator Privileges
                </span>
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-100 text-indigo-800 border border-indigo-300">
                  {isAdmin ? 'Super Admin' : 'Course Educator'}
                </span>
              </div>
              <p className="text-xs text-indigo-800/80 mt-0.5">
                Overall authority to perform CRUD on learning materials (assignments, quizzes, discussion questions, playbooks) and evaluate/grade enrolled learners across all courses.
              </p>
            </div>
          </div>
          <button
            onClick={() => setCurrentView('admin')}
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs transition-colors flex items-center gap-2 shadow-xs sm:whitespace-nowrap self-stretch sm:self-auto justify-center text-center"
          >
            <span>Launch Educator Console</span>
            <ArrowRight className="w-4 h-4 shrink-0" />
          </button>
        </div>
      )}

      {/* RESUME LEARNING BANNER ("Begin From Where You Left Off") */}
      {lastJourneyPos && lastJourneyPos.lastCourseId && coursesMap[lastJourneyPos.lastCourseId] && (
        <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E6E6E0] border-l-4 border-l-[#245BFF] shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <RotateCcw className="w-6 h-6" />
            </div>
            <div className="min-w-0 space-y-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                  Continue Learning • Begin Where You Left Off
                </span>
                {lastJourneyPos.timeSpentSeconds !== undefined && lastJourneyPos.timeSpentSeconds > 0 && (
                  <span className="text-[11px] font-mono font-semibold text-[#245BFF] bg-[#245BFF]/10 px-2 py-0.5 rounded-full border border-[#245BFF]/20">
                    {learningSessionTracker.formatTime(lastJourneyPos.timeSpentSeconds)} studied
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 min-w-0 wrap-break-word">
                {lastJourneyPos.lastCourseTitle || coursesMap[lastJourneyPos.lastCourseId]?.title}
                {lastJourneyPos.lastLessonTitle ? ` — ${lastJourneyPos.lastLessonTitle}` : ''}
              </h3>
              <p className="text-xs text-slate-600 min-w-0 wrap-break-word">
                {lastJourneyPos.lastMaterialTitle ? (
                  <>
                    Last material: <strong className="text-slate-900">{lastJourneyPos.lastMaterialTitle}</strong>
                    {lastJourneyPos.lastMaterialType === 'video' && lastJourneyPos.videoTimestamp
                      ? ` (Paused at ${learningSessionTracker.formatTime(lastJourneyPos.videoTimestamp)})`
                      : lastJourneyPos.scrollPercent !== undefined && lastJourneyPos.scrollPercent > 0
                      ? ` (${lastJourneyPos.scrollPercent}% read)`
                      : ''}
                  </>
                ) : (
                  'Pick up immediately in your active module study room.'
                )}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              const targetCourseId = lastJourneyPos.lastCourseId!;
              const courseLessons = lessonsMap[targetCourseId] || [];
              const cProg = progressMap[targetCourseId] || [];
              const targetEnr = enrolments.find((e) => e.courseId === targetCourseId && e.status === 'active') || null;
              let targetLessonId = lastJourneyPos.lastLessonId;
              if (targetLessonId) {
                const idx = courseLessons.findIndex((l) => l.id === targetLessonId);
                if (idx >= 0 && !isLessonUnlocked(idx, courseLessons, cProg, targetEnr)) {
                  const firstUnlocked = courseLessons.find((_, i) => isLessonUnlocked(i, courseLessons, cProg, targetEnr));
                  targetLessonId = firstUnlocked?.id || courseLessons[0]?.id;
                }
              } else {
                const firstUnlocked = courseLessons.find((_, i) => isLessonUnlocked(i, courseLessons, cProg, targetEnr));
                targetLessonId = firstUnlocked?.id || courseLessons[0]?.id;
              }
              setActiveCourseId(targetCourseId);
              if (targetLessonId) setActiveLessonId(targetLessonId);
              if (lastJourneyPos.lastMaterialId) {
                setResumeMaterialId(lastJourneyPos.lastMaterialId);
              }
            }}
            className="min-h-[48px] px-5 rounded-[12px] bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold text-[15px] flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
          >
            <PlayCircle className="w-4 h-4" aria-hidden="true" />
            <span>Continue where you left off</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Dashboard Notice Banner (Unenrol / Unit Unlock Feedback) */}
      {dashboardNotice && (
        <PopupMessageNotice
          variant="success"
          message={dashboardNotice}
          onDismiss={() => setDashboardNotice(null)}
        />
      )}

      {/* LIVE LECTURE ALERT BANNER WHEN AN ENROLLED COURSE IS STREAMING LIVE */}
      {liveNowSessions.length > 0 && (
        <div className="p-4 sm:p-5 rounded-3xl bg-linear-to-r from-red-600 via-rose-600 to-slate-900 text-white shadow-md border border-red-400/40 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 animate-pulse">
              <Radio className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-white text-red-700 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping" />
                  <span>LIVE LECTURE IN PROGRESS</span>
                </span>
                <span className="text-xs font-semibold text-rose-100 min-w-0 wrap-break-word">
                  {liveNowSessions[0].courseTitle}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold min-w-0 wrap-break-word mt-1">
                {liveNowSessions[0].title}
              </h3>
              <p className="text-xs text-rose-100/90 mt-0.5">
                Instructor: <strong>{liveNowSessions[0].instructorName}</strong>
                {liveNowSessions.length > 1 ? ` • +${liveNowSessions.length - 1} more live class right now` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveLiveSession(liveNowSessions[0])}
            className="px-5 py-2.5 rounded-2xl bg-white hover:bg-rose-50 text-red-700 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer"
          >
            <Radio className="w-4 h-4" />
            <span>Join Live Session</span>
          </button>
        </div>
      )}

      {/* STARTING SOON BANNER WHEN INSTRUCTOR IS IN YOUTUBE STUDIO PREPARING BROADCAST */}
      {liveNowSessions.length === 0 && startingSoonSessions.length > 0 && (
        <div className="p-4 sm:p-5 rounded-3xl bg-black text-white shadow-md border border-black flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 animate-pulse">
              <Radio className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-white text-black text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping" />
                  <span>LIVE LECTURE STARTING SOON</span>
                </span>
                <span className="text-xs font-semibold text-white/80 min-w-0 wrap-break-word">
                  {startingSoonSessions[0].courseTitle}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold min-w-0 wrap-break-word mt-1">
                {startingSoonSessions[0].title}
              </h3>
              <p className="text-xs text-white/80 mt-0.5">
                Instructor <strong>{startingSoonSessions[0].instructorName}</strong> is setting up in YouTube Studio — enter the classroom now and the video will start automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveLiveSession(startingSoonSessions[0])}
            className="px-5 py-2.5 rounded-2xl bg-white hover:bg-[#F5F5F0] text-black font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer"
          >
            <Clock className="w-4 h-4" />
            <span>Join Waiting Room (Auto-Live)</span>
          </button>
        </div>
      )}

      {/* Dashboard tabs (task 4.5): my courses, live lectures, progress. */}
      <div role="tablist" aria-label="Dashboard sections" className="p-1.5 rounded-2xl bg-white border border-[#E6E6E0] shadow-xs flex items-center gap-1 flex-wrap">
          <button
            type="button"
            role="tab"
            aria-selected={dashboardView === 'workspace'}
            onClick={() => setDashboardView('workspace')}
            className={`min-h-[44px] px-3 sm:px-4 rounded-xl text-sm font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
              dashboardView === 'workspace'
                ? 'bg-[#245BFF] text-white'
                : 'text-[#3A3A36] hover:text-black hover:bg-[#F5F5F0]'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>My courses</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={dashboardView === 'my-marks'}
            onClick={() => setDashboardView('my-marks')}
            className={`min-h-[44px] px-3 sm:px-4 rounded-xl text-sm font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
              dashboardView === 'my-marks'
                ? 'bg-[#245BFF] text-white'
                : 'text-[#3A3A36] hover:text-black hover:bg-[#F5F5F0]'
            }`}
          >
            <GraduationCap className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>My marks</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={dashboardView === 'live-lectures'}
            onClick={() => setDashboardView('live-lectures')}
            className={`min-h-[44px] px-3 sm:px-4 rounded-xl text-sm font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
              dashboardView === 'live-lectures'
                ? 'bg-[#245BFF] text-white'
                : 'text-[#3A3A36] hover:text-black hover:bg-[#F5F5F0]'
            }`}
          >
            <Radio className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Live lectures</span>
            {liveNowSessions.length > 0 ? (
              <span className="px-2 py-0.5 rounded-md text-[11px] font-bold bg-[#E5322D] text-white">
                {liveNowSessions.length} live
              </span>
            ) : enrolledLiveSessions.length > 0 ? (
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${dashboardView === 'live-lectures' ? 'bg-black/20 text-white' : 'bg-[#F5F5F0] text-black'}`}>
                {enrolledLiveSessions.length}
              </span>
            ) : null}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={dashboardView === 'progress-reports'}
            onClick={() => setDashboardView('progress-reports')}
            className={`min-h-[44px] px-3 sm:px-4 rounded-xl text-sm font-semibold flex items-center gap-1.5 sm:gap-2 transition-colors cursor-pointer ${
              dashboardView === 'progress-reports'
                ? 'bg-[#245BFF] text-white'
                : 'text-[#3A3A36] hover:text-black hover:bg-[#F5F5F0]'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Progress</span>
            <span className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${dashboardView === 'progress-reports' ? 'bg-black/20 text-white' : 'bg-[#F5F5F0] text-black'}`}>
              {learnerProgressReport.overallCompletionPercent}%
            </span>
          </button>
      </div>

      {dashboardView === 'my-marks' ? (
        <MyMarks
          courses={enrolments.map((e) => ({ id: e.courseId, title: coursesMap[e.courseId]?.title || e.courseTitle }))}
          onOpenModule={(courseId, moduleId) => {
            const first = unitsInOrder((lessonsMap[courseId] || []).filter((l) => l.moduleId === moduleId), coursesMap[courseId] || {})[0];
            setDashboardView('workspace');
            setOpenModuleTask(null);
            setActiveCourseId(courseId);
            if (first) setActiveLessonId(first.id);
          }}
        />
      ) : dashboardView === 'progress-reports' ? (
        <LearnerProgressReportSection
          report={learnerProgressReport}
          brandName={
            brandingConfig[currentService]
              ? `${brandingConfig[currentService].mainTitle} ${brandingConfig[currentService].serviceText}`.trim()
              : brandingConfig.global
              ? `${brandingConfig.global.mainTitle} ${brandingConfig.global.serviceText}`.trim()
              : 'Sportech Education'
          }
          onEnterCourseUnit={(courseId, lessonId) => {
            setDashboardView('workspace');
            setActiveCourseId(courseId);
            if (lessonId) setActiveLessonId(lessonId);
          }}
        />
      ) : dashboardView === 'live-lectures' ? (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <Radio className="w-5 h-5 text-red-600" />
                <span>Scheduled Live Lectures &amp; Broadcasts ({enrolledLiveSessions.length})</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Join live sessions hosted by your instructors, raise your hand, ask real-time questions, or watch lecture replays.
              </p>
            </div>
          </div>

          {enrolledLiveSessions.length === 0 ? (
            <div className="p-10 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
              <Radio className="w-12 h-12 text-slate-300 mx-auto" />
              <h3 className="text-base font-bold text-slate-900">No Live Lectures Scheduled Yet</h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                When instructors schedule live sessions for your enrolled courses, they will appear right here with countdown timers and one-click join controls.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {enrolledLiveSessions.map((session) => (
                <div
                  key={session.id}
                  className={`p-5 rounded-2xl bg-white border shadow-xs flex flex-col justify-between gap-4 ${
                    session.status === 'live' ? 'border-red-300 ring-1 ring-red-200' : 'border-slate-200'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      {session.status === 'live' ? (
                        <span className="px-2.5 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                          <span>LIVE NOW</span>
                        </span>
                      ) : session.status === 'scheduled' && session.autoStartOnYouTubeLive ? (
                        <span className="px-2.5 py-0.5 rounded-md bg-[#F5F5F0] text-black border border-[#E6E6E0] text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping" />
                          <span>STARTING SOON • AUTO-LIVE</span>
                        </span>
                      ) : session.status === 'scheduled' ? (
                        <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold uppercase tracking-wider">
                          {formatCountdownUntil(session.scheduledStart)}
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold uppercase tracking-wider">
                          Session Ended
                        </span>
                      )}
                      <span className="text-[11px] font-semibold text-slate-500">{session.durationMinutes} mins</span>
                    </div>

                    <h3 className="text-base font-bold text-slate-900">{session.title}</h3>
                    <p className="text-xs font-semibold text-blue-700">
                      {session.courseTitle}
                      {session.lessonTitle ? ` • ${session.lessonTitle}` : ''}
                      {session.topicTitle ? ` • Topic: ${session.topicTitle}` : ''}
                    </p>
                    {session.description && (
                      <ReadMore lines={2} className="text-xs text-slate-600 leading-relaxed">{session.description}</ReadMore>
                    )}

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500 pt-1">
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

                  <button
                    type="button"
                    onClick={() => setActiveLiveSession(session)}
                    className={`w-full py-2.5 px-4 rounded-xl font-bold text-xs flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                      session.status === 'live'
                        ? 'bg-red-600 hover:bg-red-700 text-white shadow-xs'
                        : session.status === 'scheduled'
                        ? 'bg-blue-600 hover:bg-blue-700 text-white shadow-xs'
                        : 'bg-slate-100 hover:bg-slate-200 text-slate-800'
                    }`}
                  >
                    {session.status === 'live' ? (
                      <>
                        <Radio className="w-4 h-4" />
                        <span>Join Live Lecture Now</span>
                      </>
                    ) : session.status === 'scheduled' ? (
                      <>
                        <Clock className="w-4 h-4" />
                        <span>Enter Waiting Room</span>
                      </>
                    ) : (
                      <>
                        <Film className="w-4 h-4" />
                        <span>{session.recordingUrl || session.streamUrl ? 'Watch Recording & Chat' : 'View Lecture Transcript'}</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-10">
      {/* Enrolled Courses Section */}
      <div className="space-y-6">
        <div className="flex items-end justify-between gap-3">
          <div>
            <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-black leading-tight">
              {platformTitle}
            </h2>
            <p className="text-[14px] text-[#5E6168] mt-0.5">
              {displayedEnrolments.length} {displayedEnrolments.length === 1 ? 'course' : 'courses'} in {academyLabel(activePlatform || currentService)}
            </p>
          </div>
          <button
            type="button"
            onClick={loadLearnerData}
            className="text-[14px] text-[#245BFF] hover:underline font-semibold min-h-[40px] px-1 cursor-pointer"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center text-xs text-slate-500">
            <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2" />
            Loading your enrolments...
          </div>
        ) : displayedEnrolments.length === 0 ? (
          <div className="px-6 py-10 rounded-[24px] bg-white border border-[#E2E2DC] text-center space-y-3">
            <BrandMedallion src={brandFor(activePlatform || currentService).logo} zoom={brandFor(activePlatform || currentService).zoom} className="w-16 h-16 mx-auto" />
            <h3 className="text-[18px] font-bold text-black">No courses yet</h3>
            <p className="text-[14px] text-[#5E6168] max-w-sm mx-auto">
              Courses you join in {academyLabel(activePlatform || currentService)} appear here.
            </p>
            <button
              type="button"
              onClick={() => setCurrentView('courses')}
              className="min-h-[44px] px-5 rounded-[12px] bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold text-[14px] transition-colors cursor-pointer"
            >
              Find a course
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {displayedEnrolments.map((enrolment) => {
              const course = coursesMap[enrolment.courseId];
              const percentage = getCourseCompletionPercentage(enrolment.courseId);
              const lessons = lessonsMap[enrolment.courseId] || [];
              const progressList = progressMap[enrolment.courseId] || [];
              const completedCount = progressList.filter((p) => p.completionStatus === 'completed').length;
              const isFinished = percentage === 100;
              const accessInfo = getEnrolmentUnitAccess(enrolment, lessons, isEducator || isAdmin);
              const isPartial = accessInfo.accessScope === 'partial_units';
              const headings = moduleHeadings(lessons, course);
              const payable = payableModules(lessons, course);
              const lockedPayable = lockedModules(payable, accessInfo.ownedUnitIds);
              const shownIds = partIds(shownModules(payable, course || {}, enrolment, accessInfo.ownedUnitIds, isEducator || isAdmin));

              return (
                <div
                  key={enrolment.id}
                  className="rounded-[20px] bg-white border border-[#E2E2DC] overflow-hidden flex flex-col justify-between hover:shadow-[0_18px_40px_-24px_rgba(0,0,0,0.35)] transition-shadow"
                >
                  <div>
                    {/* Course header */}
                    <div className="relative h-36 overflow-hidden bg-[#0f172a]">
                      {getCourseCoverImage(course) ? (
                        <img
                          src={getCourseCoverImage(course)}
                          alt={enrolment.courseTitle}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center pt-8 bg-[radial-gradient(120%_90%_at_30%_20%,#FFFFFF_0%,#F1F1EC_55%,#E4E4DE_100%)]" aria-hidden="true">
                          <BrandMedallion src={brandFor(enrolment.serviceId).logo} zoom={brandFor(enrolment.serviceId).zoom} className="w-20 h-20" />
                        </div>
                      )}
                      {getCourseCoverImage(course) && (
                        <div className="absolute inset-0 bg-linear-to-t from-slate-950/70 via-transparent to-transparent" />
                      )}
                      
                      <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
                        <span className="px-2.5 py-1 rounded-full text-[12px] font-semibold bg-white/95 text-black border border-[#E2E2DC]">
                          {academyLabel(enrolment.serviceId)}
                        </span>
                        {course?.category && (
                          <span className="px-2 py-1 rounded text-[10px] font-bold bg-white/90 text-black shadow-xs border border-[#E6E6E0]">
                            {placementSummary(course)}
                          </span>
                        )}
                      </div>

                      {isFinished ? (
                        <div className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px] flex items-center gap-1 shadow-xs">
                          <Award className="w-3 h-3 text-emerald-600" />
                          <span>100% Completed</span>
                        </div>
                      ) : isTrialEnrolment(enrolment) ? (
                        <div className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-[#245BFF] text-white font-semibold text-[11px] flex items-center gap-1 shadow-xs">
                          <Clock className="w-3 h-3" aria-hidden="true" />
                          <span>Free trial</span>
                        </div>
                      ) : isPartial ? (
                        <div className="absolute bottom-3 right-3 px-2 py-0.5 rounded-md bg-white text-black border border-[#E6E6E0] font-semibold text-[11px] flex items-center gap-1 shadow-xs">
                          <Unlock className="w-3 h-3 text-[#245BFF]" aria-hidden="true" />
                          <span>
                            {payable.length - lockedPayable.length} of {payable.length} open
                          </span>
                        </div>
                      ) : null}
                    </div>

                    <div className="p-5 space-y-3">
                      <h3 className="text-[17px] font-bold text-black leading-snug wrap-break-word">
                        {enrolment.courseTitle}
                      </h3>

                      {/* Progress Bar (Green for completed / success) */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-600">
                          <span>
                            {completedCount} of {partsLabel(lessons.length, course)} completed
                          </span>
                          <span className={`font-bold ${isFinished ? 'text-emerald-600' : 'text-blue-600'}`}>{percentage}%</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full transition-all duration-500 rounded-full ${
                              isFinished ? 'bg-emerald-500' : 'bg-blue-600'
                            }`}
                            style={{ width: `${percentage}%` }}
                          />
                        </div>
                      </div>

                      {/* Course Unit Dedicated Study Rooms */}
                      {lessons.length > 0 && (
                        <div className="pt-2 border-t border-slate-100 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[12px] font-semibold text-[#3A3A36]">
                              {partWord(course) === 'module' ? `Modules (${lessons.length})` : `${modulesLabel(lessons, course)}, ${partsLabel(lessons.length, course)}`}
                            </span>
                            {isPartial && accessInfo.remainingUnitsCount > 0 && (
                              <span className="text-[10px] font-bold text-[#245BFF]">
                                {lockedPayable.length} {lockedPayable.length === 1 ? 'module' : 'modules'} to unlock
                              </span>
                            )}
                          </div>
                          <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                            {lessons.map((u, uIdx) => {
                              if (!shownIds.has(u.id)) return null;
                              const isOwned = accessInfo.ownedUnitIds.has(u.id);
                              const isUnlocked = isLessonUnlocked(uIdx, lessons, progressList, enrolment);
                              const isCompleted = progressList.some(
                                (p) => p.lessonId === u.id && p.completionStatus === 'completed'
                              );
                              const toUnlock = payableModuleOf(u.id, lockedPayable);
                              const fee = toUnlock && course ? moduleFee(toUnlock, course, lessons, accessInfo.ownedUnitIds, rateData.ugxPerUsd) : null;
                              const price = fee && fee.amountUgx > 0 ? fee.ugxFormatted : 'Free';
                              const priceInHeading = Boolean(toUnlock && headings[toUnlock.units[0].id]);

                              return (
                                <React.Fragment key={u.id}>
                                {headings[u.id] && (
                                  <div className="pt-1.5 flex items-center justify-between gap-2">
                                    <p className="text-[12px] font-bold text-black">{headings[u.id]}</p>
                                    {fee && course && (
                                      <button
                                        type="button"
                                        onClick={() => setOrderModalTarget({ course, lessons, enrolment, preselectedUnitIds: [u.id], mode: 'selected_units' })}
                                        className="shrink-0 min-h-[32px] px-2.5 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        <Unlock className="w-3 h-3" aria-hidden="true" />
                                        <span>Unlock: {price}</span>
                                      </button>
                                    )}
                                  </div>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (!isOwned && course) {
                                      setOrderModalTarget({
                                        course,
                                        lessons,
                                        enrolment,
                                        preselectedUnitIds: [u.id],
                                        mode: 'selected_units',
                                      });
                                      return;
                                    }
                                    if (!isUnlocked) {
                                      setLockedUnitNotification(`${formatUnitLabel(uIdx, u.title, unitNumber(u.id, lessons, course))} is locked. Finish the one before it first.`);
                                      setTimeout(() => setLockedUnitNotification(null), 4000);
                                      return;
                                    }
                                    setActiveCourseId(enrolment.courseId);
                                    setActiveLessonId(u.id);
                                  }}
                                  disabled={isOwned && !isUnlocked}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-colors flex items-center justify-between text-xs ${
                                    !isOwned
                                      ? 'bg-[#F5F5F0] hover:bg-[#EDEDE6] border-[#E6E6E0] text-black cursor-pointer group'
                                      : !isUnlocked
                                      ? 'bg-slate-50/70 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                                      : 'bg-slate-50 hover:bg-blue-50 border-slate-200 hover:border-blue-200 cursor-pointer group'
                                  }`}
                                >
                                  <div className="min-w-0 wrap-break-word mr-2">
                                    <span className={`font-medium block min-w-0 wrap-break-word ${
                                      !isOwned
                                        ? 'text-black'
                                        : !isUnlocked
                                        ? 'text-slate-500'
                                        : 'text-slate-800 group-hover:text-blue-700'
                                    }`}>
                                      {formatUnitLabel(uIdx, u.title, unitNumber(u.id, lessons, course))}
                                    </span>
                                    <span className="text-[10px] text-slate-500 min-w-0 wrap-break-word block">
                                      <span className="font-semibold text-teal-700">
                                        {u.year || course?.year || 'Year 1'} • {u.semester || course?.semester || 'Semester 1'}
                                      </span>
                                      {' • '}
                                      {isCompleted
                                        ? '✓ Completed'
                                        : !isOwned
                                        ? priceInHeading
                                          ? 'Opens with the whole module'
                                          : price
                                        : !isUnlocked
                                        ? 'Finish the one before it first'
                                        : u.instructorName || course?.instructorName || 'Sportech Faculty'}
                                    </span>
                                  </div>
                                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 transition-colors ${
                                    isCompleted
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : !isOwned && priceInHeading
                                      ? 'bg-white text-black border-[#E6E6E0] flex items-center gap-1'
                                      : !isOwned
                                      ? 'bg-[#245BFF] text-white border-[#245BFF] flex items-center gap-1'
                                      : !isUnlocked
                                      ? 'bg-slate-100 text-slate-400 border-slate-200 flex items-center gap-1'
                                      : 'text-blue-600 bg-white group-hover:bg-blue-600 group-hover:text-white border-blue-200'
                                  }`}>
                                    {isCompleted ? (
                                      'Done ✓'
                                    ) : !isOwned && priceInHeading ? (
                                      <>
                                        <Lock className="w-3 h-3" aria-hidden="true" />
                                        <span>Locked</span>
                                      </>
                                    ) : !isOwned ? (
                                      <>
                                        <Unlock className="w-3 h-3" />
                                        <span>Unlock</span>
                                      </>
                                    ) : !isUnlocked ? (
                                      <>
                                        <Lock className="w-3 h-3 text-slate-400" />
                                        <span>Locked</span>
                                      </>
                                    ) : (
                                      'Open'
                                    )}
                                  </span>
                                </button>
                                </React.Fragment>
                              );
                            })}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="p-5 pt-0 space-y-2 border-t border-slate-100 mt-2">
                    {(() => {
                      const courseResumePos = learningSessionTracker.getLastPosition(user.uid, enrolment.courseId);
                      const hasSavedPosition = Boolean(courseResumePos?.lastLessonId);
                      return (
                        <>
                          {hasSavedPosition && !isFinished && (
                            <div className="text-[10px] text-[#245BFF] bg-[#245BFF]/10 px-2.5 py-1 rounded-lg border border-[#245BFF]/20 min-w-0 wrap-break-word font-medium">
                              Paused at: {courseResumePos?.lastMaterialTitle || courseResumePos?.lastLessonTitle}
                            </div>
                          )}
                          <button
                            onClick={() => {
                              setActiveCourseId(enrolment.courseId);
                              if (lessons.length > 0) {
                                if (hasSavedPosition && courseResumePos?.lastLessonId) {
                                  const savedIdx = lessons.findIndex((l) => l.id === courseResumePos.lastLessonId);
                                  if (savedIdx >= 0 && isLessonUnlocked(savedIdx, lessons, progressList, enrolment)) {
                                    setActiveLessonId(lessons[savedIdx].id);
                                    if (courseResumePos.lastMaterialId) {
                                      setResumeMaterialId(courseResumePos.lastMaterialId);
                                    }
                                    return;
                                  }
                                }
                                const targetLesson = lessons.find((l, idx) => {
                                  const done = progressList.some((p) => p.lessonId === l.id && p.completionStatus === 'completed');
                                  return !done && isLessonUnlocked(idx, lessons, progressList, enrolment);
                                }) || lessons.find((_, idx) => isLessonUnlocked(idx, lessons, progressList, enrolment)) || lessons[0];
                                setActiveLessonId(targetLesson.id);
                              }
                            }}
                            className="btn-primary w-full min-h-[44px] gap-2 text-sm"
                          >
                            {hasSavedPosition && !isFinished ? (
                              <>
                                <RotateCcw className="w-4 h-4" />
                                <span>Resume where you left off</span>
                              </>
                            ) : (
                              <>
                                <PlayCircle className="w-4 h-4" />
                                <span>{isFinished ? 'Review all modules' : 'Open study room'}</span>
                              </>
                            )}
                          </button>
                        </>
                      );
                    })()}

                    {isPartial && accessInfo.remainingUnitsCount > 0 && course && (
                      <button
                        type="button"
                        onClick={() =>
                          setOrderModalTarget({
                            course,
                            lessons,
                            enrolment,
                            preselectedUnitIds: [],
                            mode: 'selected_units',
                          })
                        }
                        className="btn-secondary w-full min-h-[44px] gap-2 text-sm"
                      >
                        <Unlock className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
                        <span>{lockedPayable.length === 1 ? 'Unlock the last module' : 'Unlock the next module'}</span>
                      </button>
                    )}

                    {isTrialEnrolment(enrolment) && (
                      <p className="rounded-xl border border-[#E6E6E0] border-l-4 border-l-[#245BFF] bg-white px-3 py-2.5 text-xs text-black leading-relaxed">
                        <strong className="font-semibold">Free trial: {freeTrialDaysLeft(freeTrial)} {freeTrialDaysLeft(freeTrial) === 1 ? 'day' : 'days'} left.</strong>{' '}
                        Your enrolment request is awaiting payment. Once an Education admin confirms your payment, the course stays open after the trial, and certificates and transcripts can be issued.
                      </p>
                    )}

                    {(() => {
                      const ready = course ? moduleGroups(lessons, course).filter((g) => canAskModuleCertificate(enrolment, enrolment.courseId, g.module?.id)) : [];
                      return course && ready.length > 0 ? (
                        <details className="rounded-[14px] border border-[#E6E6E0] bg-white">
                          <summary className="min-h-[44px] px-3.5 py-2.5 cursor-pointer text-[14px] font-semibold text-black">Module certificates ({ready.length} ready)</summary>
                          <div className="space-y-2 px-3 pb-3 max-h-64 overflow-y-auto">
                            {ready.map((g) => (
                              <React.Fragment key={g.module!.id}>{moduleCertificateButton(course, g.module!.id, `Module ${g.number}: ${g.module!.title}`)}</React.Fragment>
                            ))}
                          </div>
                        </details>
                      ) : null;
                    })()}

                    {!isTrialEnrolment(enrolment) && isFinished && course && (
                      <button type="button" disabled={askingFor === `t:${course.id}`} onClick={() => void askForDocument(`t:${course.id}`, async () => ({ transcript: await educationService.requestTranscript(course.id) }))} className="btn-secondary w-full min-h-[44px] gap-2 text-sm">
                        <FileText className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
                        <span>{askingFor === `t:${course.id}` ? 'One moment…' : 'Full transcript (GPA)'}</span>
                      </button>
                    )}

                    {!isTrialEnrolment(enrolment) && isFinished && course && (
                      <button
                        type="button"
                        disabled={askingFor === `c:${course.id}`}
                        onClick={() => void askForDocument(`c:${course.id}`, async () => ({ certificate: await educationService.requestCourseCertificate(course.id) }))}
                        className="w-full min-h-[44px] py-2 rounded-[14px] bg-emerald-50 hover:bg-emerald-100 text-emerald-900 font-semibold text-sm border border-emerald-300 transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-70"
                      >
                        <Award className="w-4 h-4 text-emerald-600" />
                        <span>{askingFor === `c:${course.id}` ? 'One moment…' : 'View completion certificate'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() =>
                        setUnenrolTarget({
                          courseId: enrolment.courseId,
                          courseTitle: enrolment.courseTitle,
                        })
                      }
                      className="w-full py-1.5 rounded-lg text-[11px] font-semibold text-rose-600 hover:text-rose-700 hover:bg-rose-50 border border-transparent hover:border-rose-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" />
                      <span>Unenrol from course</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Course Assignments, Quizzes & Assessments (Grouped by Enrolled Course & Unit) */}
      <div className="space-y-6 pt-4 border-t border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-black leading-tight">
              Assignments and quizzes
            </h2>
            <p className="text-[14px] text-[#5E6168] mt-0.5">
              Grouped by course and module.
            </p>
          </div>
        </div>

        {displayedEnrolments.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-3">
            <FileText className="w-9 h-9 text-[#9A9B94] mx-auto" aria-hidden="true" />
            <h3 className="text-[16px] font-bold text-black">Nothing to hand in yet</h3>
            <p className="text-[14px] text-[#5E6168] max-w-md mx-auto leading-relaxed">
              Assignments and quizzes appear here once you join a course. Free courses open straight away; paid courses open once payment is confirmed.
            </p>
          </div>
        ) : (
          <div className="space-y-8">
            {displayedEnrolments.map((enrolment) => {
              const course = coursesMap[enrolment.courseId];
              const courseUnits = lessonsMap[enrolment.courseId] || [];
              const courseProgress = progressMap[enrolment.courseId] || [];
              const courseMaterials = materials.filter((m) => m.courseId === enrolment.courseId);
              const accessInfo = getEnrolmentUnitAccess(enrolment, courseUnits, isEducator || isAdmin);
              const headings = moduleHeadings(courseUnits, course);
              const payable = payableModules(courseUnits, course);
              const lockedPayable = lockedModules(payable, accessInfo.ownedUnitIds);
              const shownIds = partIds(shownModules(payable, course || {}, enrolment, accessInfo.ownedUnitIds, isEducator || isAdmin));

              return (
                <div
                  key={enrolment.id}
                  className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-5"
                >
                  {/* Course Scoped Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold shrink-0 shadow-xs">
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded-full text-[12px] font-semibold bg-[#EEF2FF] text-[#245BFF]">
                            {academyLabel(enrolment.serviceId)}
                          </span>
                          {course?.category && (
                            <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-[#245BFF]/10 text-[#245BFF] border border-[#245BFF]/20">
                              {placementSummary(course)}
                            </span>
                          )}
                          <span className="text-[10px] text-slate-500 font-medium">
                            {accessInfo.accessScope === 'partial_units'
                              ? `${payable.length - lockedPayable.length} of ${payable.length} modules unlocked`
                              : 'Full Course Access'}
                          </span>
                        </div>
                        <h3 className="font-bold text-base sm:text-lg text-slate-900 mt-0.5">
                          {enrolment.courseTitle}
                        </h3>
                        <p className="text-xs text-slate-500">
                          Lead Faculty: {course?.instructorName || 'Sportech Faculty'} ({course?.instructorRole || 'Course Lead'})
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto flex-wrap">
                      {accessInfo.accessScope === 'partial_units' && accessInfo.remainingUnitsCount > 0 && course && (
                        <button
                          type="button"
                          onClick={() =>
                            setOrderModalTarget({
                              course,
                              lessons: courseUnits,
                              enrolment,
                              preselectedUnitIds: [],
                              mode: 'selected_units',
                            })
                          }
                          className="px-3 py-1.5 rounded-xl bg-[#F5F5F0] hover:bg-[#EDEDE6] text-black border border-[#E6E6E0] text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5 text-[#245BFF]" />
                          <span>{lockedPayable.length === 1 ? 'Unlock the last module' : 'Unlock the next module'}</span>
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setActiveCourseId(enrolment.courseId);
                          const firstUnlocked = courseUnits.find((_, i) =>
                            isLessonUnlocked(i, courseUnits, courseProgress, enrolment)
                          );
                          if (firstUnlocked) {
                            setActiveLessonId(firstUnlocked.id);
                          } else if (courseUnits.length > 0) {
                            setActiveLessonId(courseUnits[0].id);
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-xl bg-slate-100 hover:bg-blue-50 hover:text-blue-700 text-slate-700 border border-slate-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <PlayCircle className="w-3.5 h-3.5" />
                        <span>Open Learning Room</span>
                      </button>
                    </div>
                  </div>

                  {/* Units Breakdown with Nested Unit Assessments */}
                  {courseUnits.length === 0 ? (
                    <div className="p-4 rounded-xl bg-slate-50 text-center text-xs text-slate-500">
                      Modules are currently being scheduled by course faculty.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {courseUnits.map((unit, uIdx) => {
                        if (!shownIds.has(unit.id)) return null;
                        const unitMaterials = courseMaterials.filter(
                          (m) => m.lessonId === unit.id || (!m.lessonId && !m.moduleId && uIdx === 0)
                        );

                        // After the last sub-module of a module: the assessment of the whole module.
                        const isLastOfModule = Boolean(unit.moduleId) && !courseUnits.slice(uIdx + 1).some((u) => u.moduleId === unit.moduleId);
                        const wholeModule = isLastOfModule ? moduleTaskOf(enrolment.courseId, unit.moduleId!) : null;
                        const project = isLastOfModule ? moduleProjectOf(enrolment.courseId, unit.moduleId!) : null;
                        const isOwned = accessInfo.ownedUnitIds.has(unit.id);
                        const isUnitUnlocked = isLessonUnlocked(uIdx, courseUnits, courseProgress, enrolment);
                        // A module that the learner does not have shows once, with the price of the whole module.
                        const toUnlock = isOwned ? undefined : payableModuleOf(unit.id, lockedPayable);
                        if (toUnlock && toUnlock.units.find((u) => !accessInfo.ownedUnitIds.has(u.id))?.id !== unit.id) return null;
                        const fee = toUnlock && course ? moduleFee(toUnlock, course, courseUnits, accessInfo.ownedUnitIds, rateData.ugxPerUsd) : null;

                        const number = unitNumber(unit.id, courseUnits, course) || String(uIdx + 1);
                        const word = wordFor(number);

                        return (
                          <React.Fragment key={unit.id}>
                          {headings[unit.id] && <h4 className="pt-2 text-[15px] font-bold text-black">{headings[unit.id]}</h4>}
                          <div
                            className={`p-4 rounded-2xl border space-y-3 transition-colors ${
                              !isOwned
                                ? 'bg-[#F5F5F0] border-[#E6E6E0]'
                                : !isUnitUnlocked
                                ? 'bg-slate-100/60 border-slate-200 opacity-80'
                                : 'bg-slate-50/70 border-slate-200'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className={`min-w-6 h-6 px-1.5 rounded-full font-bold text-xs flex items-center justify-center font-mono shrink-0 ${
                                  !isOwned
                                    ? 'bg-[#F5F5F0] text-black'
                                    : !isUnitUnlocked
                                    ? 'bg-slate-200 text-slate-500'
                                    : 'bg-blue-100 text-blue-700'
                                }`}>
                                  {!isUnitUnlocked ? <Lock className="w-3.5 h-3.5" /> : number}
                                </span>
                                <div>
                                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm flex items-center gap-2 flex-wrap">
                                    <span>{toUnlock && toUnlock.units.length > 1 ? `${toUnlock.units.length} sub-modules` : unit.title}</span>
                                    <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                                      {unit.year || course?.year || 'Year 1'} • {unit.semester || course?.semester || 'Semester 1'}
                                    </span>
                                    {fee && (
                                      <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                        {fee.amountUgx > 0 ? fee.ugxFormatted : 'Free'}
                                      </span>
                                    )}
                                    {!isOwned ? (
                                      <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-[#F5F5F0] text-black border border-[#E6E6E0] flex items-center gap-1">
                                        <Lock className="w-2.5 h-2.5" />
                                        Not in your order yet
                                      </span>
                                    ) : !isUnitUnlocked ? (
                                      <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-slate-200 text-slate-600 border border-slate-300 flex items-center gap-1">
                                        <Lock className="w-2.5 h-2.5" />
                                        Locked
                                      </span>
                                    ) : null}
                                  </h4>
                                  <span className="text-[10px] text-slate-500">
                                    {!isOwned
                                      ? 'Unlock the whole module to open its tasks and materials.'
                                      : !isUnitUnlocked
                                      ? 'You study in order. Finish the one before it first.'
                                      : `Instructor: ${unit.instructorName || course?.instructorName || 'Sportech Faculty'} • ${unit.instructorRole || 'Module Instructor'}`}
                                  </span>
                                </div>
                              </div>
                              <span className="text-[10px] font-semibold text-slate-500 self-start sm:self-auto">
                                {!isOwned ? 'Order to Unlock' : !isUnitUnlocked ? 'Locked' : `${unitMaterials.length} tasks in this ${word}`}
                              </span>
                            </div>

                            {!isOwned ? (
                              <div className="p-4 rounded-xl bg-white border border-dashed border-[#E6E6E0] text-xs text-black flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                  <Lock className="w-4 h-4 text-[#245BFF] shrink-0" />
                                  <span>
                                    This module is not in your order yet
                                    {fee && fee.amountUgx > 0
                                      ? `: ${fee.ugxFormatted} (${fee.usdFormatted}).`
                                      : '.'}
                                  </span>
                                </div>
                                {course && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setOrderModalTarget({
                                        course,
                                        lessons: courseUnits,
                                        enrolment,
                                        preselectedUnitIds: [unit.id],
                                        mode: 'selected_units',
                                      })
                                    }
                                    className="px-3.5 py-1.5 rounded-lg bg-[#245BFF] hover:bg-[#1A46D6] text-white font-semibold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                                  >
                                    <Unlock className="w-3.5 h-3.5" />
                                    <span>Unlock this module</span>
                                  </button>
                                )}
                              </div>
                            ) : !isUnitUnlocked ? (
                              <div className="p-4 rounded-xl bg-white border border-dashed border-slate-300 text-xs text-slate-500 flex items-center gap-2">
                                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                                <span>This {word} is locked. Finish the one before it first.</span>
                              </div>
                            ) : unitMaterials.length === 0 ? (
                              <div className="p-3 rounded-xl bg-white border border-dashed border-slate-200 text-[11px] text-slate-400 italic text-center">
                                No tasks in this {word} yet.
                              </div>
                            ) : (
                              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                {unitMaterials.map((mat) => {
                                  const matchedSub = submissions.find((s) => s.materialId === mat.id);
                                  const isSubmitted = !!matchedSub;
                                  const isApprovedGrade = matchedSub ? isGradeApprovedForLearner(matchedSub) : false;
                                  const isPendingAdminGrade = matchedSub?.gradeApprovalStatus === 'pending_approval';
                                  const isRevisionApproved = matchedSub ? isGradeRevisionApproved(matchedSub) : false;
                                  const isAssessment = isAssessmentMaterial(mat);

                                  return (
                                    <div
                                      key={mat.id}
                                      className="p-4 rounded-xl bg-white border border-slate-200 hover:border-blue-300 transition-all shadow-2xs flex flex-col justify-between space-y-3"
                                    >
                                      <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                          <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-blue-50 text-blue-700 border border-blue-200 capitalize">
                                            {mat.type.replace('_', ' ')}
                                          </span>
                                          {isAssessment ? (
                                            <span className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                                              <Award className="w-3.5 h-3.5 text-blue-600" />
                                              <span>{mat.totalPoints || 100} pts</span>
                                            </span>
                                          ) : (
                                            <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1">
                                              <BookOpen className="w-3 h-3 text-emerald-600" />
                                              <span>Study Material</span>
                                            </span>
                                          )}
                                        </div>

                                        <h5 className="font-bold text-xs text-slate-900 leading-snug wrap-break-word">
                                          {mat.title}
                                        </h5>

                                        {mat.topicTitle && (
                                          <span className="inline-block px-1.5 py-0.2 rounded text-[9px] font-semibold bg-[#245BFF]/10 text-[#245BFF] border border-[#245BFF]/20 min-w-0 wrap-break-word">
                                            Topic: {mat.topicTitle}
                                          </span>
                                        )}

                                        <ReadMore lines={2} className="text-[11px] text-slate-600 leading-relaxed">
                                          {mat.description || mat.content}
                                        </ReadMore>

                                        {isAssessment && mat.dueDate && (
                                          <div className="text-[10px] text-slate-500 flex items-center gap-1">
                                            <Clock className="w-3 h-3 text-slate-400" />
                                            <span>Due: {safeFormatDate(mat.dueDate, 'en-GB')}</span>
                                          </div>
                                        )}
                                      </div>

                                      <div className="pt-2.5 border-t border-slate-100 space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                          {isAssessment ? (
                                            isSubmitted ? (
                                              <div className="text-[11px] font-semibold">
                                                {isApprovedGrade ? (
                                                  <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200 flex items-center gap-1">
                                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                                    <span>Grade: {matchedSub.score}/{matchedSub.maxScore} ({matchedSub.gradeLetter})</span>
                                                  </span>
                                                ) : isPendingAdminGrade ? (
                                                  <span className="px-2 py-0.5 rounded bg-[#F5F5F0] text-black border border-[#E6E6E0] flex items-center gap-1">
                                                    <Clock className="w-3 h-3 text-[#245BFF]" />
                                                    <span>Evaluated • Pending Admin Approval</span>
                                                  </span>
                                                ) : isRevisionApproved ? (
                                                  <span className="px-2 py-0.5 rounded bg-rose-50 text-rose-800 border border-rose-200 flex items-center gap-1">
                                                    <AlertCircle className="w-3 h-3 text-rose-600" />
                                                    <span>Revision Requested</span>
                                                  </span>
                                                ) : (
                                                  <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                                                    <Clock className="w-3 h-3 text-blue-600" />
                                                    <span>Under Review</span>
                                                  </span>
                                                )}
                                              </div>
                                            ) : (
                                              <button
                                                onClick={() => {
                                                  setActiveMaterialToSubmit(mat);
                                                  setDashboardNotice(null);
                                                }}
                                                className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center gap-1 shadow-xs cursor-pointer"
                                              >
                                                {mat.type === 'quiz' ? (
                                                  <>
                                                    <HelpCircle className="w-3 h-3" />
                                                    <span>Take Quiz</span>
                                                  </>
                                                ) : (
                                                  <>
                                                    <FileCheck className="w-3 h-3" />
                                                    <span>Submit Task</span>
                                                  </>
                                                )}
                                              </button>
                                            )
                                          ) : (
                                            (() => {
                                              const matPacing = calculateEducationalPacing(mat.content, mat.pageCount, mat.description);
                                              const isStudied = mat.type === 'video' ? watchedVideoIds.has(mat.id) : readMaterialIds.has(mat.id);
                                              return (
                                                <button
                                                  onClick={() => setActiveStudyMaterial(mat)}
                                                  className={`px-3 py-1.5 rounded-lg font-semibold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer transition-colors ${
                                                    isStudied
                                                      ? 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200'
                                                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                                                  }`}
                                                >
                                                  <BookOpen className="w-3.5 h-3.5" />
                                                  <span>
                                                    {isStudied
                                                      ? 'Studied ✓ (Review)'
                                                      : mat.type === 'video'
                                                      ? 'Watch Video to End'
                                                      : `Study (${matPacing.minimumRequiredMinutes}m Min)`}
                                                  </span>
                                                </button>
                                              );
                                            })()
                                          )}

                                          <span className="text-[11px] text-slate-600 min-w-0 wrap-break-word max-w-[130px]">
                                            {resolveTargetInstructor({ material: mat, lesson: unit, course }).instructorName}
                                          </span>
                                        </div>

                                        {/* Specific Material Praise & Ask Instructor Bar */}
                                        {(() => {
                                          const matInteractions = interactions.filter(
                                            (i) => i.courseId === mat.courseId && i.materialId === mat.id
                                          );
                                          const matPraiseCount = matInteractions.filter((i) => i.thumbsUp || i.type === 'praise').length;
                                          const matQuestionCount = matInteractions.filter((i) => i.type === 'question' || i.type === 'enquiry').length;

                                          return (
                                            <div className="flex items-center justify-between gap-1.5 pt-1 border-t border-slate-100">
                                              <div className="flex items-center gap-1 text-[10px]">
                                                <button
                                                  type="button"
                                                  onClick={() => openFeedbackForMaterial(course, unit, mat, 'praise')}
                                                  className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                                  title="Send Thumbs Up / Praise to the specific instructor of this material"
                                                >
                                                  <ThumbsUp className="w-3 h-3" />
                                                  <span>Praise{matPraiseCount > 0 ? ` (${matPraiseCount})` : ''}</span>
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={() => openFeedbackForMaterial(course, unit, mat, 'question')}
                                                  className="px-2 py-1 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold flex items-center gap-1 cursor-pointer transition-colors"
                                                  title="Ask the specific instructor a question or enquiry on this material"
                                                >
                                                  <MessageSquare className="w-3 h-3" />
                                                  <span>Ask Instructor{matQuestionCount > 0 ? ` (${matQuestionCount})` : ''}</span>
                                                </button>
                                              </div>
                                              {matInteractions.some((i) => isInteractionReplyApproved(i)) && (
                                                <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                                  Replied ✓
                                                </span>
                                              )}
                                            </div>
                                          );
                                        })()}
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                          {project && isOwned && (
                            <div className="p-4 rounded-2xl border border-[#C9D6FF] bg-[#F5F8FF] flex flex-wrap items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-[15px] font-bold text-black">Module project</p>
                                <p className="wrap-break-word text-[13px] text-[#5E6168]">{projectState(project)}</p>
                              </div>
                              <button
                                type="button"
                                aria-label="Open the module project"
                                onClick={() => {
                                  setActiveCourseId(enrolment.courseId);
                                  setOpenModuleTask({ courseId: enrolment.courseId, moduleId: unit.moduleId!, isProject: true });
                                }}
                                className="min-h-[44px] px-4 rounded-[12px] border border-[#245BFF] bg-white text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF] cursor-pointer"
                              >
                                Open
                              </button>
                            </div>
                          )}
                          {wholeModule && isOwned && (
                            <div className="p-4 rounded-2xl border border-[#C9D6FF] bg-[#F5F8FF] flex flex-wrap items-center justify-between gap-3">
                              <div className="min-w-0">
                                <p className="text-[15px] font-bold text-black">Module assessment</p>
                                <p className="text-[13px] text-[#5E6168]">
                                  {wholeModule.isDone
                                    ? 'Handed in'
                                    : wholeModule.isOpen
                                    ? `About the whole module. ${wholeModule.handedIn} of ${wholeModule.tasks.length} handed in.`
                                    : 'About the whole module. It opens after the last sub-module.'}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveCourseId(enrolment.courseId);
                                  setOpenModuleTask({ courseId: enrolment.courseId, moduleId: unit.moduleId! });
                                }}
                                className="min-h-[44px] px-4 rounded-[12px] border border-[#245BFF] bg-white text-[14px] font-semibold text-[#245BFF] hover:bg-[#EEF2FF] cursor-pointer"
                              >
                                Open
                              </button>
                            </div>
                          )}
                          {course && isLastOfModule && canAskModuleCertificate(enrolment, enrolment.courseId, unit.moduleId) && moduleCertificateButton(course, unit.moduleId!)}
                          </React.Fragment>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Evaluated Submissions & Grades (Grouped by Course) Section */}
      <div className="space-y-6 pt-6 border-t border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-black leading-tight">
              Grades and feedback
            </h2>
            <p className="text-[14px] text-[#5E6168] mt-0.5">
              {submissions.length} {submissions.length === 1 ? 'piece of work' : 'pieces of work'} handed in, with marks and comments from your educators.
            </p>
          </div>
        </div>

        {submissions.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-[14px] text-[#5E6168]">
            No marks yet. Hand in an assignment or quiz above and your educator's mark appears here.
          </div>
        ) : (
          <div className="space-y-6">
            {displayedEnrolments.map((enrolment) => {
              const courseSubs = submissions.filter((s) => s.courseId === enrolment.courseId);
              if (courseSubs.length === 0) return null;

              const gradedSubs = courseSubs.filter(isGradeApprovedForLearner);
              const totalEarned = gradedSubs.reduce((acc, curr) => acc + safeFiniteNumber(curr.score, 0), 0);
              const totalMax = gradedSubs.reduce((acc, curr) => acc + safeFiniteNumber(curr.maxScore, 0), 0);
              const courseAverage = safePercentage(totalEarned, totalMax);
              const courseGradeLetter = gradeLetter(courseAverage);

              return (
                <div
                  key={enrolment.id}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs space-y-3 p-5"
                >
                  {/* Course Grade Summary Card */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[12px] font-semibold bg-[#EEF2FF] text-[#245BFF]">
                          {academyLabel(enrolment.serviceId)}
                        </span>
                      </div>
                      <h3 className="font-bold text-base text-slate-900 mt-0.5">
                        {enrolment.courseTitle}
                      </h3>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-[10px] text-slate-500 font-medium">Course Standing</div>
                        <div className="flex items-center gap-1.5 font-black text-slate-900">
                          <span className="text-lg text-emerald-700">{courseAverage}%</span>
                          <span className="px-2 py-0.5 rounded text-xs bg-emerald-100 text-emerald-900 border border-emerald-300">
                            Grade {courseGradeLetter}
                          </span>
                        </div>
                      </div>
                      <div className="text-right pl-3 border-l border-slate-200 text-xs text-slate-600">
                        <div>Total Points: <span className="font-bold text-slate-900">{totalEarned}/{totalMax}</span></div>
                        <div className="text-[10px] text-slate-500">Graded: {gradedSubs.length} of {courseSubs.length}</div>
                      </div>
                    </div>
                  </div>

                  {/* Course Submissions Breakdown Table */}
                  <div className="overflow-x-auto rounded-xl border border-slate-200" tabIndex={0} role="region" aria-label={`Marks for ${enrolment.courseTitle}`}>
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                          <th className="py-2.5 px-3.5">Module Assessment</th>
                          <th className="py-2.5 px-3.5">Type</th>
                          <th className="py-2.5 px-3.5">Submitted</th>
                          <th className="py-2.5 px-3.5">Status</th>
                          <th className="py-2.5 px-3.5">Score / Grade</th>
                          <th className="py-2.5 px-3.5">Educator Feedback</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {courseSubs.map((sub) => {
                          const gradeApproved = isGradeApprovedForLearner(sub);
                          const revisionApproved = isGradeRevisionApproved(sub);
                          const pendingAdminApproval = sub.gradeApprovalStatus === 'pending_approval';
                          return (
                            <tr key={sub.id} className="hover:bg-slate-50 transition-colors">
                              <td className="py-3 px-3.5">
                                <div className="font-semibold text-slate-900">{sub.materialTitle}</div>
                                {sub.lessonTitle && (
                                  <div className="text-[10px] text-slate-500">In: {sub.lessonTitle}</div>
                                )}
                                <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                                  {sub.attachmentUrl && (
                                    <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                      📎 {sub.attachmentName || `File (${sub.attachmentType || 'doc'})`}
                                    </span>
                                  )}
                                  {sub.externalLink && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard?.writeText(sub.externalLink || '').catch(() => {});
                                      }}
                                      title="Click to copy link (stays within the app)"
                                      className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-purple-50 text-purple-700 hover:text-purple-900 border border-purple-200 cursor-pointer"
                                    >
                                      🔗 {sub.externalLinkPlatform || 'Link'}
                                    </button>
                                  )}
                                  {sub.topicTitle && (
                                    <span className="text-[9px] text-slate-500">
                                      Topic: {sub.topicTitle}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-3.5 capitalize text-slate-600">{sub.submissionType}</td>
                              <td className="py-3 px-3.5 text-slate-500 text-[11px] whitespace-nowrap">
                                {safeFormatDate(sub.submittedAt, 'en-GB')}
                              </td>
                              <td className="py-3 px-3.5">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                    gradeApproved
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : pendingAdminApproval
                                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                                      : revisionApproved
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-blue-50 text-blue-700 border-blue-200'
                                  }`}
                                >
                                  {gradeApproved
                                    ? 'Graded'
                                    : pendingAdminApproval
                                    ? 'Pending Admin Approval'
                                    : revisionApproved
                                    ? 'Revision Requested'
                                    : 'Pending Review'}
                                </span>
                              </td>
                              <td className="py-3 px-3.5">
                                {gradeApproved && sub.score !== undefined ? (
                                  <div className="flex items-center gap-1.5 font-bold text-slate-900">
                                    <span className=" text-sm">{sub.score}/{sub.maxScore}</span>
                                    <span className="px-1.5 py-0.2 rounded text-[10px] bg-slate-100 text-slate-800 border border-slate-200">
                                      {sub.percentage}% ({sub.gradeLetter || 'A'})
                                    </span>
                                  </div>
                                ) : pendingAdminApproval ? (
                                  <span className="text-amber-700 text-[11px] font-medium">Pending admin approval</span>
                                ) : (
                                  <span className="text-slate-400">Awaiting grade</span>
                                )}
                              </td>
                              <td className="py-3 px-3.5 max-w-xs">
                                {(gradeApproved || revisionApproved) && sub.feedback ? (
                                  <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 text-[11px] leading-relaxed">
                                    <span className="font-semibold text-slate-900 block mb-0.5">
                                      {sub.gradedByName || 'Course Educator'}:
                                    </span>
                                    {sub.feedback}
                                  </div>
                                ) : pendingAdminApproval ? (
                                  <span className="text-amber-700 italic text-[11px]">
                                    Evaluated by educator — pending Administrator approval
                                  </span>
                                ) : (
                                  <span className="text-slate-400 italic text-[11px]">Under educator review</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* My Instructor Q&A, Topic Praise & Replies (Grouped by Course & Unit) */}
      <div className="space-y-5 pt-6 border-t border-slate-200">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-[22px] sm:text-[26px] font-extrabold tracking-tight text-black leading-tight">
              Questions to instructors
            </h2>
            <p className="text-[14px] text-[#5E6168] mt-0.5">
              Questions and praise you sent, with your instructors' replies.
            </p>
          </div>
          <div className="flex items-center gap-2 text-[13px] font-semibold">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#245BFF]">
              <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
              {interactions.filter((i) => i.thumbsUp || i.type === 'praise').length} praise
            </span>
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#245BFF]">
              <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
              {interactions.filter((i) => i.type === 'question' || i.type === 'enquiry').length} questions
            </span>
          </div>
        </div>

        {interactions.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-1.5">
            <MessageSquare className="w-7 h-7 text-slate-300 mx-auto" />
            <div className="text-[15px] font-bold text-black">
              No questions or praise yet
            </div>
            <p className="text-[13px] text-[#5E6168] max-w-md mx-auto">
              Use <strong>Praise</strong> or <strong>Ask Instructor</strong> on any material above, or in a study room.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {displayedEnrolments.map((enrolment) => {
              const courseInts = interactions.filter((i) => i.courseId === enrolment.courseId);
              if (courseInts.length === 0) return null;

              return (
                <div
                  key={`int_${enrolment.id}`}
                  className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div>
                      <span className="text-[12px] font-semibold text-[#245BFF]">
                        {academyLabel(enrolment.serviceId)}
                      </span>
                      <h3 className="font-bold text-sm text-slate-900">
                        {enrolment.courseTitle}
                      </h3>
                    </div>
                    <span className="text-[11px] font-semibold text-slate-500">
                      {courseInts.length} interaction{courseInts.length !== 1 ? 's' : ''}
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    {courseInts.map((item) => (
                      <div
                        key={item.id}
                        className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                          item.type === 'praise'
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : 'bg-slate-50/70 border-slate-200'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase border ${
                                item.type === 'praise'
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : item.type === 'enquiry'
                                  ? 'bg-indigo-100 text-indigo-800 border-indigo-300'
                                  : 'bg-blue-100 text-blue-800 border-blue-300'
                              }`}
                            >
                              {item.type === 'praise' ? '👍 Praise' : item.type === 'enquiry' ? 'Enquiry' : 'Question'}
                            </span>
                            {item.thumbsUp && item.type !== 'praise' && (
                              <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                👍 Thumbs Up
                              </span>
                            )}
                            <span className="font-bold text-slate-900">
                              {item.materialTitle || item.topicTitle || item.lessonTitle}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-400">
                            {safeFormatDate(item.createdAt, 'en-GB')}
                          </span>
                        </div>

                        <div className="text-[11px] text-slate-500 flex items-center gap-3 flex-wrap">
                          <span>In: <strong className="text-slate-700">{item.lessonTitle}</strong></span>
                          {item.topicTitle && (
                            <span>Topic: <strong className="text-slate-700">{item.topicTitle}</strong></span>
                          )}
                          <span className="flex items-center gap-1">
                            <UserCheck className="w-3 h-3 text-blue-600" />
                            To: <strong className="text-slate-800">{item.instructorName}</strong>
                            {item.instructorRole ? ` (${item.instructorRole})` : ''}
                          </span>
                          {item.praiseTag && (
                            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold flex items-center gap-1">
                              <Heart className="w-3 h-3" />
                              {item.praiseTag}
                            </span>
                          )}
                        </div>

                        <p className="text-slate-700 leading-relaxed whitespace-pre-line">
                          {item.message}
                        </p>

                        {isInteractionReplyApproved(item) ? (
                          <div className="p-3 rounded-xl bg-white border border-blue-200 space-y-1">
                            <div className="text-[10px] font-bold uppercase text-blue-700 flex items-center justify-between">
                              <span className="flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                <span>Reply from {item.repliedByName || item.instructorName}</span>
                              </span>
                              {item.repliedAt && (
                                <span className="font-normal text-blue-600">
                                  {safeFormatDate(item.repliedAt, 'en-GB')}
                                </span>
                              )}
                            </div>
                            <p className="text-slate-800 leading-relaxed whitespace-pre-line">
                              {item.instructorReply}
                            </p>
                          </div>
                        ) : item.replyApprovalStatus === 'pending_approval' ? (
                          <div className="text-[10px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-lg flex items-center gap-1.5 font-medium">
                            <Clock className="w-3 h-3 text-amber-600 shrink-0" />
                            <span>Instructor reply submitted — pending Administrator approval</span>
                          </div>
                        ) : (
                          <div className="text-[10px] text-slate-500 flex items-center gap-1">
                            <Clock className="w-3 h-3 text-amber-500" />
                            <span>
                              {item.status === 'acknowledged'
                                ? 'Acknowledged by instructor 👍'
                                : `Delivered to ${item.instructorName} — awaiting reply`}
                            </span>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
        </div>
      )}

      {/* Interactive Study Room Modal */}
      {activeCourse && isEnrolledInActiveCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-black/50 backdrop-blur-xs animate-in fade-in">
          <div
            ref={studyRoomRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="study-room-title"
            className="relative w-full max-w-5xl 2xl:max-w-7xl 3xl:max-w-[1600px] h-[94dvh] sm:h-[88dvh] bg-white border border-[#E2E2DC] rounded-[24px] shadow-2xl flex flex-col text-slate-900 overflow-hidden"
          >
            
            {/* Header: academy logo, course and unit, close. */}
            <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-[#E2E2DC] bg-white shrink-0">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <BrandMedallion
                  src={brandFor(activeCourse.serviceId).logo}
                  zoom={brandFor(activeCourse.serviceId).zoom}
                  className="hidden sm:flex w-11 h-11 ring-1 ring-[#E2E2DC]"
                />
                <div className="min-w-0">
                  <p className="text-[13px] text-[#5E6168] min-w-0 wrap-break-word">{activeCourse.title}</p>
                  <h2 id="study-room-title" className="font-bold text-[16px] sm:text-[18px] text-black leading-tight min-w-0 wrap-break-word">
                    {activeModuleFinal ? 'Final assessment' : activeModuleProject ? 'Module project' : activeModuleTask ? 'Module assessment' : currentLesson ? currentLesson.title : 'Study room'}
                  </h2>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close study room"
                onClick={() => setActiveCourseId(null)}
                className="w-10 h-10 rounded-full flex items-center justify-center text-[#5E6168] hover:text-black hover:bg-[#F3F3EF] transition-colors cursor-pointer shrink-0 focus-visible:outline-2 focus-visible:outline-[#245BFF]"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            {/* Modal Body: Sidebar Units & Content */}
            <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
              
              {/* Sidebar with lessons grouped by Year & Semester */}
              {(() => {
                const activeAccessInfo = getEnrolmentUnitAccess(activeEnrolment, activeLessons, isEducator || isAdmin);
                const payable = payableModules(activeLessons, activeCourse);
                const lockedPayable = lockedModules(payable, activeAccessInfo.ownedUnitIds);
                const shownIds = partIds(shownModules(payable, activeCourse, activeEnrolment, activeAccessInfo.ownedUnitIds, isEducator || isAdmin));
                const priceOf = (unitId: string) => {
                  const module = payableModuleOf(unitId, lockedPayable);
                  const fee = module && moduleFee(module, activeCourse, activeLessons, activeAccessInfo.ownedUnitIds, rateData.ugxPerUsd);
                  return fee && fee.amountUgx > 0 ? `Unlock: ${fee.ugxFormatted}` : 'Unlock free';
                };
                return (
                  <nav aria-label="Modules" className="w-full md:w-72 lg:w-80 max-h-[30dvh] md:max-h-none border-b md:border-b-0 md:border-r border-[#E2E2DC] bg-[#F7F7F3] p-3 sm:p-4 overflow-y-auto space-y-3 shrink-0">
                    <div className="flex items-baseline justify-between gap-2 px-1">
                      <span className="text-[15px] font-bold text-black">
                        Modules
                      </span>
                      <span className="text-[13px] text-[#5E6168]">
                        {activeAccessInfo.accessScope === 'partial_units'
                          ? `${payable.length - lockedPayable.length} of ${payable.length} unlocked`
                          : modulesLabel(activeLessons, activeCourse)}
                      </span>
                    </div>
                    {onlyShown(groupUnitsByYearAndSemester(activeLessons, activeCourse), shownIds).map((yearGroup) => (
                      <div key={yearGroup.yearLabel} className="space-y-2">
                        <div className="px-1 pt-1 text-[13px] font-semibold text-black">
                          {yearGroup.yearLabel}
                        </div>
                        {yearGroup.semesters.map((semGroup) => (
                          <div key={`${yearGroup.yearLabel}_${semGroup.semesterLabel}`} className="space-y-1.5 pl-1">
                            <div className="text-[12px] font-medium text-[#5E6168] px-1">
                              {semGroup.semesterLabel}
                            </div>
                            {semGroup.modules.map((group) => (
                              <React.Fragment key={group.module?.id || 'other'}>
                                <ModuleHeading group={group} hasModules={Boolean(activeCourse.modules?.length)} small>
                                  {group.module && !group.direct && activeEnrolment && payableModuleOf(group.units[0].unit.id, lockedPayable) && (
                                    <button
                                      type="button"
                                      onClick={() => setOrderModalTarget({ course: activeCourse, lessons: activeLessons, enrolment: activeEnrolment, preselectedUnitIds: [group.units[0].unit.id], mode: 'selected_units' })}
                                      className="min-h-[36px] px-3 rounded-[10px] bg-[#245BFF] hover:bg-[#1A46D6] text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                                      <span>{priceOf(group.units[0].unit.id)}</span>
                                    </button>
                                  )}
                                </ModuleHeading>
                                {group.units.map(({ unit: lesson, globalIndex: idx, number }) => {
                              const isCompleted = activeProgress.some(
                                (p) => p.lessonId === lesson.id && p.completionStatus === 'completed'
                              );
                              const isOwned = activeAccessInfo.ownedUnitIds.has(lesson.id);
                              const isUnlocked = isLessonUnlocked(idx, activeLessons, activeProgress, activeEnrolment);
                              const isSelected = !activeModuleTask && !activeModuleProject && !activeModuleFinal && (currentLesson?.id || '') === lesson.id;
                              const inModule = Boolean(group.module) && !group.direct;

                              return (
                                <button
                                  key={lesson.id}
                                  type="button"
                                  onClick={() => {
                                    if (!isOwned && activeEnrolment) {
                                      setOrderModalTarget({
                                        course: activeCourse,
                                        lessons: activeLessons,
                                        enrolment: activeEnrolment,
                                        preselectedUnitIds: [lesson.id],
                                        mode: 'selected_units',
                                      });
                                      return;
                                    }
                                    if (!isUnlocked) {
                                      setLockedUnitNotification(`${formatUnitLabel(idx, lesson.title, number)} opens after you finish the one before it.`);
                                      setTimeout(() => setLockedUnitNotification(null), 4000);
                                      return;
                                    }
                                    setOpenModuleTask(null);
                                    setActiveLessonId(lesson.id);
                                  }}
                                  disabled={isOwned && !isUnlocked}
                                  aria-current={isSelected ? 'true' : undefined}
                                  className={`w-full p-3 rounded-[14px] text-left transition-colors flex items-start gap-3 border ${
                                    !isOwned
                                      ? 'bg-white border-dashed border-[#C9CBD1] hover:border-[#245BFF] cursor-pointer'
                                      : !isUnlocked
                                      ? 'bg-[#F3F3EF] border-[#E2E2DC] cursor-not-allowed'
                                      : isSelected
                                      ? 'bg-white border-[#245BFF] ring-1 ring-[#245BFF] cursor-pointer'
                                      : 'bg-white border-[#E2E2DC] hover:border-[#9DB4FF] cursor-pointer'
                                  }`}
                                >
                                  <span
                                    className={`min-w-7 h-7 px-1.5 rounded-full flex items-center justify-center text-[12px] font-bold shrink-0 ${
                                      isCompleted
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : !isOwned
                                        ? 'bg-[#EEF2FF] text-[#245BFF]'
                                        : !isUnlocked
                                        ? 'bg-[#E9E9E4] text-[#5E6168]'
                                        : isSelected
                                        ? 'bg-[#245BFF] text-white'
                                        : 'bg-[#F3F3EF] text-black'
                                    }`}
                                  >
                                    {isCompleted ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    ) : !isOwned ? (
                                      <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                                    ) : !isUnlocked ? (
                                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                                    ) : (
                                      number
                                    )}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className={`text-[14px] font-semibold leading-snug min-w-0 wrap-break-word ${
                                      !isUnlocked && isOwned ? 'text-[#5E6168]' : 'text-black'
                                    }`}>
                                      {lesson.title}
                                    </div>
                                    <div className={`text-[12px] mt-0.5 min-w-0 wrap-break-word ${
                                      !isOwned ? 'text-[#245BFF] font-semibold' : 'text-[#5E6168]'
                                    }`}>
                                      {!isOwned
                                        ? inModule ? 'Opens with the whole module' : priceOf(lesson.id)
                                        : !isUnlocked
                                        ? 'Finish the one before it first'
                                        : isCompleted
                                        ? `Completed. ${lesson.estimatedDuration}`
                                        : lesson.estimatedDuration}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                                {(() => {
                                  const project = group.module && group.units.every(({ unit }) => activeAccessInfo.ownedUnitIds.has(unit.id)) && moduleProjectOf(activeCourse.id, group.module.id);
                                  if (!project) return null;
                                  const isSelected = activeModuleProject?.id === group.module!.id;
                                  return (
                                    <button
                                      type="button"
                                      aria-current={isSelected ? 'true' : undefined}
                                      onClick={() => setOpenModuleTask({ courseId: activeCourse.id, moduleId: group.module!.id, isProject: true })}
                                      className={`w-full p-3 rounded-[14px] text-left flex items-start gap-3 border transition-colors cursor-pointer ${
                                        isSelected ? 'bg-white border-[#245BFF] ring-1 ring-[#245BFF]' : 'bg-[#F5F8FF] border-[#C9D6FF] hover:border-[#245BFF]'
                                      }`}
                                    >
                                      <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${project.isDone ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-[#EEF2FF] text-[#245BFF]'}`}>
                                        {project.isDone ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Hammer className="w-3.5 h-3.5" aria-hidden="true" />}
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span className="block text-[14px] font-semibold leading-snug text-black">Module project</span>
                                        <span className="block wrap-break-word text-[12px] mt-0.5 text-[#5E6168]">{projectState(project)}</span>
                                      </span>
                                    </button>
                                  );
                                })()}
                                {(() => {
                                  // The assessment of the whole module: after its sub-modules, not inside one of them.
                                  const task = group.module && group.units.every(({ unit }) => activeAccessInfo.ownedUnitIds.has(unit.id)) && moduleTaskOf(activeCourse.id, group.module.id);
                                  if (!task) return null;
                                  const isSelected = activeModuleTask?.id === group.module!.id;
                                  return (
                                    <button
                                      type="button"
                                      aria-current={isSelected ? 'true' : undefined}
                                      onClick={() => setOpenModuleTask({ courseId: activeCourse.id, moduleId: group.module!.id })}
                                      className={`w-full p-3 rounded-[14px] text-left flex items-start gap-3 border transition-colors cursor-pointer ${
                                        isSelected ? 'bg-white border-[#245BFF] ring-1 ring-[#245BFF]' : 'bg-[#F5F8FF] border-[#C9D6FF] hover:border-[#245BFF]'
                                      }`}
                                    >
                                      <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${task.isDone ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-[#EEF2FF] text-[#245BFF]'}`}>
                                        {task.isDone ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : task.isOpen ? <FileCheck className="w-3.5 h-3.5" aria-hidden="true" /> : <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span className="block text-[14px] font-semibold leading-snug text-black">Module assessment</span>
                                        <span className="block text-[12px] mt-0.5 text-[#5E6168]">
                                          {task.isDone ? 'Handed in' : task.isOpen ? `${task.handedIn} of ${task.tasks.length} handed in` : 'Opens after the last sub-module'}
                                        </span>
                                      </span>
                                    </button>
                                  );
                                })()}
                                {(() => {
                                  const final = group.module && finalOf(activeCourse.id, group.module.id);
                                  if (!final) return null;
                                  const isSelected = activeModuleFinal?.id === group.module!.id;
                                  const isPassed = (final.result.percent ?? 0) >= PASS_MARK;
                                  return (
                                    <button
                                      type="button"
                                      aria-current={isSelected ? 'true' : undefined}
                                      onClick={() => setOpenModuleTask({ courseId: activeCourse.id, moduleId: group.module!.id, isFinal: true })}
                                      className={`w-full p-3 rounded-[14px] text-left flex items-start gap-3 border transition-colors cursor-pointer ${
                                        isSelected ? 'bg-white border-[#245BFF] ring-1 ring-[#245BFF]' : 'bg-[#F5F8FF] border-[#C9D6FF] hover:border-[#245BFF]'
                                      }`}
                                    >
                                      <span className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${isPassed ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-[#EEF2FF] text-[#245BFF]'}`}>
                                        {isPassed ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : final.result.isOpen ? <GraduationCap className="w-3.5 h-3.5" aria-hidden="true" /> : <Lock className="w-3.5 h-3.5" aria-hidden="true" />}
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span className="block text-[14px] font-semibold leading-snug text-black">Final assessment</span>
                                        <span className="block wrap-break-word text-[12px] mt-0.5 text-[#5E6168]">{finalState(final)}</span>
                                      </span>
                                    </button>
                                  );
                                })()}
                                {group.module && canAskModuleCertificate(activeEnrolment, activeCourse.id, group.module.id) && moduleCertificateButton(activeCourse, group.module.id)}
                              </React.Fragment>
                            ))}
                          </div>
                        ))}
                      </div>
                    ))}
                    {activeAccessInfo.accessScope === 'partial_units' && activeAccessInfo.remainingUnitsCount > 0 && activeEnrolment && (
                      <button
                        type="button"
                        onClick={() =>
                          setOrderModalTarget({
                            course: activeCourse,
                            lessons: activeLessons,
                            enrolment: activeEnrolment,
                            preselectedUnitIds: [],
                            mode: 'selected_units',
                          })
                        }
                        className="w-full min-h-[44px] px-3 rounded-[12px] bg-white border border-[#245BFF] text-[#245BFF] hover:bg-[#EEF2FF] font-semibold text-[14px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Unlock className="w-4 h-4" aria-hidden="true" />
                        <span>{lockedPayable.length === 1 ? 'Unlock the last module' : 'Unlock the next module'}</span>
                      </button>
                    )}
                  </nav>
                );
              })()}

              {/* Lesson Main Content Area */}
              <div className="flex-1 p-4 sm:p-8 overflow-y-auto space-y-6">
                {lockedUnitNotification && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between gap-2 animate-in fade-in">
                    <div className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>{lockedUnitNotification}</span>
                    </div>
                    <button
                      type="button"
                      aria-label="Dismiss"
                      onClick={() => setLockedUnitNotification(null)}
                      className="text-amber-700 hover:text-amber-900 p-1"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                )}

                {activeModuleFinal ? (
                  <FinalPanel
                    key={activeModuleFinal.id}
                    heading={activeModuleFinal.heading}
                    courseId={activeCourse.id}
                    final={activeModuleFinal.final}
                    onOpen={(paper) => setOpenPaper({ paper, heading: activeModuleFinal.heading })}
                    onChanged={() => loadFinals(activeCourse.id)}
                  />
                ) : activeModuleProject ? (
                  <ModuleProjectPanel
                    isTraining={activeCourse.modules?.find((m) => m.id === activeModuleProject.id)?.marking === 'training'}
                    letter={activeCourse.modules?.find((m) => m.id === activeModuleProject.id)?.marking === 'training' && activeEnrolment && (
                      <TrainingLetterCard
                        courseId={activeCourse.id}
                        moduleId={activeModuleProject.id}
                        block={requiresEmailVerification ? 'Confirm your email first. Then you can get your letter.' : isTrialEnrolment(activeEnrolment) ? 'You get this letter when you pay for the module. It is not part of the free days.' : undefined}
                        onOpen={(letter, paper) => setOpenDocument({ letter, paper })}
                      />
                    )}
                    key={activeModuleProject.id}
                    heading={activeModuleProject.heading}
                    project={activeModuleProject.project}
                    onChoose={async (m) => {
                      await educationService.chooseProject(m.id);
                      const others = new Set(activeModuleProject.project.projects.map((p) => p.id));
                      setProjectChoices((prev) => [...prev.filter((x) => !others.has(x)), m.id]);
                    }}
                    onOpen={(m) => setActiveMaterialToSubmit(m)}
                  />
                ) : activeModuleTask ? (
                  <ModuleAssessmentPanel
                    heading={activeModuleTask.heading}
                    parts={activeModuleTask.parts}
                    task={activeModuleTask.task}
                    submissions={submissions}
                    userId={user?.uid}
                    onOpen={(m) => setActiveMaterialToSubmit(m)}
                  />
                ) : currentLesson ? (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 flex-wrap text-[13px] text-[#5E6168]">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EEF2FF] text-[#245BFF] font-semibold">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          {currentLesson.estimatedDuration}
                        </span>
                        {(currentLesson.year || activeCourse.year || currentLesson.semester || activeCourse.semester) && (
                          <span>{currentLesson.year || activeCourse.year || 'Year 1'}, {currentLesson.semester || activeCourse.semester || 'Semester 1'}</span>
                        )}
                      </div>
                      <h3 className="text-[24px] sm:text-[30px] font-extrabold tracking-tight text-black leading-tight">
                        {currentLesson.title}
                      </h3>
                      {currentLesson.description && (
                        <p className="text-[15px] text-[#5E6168] leading-relaxed max-w-[70ch]">
                          {currentLesson.description}
                        </p>
                      )}
                    </div>

                    <div className="pt-2">
                      <UnitRichContentViewer
                        number={unitNumber(currentLesson.id, activeLessons, activeCourse)}
                        lesson={currentLesson}
                        course={activeCourse}
                        courseTitle={activeCourse.title}
                        materials={materials}
                        currentUser={
                          user
                            ? {
                                uid: user.uid,
                                displayName: profile?.displayName || user.email || 'Learner',
                                email: user.email || '',
                              }
                            : null
                        }
                        userSubmissions={submissions}
                        interactions={interactions}
                        onInteractionCreated={handleInteractionCreated}
                        readMaterialIds={readMaterialIds}
                        watchedVideoIds={watchedVideoIds}
                        onMarkRead={handleMarkRead}
                        onMarkVideoWatched={handleMarkVideoWatched}
                        onAssessmentSubmitted={handleAssessmentSubmitted}
                        autoOpenMaterialId={resumeMaterialId}
                        onAutoOpenHandled={() => setResumeMaterialId(null)}
                      />
                    </div>

                    {/* Completion Requirement Status Gate */}
                    <div className="p-4 sm:p-5 rounded-[20px] bg-[#F7F7F3] border border-[#E2E2DC] space-y-3">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h4 className="text-[16px] font-bold text-black flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 text-[#245BFF]" aria-hidden="true" />
                          Checklist
                        </h4>
                        <span className={`text-[13px] font-semibold px-2.5 py-1 rounded-full ${
                          isUnitPrerequisitesMet
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-white text-[#5E6168] border border-[#E2E2DC]'
                        }`}>
                          {isEmptyUnit ? 'Coming soon' : isUnitPrerequisitesMet ? 'All done' : 'Still to do'}
                        </span>
                      </div>

                      <div className={`${isEmptyUnit ? 'hidden' : 'grid'} grid-cols-1 ${audioCount > 0 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'} gap-2.5 text-[14px]`}>
                        {/* Readings */}
                        <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                          readingsCompleted ? 'bg-white border-emerald-200 text-black' : 'bg-white border-[#E2E2DC] text-black'
                        }`}>
                          <div className="min-w-0">
                            <div className="font-semibold flex items-center gap-1.5 min-w-0 wrap-break-word">
                              <BookOpen className={`w-3.5 h-3.5 shrink-0 ${readingsCompleted ? 'text-emerald-600' : 'text-[#245BFF]'}`} />
                              <span className="min-w-0 wrap-break-word">Readings</span>
                            </div>
                            <div className="text-[12px] text-[#5E6168] mt-0.5">
                              {readingsCount === 0 ? 'Nothing to read' : `${completedReadingsCount} of ${readingsCount} read`}
                            </div>
                          </div>
                          {readingsCompleted ? (
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="text-[12px] font-semibold text-[#5E6168] shrink-0">
                              To do
                            </span>
                          )}
                        </div>

                        {/* Videos */}
                        <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                          videosCompleted ? 'bg-white border-emerald-200 text-black' : 'bg-white border-[#E2E2DC] text-black'
                        }`}>
                          <div className="min-w-0">
                            <div className="font-semibold flex items-center gap-1.5 min-w-0 wrap-break-word">
                              <PlayCircle className={`w-3.5 h-3.5 shrink-0 ${videosCompleted ? 'text-emerald-600' : 'text-[#245BFF]'}`} />
                              <span className="min-w-0 wrap-break-word">Videos</span>
                            </div>
                            <div className="text-[12px] text-[#5E6168] mt-0.5">
                              {videosCount === 0 ? 'No videos' : `${watchedVideosCount} of ${videosCount} watched`}
                            </div>
                          </div>
                          {videosCompleted ? (
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="text-[12px] font-semibold text-[#5E6168] shrink-0">
                              To do
                            </span>
                          )}
                        </div>

                        {/* Audio Lectures (when present in unit) */}
                        {audioCount > 0 && (
                          <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                            audiosCompleted ? 'bg-white border-emerald-200 text-black' : 'bg-white border-[#E2E2DC] text-black'
                          }`}>
                            <div className="min-w-0">
                              <div className="font-semibold flex items-center gap-1.5 min-w-0 wrap-break-word">
                                <Sparkles className={`w-3.5 h-3.5 shrink-0 ${audiosCompleted ? 'text-emerald-600' : 'text-[#245BFF]'}`} />
                                <span className="min-w-0 wrap-break-word">Audio</span>
                              </div>
                              <div className="text-[12px] text-[#5E6168] mt-0.5">
                                {completedAudioCount} of {audioCount} completed
                              </div>
                            </div>
                            {audiosCompleted ? (
                              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <span className="text-[12px] font-semibold text-[#5E6168] shrink-0">
                                To do
                              </span>
                            )}
                          </div>
                        )}

                        {/* Assessments */}
                        <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                          assessmentsCompleted ? 'bg-white border-emerald-200 text-black' : 'bg-white border-[#E2E2DC] text-black'
                        }`}>
                          <div className="min-w-0">
                            <div className="font-semibold flex items-center gap-1.5 min-w-0 wrap-break-word">
                              <FileCheck className={`w-3.5 h-3.5 shrink-0 ${assessmentsCompleted ? 'text-emerald-600' : 'text-[#245BFF]'}`} />
                              <span className="min-w-0 wrap-break-word">Tasks</span>
                            </div>
                            <div className="text-[12px] text-[#5E6168] mt-0.5">
                              {assessmentsCount === 0 ? 'No tasks' : `${submittedAssessmentsCount} of ${assessmentsCount} done`}
                            </div>
                          </div>
                          {assessmentsCompleted ? (
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="text-[12px] font-semibold text-[#5E6168] shrink-0">
                              To do
                            </span>
                          )}
                        </div>
                      </div>

                      {!isUnitPrerequisitesMet && !isCurrentLessonCompleted && (
                        <p className="text-[13px] text-[#5E6168] flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>
                            {isEmptyUnit
                              ? <>The content of this {wordFor(unitNumber(currentLesson?.id || '', activeLessons, activeCourse))} is coming soon. You can complete it when it is here.</>
                              : <>Read every note to its end, watch or listen to each lecture, and do each task to finish this {wordFor(unitNumber(currentLesson?.id || '', activeLessons, activeCourse))}.</>}
                          </span>
                        </p>
                      )}
                    </div>

                    {/* Completion Action (Green for success!) */}
                    <div className="pt-4 border-t border-[#E2E2DC] flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="text-[14px] text-[#5E6168]">
                        {isCurrentLessonCompleted ? (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                            Completed and saved
                          </span>
                        ) : !isUnitPrerequisitesMet ? (
                          <span className="font-medium flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                            {isEmptyUnit ? 'Nothing to complete yet.' : <>Finish the checklist above to complete this {wordFor(unitNumber(currentLesson?.id || '', activeLessons, activeCourse))}.</>}
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                            Checklist done. You can complete this {wordFor(unitNumber(currentLesson?.id || '', activeLessons, activeCourse))}.
                          </span>
                        )}
                      </div>

                      <button
                        onClick={() =>
                          handleToggleLessonComplete(activeCourse.id, currentLesson.id, isCurrentLessonCompleted)
                        }
                        disabled={updatingProgress || (!isCurrentLessonCompleted && !isUnitPrerequisitesMet)}
                        className={`w-full sm:w-auto min-h-[48px] px-6 rounded-[12px] font-semibold text-[15px] transition-colors flex items-center justify-center gap-2 ${
                          isCurrentLessonCompleted
                            ? 'bg-white text-black border border-[#E2E2DC] hover:bg-[#F3F3EF] cursor-pointer'
                            : isUnitPrerequisitesMet
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                            : 'bg-[#E9E9E4] text-[#5E6168] cursor-not-allowed'
                        }`}
                        title={
                          !isCurrentLessonCompleted && !isUnitPrerequisitesMet
                            ? isEmptyUnit ? 'Content is coming soon.' : 'Finish the checklist first.'
                            : undefined
                        }
                      >
                        {updatingProgress ? (
                          <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        ) : isCurrentLessonCompleted ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-600" />
                            <span>Completed. Reopen {wordFor(unitNumber(currentLesson?.id || '', activeLessons, activeCourse))}</span>
                          </>
                        ) : !isUnitPrerequisitesMet ? (
                          <>
                            <Lock className="w-4 h-4" />
                            <span>{isEmptyUnit ? 'Content is coming soon' : 'Finish the checklist first'}</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>{wordFor(unitNumber(currentLesson?.id || '', activeLessons, activeCourse)) === 'module' ? 'Complete module' : 'Complete sub-module'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-center py-12 text-[#5E6168] text-[14px]">
                    Choose where to start.
                  </div>
                )}
              </div>

            </div>

            {/* Modal Footer */}
            <div className="px-4 sm:px-6 py-3 border-t border-[#E2E2DC] bg-white flex items-center justify-between gap-4 shrink-0">
              <div className="flex items-center gap-3 min-w-0 flex-1 max-w-sm">
                <span className="text-[13px] text-[#5E6168] whitespace-nowrap">Course progress</span>
                <div className="h-2 flex-1 rounded-full bg-[#E9E9E4] overflow-hidden" role="progressbar" aria-label="Course progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={getCourseCompletionPercentage(activeCourse.id)}>
                  <div className="h-full rounded-full bg-[#245BFF]" style={{ width: `${getCourseCompletionPercentage(activeCourse.id)}%` }} />
                </div>
                <span className="text-[13px] font-bold text-black">{getCourseCompletionPercentage(activeCourse.id)}%</span>
              </div>
              <button
                type="button"
                onClick={() => setActiveCourseId(null)}
                className="min-h-[40px] px-4 rounded-[12px] bg-white border border-[#E2E2DC] hover:bg-[#F3F3EF] text-black font-semibold text-[14px] transition-colors cursor-pointer shrink-0"
              >
                Close
              </button>
            </div>

          </div>
        </div>
      )}

      {/* Unenrolled Course Access Guard Modal */}
      {activeCourse && !isEnrolledInActiveCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-lg bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-2xl text-center text-slate-900 space-y-5">
            <button
              onClick={() => setActiveCourseId(null)}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200 flex items-center justify-center mx-auto shadow-xs">
              <Lock className="w-7 h-7" />
            </div>

            <div className="space-y-2">
              <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300">
                Enrolment Required
              </span>
              <h3 className="font-bold text-xl text-slate-900">
                Course Study Content Locked
              </h3>
              <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                You are not currently enrolled in <strong className="text-slate-900 font-semibold">{activeCourse.title}</strong>. Study modules, video transcripts, assignments, and quizzes are strictly reserved for enrolled learners.
              </p>
            </div>

            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
              <button
                onClick={() => {
                  setActiveCourseId(null);
                  setCurrentView('courses');
                }}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs shadow-xs transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-4 h-4" />
                <span>Go to Courses Catalogue to Enrol</span>
              </button>
              <button
                onClick={() => setActiveCourseId(null)}
                className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium text-xs transition-colors cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}

      {/* A certificate of a course or a module, or a transcript */}
      {openDocument && <DocumentModal {...openDocument} isOwner onClose={() => setOpenDocument(null)} onVerify={onVerifyCertificate} />}

      {/* IN-APP MEDIA READER & VIDEO PLAYER MODAL */}
      <InAppMediaViewerModal
        media={activeMediaModal}
        onClose={() => setActiveMediaModal(null)}
        userId={user.uid}
        currentUser={
          user
            ? {
                uid: user.uid,
                displayName: profile?.displayName || user.email || 'Learner',
                email: user.email || '',
              }
            : null
        }
        onInteractionCreated={handleInteractionCreated}
        isAlreadyCompleted={(() => {
          if (!activeMediaModal) return false;
          const mId = activeMediaModal.materialId || activeMediaModal.id || activeMediaModal.url;
          if (activeMediaModal.type === 'video') {
            return Boolean(mId && watchedVideoIds.has(mId));
          }
          return Boolean(mId && readMaterialIds.has(mId));
        })()}
        onMarkCompleted={(completedId) => {
          if (activeMediaModal?.type === 'video') {
            handleMarkVideoWatched(completedId);
          } else {
            handleMarkRead(completedId);
          }
        }}
      />

      {openPaper && (
        <FinalExam
          key={openPaper.paper.id}
          paper={openPaper.paper}
          heading={openPaper.heading}
          onDone={() => {
            setOpenPaper(null);
            if (activeCourseId) void loadFinals(activeCourseId).catch(() => {});
          }}
        />
      )}

      {/* Interactive Assignment / Quiz Submission Modal */}
      {activeMaterialToSubmit && (
        <AssessmentHandInModal
          material={activeMaterialToSubmit}
          existingSubmission={submissions.find(
            (s) => s.materialId === activeMaterialToSubmit.id && s.userId === (user?.uid || '')
          )}
          currentUser={
            user
              ? {
                  uid: user.uid,
                  displayName: profile?.displayName || user.email || 'Learner',
                  email: user.email || '',
                }
              : null
          }
          courseTitle={activeMaterialToSubmit.courseTitle}
          onClose={() => setActiveMaterialToSubmit(null)}
          onSubmitted={(saved) => {
            setSubmissions((prev) => {
              const idx = prev.findIndex((s) => s.id === saved.id || s.materialId === saved.materialId);
              if (idx >= 0) {
                const updated = [...prev];
                updated[idx] = saved;
                return updated;
              }
              return [saved, ...prev];
            });
            // After a quiz the window stays: it shows the marks and the reason for each answer.
            if (activeMaterialToSubmit.type !== 'quiz') setActiveMaterialToSubmit(null);
          }}
        />
      )}

      {/* DEDICATED STUDY MATERIAL & READING NOTES MODAL */}
      <StudyMaterialModal
        isOpen={!!activeStudyMaterial}
        material={activeStudyMaterial}
        onClose={() => setActiveStudyMaterial(null)}
        userId={user.uid}
        currentUser={
          user
            ? {
                uid: user.uid,
                displayName: profile?.displayName || user.email || 'Learner',
                email: user.email || '',
              }
            : null
        }
        course={activeStudyMaterial ? coursesMap[activeStudyMaterial.courseId] || null : null}
        lesson={
          activeStudyMaterial
            ? (lessonsMap[activeStudyMaterial.courseId] || []).find((l) => l.id === activeStudyMaterial.lessonId) || null
            : null
        }
        onInteractionCreated={handleInteractionCreated}
        isAlreadyCompleted={(() => {
          if (!activeStudyMaterial) return false;
          if (activeStudyMaterial.type === 'video') {
            return watchedVideoIds.has(activeStudyMaterial.id);
          }
          return readMaterialIds.has(activeStudyMaterial.id);
        })()}
        onMarkCompleted={(completedId) => {
          if (activeStudyMaterial?.type === 'video') {
            handleMarkVideoWatched(completedId, activeStudyMaterial);
          } else {
            handleMarkRead(completedId, activeStudyMaterial || undefined);
          }
        }}
        onEnterStudyRoom={(courseId, lessonId) => {
          setActiveCourseId(courseId);
          if (lessonId) setActiveLessonId(lessonId);
        }}
      />

      {/* STUDENT -> INSTRUCTOR QUESTION, ENQUIRY & PRAISE MODAL */}
      <StudentInstructorFeedbackModal
        target={feedbackTarget}
        onClose={() => setFeedbackTarget(null)}
        currentUser={
          user
            ? {
                uid: user.uid,
                displayName: profile?.displayName || user.email || 'Learner',
                email: user.email || '',
              }
            : null
        }
        existingInteractions={interactions}
        onInteractionCreated={handleInteractionCreated}
      />

      {/* FLEXIBLE UNIT ORDER / UNLOCK MODAL */}
      {orderModalTarget && user && (
        <CourseUnitOrderModal
          isOpen={!!orderModalTarget}
          course={orderModalTarget.course}
          lessons={orderModalTarget.lessons}
          userId={user.uid}
          existingEnrolment={orderModalTarget.enrolment}
          initialMode={orderModalTarget.mode}
          preselectedUnitIds={orderModalTarget.preselectedUnitIds}
          onClose={() => setOrderModalTarget(null)}
          onSuccess={(updatedEnrolment, msg) => {
            if (updatedEnrolment) {
              setEnrolments((prev) => {
                const idx = prev.findIndex((e) => e.id === updatedEnrolment.id);
                if (idx >= 0) {
                  const next = [...prev];
                  next[idx] = updatedEnrolment;
                  return next;
                }
                return [updatedEnrolment, ...prev];
              });
            }
            setOrderModalTarget(null);
            setDashboardNotice(msg);
            loadLearnerData();
          }}
        />
      )}

      {/* IN-APP LIVE LECTURE STREAMING CLASSROOM MODAL */}
      <LiveLectureClassroomModal
        isOpen={Boolean(activeLiveSession)}
        session={activeLiveSession}
        courses={Object.values(coursesMap)}
        onSessionEnded={() => {
          loadLearnerData();
        }}
        currentUser={
          user
            ? {
                uid: user.uid,
                displayName: profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Learner',
                email: user.email || undefined,
                role: isAdmin ? 'admin' : isEducator ? 'educator' : 'learner',
              }
            : null
        }
        onClose={() => setActiveLiveSession(null)}
      />

      {/* COURSE UNENROLMENT CONFIRMATION MODAL */}
      <ConfirmDialogModal
        isOpen={!!unenrolTarget}
        title="Unenrol from Course?"
        message={
          unenrolTarget
            ? `Are you sure you want to unenrol from "${unenrolTarget.courseTitle}"? This course will be removed from your active dashboard. You can re-enrol anytime from the Courses Catalogue.`
            : ''
        }
        confirmLabel="Yes, Unenrol"
        cancelLabel="Keep Course"
        variant="danger"
        isProcessing={unenrolling}
        onConfirm={handleConfirmUnenrol}
        onClose={() => {
          if (!unenrolling) setUnenrolTarget(null);
        }}
      />
    </div>
  );
};
