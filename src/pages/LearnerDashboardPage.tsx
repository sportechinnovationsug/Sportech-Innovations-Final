import React, { useEffect, useState, useMemo } from 'react';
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
import { groupUnitsByYearAndSemester } from '../utils/academicStructure';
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
  resolveUnitFeeAllocations,
} from '../utils/unitPricing';
import { SportechLogo } from '../components/SportechLogo';
import { getCustomBranding, subscribeToBrandingChanges, BrandingConfig } from '../utils/branding';
import { LearnerProgressReportSection } from '../components/progress/LearnerProgressReportSection';
import {
  buildLearnerProgressReport,
  percentageToGradeLetter,
} from '../utils/learnerProgressReporting';
import { downloadLearnerProgressReportPdf } from '../utils/learnerProgressPdf';
import { LiveLectureClassroomModal } from '../components/live/LiveLectureClassroomModal';
import { formatCountdownUntil, formatScheduledDateTime } from '../utils/streamEmbed';
import { CertificateAwardModal } from '../components/education/CertificateAwardModal';
import { TranscriptModal } from '../components/education/TranscriptModal';
import { buildAcademicTranscriptDraft } from '../utils/transcriptConfig';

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
  const [coursesMap, setCoursesMap] = useState<Record<string, Course>>({});
  const [progressMap, setProgressMap] = useState<Record<string, Progress[]>>({});
  const [lessonsMap, setLessonsMap] = useState<Record<string, Lesson[]>>({});
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [interactions, setInteractions] = useState<CourseInteraction[]>([]);
  const [feedbackTarget, setFeedbackTarget] = useState<InteractionTargetContext | null>(null);
  const [brandingConfig, setBrandingConfig] = useState<BrandingConfig>(() => getCustomBranding());
  const [loading, setLoading] = useState(true);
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
  const [dashboardView, setDashboardView] = useState<'workspace' | 'progress-reports' | 'live-lectures'>('workspace');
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
  const [updatingProgress, setUpdatingProgress] = useState(false);

  // Certificate Modal & Canonical Registry state
  const [certificateCourse, setCertificateCourse] = useState<Course | null>(null);
  const [issuedCertMap, setIssuedCertMap] = useState<Record<string, IssuedCertificate>>({});
  const [certRegistrySyncing, setCertRegistrySyncing] = useState(false);
  const [certRegistryError, setCertRegistryError] = useState<string | null>(null);

  // Verifiable Partial & Full Academic Transcript state
  const [activeTranscript, setActiveTranscript] = useState<IssuedTranscript | null>(null);
  const [transcriptSyncing, setTranscriptSyncing] = useState(false);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);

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

  const handleMarkRead = (id: string) => {
    setReadMaterialIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      if (user) {
        safeStorageSet(`sportech_read_materials_${user.uid}`, JSON.stringify(Array.from(next)));
        if (activeCourseId && activeLessonId) {
          educationService.syncUnitMaterialCompletion(
            user.uid,
            activeCourseId,
            activeLessonId,
            Array.from(next),
            Array.from(watchedVideoIds)
          );
        }
      }
      return next;
    });
  };

  const handleMarkVideoWatched = (id: string) => {
    setWatchedVideoIds((prev) => {
      const next = new Set(prev);
      next.add(id);
      if (user) {
        safeStorageSet(`sportech_watched_videos_${user.uid}`, JSON.stringify(Array.from(next)));
        if (activeCourseId && activeLessonId) {
          educationService.syncUnitMaterialCompletion(
            user.uid,
            activeCourseId,
            activeLessonId,
            Array.from(readMaterialIds),
            Array.from(next)
          );
        }
      }
      return next;
    });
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
      const userEnrolments = await educationService.getUserEnrolments(user.uid);
      const activeEnrolments = userEnrolments.filter((e) => e.status === 'active');
      const enrolledCourseIds = new Set(activeEnrolments.map((e) => e.courseId));

      const [userSubs, allMaterials, userInteractions, userCertificates] = await Promise.all([
        educationService.getSubmissions({ userId: user.uid }),
        educationService.getLearningMaterials(),
        educationService.getCourseInteractions({ studentId: user.uid }).catch(() => [] as CourseInteraction[]),
        educationService.getUserCertificates(user.uid).catch(() => [] as IssuedCertificate[]),
      ]);
      setEnrolments(activeEnrolments);
      setInteractions(userInteractions);
      const certMap: Record<string, IssuedCertificate> = {};
      userCertificates.forEach((cert) => {
        if (cert.courseId) {
          certMap[cert.courseId] = cert;
        }
      });
      setIssuedCertMap(certMap);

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

  const handleOpenCompletionCertificate = async (course: Course) => {
    setCertificateCourse(course);
    setCertRegistryError(null);
    if (!user) return;

    const existing = issuedCertMap[course.id];
    if (existing) return;

    setCertRegistrySyncing(true);
    try {
      const certLessons = lessonsMap[course.id] || [];
      const certProgress = progressMap[course.id] || [];
      const completedProgress = certProgress.filter((p) => p.completionStatus === 'completed');
      const approvedCourseSubs = submissions.filter(
        (s) => s.courseId === course.id && isGradeApprovedForLearner(s)
      );
      const earnedPoints = approvedCourseSubs.reduce(
        (acc, s) => acc + safeFiniteNumber(s.score, 0),
        0
      );
      const maxPoints = approvedCourseSubs.reduce(
        (acc, s) => acc + safeFiniteNumber(s.maxScore, 0),
        0
      );
      const approvedScorePercent =
        approvedCourseSubs.length > 0 && maxPoints > 0
          ? safePercentage(earnedPoints, maxPoints)
          : undefined;
      const approvedGradeLetter =
        approvedScorePercent !== undefined
          ? percentageToGradeLetter(approvedScorePercent)
          : undefined;
      const latestCompletedAt = completedProgress
        .map((p) => p.completedAt || p.updatedAt || '')
        .filter(Boolean)
        .sort()
        .pop();

      const recipientName =
        profile?.displayName || user.displayName || user.email || 'Sportech Scholar';

      const { certificate } = await educationService.issueOrGetCanonicalCertificate({
        course,
        userId: user.uid,
        recipientName,
        completedUnitsCount: completedProgress.length,
        totalUnitsCount: certLessons.length,
        approvedScorePercent,
        approvedGradeLetter,
        issuedAtIso: latestCompletedAt || undefined,
        issuedBy: 'system_completion',
        issuedByUid: user.uid,
      });

      setIssuedCertMap((prev) => ({
        ...prev,
        [course.id]: certificate,
      }));
    } catch (err) {
      setCertRegistryError(
        getReadableErrorMessage(
          err,
          'Could not confirm database registry sync right now. Preview shown; please retry in a moment.'
        )
      );
    } finally {
      setCertRegistrySyncing(false);
    }
  };

  const handleOpenTranscript = async (scopeCourseId?: string) => {
    if (!user || requiresEmailVerification) {
      setDashboardNotice('Please sign in and verify your account to access official academic transcripts.');
      return;
    }

    const studentName =
      profile?.displayName || user.displayName || user.email?.split('@')[0] || 'Sportech Scholar';

    const draft = buildAcademicTranscriptDraft({
      userId: user.uid,
      studentName,
      courseReports: learnerProgressReport.courses,
      coursesMap,
      scopeCourseId,
    });

    if (!draft) {
      setDashboardNotice(
        'Complete at least one course unit to unlock your verifiable Partial Academic Transcript.'
      );
      return;
    }

    setActiveTranscript(draft);
    setTranscriptError(null);
    setTranscriptSyncing(true);
    try {
      const { transcript } = await educationService.issueOrGetCanonicalTranscript(draft);
      setActiveTranscript(transcript);
    } catch (err) {
      setTranscriptError(
        getReadableErrorMessage(
          err,
          'Could not sync transcript to official registry right now. Preview ready; please retry verification sync shortly.'
        )
      );
    } finally {
      setTranscriptSyncing(false);
    }
  };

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
    return safePercentage(completedCount, lessons.length);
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
    // Fallback to highest owned & sequentially unlocked unit
    for (let i = activeLessons.length - 1; i >= 0; i--) {
      if (isLessonUnlocked(i, activeLessons, activeProgress, activeEnrolment)) {
        return activeLessons[i];
      }
    }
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
      return m.courseId === currentLesson.courseId && activeLessons[0]?.id === currentLesson.id;
    });
  }, [currentLesson, materials, activeLessons]);

  const unitReadingItems = useMemo(() => {
    if (!currentLesson) return [];
    const matReadings = currentUnitMaterials.filter(
      (m) =>
        m.type === 'document' ||
        m.type === 'tactical_diagram' ||
        (!m.isGradable && m.type !== 'video' && m.type !== 'audio' && m.type !== 'assignment' && m.type !== 'quiz' && m.type !== 'test' && m.type !== 'project')
    );
    const lessonRes = (currentLesson.resources || []).map((r) => ({
      id: r.id,
      title: r.title,
    }));
    return [
      ...matReadings.map((m) => ({ id: m.id, title: m.title })),
      ...lessonRes,
    ];
  }, [currentLesson, currentUnitMaterials]);

  const unitVideoItems = useMemo(() => {
    if (!currentLesson) return [];
    const matVideos = currentUnitMaterials.filter((m) => m.type === 'video').map((m) => ({
      id: m.id,
      title: m.title,
    }));
    const lessonVids = (currentLesson.videos || []).map((v) => ({
      id: v.id || v.url,
      title: v.title,
    }));
    return [...matVideos, ...lessonVids];
  }, [currentLesson, currentUnitMaterials]);

  const unitAudioItems = useMemo(() => {
    if (!currentLesson) return [];
    return currentUnitMaterials
      .filter((m) => m.type === 'audio')
      .map((m) => ({ id: m.id, title: m.title }));
  }, [currentLesson, currentUnitMaterials]);

  const unitAssessmentItems = useMemo(() => {
    if (!currentLesson) return [];
    return currentUnitMaterials.filter(
      (m) =>
        m.isGradable === true ||
        ['assignment', 'quiz', 'test', 'project', 'question'].includes(m.type)
    );
  }, [currentLesson, currentUnitMaterials]);

  const readingsCount = unitReadingItems.length;
  const completedReadingsCount = unitReadingItems.filter((r) => readMaterialIds.has(r.id)).length;
  const readingsCompleted = readingsCount === 0 || completedReadingsCount >= readingsCount;

  const videosCount = unitVideoItems.length;
  const watchedVideosCount = unitVideoItems.filter((v) => watchedVideoIds.has(v.id)).length;
  const videosCompleted = videosCount === 0 || watchedVideosCount >= videosCount;

  const audioCount = unitAudioItems.length;
  const completedAudioCount = unitAudioItems.filter((a) => readMaterialIds.has(a.id)).length;
  const audiosCompleted = audioCount === 0 || completedAudioCount >= audioCount;

  const assessmentsCount = unitAssessmentItems.length;
  const submittedAssessmentsCount = unitAssessmentItems.filter((a) =>
    submissions.some((s) => s.materialId === a.id && (!user || s.userId === user.uid))
  ).length;
  const assessmentsCompleted = assessmentsCount === 0 || submittedAssessmentsCount >= assessmentsCount;

  // Prerequisite gate: learner can not click the green button before completing all unit material
  const isUnitPrerequisitesMet = readingsCompleted && videosCompleted && audiosCompleted && assessmentsCompleted;

  const isEnrolledInActiveCourse = activeCourseId
    ? enrolments.some((e) => e.courseId === activeCourseId && e.status === 'active') || isEducator || isAdmin
    : false;

  const displayedEnrolments = activePlatform
    ? enrolments.filter((e) => e.serviceId === activePlatform)
    : enrolments;

  const platformTitle = activePlatform === 'code-academy'
    ? 'My Code Academy Enrolments'
    : activePlatform === 'athlete-education'
    ? 'My Athlete Education Enrolments'
    : activePlatform === 'referees-academy'
    ? 'My Referees Academy Enrolments'
    : activePlatform === 'coach-education'
    ? 'My Coach Education Enrolments'
    : 'My Active Enrolments';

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

  // 30-Day Free Trial Remaining Days Counter for Every Learner
  const trialDaysRemaining = useMemo(() => {
    const trialEnds = profile?.trialEndsAt
      ? new Date(profile.trialEndsAt).getTime()
      : profile?.createdAt
      ? new Date(profile.createdAt).getTime() + 30 * 24 * 60 * 60 * 1000
      : Date.now() + 30 * 24 * 60 * 60 * 1000;

    const diffMs = trialEnds - Date.now();
    const days = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
    return Math.max(0, Math.min(30, days));
  }, [profile]);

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
        <h2 className="text-xl font-bold text-slate-900 font-['Space_Grotesk']">
          Learner Dashboard
        </h2>
        <p className="text-xs text-slate-600 leading-relaxed">
          Sign in to access your course enrolments, completed lesson units, interactive quizzes, and verified graduation certificates.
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
    <div className="space-y-8 sm:space-y-10 pb-20 sm:pb-24 max-w-[1680px] 3xl:max-w-[1920px] mx-auto px-3 sm:px-6 lg:px-8 2xl:px-12 pt-5 sm:pt-8 bg-[#faf8f5] text-slate-900">
      
      {/* Learner Welcome Header with Official App Branding & Google Avatar */}
      <div className="p-4 sm:p-8 rounded-3xl bg-white border border-stone-200/90 shadow-xs flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 sm:gap-6">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 sm:gap-6 min-w-0 flex-1 w-full">
          {/* Authentic App Logo with Slogan Below */}
          <SportechLogo
            format="circular-emblem"
            size="md"
            activeService={currentService}
            className="w-36 sm:w-44 shrink-0"
          />

          <div className="min-w-0 flex-1 w-full">
            <div className="flex items-center gap-2 flex-wrap mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-700 border border-slate-200">
                {profile?.role || 'Learner'}
              </span>
            </div>

            <h1 className="text-xl sm:text-3xl font-black text-slate-900 font-['Space_Grotesk'] tracking-tight wrap-break-word">
              Welcome back, {profile?.displayName || user.displayName || user.email?.split('@')[0]}
            </h1>

            <div className="flex items-start sm:items-center gap-3 mt-3 min-w-0">
              <div className="w-8 h-8 rounded-full overflow-hidden bg-slate-200 border border-slate-300 shrink-0">
                {profile?.photoURL || user.photoURL ? (
                  <img
                    src={profile?.photoURL || user.photoURL || ''}
                    alt={profile?.displayName || user.displayName || 'Google Account'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-bold text-xs text-slate-700">
                    {(profile?.displayName || user.email || 'U').charAt(0).toUpperCase()}
                  </div>
                )}
              </div>
              <div className="text-xs text-slate-600 min-w-0 flex-1 wrap-break-word">
                <span className="font-semibold text-slate-800 break-all">{user.email}</span>
                <span className="text-slate-400 mx-1.5">•</span>
                <span>Track: {profile?.learnerCategories || 'Enrolled Student'}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-3 w-full lg:w-auto">
          <button
            onClick={() => setCurrentView('courses')}
            className="w-full lg:w-auto px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors flex items-center justify-center gap-2 shadow-xs cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>Explore Courses</span>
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
                <span className="font-bold text-sm font-['Space_Grotesk'] text-slate-900">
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

      {/* 30-Day All-Access Free Trial Countdown Banner (Requirement: Open/Free for 30 days for every learner with counter) */}
      <div className="relative overflow-hidden p-4 sm:p-7 rounded-3xl bg-linear-to-r from-blue-700 via-indigo-700 to-slate-900 text-white shadow-md border border-blue-500/30">
        <div className="absolute top-0 right-0 w-80 h-80 bg-blue-400/10 rounded-full blur-3xl pointer-events-none" />
        <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-blue-200 text-xs font-bold uppercase tracking-wider font-['Space_Grotesk']">
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              <span>30-Day Full Platform Access: Free Trial Active</span>
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            </div>

            <h2 className="text-xl sm:text-2xl font-black font-['Space_Grotesk'] tracking-tight text-white">
              All Courses Unlocked & 100% Free for Every Registered Learner
            </h2>

            <p className="text-xs sm:text-sm text-blue-100/90 leading-relaxed font-light">
              Every learner who registers on Sportech receives a 30-day open learning period. You can enrol in any course across Code Academy, Athlete Academy, Coaches Academy, and Referees Academy, access unit syllabus materials, submit assignments & quizzes, and receive educator evaluations completely free.
            </p>

            <div className="pt-1 flex items-center gap-4 flex-wrap text-xs text-blue-200 font-medium">
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Zero Tuition Gate</span>
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Full Unit Study Rooms</span>
              </span>
              <span className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>Official Faculty Marks</span>
              </span>
            </div>
          </div>

          {/* Days Remaining Countdown Counter Widget */}
          <div className="shrink-0 w-full sm:w-auto p-4 sm:p-5 rounded-2xl bg-white/10 backdrop-blur-md border border-white/20 flex flex-col items-center justify-center text-center space-y-2 shadow-inner">
            <span className="text-[10px] font-bold uppercase tracking-wider text-blue-200 flex items-center gap-1">
              <Clock className="w-3 h-3 text-amber-300" />
              <span>Trial Days Remaining</span>
            </span>
            <div className="flex items-baseline gap-1 text-white">
              <span className="text-4xl sm:text-5xl font-black font-['Space_Grotesk'] tracking-tight text-amber-300">
                {trialDaysRemaining}
              </span>
              <span className="text-sm font-bold text-blue-200 uppercase tracking-wide">
                / 30 Days
              </span>
            </div>

            <div className="w-36 h-2 bg-white/20 rounded-full overflow-hidden">
              <div
                className="h-full bg-linear-to-r from-amber-400 to-emerald-400 rounded-full transition-all duration-500"
                style={{ width: `${Math.max(5, (trialDaysRemaining / 30) * 100)}%` }}
              />
            </div>

            <span className="text-[10px] text-blue-100 font-semibold">
              {trialDaysRemaining > 0 ? `${trialDaysRemaining} Days Left in Free Period` : 'Trial Ended'}
            </span>
          </div>
        </div>
      </div>

      {/* RESUME LEARNING BANNER ("Begin From Where You Left Off") */}
      {lastJourneyPos && lastJourneyPos.lastCourseId && coursesMap[lastJourneyPos.lastCourseId] && (
        <div className="p-5 sm:p-6 rounded-3xl bg-linear-to-r from-indigo-50 via-blue-50/70 to-white border border-blue-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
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
                  <span className="text-[11px] font-mono font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-full border border-indigo-200">
                    {learningSessionTracker.formatTime(lastJourneyPos.timeSpentSeconds)} studied
                  </span>
                )}
              </div>
              <h3 className="text-base sm:text-lg font-bold text-slate-900 font-['Space_Grotesk'] truncate">
                {lastJourneyPos.lastCourseTitle || coursesMap[lastJourneyPos.lastCourseId]?.title}
                {lastJourneyPos.lastLessonTitle ? ` — ${lastJourneyPos.lastLessonTitle}` : ''}
              </h3>
              <p className="text-xs text-slate-600 truncate">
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
                  'Pick up immediately in your active course unit study room.'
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
            className="px-5 py-3 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm transition-all shrink-0 cursor-pointer"
          >
            <PlayCircle className="w-4 h-4" />
            <span>Resume Where You Left Off</span>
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
                <span className="text-xs font-semibold text-rose-100 truncate">
                  {liveNowSessions[0].courseTitle}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold font-['Space_Grotesk'] truncate mt-1">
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
        <div className="p-4 sm:p-5 rounded-3xl bg-linear-to-r from-amber-500 via-orange-500 to-slate-900 text-white shadow-md border border-amber-300/50 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-11 h-11 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0 animate-pulse">
              <Radio className="w-6 h-6 text-white" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-white text-amber-800 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping" />
                  <span>LIVE LECTURE STARTING SOON</span>
                </span>
                <span className="text-xs font-semibold text-amber-100 truncate">
                  {startingSoonSessions[0].courseTitle}
                </span>
              </div>
              <h3 className="text-base sm:text-lg font-bold font-['Space_Grotesk'] truncate mt-1">
                {startingSoonSessions[0].title}
              </h3>
              <p className="text-xs text-amber-50/90 mt-0.5">
                Instructor <strong>{startingSoonSessions[0].instructorName}</strong> is setting up in YouTube Studio — enter the classroom now and the video will start automatically.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActiveLiveSession(startingSoonSessions[0])}
            className="px-5 py-2.5 rounded-2xl bg-white hover:bg-amber-50 text-amber-900 font-extrabold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-sm shrink-0 cursor-pointer"
          >
            <Clock className="w-4 h-4" />
            <span>Join Waiting Room (Auto-Live)</span>
          </button>
        </div>
      )}

      {/* Dashboard View Switcher: Learning Workspace vs Live Lectures vs Progress Tracking & Reporting */}
      <div className="p-2 rounded-2xl bg-white border border-stone-200/90 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3">
        <div className="flex items-center gap-1.5 flex-wrap w-full sm:w-auto">
          <button
            type="button"
            onClick={() => setDashboardView('workspace')}
            className={`px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer ${
              dashboardView === 'workspace'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Learning Workspace ({displayedEnrolments.length})</span>
          </button>

          <button
            type="button"
            onClick={() => setDashboardView('live-lectures')}
            className={`px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer ${
              dashboardView === 'live-lectures'
                ? 'bg-red-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Radio className="w-4 h-4 shrink-0" />
            <span>Live Lectures</span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                dashboardView === 'live-lectures'
                  ? 'bg-white/20 text-white'
                  : liveNowSessions.length > 0
                  ? 'bg-red-600 text-white animate-pulse'
                  : 'bg-slate-100 text-slate-700 border border-slate-200'
              }`}
            >
              {liveNowSessions.length > 0 ? `${liveNowSessions.length} LIVE` : enrolledLiveSessions.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setDashboardView('progress-reports')}
            className={`px-3 sm:px-4 py-2 sm:py-2.5 rounded-xl text-xs font-bold flex items-center gap-1.5 sm:gap-2 transition-all cursor-pointer ${
              dashboardView === 'progress-reports'
                ? 'bg-blue-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span>Progress Tracking &amp; Reports</span>
            <span
              className={`px-2 py-0.5 rounded-md text-[10px] font-black ${
                dashboardView === 'progress-reports'
                  ? 'bg-white/20 text-white'
                  : 'bg-blue-50 text-blue-700 border border-blue-200'
              }`}
            >
              {learnerProgressReport.overallCompletionPercent}%
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
          {!requiresEmailVerification && learnerProgressReport.completedUnitsTotal >= 1 && (
            <button
              type="button"
              onClick={() => void handleOpenTranscript()}
              className="w-full sm:w-auto justify-center px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shadow-xs"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span>
                {learnerProgressReport.completedUnitsTotal >= learnerProgressReport.totalUnitsAcrossCourses &&
                learnerProgressReport.totalUnitsAcrossCourses > 0
                  ? 'Full Transcript & CGPA'
                  : 'Partial Transcript & CGPA'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() =>
              downloadLearnerProgressReportPdf(
                learnerProgressReport,
                brandingConfig[currentService]
                  ? `${brandingConfig[currentService].mainTitle} ${brandingConfig[currentService].serviceText}`.trim()
                  : brandingConfig.global
                  ? `${brandingConfig.global.mainTitle} ${brandingConfig.global.serviceText}`.trim()
                  : 'Sportech Education'
              )
            }
            className="w-full sm:w-auto justify-center px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
            <span>Download Progress PDF</span>
          </button>
        </div>
      </div>

      {dashboardView === 'progress-reports' ? (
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
              <h2 className="text-xl font-bold text-slate-900 font-['Space_Grotesk'] flex items-center gap-2">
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
                        <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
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

                    <h3 className="text-base font-bold text-slate-900 font-['Space_Grotesk']">{session.title}</h3>
                    <p className="text-xs font-semibold text-blue-700">
                      {session.courseTitle}
                      {session.lessonTitle ? ` • ${session.lessonTitle}` : ''}
                      {session.topicTitle ? ` • Topic: ${session.topicTitle}` : ''}
                    </p>
                    {session.description && (
                      <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">{session.description}</p>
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
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900 font-['Space_Grotesk']">
              {platformTitle} ({displayedEnrolments.length})
            </h2>
            <p className="text-xs text-slate-500">
              Only courses enrolled for this specific platform are displayed here.
            </p>
          </div>
          <button
            onClick={loadLearnerData}
            className="text-xs text-blue-600 hover:underline font-semibold"
          >
            Refresh records
          </button>
        </div>

        {loading ? (
          <div className="py-16 text-center text-xs text-slate-500">
            <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2" />
            Loading your enrolments from Cloud Firestore...
          </div>
        ) : displayedEnrolments.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-4">
            <BookOpen className="w-12 h-12 text-slate-400 mx-auto" />
            <h3 className="text-base font-bold text-slate-900">No enrolled courses in this platform yet</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              You haven't enrolled in any {activePlatform ? activePlatform.replace('-', ' ') : 'Sportech'} courses yet. Explore the catalogue to get started!
            </p>
            <button
              onClick={() => setCurrentView('courses')}
              className="px-6 py-2.5 rounded-xl bg-blue-600 text-white font-semibold text-xs uppercase tracking-wider font-['Space_Grotesk'] shadow-xs hover:bg-blue-700 transition-colors"
            >
              Discover Courses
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
              const unitAllocations = course
                ? resolveUnitFeeAllocations(course, lessons, rateData.ugxPerUsd)
                : null;
              const isPartial = accessInfo.accessScope === 'partial_units';

              return (
                <div
                  key={enrolment.id}
                  className="rounded-xl bg-white border border-slate-200 overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-md transition-shadow"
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
                        <div className="w-full h-full bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950" />
                      )}
                      <div className="absolute inset-0 bg-linear-to-t from-slate-950/70 via-transparent to-transparent" />
                      
                      <div className="absolute top-3 left-3 flex items-center gap-1.5 flex-wrap">
                        <span className="px-2.5 py-1 rounded text-[10px] font-bold uppercase tracking-wider bg-white/90 text-slate-800 shadow-xs border border-slate-200">
                          {enrolment.serviceId}
                        </span>
                        {course?.category && (
                          <span className="px-2 py-1 rounded text-[10px] font-bold bg-indigo-600/95 text-white shadow-xs border border-indigo-700">
                            {course.category}{course.subcategory ? ` › ${course.subcategory}` : ''}
                          </span>
                        )}
                      </div>

                      {isFinished ? (
                        <div className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 font-bold text-[10px] flex items-center gap-1 shadow-xs">
                          <Award className="w-3 h-3 text-emerald-600" />
                          <span>100% Completed</span>
                        </div>
                      ) : isPartial ? (
                        <div className="absolute top-3 right-3 px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 font-bold text-[10px] flex items-center gap-1 shadow-xs">
                          <Percent className="w-3 h-3 text-amber-600" />
                          <span>
                            {accessInfo.ownedUnitIds.size}/{lessons.length} Units ({accessInfo.paidPercentage}%)
                          </span>
                        </div>
                      ) : null}
                    </div>

                    <div className="p-5 space-y-3">
                      <h3 className="text-base font-bold text-slate-900 line-clamp-2">
                        {enrolment.courseTitle}
                      </h3>

                      {/* Progress Bar (Green for completed / success) */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs text-slate-600">
                          <span>
                            Progress ({completedCount}/{lessons.length || 4} units
                            {isPartial ? ` • ${accessInfo.ownedUnitIds.size} unlocked` : ''})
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
                            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                              Course Unit Study Rooms ({lessons.length})
                            </span>
                            {isPartial && accessInfo.remainingUnitsCount > 0 && (
                              <span className="text-[10px] font-bold text-amber-700">
                                {accessInfo.remainingUnitsCount} to unlock
                              </span>
                            )}
                          </div>
                          <div className="space-y-1 max-h-40 overflow-y-auto pr-1">
                            {lessons.map((u, uIdx) => {
                              const isOwned = accessInfo.ownedUnitIds.has(u.id);
                              const isUnlocked = isLessonUnlocked(uIdx, lessons, progressList, enrolment);
                              const isCompleted = progressList.some(
                                (p) => p.lessonId === u.id && p.completionStatus === 'completed'
                              );
                              const alloc = unitAllocations?.allocationsByLessonId[u.id];

                              return (
                                <button
                                  key={u.id}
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
                                      setLockedUnitNotification(`Unit ${uIdx + 1} is locked! Complete the previous unlocked unit first to proceed in order.`);
                                      setTimeout(() => setLockedUnitNotification(null), 4000);
                                      return;
                                    }
                                    setActiveCourseId(enrolment.courseId);
                                    setActiveLessonId(u.id);
                                  }}
                                  disabled={isOwned && !isUnlocked}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-colors flex items-center justify-between text-xs ${
                                    !isOwned
                                      ? 'bg-amber-50/70 hover:bg-amber-100/70 border-amber-200 text-amber-950 cursor-pointer group'
                                      : !isUnlocked
                                      ? 'bg-slate-50/70 border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                                      : 'bg-slate-50 hover:bg-blue-50 border-slate-200 hover:border-blue-200 cursor-pointer group'
                                  }`}
                                >
                                  <div className="truncate mr-2">
                                    <span className={`font-medium block truncate ${
                                      !isOwned
                                        ? 'text-amber-950'
                                        : !isUnlocked
                                        ? 'text-slate-500'
                                        : 'text-slate-800 group-hover:text-blue-700'
                                    }`}>
                                      Unit {uIdx + 1}: {u.title}
                                    </span>
                                    <span className="text-[10px] text-slate-500 truncate block">
                                      <span className="font-semibold text-teal-700">
                                        {u.year || course?.year || 'Year 1'} • {u.semester || course?.semester || 'Semester 1'}
                                      </span>
                                      {alloc ? ` • ${alloc.percentage}% Fee` : ''}
                                      {' • '}
                                      {isCompleted
                                        ? '✓ Completed'
                                        : !isOwned
                                        ? alloc && alloc.priceUgx > 0
                                          ? `${alloc.ugxFormatted} (${alloc.usdFormatted})`
                                          : 'Free Unit — Click to Unlock'
                                        : !isUnlocked
                                        ? '🔒 Complete previous owned unit first'
                                        : u.instructorName || course?.instructorName || 'Sportech Faculty'}
                                    </span>
                                  </div>
                                  <span className={`text-[10px] font-semibold px-2 py-0.5 rounded border shrink-0 transition-colors ${
                                    isCompleted
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : !isOwned
                                      ? 'bg-amber-600 text-white border-amber-700 flex items-center gap-1'
                                      : !isUnlocked
                                      ? 'bg-slate-100 text-slate-400 border-slate-200 flex items-center gap-1'
                                      : 'text-blue-600 bg-white group-hover:bg-blue-600 group-hover:text-white border-blue-200'
                                  }`}>
                                    {isCompleted ? (
                                      'Done ✓'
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
                                      'Enter Room →'
                                    )}
                                  </span>
                                </button>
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
                            <div className="text-[10px] text-indigo-700 bg-indigo-50/70 px-2.5 py-1 rounded-lg border border-indigo-100 truncate font-medium">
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
                            className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                          >
                            {hasSavedPosition && !isFinished ? (
                              <>
                                <RotateCcw className="w-4 h-4" />
                                <span>Resume Course Where Left Off</span>
                              </>
                            ) : (
                              <>
                                <PlayCircle className="w-4 h-4" />
                                <span>{isFinished ? 'Review All Units' : 'Enter Course Study Room'}</span>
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
                        className="w-full py-2 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold text-xs border border-amber-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5 text-amber-700" />
                        <span>Unlock More Units ({accessInfo.remainingUnitsCount} Remaining)</span>
                      </button>
                    )}

                    {completedCount >= 1 && course && (
                      <button
                        type="button"
                        onClick={() => void handleOpenTranscript(course.id)}
                        className="w-full py-2 rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-800 font-semibold text-xs border border-blue-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-4 h-4 text-blue-600" />
                        <span>
                          {isFinished
                            ? 'Download Full Transcript (GPA)'
                            : `Download Partial Transcript (${completedCount}/${lessons.length} Units)`}
                        </span>
                      </button>
                    )}

                    {isFinished && course && (
                      <button
                        type="button"
                        onClick={() => void handleOpenCompletionCertificate(course)}
                        className="w-full py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-semibold text-xs border border-emerald-200 transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Award className="w-4 h-4 text-emerald-600" />
                        <span>View Completion Certificate</span>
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
                      <span>Unenrol from Course</span>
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
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-slate-900 font-['Space_Grotesk']">
                Course Assessments & Unit Tasks
              </h2>
              <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                Organized by Course & Unit
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Assignments, quizzes, and tests are placed strictly inside your enrolled courses and under their specific syllabus units.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            Enrolled Courses: {displayedEnrolments.length}
          </span>
        </div>

        {displayedEnrolments.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-3">
            <FileText className="w-10 h-10 text-slate-400 mx-auto" />
            <h4 className="text-sm font-bold text-slate-800">No Enrolled Courses Found</h4>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              You must be actively enrolled in a course to view and complete unit assignments and quizzes. Use your 30-day free trial to enrol now!
            </p>
            <button
              onClick={() => setCurrentView('courses')}
              className="mt-1 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs uppercase tracking-wider font-['Space_Grotesk'] shadow-xs transition-colors cursor-pointer"
            >
              Browse Course Catalogue
            </button>
          </div>
        ) : (
          <div className="space-y-8">
            {displayedEnrolments.map((enrolment) => {
              const course = coursesMap[enrolment.courseId];
              const courseUnits = lessonsMap[enrolment.courseId] || [];
              const courseProgress = progressMap[enrolment.courseId] || [];
              const courseMaterials = materials.filter((m) => m.courseId === enrolment.courseId);
              const accessInfo = getEnrolmentUnitAccess(enrolment, courseUnits, isEducator || isAdmin);
              const unitAllocations = course
                ? resolveUnitFeeAllocations(course, courseUnits, rateData.ugxPerUsd)
                : null;

              return (
                <div
                  key={enrolment.id}
                  className="p-6 rounded-3xl bg-white border border-slate-200 shadow-xs space-y-5"
                >
                  {/* Course Scoped Header */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-3">
                    <div className="flex items-start gap-3">
                      <div className="w-10 h-10 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold font-['Space_Grotesk'] shrink-0 shadow-xs">
                        <BookOpen className="w-5 h-5" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                            {enrolment.serviceId}
                          </span>
                          {course?.category && (
                            <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-indigo-50 text-indigo-800 border border-indigo-200">
                              {course.category}{course.subcategory ? ` › ${course.subcategory}` : ''}
                            </span>
                          )}
                          <span className="text-[10px] text-slate-500 font-medium">
                            {accessInfo.accessScope === 'partial_units'
                              ? `Partial Access (${accessInfo.ownedUnitIds.size}/${courseUnits.length} Units)`
                              : 'Full Course Access'}
                          </span>
                        </div>
                        <h3 className="font-bold text-base sm:text-lg text-slate-900 font-['Space_Grotesk'] mt-0.5">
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
                          className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Unlock className="w-3.5 h-3.5 text-amber-700" />
                          <span>Unlock Units</span>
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
                      Units are currently being scheduled by course faculty.
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {courseUnits.map((unit, uIdx) => {
                        const unitMaterials = courseMaterials.filter(
                          (m) => m.lessonId === unit.id || (!m.lessonId && uIdx === 0)
                        );

                        const isOwned = accessInfo.ownedUnitIds.has(unit.id);
                        const isUnitUnlocked = isLessonUnlocked(uIdx, courseUnits, courseProgress, enrolment);
                        const alloc = unitAllocations?.allocationsByLessonId[unit.id];

                        return (
                          <div
                            key={unit.id}
                            className={`p-4 rounded-2xl border space-y-3 transition-colors ${
                              !isOwned
                                ? 'bg-amber-50/40 border-amber-200'
                                : !isUnitUnlocked
                                ? 'bg-slate-100/60 border-slate-200 opacity-80'
                                : 'bg-slate-50/70 border-slate-200'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className={`w-6 h-6 rounded-full font-bold text-xs flex items-center justify-center font-mono shrink-0 ${
                                  !isOwned
                                    ? 'bg-amber-100 text-amber-800'
                                    : !isUnitUnlocked
                                    ? 'bg-slate-200 text-slate-500'
                                    : 'bg-blue-100 text-blue-700'
                                }`}>
                                  {!isUnitUnlocked ? <Lock className="w-3.5 h-3.5" /> : uIdx + 1}
                                </span>
                                <div>
                                  <h4 className="font-bold text-slate-900 text-xs sm:text-sm flex items-center gap-2 flex-wrap">
                                    <span>{unit.title}</span>
                                    <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-teal-50 text-teal-800 border border-teal-200">
                                      {unit.year || course?.year || 'Year 1'} • {unit.semester || course?.semester || 'Semester 1'}
                                    </span>
                                    {alloc && (
                                      <span className="px-2 py-0.5 rounded text-[9px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                                        {alloc.percentage}% Fee{alloc.priceUgx > 0 ? ` (${alloc.ugxFormatted})` : ' (Free)'}
                                      </span>
                                    )}
                                    {!isOwned ? (
                                      <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                                        <Lock className="w-2.5 h-2.5" />
                                        Unit Not Purchased
                                      </span>
                                    ) : !isUnitUnlocked ? (
                                      <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider bg-slate-200 text-slate-600 border border-slate-300 flex items-center gap-1">
                                        <Lock className="w-2.5 h-2.5" />
                                        Unit Locked
                                      </span>
                                    ) : null}
                                  </h4>
                                  <span className="text-[10px] text-slate-500">
                                    {!isOwned
                                      ? `Order & unlock this individual unit (${alloc?.percentage || 0}% of course fee) to access its tasks and materials.`
                                      : !isUnitUnlocked
                                      ? 'Unlocked units must be taken in order. Please complete the previous unlocked unit first.'
                                      : `Unit Instructor: ${unit.instructorName || course?.instructorName || 'Sportech Faculty'} • ${unit.instructorRole || 'Course Unit Instructor'}`}
                                  </span>
                                </div>
                              </div>
                              <span className="text-[10px] font-semibold text-slate-500 self-start sm:self-auto">
                                {!isOwned ? 'Order to Unlock' : !isUnitUnlocked ? 'Locked' : `${unitMaterials.length} Tasks in this Unit`}
                              </span>
                            </div>

                            {!isOwned ? (
                              <div className="p-4 rounded-xl bg-white border border-dashed border-amber-300 text-xs text-amber-950 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="flex items-center gap-2">
                                  <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                                  <span>
                                    This unit is not yet included in your current unit order
                                    {alloc && alloc.priceUgx > 0
                                      ? ` — ${alloc.ugxFormatted} (${alloc.usdFormatted}).`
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
                                    className="px-3.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
                                  >
                                    <Unlock className="w-3.5 h-3.5" />
                                    <span>Unlock This Unit</span>
                                  </button>
                                )}
                              </div>
                            ) : !isUnitUnlocked ? (
                              <div className="p-4 rounded-xl bg-white border border-dashed border-slate-300 text-xs text-slate-500 flex items-center gap-2">
                                <Lock className="w-4 h-4 text-slate-400 shrink-0" />
                                <span>This unit is locked. Complete your previous unlocked unit first to proceed in order.</span>
                              </div>
                            ) : unitMaterials.length === 0 ? (
                              <div className="p-3 rounded-xl bg-white border border-dashed border-slate-200 text-[11px] text-slate-400 italic text-center">
                                No assessments currently published for this unit.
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

                                        <h5 className="font-bold text-xs text-slate-900 leading-snug line-clamp-2">
                                          {mat.title}
                                        </h5>

                                        {mat.topicTitle && (
                                          <span className="inline-block px-1.5 py-0.2 rounded text-[9px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200 truncate">
                                            Topic: {mat.topicTitle}
                                          </span>
                                        )}

                                        <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                                          {mat.description || mat.content}
                                        </p>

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
                                                  <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                                                    <Clock className="w-3 h-3 text-amber-600" />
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

                                          <span className="text-[9px] text-slate-400 truncate max-w-[110px]">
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
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-slate-900 font-['Space_Grotesk']">
                My Evaluated Submissions & Grades
              </h2>
              <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-emerald-50 text-emerald-700 border border-emerald-200">
                Grouped by Course
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Grade records, official marks, and individual feedback comments organized within each enrolled course.
            </p>
          </div>
          <span className="text-xs text-slate-500 font-medium">
            Total Submissions: {submissions.length}
          </span>
        </div>

        {submissions.length === 0 ? (
          <div className="p-8 rounded-2xl bg-slate-50 border border-slate-200 text-center text-xs text-slate-500">
            No submissions recorded yet. Complete an assignment or quiz under your enrolled courses above to receive an official evaluation from your course educator.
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
              const courseGradeLetter =
                courseAverage >= 90 ? 'A' :
                courseAverage >= 80 ? 'B' :
                courseAverage >= 70 ? 'C' :
                courseAverage >= 60 ? 'D' : 'F';

              return (
                <div
                  key={enrolment.id}
                  className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-xs space-y-3 p-5"
                >
                  {/* Course Grade Summary Card */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-3 border-b border-slate-100 gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded text-[9px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                          {enrolment.serviceId}
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">
                          Course Gradebook
                        </span>
                      </div>
                      <h3 className="font-bold text-base text-slate-900 font-['Space_Grotesk'] mt-0.5">
                        {enrolment.courseTitle}
                      </h3>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="text-[10px] text-slate-500 font-medium">Course Standing</div>
                        <div className="flex items-center gap-1.5 font-black text-slate-900">
                          <span className="text-lg font-['Space_Grotesk'] text-emerald-700">{courseAverage}%</span>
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
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                          <th className="py-2.5 px-3.5">Unit Assessment</th>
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
                                  <div className="text-[10px] text-slate-500">Unit: {sub.lessonTitle}</div>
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
                                    <span className="font-['Space_Grotesk'] text-sm">{sub.score}/{sub.maxScore}</span>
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
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-xl font-bold text-slate-900 font-['Space_Grotesk']">
                My Instructor Q&A, Topic Praise & Replies
              </h2>
              <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase bg-blue-50 text-blue-700 border border-blue-200">
                Direct Course & Unit Threads
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Questions, enquiries, and thumbs-up appreciation you sent to specific unit or material instructors, along with their replies.
            </p>
          </div>
          <div className="flex items-center gap-2 text-xs font-semibold">
            <span className="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200">
              👍 {interactions.filter((i) => i.thumbsUp || i.type === 'praise').length} Praise Sent
            </span>
            <span className="px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200">
              ❓ {interactions.filter((i) => i.type === 'question' || i.type === 'enquiry').length} Questions
            </span>
          </div>
        </div>

        {interactions.length === 0 ? (
          <div className="p-6 rounded-2xl bg-slate-50 border border-dashed border-slate-200 text-center space-y-1.5">
            <MessageSquare className="w-7 h-7 text-slate-300 mx-auto" />
            <div className="text-xs font-bold text-slate-700">
              No questions or topic praise sent yet
            </div>
            <p className="text-[11px] text-slate-500 max-w-md mx-auto">
              Use the <strong>Praise</strong> or <strong>Ask Instructor</strong> buttons on any material card above or inside your Unit Study Room to message your instructor directly.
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
                      <span className="text-[10px] font-bold uppercase text-blue-600">
                        {enrolment.serviceId}
                      </span>
                      <h3 className="font-bold text-sm text-slate-900 font-['Space_Grotesk']">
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
                          <span>Unit: <strong className="text-slate-700">{item.lessonTitle}</strong></span>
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
            setActiveMaterialToSubmit(null);
          }}
        />
      )}

      {/* Interactive Study Room Modal */}
      {activeCourse && isEnrolledInActiveCourse && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-6 bg-slate-900/50 backdrop-blur-xs animate-in fade-in">
          <div className="relative w-full max-w-5xl 2xl:max-w-7xl 3xl:max-w-[1600px] h-[94dvh] sm:h-[88dvh] bg-white border border-slate-200 rounded-2xl shadow-2xl flex flex-col text-slate-900 overflow-hidden">
            
            {/* Modal Header */}
            <div className="flex items-center justify-between px-4 sm:px-6 py-3 sm:py-4 border-b border-slate-200 bg-slate-50 gap-2 shrink-0">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                    Interactive Unit Study Room
                  </span>
                  {activeCourse.category && (
                    <span className="text-[10px] font-bold text-indigo-800 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                      {activeCourse.category}{activeCourse.subcategory ? ` › ${activeCourse.subcategory}` : ''}
                    </span>
                  )}
                  {(currentLesson?.year || activeCourse.year || currentLesson?.semester || activeCourse.semester) && (
                    <span className="text-[10px] font-bold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
                      {currentLesson?.year || activeCourse.year || 'Year 1'} • {currentLesson?.semester || activeCourse.semester || 'Semester 1'}
                    </span>
                  )}
                  {currentLesson?.instructorName && (
                    <span className="text-[10px] font-semibold text-slate-500">
                      Instructor: <strong className="text-slate-800">{currentLesson.instructorName}</strong>
                    </span>
                  )}
                </div>
                <h3 className="font-bold text-sm sm:text-base font-['Space_Grotesk'] text-slate-900 truncate mt-0.5">
                  {currentLesson ? `${currentLesson.title} — ${activeCourse.title}` : activeCourse.title}
                </h3>
              </div>
              <button
                onClick={() => setActiveCourseId(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body: Sidebar Units & Content */}
            <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden">
              
              {/* Sidebar with lessons grouped by Year & Semester */}
              {(() => {
                const activeAccessInfo = getEnrolmentUnitAccess(activeEnrolment, activeLessons, isEducator || isAdmin);
                const activeUnitAllocations = resolveUnitFeeAllocations(activeCourse, activeLessons, rateData.ugxPerUsd);
                return (
                  <div className="w-full md:w-72 lg:w-80 max-h-[34dvh] md:max-h-none border-b md:border-b-0 md:border-r border-slate-200 bg-slate-50/70 p-3 sm:p-4 overflow-y-auto space-y-3 shrink-0">
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                        Course Units ({activeLessons.length})
                      </span>
                      {activeAccessInfo.accessScope === 'partial_units' && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">
                          {activeAccessInfo.ownedUnitIds.size}/{activeLessons.length} Owned
                        </span>
                      )}
                    </div>
                    {groupUnitsByYearAndSemester(activeLessons, activeCourse).map((yearGroup) => (
                      <div key={yearGroup.yearLabel} className="space-y-2">
                        <div className="px-2.5 py-1 rounded-lg bg-teal-600 text-white text-[10px] font-bold uppercase tracking-wider flex items-center justify-between">
                          <span>{yearGroup.yearLabel}</span>
                          <span>{yearGroup.semesters.reduce((acc, s) => acc + s.units.length, 0)} Units</span>
                        </div>
                        {yearGroup.semesters.map((semGroup) => (
                          <div key={`${yearGroup.yearLabel}_${semGroup.semesterLabel}`} className="space-y-1.5 pl-1">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-blue-700 px-1">
                              {semGroup.semesterLabel}
                            </div>
                            {semGroup.units.map(({ unit: lesson, globalIndex: idx }) => {
                              const isCompleted = activeProgress.some(
                                (p) => p.lessonId === lesson.id && p.completionStatus === 'completed'
                              );
                              const isOwned = activeAccessInfo.ownedUnitIds.has(lesson.id);
                              const isUnlocked = isLessonUnlocked(idx, activeLessons, activeProgress, activeEnrolment);
                              const isSelected = (currentLesson?.id || '') === lesson.id;
                              const alloc = activeUnitAllocations.allocationsByLessonId[lesson.id];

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
                                      setLockedUnitNotification(`Unit ${idx + 1} is locked! Complete the previous unlocked unit first to proceed in order.`);
                                      setTimeout(() => setLockedUnitNotification(null), 4000);
                                      return;
                                    }
                                    setActiveLessonId(lesson.id);
                                  }}
                                  disabled={isOwned && !isUnlocked}
                                  className={`w-full p-3 rounded-xl text-left transition-all flex items-start gap-3 ${
                                    !isOwned
                                      ? 'bg-amber-50/80 hover:bg-amber-100/80 border border-amber-200 text-amber-950 cursor-pointer'
                                      : !isUnlocked
                                      ? 'bg-slate-50 border border-slate-200 text-slate-400 cursor-not-allowed opacity-75'
                                      : isSelected
                                      ? 'bg-blue-50 text-blue-900 border border-blue-200 shadow-xs font-medium cursor-pointer'
                                      : 'bg-white text-slate-700 hover:bg-slate-100 border border-slate-200 cursor-pointer'
                                  }`}
                                >
                                  <span
                                    className={`w-6 h-6 rounded-md flex items-center justify-center text-xs font-bold shrink-0 mt-0.5 ${
                                      isCompleted
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                        : !isOwned
                                        ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                        : !isUnlocked
                                        ? 'bg-slate-100 text-slate-400 border border-slate-200'
                                        : isSelected
                                        ? 'bg-blue-600 text-white'
                                        : 'bg-slate-100 text-slate-500'
                                    }`}
                                  >
                                    {isCompleted ? (
                                      <Check className="w-3.5 h-3.5 text-emerald-600" />
                                    ) : !isOwned ? (
                                      <Unlock className="w-3 h-3 text-amber-700" />
                                    ) : !isUnlocked ? (
                                      <Lock className="w-3 h-3 text-slate-400" />
                                    ) : (
                                      idx + 1
                                    )}
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <div className={`text-xs font-semibold truncate ${
                                      !isOwned
                                        ? 'text-amber-950'
                                        : !isUnlocked
                                        ? 'text-slate-400'
                                        : isSelected
                                        ? 'text-blue-950 font-bold'
                                        : 'text-slate-900'
                                    }`}>
                                      {lesson.title}
                                    </div>
                                    <div className={`text-[10px] mt-0.5 truncate ${
                                      !isOwned
                                        ? 'text-amber-800 font-semibold'
                                        : !isUnlocked
                                        ? 'text-slate-400'
                                        : isSelected
                                        ? 'text-blue-700'
                                        : 'text-slate-500'
                                    }`}>
                                      {!isOwned
                                        ? `Click to unlock (${alloc?.percentage || 0}%${alloc && alloc.priceUgx > 0 ? ` • ${alloc.ugxFormatted}` : ' • Free'})`
                                        : !isUnlocked
                                        ? '🔒 Complete previous unlocked unit first'
                                        : lesson.instructorName
                                        ? `👨‍🏫 ${lesson.instructorName} • ${lesson.estimatedDuration}`
                                        : `${lesson.estimatedDuration} • ${lesson.contentType}`}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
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
                        className="w-full py-2 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Unlock className="w-3.5 h-3.5" />
                        <span>Unlock {activeAccessInfo.remainingUnitsCount} Remaining Units</span>
                      </button>
                    )}
                  </div>
                );
              })()}

              {/* Lesson Main Content Area */}
              <div className="flex-1 p-6 sm:p-8 overflow-y-auto space-y-6">
                {lockedUnitNotification && (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center justify-between gap-2 animate-in fade-in">
                    <div className="flex items-center gap-2">
                      <Lock className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>{lockedUnitNotification}</span>
                    </div>
                    <button
                      onClick={() => setLockedUnitNotification(null)}
                      className="text-amber-600 hover:text-amber-800 p-1"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {currentLesson ? (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-blue-600 font-semibold uppercase tracking-wider">
                        <Clock className="w-3.5 h-3.5" />
                        <span>Estimated Duration: {currentLesson.estimatedDuration}</span>
                      </div>
                      <h2 className="text-xl sm:text-2xl font-bold text-slate-900 font-['Space_Grotesk']">
                        {currentLesson.title}
                      </h2>
                      <p className="text-xs text-slate-500">
                        {currentLesson.description}
                      </p>
                    </div>

                    <div className="pt-2">
                      <UnitRichContentViewer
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
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold uppercase tracking-wider text-slate-700 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-blue-600" />
                          Unit Completion Checklist
                        </span>
                        <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                          isUnitPrerequisitesMet
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-amber-100 text-amber-800 border border-amber-300'
                        }`}>
                          {isUnitPrerequisitesMet ? '✓ All Requirements Completed' : 'Prerequisites Incomplete'}
                        </span>
                      </div>

                      <div className={`grid grid-cols-1 ${audioCount > 0 ? 'sm:grid-cols-2 lg:grid-cols-4' : 'sm:grid-cols-3'} gap-2.5 text-xs`}>
                        {/* Readings */}
                        <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                          readingsCompleted ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'
                        }`}>
                          <div className="min-w-0">
                            <div className="font-semibold flex items-center gap-1.5 truncate">
                              <BookOpen className={`w-3.5 h-3.5 shrink-0 ${readingsCompleted ? 'text-emerald-600' : 'text-blue-600'}`} />
                              <span className="truncate">Readings & Docs</span>
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {readingsCount === 0 ? 'No reading items' : `${completedReadingsCount} of ${readingsCount} studied`}
                            </div>
                          </div>
                          {readingsCompleted ? (
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded shrink-0">
                              Pending
                            </span>
                          )}
                        </div>

                        {/* Videos */}
                        <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                          videosCompleted ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'
                        }`}>
                          <div className="min-w-0">
                            <div className="font-semibold flex items-center gap-1.5 truncate">
                              <PlayCircle className={`w-3.5 h-3.5 shrink-0 ${videosCompleted ? 'text-emerald-600' : 'text-purple-600'}`} />
                              <span className="truncate">Video Lectures</span>
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {videosCount === 0 ? 'No videos' : `${watchedVideosCount} of ${videosCount} watched`}
                            </div>
                          </div>
                          {videosCompleted ? (
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded shrink-0">
                              Pending
                            </span>
                          )}
                        </div>

                        {/* Audio Lectures (when present in unit) */}
                        {audioCount > 0 && (
                          <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                            audiosCompleted ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'
                          }`}>
                            <div className="min-w-0">
                              <div className="font-semibold flex items-center gap-1.5 truncate">
                                <Sparkles className={`w-3.5 h-3.5 shrink-0 ${audiosCompleted ? 'text-emerald-600' : 'text-indigo-600'}`} />
                                <span className="truncate">Audio Lectures</span>
                              </div>
                              <div className="text-[10px] text-slate-500 mt-0.5">
                                {completedAudioCount} of {audioCount} completed
                              </div>
                            </div>
                            {audiosCompleted ? (
                              <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                              <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded shrink-0">
                                Pending
                              </span>
                            )}
                          </div>
                        )}

                        {/* Assessments */}
                        <div className={`p-3 rounded-xl border flex items-center justify-between gap-2 ${
                          assessmentsCompleted ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900' : 'bg-white border-slate-200 text-slate-700'
                        }`}>
                          <div className="min-w-0">
                            <div className="font-semibold flex items-center gap-1.5 truncate">
                              <FileCheck className={`w-3.5 h-3.5 shrink-0 ${assessmentsCompleted ? 'text-emerald-600' : 'text-indigo-600'}`} />
                              <span className="truncate">Tasks & Quizzes</span>
                            </div>
                            <div className="text-[10px] text-slate-500 mt-0.5">
                              {assessmentsCount === 0 ? 'No assessments' : `${submittedAssessmentsCount} of ${assessmentsCount} submitted`}
                            </div>
                          </div>
                          {assessmentsCompleted ? (
                            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <span className="text-[10px] font-bold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded shrink-0">
                              Pending
                            </span>
                          )}
                        </div>
                      </div>

                      {!isUnitPrerequisitesMet && !isCurrentLessonCompleted && (
                        <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2 flex items-center gap-1.5">
                          <Lock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                          <span>You must open and study all reading documents to the end, watch/listen to all video & audio lectures to the end, and submit all tasks/quizzes before the green unit completion button is unlocked.</span>
                        </p>
                      )}
                    </div>

                    {/* Completion Action (Green for success!) */}
                    <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
                      <div className="text-xs text-slate-500">
                        {isCurrentLessonCompleted ? (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1.5">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                            Completed & saved to your Cloud Firestore profile
                          </span>
                        ) : !isUnitPrerequisitesMet ? (
                          <span className="text-amber-700 font-medium flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 text-amber-600" />
                            Complete all unit items above to unlock completion.
                          </span>
                        ) : (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-emerald-600" />
                            All criteria met! You can now mark this unit completed.
                          </span>
                        )}
                      </div>

                      <button
                        onClick={() =>
                          handleToggleLessonComplete(activeCourse.id, currentLesson.id, isCurrentLessonCompleted)
                        }
                        disabled={updatingProgress || (!isCurrentLessonCompleted && !isUnitPrerequisitesMet)}
                        className={`w-full sm:w-auto px-6 py-2.5 rounded-xl font-semibold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 ${
                          isCurrentLessonCompleted
                            ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer'
                            : isUnitPrerequisitesMet
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-xs cursor-pointer'
                            : 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
                        }`}
                        title={
                          !isCurrentLessonCompleted && !isUnitPrerequisitesMet
                            ? 'Complete all reading, watching videos, and submitting assessments in this unit first.'
                            : undefined
                        }
                      >
                        {updatingProgress ? (
                          <span className="inline-block w-4 h-4 border-2 border-current border-t-transparent rounded-full animate-spin" />
                        ) : isCurrentLessonCompleted ? (
                          <>
                            <Check className="w-4 h-4 text-emerald-600" />
                            <span>Completed (Click to Re-Open)</span>
                          </>
                        ) : !isUnitPrerequisitesMet ? (
                          <>
                            <Lock className="w-4 h-4" />
                            <span>Complete All Unit Materials First</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>Mark Unit Completed</span>
                          </>
                        )}
                      </button>
                    </div>
                  </>
                ) : (
                  <div className="text-center py-12 text-slate-400 text-xs">
                    Select a lesson from the left syllabus to start reading.
                  </div>
                )}
              </div>

            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-600">
              <span>Overall Progress: {getCourseCompletionPercentage(activeCourse.id)}%</span>
              <button
                onClick={() => setActiveCourseId(null)}
                className="px-4 py-1.5 rounded-lg bg-slate-200 hover:bg-slate-300 text-slate-800 font-medium transition-colors cursor-pointer"
              >
                Close Study Room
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
              <h3 className="font-bold text-xl font-['Space_Grotesk'] text-slate-900">
                Course Study Content Locked
              </h3>
              <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                You are not currently enrolled in <strong className="text-slate-900 font-semibold">{activeCourse.title}</strong>. Study units, video transcripts, assignments, and quizzes are strictly reserved for enrolled learners.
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

      {/* Certificate Award Modal (Branded with Global Sportech Education + Academy Logo) */}
      {certificateCourse && (() => {
        const certLessons = lessonsMap[certificateCourse.id] || [];
        const certProgress = progressMap[certificateCourse.id] || [];
        const completedProgress = certProgress.filter((p) => p.completionStatus === 'completed');
        const approvedCourseSubs = submissions.filter(
          (s) => s.courseId === certificateCourse.id && isGradeApprovedForLearner(s)
        );
        const earnedPoints = approvedCourseSubs.reduce(
          (acc, s) => acc + safeFiniteNumber(s.score, 0),
          0
        );
        const maxPoints = approvedCourseSubs.reduce(
          (acc, s) => acc + safeFiniteNumber(s.maxScore, 0),
          0
        );
        const approvedScorePercent =
          approvedCourseSubs.length > 0 && maxPoints > 0
            ? safePercentage(earnedPoints, maxPoints)
            : null;
        const approvedGradeLetter =
          approvedScorePercent !== null ? percentageToGradeLetter(approvedScorePercent) : null;
        const latestCompletedAt = completedProgress
          .map((p) => p.completedAt || p.updatedAt || '')
          .filter(Boolean)
          .sort()
          .pop();

        const syncedCert = issuedCertMap[certificateCourse.id] || null;

        return (
          <CertificateAwardModal
            isOpen={Boolean(certificateCourse)}
            onClose={() => {
              setCertificateCourse(null);
              setCertRegistryError(null);
            }}
            course={certificateCourse}
            recipientName={profile?.displayName || user.displayName || user.email || 'Sportech Scholar'}
            recipientEmail={user.email || ''}
            userId={user.uid}
            completedUnitsCount={completedProgress.length}
            totalUnitsCount={certLessons.length}
            approvedScorePercent={approvedScorePercent}
            approvedGradeLetter={approvedGradeLetter}
            issuedAtIso={latestCompletedAt || undefined}
            brandingOverride={brandingConfig}
            issuedCertificate={syncedCert}
            registrySyncing={certRegistrySyncing}
            registryError={certRegistryError}
            onVerifyCertificate={onVerifyCertificate}
          />
        );
      })()}

      {/* VERIFIABLE PARTIAL & FULL ACADEMIC TRANSCRIPT MODAL */}
      <TranscriptModal
        isOpen={Boolean(activeTranscript)}
        transcript={activeTranscript}
        isRegistering={transcriptSyncing}
        registrationError={transcriptError}
        onClose={() => {
          setActiveTranscript(null);
          setTranscriptError(null);
        }}
        onVerifyTranscript={(trnId) => {
          setActiveTranscript(null);
          onVerifyCertificate?.(trnId);
        }}
      />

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
            handleMarkVideoWatched(completedId);
          } else {
            handleMarkRead(completedId);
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
