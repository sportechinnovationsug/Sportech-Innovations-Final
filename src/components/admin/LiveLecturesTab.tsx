import React, { useEffect, useMemo, useState } from 'react';
import {
  Radio,
  Plus,
  Calendar,
  Users,
  Video,
  MonitorUp,
  Play,
  Edit3,
  Trash2,
  X,
  AlertCircle,
  CheckCircle2,
  BookOpen,
  Film,
  Sparkles,
  Youtube,
  ExternalLink,
  Layers,
  FolderCheck,
  RotateCw,
  Satellite,
} from 'lucide-react';
import {
  Course,
  EducatorAccount,
  Lesson,
  LiveLectureSession,
  LiveStreamMode,
  QADeliveryAcknowledgement,
  ServiceId,
  UnitSubtopic,
} from '../../types';
import { educationService } from '../../services/educationService';
import {
  getLatestSessionProbe,
  getSavedYouTubeChannelUrl,
  resolveYouTubeStudioLiveUrl,
  saveDefaultYouTubeChannelUrl,
  subscribeYouTubeProbeUpdates,
  triggerImmediateYouTubeLiveCheck,
} from '../../services/youtubeLiveService';
import { getReadableErrorMessage } from '../../firebase/errors';
import { dispatchRuntimeNotice, notifyPopupError, safeFiniteNumber } from '../../utils/safeHelpers';
import { ConfirmDialogModal } from '../ConfirmDialogModal';
import { PopupMessageNotice } from '../PopupMessageNotice';
import { LiveLectureClassroomModal } from '../live/LiveLectureClassroomModal';
import {
  EducatorLectureQualityNotice,
  PreBroadcastQANotificationModal,
} from '../education/EducatorLectureQualityNotice';
import {
  ResolvedCurriculumBrief,
  resolveCurriculumHierarchyBrief,
  resolveTopicSubtopics,
} from '../../utils/curriculumQuality';
import {
  extractYouTubeVideoId,
  formatCountdownUntil,
  formatScheduledDateTime,
  isMonitorableYouTubeSource,
  isYouTubeStreamUrl,
  normalizeExternalStreamUrl,
  normalizeYouTubeMonitorUrl,
  resolveExternalStreamSource,
  resolveUnitTopicsForLesson,
  toDatetimeLocalInput,
  validateYouTubeLiveUrl,
} from '../../utils/streamEmbed';
import { getActiveEducators } from '../../utils/instructorResolver';

interface LiveLecturesTabProps {
  isAdmin: boolean;
  selectedService: ServiceId | 'all';
  educatorAssignedServices: (ServiceId | 'all')[];
  preselectedCourseId?: string;
  courses: Course[];
  lessonsMap: Record<string, Lesson[]>;
  educators: EducatorAccount[];
  onRefresh?: () => void | Promise<void>;
  currentUser: {
    uid: string;
    displayName: string;
    email?: string;
    role: 'educator' | 'admin';
  };
}

export const LiveLecturesTab: React.FC<LiveLecturesTabProps> = ({
  isAdmin,
  selectedService,
  educatorAssignedServices,
  preselectedCourseId,
  courses,
  lessonsMap,
  educators,
  onRefresh,
  currentUser,
}) => {
  const activeEducators = useMemo(() => getActiveEducators(educators), [educators]);
  const [sessions, setSessions] = useState<LiveLectureSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'live' | 'scheduled' | 'ended'>('all');
  const [courseFilter, setCourseFilter] = useState<string>(
    () => (preselectedCourseId ? preselectedCourseId : 'all')
  );

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSession, setEditingSession] = useState<LiveLectureSession | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormErrorState] = useState<string | null>(null);
  const setFormError = (msg: string | null) => {
    setFormErrorState(msg);
    if (msg) {
      notifyPopupError({
        title: 'Live Lecture Form Issue',
        where: 'Live Lecture Scheduler',
        message: msg,
        source: 'LiveLecturesTab.form',
      });
    }
  };
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [showEmbedPreview, setShowEmbedPreview] = useState(false);

  useEffect(() => {
    if (!actionError) return;
    dispatchRuntimeNotice({
      severity: 'error',
      title: 'Live Lecture Action Issue',
      message: actionError,
      userTaskPrompt: 'Check the YouTube Live URL, session status, or your network connection and retry.',
      source: 'LiveLecturesTab',
      dedupeKey: 'live-lectures-action-error',
    });
    setActionError(null);
  }, [actionError]);

  // Active Live Classroom Studio Modal
  const [activeStudioSession, setActiveStudioSession] = useState<LiveLectureSession | null>(null);

  // Delete Confirm Modal
  const [deleteTarget, setDeleteTarget] = useState<LiveLectureSession | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Form fields (Defaulting to YouTube Live via 'external_stream')
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [courseId, setCourseId] = useState('');
  const [lessonId, setLessonId] = useState('');
  const [topicId, setTopicId] = useState('');
  const [customTopicTitle, setCustomTopicTitle] = useState('');
  const [subtopicId, setSubtopicId] = useState('');
  const [customSubtopicTitle, setCustomSubtopicTitle] = useState('');
  const [scheduleQaCheckedIds, setScheduleQaCheckedIds] = useState<string[]>([]);
  const [instructorId, setInstructorId] = useState(currentUser.uid);
  const [scheduledLocal, setScheduledLocal] = useState(() => toDatetimeLocalInput());
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [streamMode, setStreamMode] = useState<LiveStreamMode>('external_stream');
  const [streamUrl, setStreamUrl] = useState('');
  const [recordingUrl, setRecordingUrl] = useState('');
  const [showAlternateModes, setShowAlternateModes] = useState(false);
  const [autoStartOnYouTubeLive, setAutoStartOnYouTubeLive] = useState(false);

  // Instant 1-Click YouTube Studio Quick-Start state
  const [quickCourseId, setQuickCourseId] = useState('');
  const [quickLessonId, setQuickLessonId] = useState('');
  const [quickTopicId, setQuickTopicId] = useState('');
  const [quickSubtopicId, setQuickSubtopicId] = useState('');
  const [quickTitle, setQuickTitle] = useState('');
  const [quickChannelUrl, setQuickChannelUrl] = useState(() => getSavedYouTubeChannelUrl());
  const [launchingInstant, setLaunchingInstant] = useState(false);
  const [, setProbeTick] = useState(0);

  // Pre-Broadcast QA Notification Modal Gate
  const [pendingLiveGate, setPendingLiveGate] = useState<{
    kind: 'instant_studio' | 'instant_listen' | 'session_studio' | 'session_go_live';
    title: string;
    subtitle: string;
    confirmLabel: string;
    studioUrl?: string;
    session?: LiveLectureSession;
    brief: ResolvedCurriculumBrief;
  } | null>(null);

  // Scoped courses available to this admin or educator (educators already receive assigned-only courses)
  const permittedCourses = useMemo(() => {
    return courses.filter((c) => {
      if (isAdmin) {
        return selectedService === 'all' || c.serviceId === selectedService;
      }
      if (educatorAssignedServices.length > 1 && selectedService !== 'all') {
        return c.serviceId === selectedService;
      }
      return true;
    });
  }, [courses, isAdmin, selectedService, educatorAssignedServices]);

  const permittedCourseIds = useMemo(
    () => new Set(permittedCourses.map((c) => c.id)),
    [permittedCourses]
  );

  useEffect(() => {
    if (preselectedCourseId !== undefined) {
      setCourseFilter(preselectedCourseId || 'all');
      if (preselectedCourseId && permittedCourses.some((c) => c.id === preselectedCourseId)) {
        setQuickCourseId(preselectedCourseId);
      }
    }
  }, [preselectedCourseId, permittedCourses]);

  useEffect(() => {
    if (!quickCourseId && permittedCourses.length > 0) {
      setQuickCourseId(
        preselectedCourseId && permittedCourses.some((c) => c.id === preselectedCourseId)
          ? preselectedCourseId
          : permittedCourses[0].id
      );
    } else if (quickCourseId && !permittedCourses.some((c) => c.id === quickCourseId) && permittedCourses.length > 0) {
      setQuickCourseId(permittedCourses[0].id);
    }
  }, [permittedCourses, quickCourseId, preselectedCourseId]);

  useEffect(() => {
    return subscribeYouTubeProbeUpdates(() => {
      setProbeTick((t) => t + 1);
    });
  }, []);

  // Real-time Firestore subscription
  useEffect(() => {
    setLoading(true);
    const unsub = educationService.subscribeLiveLectureSessions((list) => {
      setSessions(list);
      setLoading(false);
      if (!getSavedYouTubeChannelUrl()) {
        const recentChannel = list.find((s) => s.youtubeChannelUrl)?.youtubeChannelUrl;
        if (recentChannel) {
          setQuickChannelUrl((prev) => prev || recentChannel);
          saveDefaultYouTubeChannelUrl(recentChannel);
        }
      }
    });
    return () => unsub();
  }, []);

  const scopedSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (!isAdmin) {
        if (!permittedCourseIds.has(s.courseId)) {
          return false;
        }
      } else if (selectedService !== 'all' && s.serviceId !== selectedService) {
        return false;
      }
      if (courseFilter !== 'all' && s.courseId !== courseFilter) return false;
      if (statusFilter !== 'all' && s.status !== statusFilter) return false;
      return true;
    });
  }, [sessions, isAdmin, permittedCourseIds, selectedService, courseFilter, statusFilter]);

  const counts = useMemo(() => {
    const base = sessions.filter((s) => {
      if (!isAdmin) {
        return permittedCourseIds.has(s.courseId);
      }
      return selectedService === 'all' || s.serviceId === selectedService;
    });
    return {
      all: base.length,
      live: base.filter((s) => s.status === 'live').length,
      scheduled: base.filter((s) => s.status === 'scheduled').length,
      ended: base.filter((s) => s.status === 'ended').length,
    };
  }, [sessions, isAdmin, permittedCourseIds, selectedService]);

  const selectedCourseUnits = useMemo(
    () => (courseId ? lessonsMap[courseId] || [] : []),
    [courseId, lessonsMap]
  );

  const selectedLesson = useMemo(
    () => selectedCourseUnits.find((u) => u.id === lessonId) || null,
    [selectedCourseUnits, lessonId]
  );

  const availableTopics = useMemo(
    () => resolveUnitTopicsForLesson(selectedLesson),
    [selectedLesson]
  );

  const selectedScheduleTopic = useMemo(
    () => availableTopics.find((t) => t.id === topicId) || null,
    [availableTopics, topicId]
  );

  const availableScheduleSubtopics = useMemo<UnitSubtopic[]>(
    () => resolveTopicSubtopics(selectedScheduleTopic),
    [selectedScheduleTopic]
  );

  const selectedScheduleSubtopic = useMemo<UnitSubtopic | null>(() => {
    if (subtopicId && subtopicId !== '__custom__') {
      return availableScheduleSubtopics.find((s) => s.id === subtopicId) || null;
    }
    if (customSubtopicTitle.trim()) {
      return { id: '__custom__', title: customSubtopicTitle.trim() };
    }
    return null;
  }, [availableScheduleSubtopics, subtopicId, customSubtopicTitle]);

  const scheduleBrief = useMemo(
    () =>
      resolveCurriculumHierarchyBrief({
        course: permittedCourses.find((c) => c.id === courseId) || null,
        lesson: selectedLesson,
        topic:
          selectedScheduleTopic ||
          (customTopicTitle.trim()
            ? { id: '__custom__', title: customTopicTitle.trim() }
            : null),
        subtopic: selectedScheduleSubtopic,
      }),
    [
      permittedCourses,
      courseId,
      selectedLesson,
      selectedScheduleTopic,
      customTopicTitle,
      selectedScheduleSubtopic,
    ]
  );

  // Quick-Start scoped hierarchy & brief
  const quickCourseObj = useMemo(
    () => permittedCourses.find((c) => c.id === quickCourseId) || permittedCourses[0] || null,
    [permittedCourses, quickCourseId]
  );

  const quickUnits = useMemo(
    () => (quickCourseObj ? lessonsMap[quickCourseObj.id] || [] : []),
    [quickCourseObj, lessonsMap]
  );

  const quickLessonObj = useMemo(
    () => quickUnits.find((u) => u.id === quickLessonId) || null,
    [quickUnits, quickLessonId]
  );

  const quickTopics = useMemo(
    () => resolveUnitTopicsForLesson(quickLessonObj),
    [quickLessonObj]
  );

  const quickTopicObj = useMemo(
    () => quickTopics.find((t) => t.id === quickTopicId) || null,
    [quickTopics, quickTopicId]
  );

  const quickSubtopics = useMemo<UnitSubtopic[]>(
    () => resolveTopicSubtopics(quickTopicObj),
    [quickTopicObj]
  );

  const quickSubtopicObj = useMemo<UnitSubtopic | null>(
    () => quickSubtopics.find((s) => s.id === quickSubtopicId) || null,
    [quickSubtopics, quickSubtopicId]
  );

  const quickBrief = useMemo(
    () =>
      resolveCurriculumHierarchyBrief({
        course: quickCourseObj,
        lesson: quickLessonObj,
        topic: quickTopicObj,
        subtopic: quickSubtopicObj,
      }),
    [quickCourseObj, quickLessonObj, quickTopicObj, quickSubtopicObj]
  );

  const resolveBriefForSession = (sess: LiveLectureSession): ResolvedCurriculumBrief => {
    const courseObj = courses.find((c) => c.id === sess.courseId) || null;
    const unitList = lessonsMap[sess.courseId] || [];
    const lessonObj = unitList.find((u) => u.id === sess.lessonId) || null;
    const topics = resolveUnitTopicsForLesson(lessonObj);
    const topicObj =
      topics.find(
        (t) =>
          (sess.topicId && t.id === sess.topicId) ||
          (sess.topicTitle && t.title.toLowerCase() === sess.topicTitle.toLowerCase())
      ) ||
      (sess.topicTitle ? { id: sess.topicId || 'topic', title: sess.topicTitle } : null);
    const subs = resolveTopicSubtopics(topicObj);
    const subtopicObj =
      subs.find(
        (s) =>
          (sess.subtopicId && s.id === sess.subtopicId) ||
          (sess.subtopicTitle && s.title.toLowerCase() === sess.subtopicTitle.toLowerCase())
      ) ||
      (sess.subtopicTitle
        ? { id: sess.subtopicId || 'subtopic', title: sess.subtopicTitle }
        : null);

    return resolveCurriculumHierarchyBrief({
      course: courseObj,
      lesson: lessonObj,
      topic: topicObj,
      subtopic: subtopicObj,
    });
  };

  const canManageLiveSession = (session: LiveLectureSession): boolean =>
    isAdmin || session.createdBy === currentUser.uid || session.instructorId === currentUser.uid;

  const openScheduleModal = (session?: LiveLectureSession) => {
    setFormError(null);
    setActionError(null);
    setShowEmbedPreview(false);
    if (session) {
      if (!canManageLiveSession(session)) {
        setActionError('Access denied: you can only edit live lecture sessions that you host or created.');
        return;
      }
      setEditingSession(session);
      setTitle(session.title);
      setDescription(session.description || '');
      setCourseId(session.courseId);
      setLessonId(session.lessonId || '');
      const unitList = lessonsMap[session.courseId] || [];
      const unitMatch = unitList.find((u) => u.id === session.lessonId);
      const topics = resolveUnitTopicsForLesson(unitMatch);
      const matchedTopic = topics.find(
        (t) =>
          (session.topicId && t.id === session.topicId) ||
          (session.topicTitle && t.title.toLowerCase() === session.topicTitle.toLowerCase())
      );
      if (matchedTopic) {
        setTopicId(matchedTopic.id);
        setCustomTopicTitle('');
        const subs = resolveTopicSubtopics(matchedTopic);
        const matchedSub = subs.find(
          (s) =>
            (session.subtopicId && s.id === session.subtopicId) ||
            (session.subtopicTitle && s.title.toLowerCase() === session.subtopicTitle.toLowerCase())
        );
        if (matchedSub) {
          setSubtopicId(matchedSub.id);
          setCustomSubtopicTitle('');
        } else if (session.subtopicTitle) {
          setSubtopicId('__custom__');
          setCustomSubtopicTitle(session.subtopicTitle);
        } else {
          setSubtopicId('');
          setCustomSubtopicTitle('');
        }
      } else if (session.topicTitle) {
        setTopicId('__custom__');
        setCustomTopicTitle(session.topicTitle);
        setSubtopicId(session.subtopicTitle ? '__custom__' : '');
        setCustomSubtopicTitle(session.subtopicTitle || '');
      } else {
        setTopicId('');
        setCustomTopicTitle('');
        setSubtopicId('');
        setCustomSubtopicTitle('');
      }
      setScheduleQaCheckedIds(session.qaDeliveryAck?.checkedItems || []);
      setInstructorId(session.instructorId || currentUser.uid);
      setScheduledLocal(toDatetimeLocalInput(session.scheduledStart));
      setDurationMinutes(session.durationMinutes || 60);
      const mode = session.streamMode || 'external_stream';
      setStreamMode(mode);
      setShowAlternateModes(mode !== 'external_stream');
      setStreamUrl(session.youtubeChannelUrl || session.streamUrl || '');
      setRecordingUrl(session.recordingUrl || '');
      setAutoStartOnYouTubeLive(Boolean(session.autoStartOnYouTubeLive));
    } else {
      setEditingSession(null);
      setTitle('');
      setDescription('');
      const defaultCourseId =
        courseFilter !== 'all' && permittedCourses.some((c) => c.id === courseFilter)
          ? courseFilter
          : preselectedCourseId && permittedCourses.some((c) => c.id === preselectedCourseId)
          ? preselectedCourseId
          : permittedCourses[0]?.id || '';
      setCourseId(defaultCourseId);
      setLessonId('');
      setTopicId('');
      setCustomTopicTitle('');
      setSubtopicId('');
      setCustomSubtopicTitle('');
      setScheduleQaCheckedIds([]);
      setInstructorId(currentUser.uid);
      setScheduledLocal(toDatetimeLocalInput());
      setDurationMinutes(60);
      setStreamMode('external_stream');
      setShowAlternateModes(false);
      setStreamUrl(quickChannelUrl || '');
      setRecordingUrl('');
      setAutoStartOnYouTubeLive(Boolean(quickChannelUrl));
    }
    setModalOpen(true);
  };

  const handleSaveSession = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!title.trim()) {
      setFormError('Please provide a live lecture title.');
      return;
    }
    if (editingSession && !canManageLiveSession(editingSession)) {
      setFormError('Access denied: you do not have permission to update this live lecture.');
      return;
    }
    const chosenCourse = permittedCourses.find((c) => c.id === courseId);
    if (!chosenCourse) {
      setFormError('Please select a permitted course within your assigned academy for this live lecture.');
      return;
    }
    if (!scheduledLocal) {
      setFormError('Please select a scheduled start date and time.');
      return;
    }
    if (streamMode === 'external_stream' && !streamUrl.trim() && !autoStartOnYouTubeLive) {
      setFormError('Please paste your YouTube Live link or Channel URL (e.g. https://youtube.com/live/... or @channel) so students can watch inside the app.');
      return;
    }

    const rawMonitorInput = streamUrl.trim();
    const isMonitorChannel = rawMonitorInput ? isMonitorableYouTubeSource(rawMonitorInput) : false;
    const directVideoId = rawMonitorInput ? extractYouTubeVideoId(rawMonitorInput) : null;
    const normalizedMonitorUrl = isMonitorChannel ? normalizeYouTubeMonitorUrl(rawMonitorInput) : '';
    const normalizedStreamUrl = directVideoId
      ? normalizeExternalStreamUrl(rawMonitorInput)
      : rawMonitorInput && !isMonitorChannel
      ? normalizeExternalStreamUrl(rawMonitorInput)
      : '';
    const normalizedRecordingUrl = recordingUrl.trim() ? normalizeExternalStreamUrl(recordingUrl) : '';

    if (streamMode === 'external_stream' && normalizedStreamUrl && !autoStartOnYouTubeLive) {
      const streamValidation = validateYouTubeLiveUrl(normalizedStreamUrl);
      if (streamValidation.isYouTube && !streamValidation.isEmbeddable) {
        setFormError(streamValidation.message || 'Please enter an embeddable YouTube Live URL.');
        return;
      }
    }

    if (streamMode === 'external_stream' && autoStartOnYouTubeLive && rawMonitorInput && !isMonitorChannel) {
      setFormError('For YouTube Studio Auto-Start listening, enter your YouTube Channel link (@handle or youtube.com/channel/UC...) or a scheduled YouTube Live URL.');
      return;
    }

    if (normalizedRecordingUrl) {
      const recValidation = validateYouTubeLiveUrl(normalizedRecordingUrl);
      if (recValidation.isYouTube && !recValidation.isEmbeddable) {
        setFormError(recValidation.message || 'Please enter an embeddable YouTube replay URL.');
        return;
      }
    }

    const chosenLesson = (lessonsMap[chosenCourse.id] || []).find((l) => l.id === lessonId);
    let resolvedTopicId: string | undefined;
    let resolvedTopicTitle: string | undefined;
    if (topicId === '__custom__') {
      const cleanCustom = customTopicTitle.trim();
      if (cleanCustom) {
        resolvedTopicTitle = cleanCustom.slice(0, 200);
        resolvedTopicId = `top_${cleanCustom.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 60)}`;
      }
    } else if (topicId) {
      const foundTopic = availableTopics.find((t) => t.id === topicId);
      if (foundTopic) {
        resolvedTopicId = foundTopic.id;
        resolvedTopicTitle = foundTopic.title;
      }
    }

    let resolvedSubtopicId: string | undefined;
    let resolvedSubtopicTitle: string | undefined;
    if (subtopicId === '__custom__') {
      const cleanSub = customSubtopicTitle.trim();
      if (cleanSub) {
        resolvedSubtopicTitle = cleanSub.slice(0, 200);
        resolvedSubtopicId = `sub_${cleanSub.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 60)}`;
      }
    } else if (subtopicId) {
      const foundSub = availableScheduleSubtopics.find((s) => s.id === subtopicId);
      if (foundSub) {
        resolvedSubtopicId = foundSub.id;
        resolvedSubtopicTitle = foundSub.title;
      }
    }

    const matchedEducator = isAdmin
      ? activeEducators.find((ed) => ed.uid === instructorId || ed.id === instructorId)
      : undefined;
    const resolvedInstructorId = isAdmin
      ? matchedEducator?.uid || instructorId || currentUser.uid
      : currentUser.uid;
    const resolvedInstructorName =
      matchedEducator?.displayName ||
      (resolvedInstructorId === currentUser.uid
        ? currentUser.displayName
        : activeEducators.find((ed) => (ed.uid || ed.id) === chosenCourse.instructorId)?.displayName ||
          currentUser.displayName);
    const resolvedInstructorEmail =
      matchedEducator?.email || (resolvedInstructorId === currentUser.uid ? currentUser.email : undefined);

    if (normalizedMonitorUrl && !directVideoId) {
      saveDefaultYouTubeChannelUrl(normalizedMonitorUrl);
      setQuickChannelUrl(normalizedMonitorUrl);
    }

    const nowIso = new Date().toISOString();
    setSaving(true);
    try {
      const qaAckPayload: QADeliveryAcknowledgement | undefined =
        scheduleQaCheckedIds.length > 0
          ? {
              confirmedAt: nowIso,
              confirmedBy: currentUser.uid,
              confirmedByName: currentUser.displayName,
              mode: 'live_lecture',
              checkedItems: scheduleQaCheckedIds,
              scopeSummary: scheduleBrief.scopePath,
              missingAdminSpecs: scheduleBrief.completeness.missingAdminSpecs,
            }
          : editingSession?.qaDeliveryAck;

      const saved = await educationService.saveLiveLectureSession({
        id: editingSession?.id,
        courseId: chosenCourse.id,
        courseTitle: chosenCourse.title,
        serviceId: chosenCourse.serviceId,
        lessonId: chosenLesson?.id || undefined,
        lessonTitle: chosenLesson?.title || undefined,
        topicId: resolvedTopicId,
        topicTitle: resolvedTopicTitle,
        subtopicId: resolvedSubtopicId,
        subtopicTitle: resolvedSubtopicTitle,
        qaDeliveryAck: qaAckPayload,
        title: title.trim(),
        description: description.trim(),
        instructorId: resolvedInstructorId,
        instructorName: resolvedInstructorName,
        instructorEmail: resolvedInstructorEmail,
        scheduledStart: new Date(scheduledLocal).toISOString(),
        durationMinutes: Math.max(5, Math.min(600, Number(durationMinutes) || 60)),
        status: editingSession?.status || 'scheduled',
        streamMode,
        streamUrl: normalizedStreamUrl || undefined,
        recordingUrl: normalizedRecordingUrl || undefined,
        archivedMaterialId: editingSession?.archivedMaterialId,
        autoStartOnYouTubeLive: streamMode === 'external_stream' ? autoStartOnYouTubeLive : false,
        youtubeChannelUrl: normalizedMonitorUrl || undefined,
        listeningStartedAt: autoStartOnYouTubeLive ? (editingSession?.listeningStartedAt || nowIso) : undefined,
        createdBy: editingSession?.createdBy || currentUser.uid,
        createdAt: editingSession?.createdAt,
      });

      setModalOpen(false);
      setActionSuccess(
        editingSession
          ? `Updated live lecture "${saved.title}".`
          : autoStartOnYouTubeLive
          ? `Armed "${saved.title}" to listen for YouTube Studio Go-Live (${chosenCourse.title}).`
          : `Scheduled YouTube Live lecture "${saved.title}" for ${chosenCourse.title}${
              resolvedSubtopicTitle
                ? ` • ${resolvedSubtopicTitle}`
                : resolvedTopicTitle
                ? ` • ${resolvedTopicTitle}`
                : chosenLesson?.title
                ? ` • ${chosenLesson.title}`
                : ''
            }.`
      );
      setTimeout(() => setActionSuccess(null), 5000);
    } catch (err: any) {
      setFormError(getReadableErrorMessage(err, 'Failed to save live lecture session.'));
    } finally {
      setSaving(false);
    }
  };

  /**
   * 1-Click Instant Live Setup: creates an armed YouTube Studio listener session immediately
   * so Admin can jump straight to YouTube Studio, configure camera/encoder/visibility,
   * and have the broadcast auto-start inside Sportech for all learners the instant Go Live begins.
   */
  const handleInstantYouTubeStudioSetup = async (
    openModalToo = true,
    checkedQaItems: string[] = []
  ) => {
    setActionError(null);
    const chosenCourse =
      permittedCourses.find((c) => c.id === quickCourseId) || permittedCourses[0];
    if (!chosenCourse) {
      setActionError('Please create or select a course first before starting a live lecture.');
      return;
    }

    const rawChannel = quickChannelUrl.trim();
    const monitorUrl = rawChannel && isMonitorableYouTubeSource(rawChannel) ? normalizeYouTubeMonitorUrl(rawChannel) : '';
    const directVideoId = rawChannel ? extractYouTubeVideoId(rawChannel) : null;

    if (rawChannel && !monitorUrl && !directVideoId) {
      setActionError('Enter a valid YouTube Channel URL (e.g. https://www.youtube.com/@YourChannel or /channel/UC...) or leave it blank to paste the Studio broadcast link later.');
      return;
    }

    if (monitorUrl) {
      saveDefaultYouTubeChannelUrl(monitorUrl);
      setQuickChannelUrl(monitorUrl);
    }

    setLaunchingInstant(true);
    try {
      const nowIso = new Date().toISOString();
      const focusLabel =
        quickSubtopicObj?.title || quickTopicObj?.title || quickLessonObj?.title || chosenCourse.title;
      const effectiveTitle = quickTitle.trim() || `Live Lecture — ${focusLabel}`;
      const session = await educationService.saveLiveLectureSession({
        courseId: chosenCourse.id,
        courseTitle: chosenCourse.title,
        serviceId: chosenCourse.serviceId,
        lessonId: quickLessonObj?.id || undefined,
        lessonTitle: quickLessonObj?.title || undefined,
        topicId: quickTopicObj?.id || undefined,
        topicTitle: quickTopicObj?.title || undefined,
        subtopicId: quickSubtopicObj?.id || undefined,
        subtopicTitle: quickSubtopicObj?.title || undefined,
        qaDeliveryAck:
          checkedQaItems.length > 0
            ? {
                confirmedAt: nowIso,
                confirmedBy: currentUser.uid,
                confirmedByName: currentUser.displayName,
                mode: 'live_lecture',
                checkedItems: checkedQaItems,
                scopeSummary: quickBrief.scopePath,
                missingAdminSpecs: quickBrief.completeness.missingAdminSpecs,
              }
            : undefined,
        title: effectiveTitle,
        description: `Live YouTube lecture for ${quickBrief.scopePath}. Automatically connects as soon as YouTube Studio starts broadcasting.`,
        instructorId: currentUser.uid,
        instructorName: currentUser.displayName,
        instructorEmail: currentUser.email,
        scheduledStart: nowIso,
        durationMinutes: 60,
        status: 'scheduled',
        streamMode: 'external_stream',
        streamUrl: directVideoId ? `https://youtube.com/live/${directVideoId}` : undefined,
        autoStartOnYouTubeLive: true,
        youtubeChannelUrl: monitorUrl || undefined,
        listeningStartedAt: nowIso,
        createdBy: currentUser.uid,
      });

      setQuickTitle('');
      if (monitorUrl) {
        triggerImmediateYouTubeLiveCheck(session.id);
      }
      setActionSuccess(
        monitorUrl
          ? `"${session.title}" is now LISTENING for YouTube Studio! Start streaming in YouTube Studio and learners will join automatically.`
          : `"${session.title}" created & ready! Paste your YouTube Channel or Studio Live link inside the classroom to start auto-detecting.`
      );
      setTimeout(() => setActionSuccess(null), 6500);
      if (openModalToo) {
        setActiveStudioSession(session);
      }
    } catch (err: any) {
      setActionError(getReadableErrorMessage(err, 'Unable to start YouTube Studio listener session.'));
    } finally {
      setLaunchingInstant(false);
    }
  };

  const handleToggleAutoListening = async (
    session: LiveLectureSession,
    enable: boolean,
    checkedQaItems?: string[]
  ) => {
    if (!canManageLiveSession(session)) {
      setActionError('Access denied: only the assigned host or an Education Admin can toggle YouTube listening.');
      return;
    }
    setActionError(null);
    try {
      const monitorTarget =
        (session.youtubeChannelUrl || quickChannelUrl || session.streamUrl || '').trim();
      const normalizedMonitor = monitorTarget && isMonitorableYouTubeSource(monitorTarget)
        ? normalizeYouTubeMonitorUrl(monitorTarget)
        : undefined;
      const nowIso = new Date().toISOString();
      const brief = resolveBriefForSession(session);
      await educationService.updateLiveLectureStatus(session.id, 'scheduled', {
        autoStartOnYouTubeLive: enable,
        youtubeChannelUrl: enable ? normalizedMonitor || session.youtubeChannelUrl : session.youtubeChannelUrl,
        listeningStartedAt: enable ? nowIso : undefined,
        ...(checkedQaItems && checkedQaItems.length > 0
          ? {
              qaDeliveryAck: {
                confirmedAt: nowIso,
                confirmedBy: currentUser.uid,
                confirmedByName: currentUser.displayName,
                mode: 'live_lecture',
                checkedItems: checkedQaItems,
                scopeSummary: brief.scopePath,
                missingAdminSpecs: brief.completeness.missingAdminSpecs,
              },
            }
          : {}),
      });
      if (enable) {
        triggerImmediateYouTubeLiveCheck(session.id);
      }
    } catch (err: any) {
      setActionError(getReadableErrorMessage(err, 'Unable to update YouTube listening state.'));
    }
  };

  const handleGoLiveAndOpenStudio = async (
    session: LiveLectureSession,
    checkedQaItems?: string[]
  ) => {
    setActionError(null);
    if (!canManageLiveSession(session)) {
      setActionError('Access denied: only the assigned host or an Education Admin can start this broadcast.');
      return;
    }
    try {
      if (session.status === 'scheduled') {
        if (session.streamMode === 'external_stream') {
          const check = validateYouTubeLiveUrl(session.streamUrl || '');
          if (!session.streamUrl?.trim() || (check.isYouTube && !check.isEmbeddable)) {
            setActiveStudioSession(session);
            return;
          }
        }
        const nowIso = new Date().toISOString();
        const brief = resolveBriefForSession(session);
        const qaAck: QADeliveryAcknowledgement | undefined =
          checkedQaItems && checkedQaItems.length > 0
            ? {
                confirmedAt: nowIso,
                confirmedBy: currentUser.uid,
                confirmedByName: currentUser.displayName,
                mode: 'live_lecture',
                checkedItems: checkedQaItems,
                scopeSummary: brief.scopePath,
                missingAdminSpecs: brief.completeness.missingAdminSpecs,
              }
            : session.qaDeliveryAck;
        await educationService.updateLiveLectureStatus(session.id, 'live', {
          startedAt: nowIso,
          autoStartOnYouTubeLive: false,
          ...(qaAck ? { qaDeliveryAck: qaAck } : {}),
        });
        setActiveStudioSession({
          ...session,
          status: 'live',
          startedAt: nowIso,
          autoStartOnYouTubeLive: false,
          ...(qaAck ? { qaDeliveryAck: qaAck } : {}),
        });
      } else {
        setActiveStudioSession(session);
      }
    } catch (err: any) {
      setActionError(getReadableErrorMessage(err, 'Unable to launch live studio.'));
    }
  };

  const requestInstantQAGate = (kind: 'instant_studio' | 'instant_listen') => {
    setActionError(null);
    if (!quickCourseObj) {
      setActionError('Please create or select a course first before starting a live lecture.');
      return;
    }
    const rawChannel = quickChannelUrl.trim();
    const monitorUrl =
      rawChannel && isMonitorableYouTubeSource(rawChannel) ? normalizeYouTubeMonitorUrl(rawChannel) : '';
    const directVideoId = rawChannel ? extractYouTubeVideoId(rawChannel) : null;
    if (rawChannel && !monitorUrl && !directVideoId) {
      setActionError(
        'Enter a valid YouTube Channel URL (e.g. https://www.youtube.com/@YourChannel or /channel/UC...) or leave it blank to paste the Studio broadcast link later.'
      );
      return;
    }
    const studioUrl =
      kind === 'instant_studio' ? resolveYouTubeStudioLiveUrl(quickChannelUrl) : undefined;
    setPendingLiveGate({
      kind,
      title: 'Pre-Live Lecture Quality & Curriculum Notification',
      subtitle: `Review the assigned "${quickBrief.scopePath}" outcomes, competences, and tools before broadcasting.`,
      confirmLabel:
        kind === 'instant_studio'
          ? 'Confirm QA & Open YouTube Studio'
          : 'Confirm QA & Arm Classroom',
      studioUrl,
      brief: quickBrief,
    });
  };

  const handleConfirmPendingGate = async (checkedItems: string[]) => {
    if (!pendingLiveGate) return;
    const gate = pendingLiveGate;
    setPendingLiveGate(null);
    if (gate.kind === 'instant_studio' || gate.kind === 'instant_listen') {
      await handleInstantYouTubeStudioSetup(true, checkedItems);
    } else if (gate.kind === 'session_studio' && gate.session) {
      if (!gate.session.autoStartOnYouTubeLive) {
        await handleToggleAutoListening(gate.session, true, checkedItems);
      }
    } else if (gate.kind === 'session_go_live' && gate.session) {
      await handleGoLiveAndOpenStudio(gate.session, checkedItems);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (!canManageLiveSession(deleteTarget)) {
      setActionError('Access denied: you can only delete live lectures that you created.');
      setDeleteTarget(null);
      return;
    }
    setDeleting(true);
    setActionError(null);
    try {
      await educationService.deleteLiveLectureSession(deleteTarget.id);
      setActionSuccess(`Removed live lecture "${deleteTarget.title}".`);
      setTimeout(() => setActionSuccess(null), 4000);
      setDeleteTarget(null);
    } catch (err: any) {
      setActionError(getReadableErrorMessage(err, 'Unable to remove live lecture session.'));
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const urlValidation = validateYouTubeLiveUrl(streamUrl);
  const previewEmbedSource = resolveExternalStreamSource(streamUrl, { autoplay: false });

  return (
    <div className="space-y-6">
      {/* Header & Schedule CTA */}
      <div className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <div className="w-11 h-11 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xs">
            <Youtube className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-slate-900 font-['Space_Grotesk']">
              YouTube Live Lectures &amp; In-App Broadcast Studio
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 leading-relaxed max-w-2xl">
              Stream live on YouTube straight through Sportech so learners watch inside the app with real-time Q&amp;A and chat. When a lecture ends, the YouTube video link is archived directly into the selected Course Unit &amp; Topic for later viewing.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => openScheduleModal()}
          disabled={permittedCourses.length === 0}
          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-2 shadow-xs cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Future Lecture</span>
        </button>
      </div>

      {/* 1-CLICK INSTANT YOUTUBE STUDIO LIVE SETUP & BACKGROUND LISTENER */}
      <div className="p-5 sm:p-6 rounded-2xl bg-linear-to-br from-red-50 via-white to-amber-50/50 border border-red-200 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <Satellite className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-bold text-slate-900 font-['Space_Grotesk']">
                  Instant Go Live via YouTube Studio (Auto-Sync)
                </h3>
                <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 border border-emerald-200 text-[10px] font-bold uppercase tracking-wider">
                  Listens Automatically
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5 leading-relaxed max-w-3xl">
                Click once to arm a live lecture inside Sportech and head straight out to <strong>YouTube Studio</strong> for camera, encoder, or stream setup. Sportech keeps listening in the background—the moment you go live in Studio, this lecture goes <strong>LIVE in the app</strong> and learners can join immediately.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
          <div className="md:col-span-4">
            <label className="block font-semibold text-slate-700 mb-1">Course *</label>
            <select
              value={quickCourseId}
              onChange={(e) => {
                setQuickCourseId(e.target.value);
                setQuickLessonId('');
                setQuickTopicId('');
                setQuickSubtopicId('');
              }}
              disabled={permittedCourses.length === 0}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 font-medium focus:outline-none focus:border-red-600"
            >
              {permittedCourses.length === 0 ? (
                <option value="">Create a course first</option>
              ) : (
                permittedCourses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.title}
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-4">
            <label className="block font-semibold text-slate-700 mb-1">
              Lecture Title <span className="text-slate-400 font-normal">(optional — auto-fills)</span>
            </label>
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder={
                permittedCourses.find((c) => c.id === quickCourseId)
                  ? `Live Lecture — ${permittedCourses.find((c) => c.id === quickCourseId)?.title}`
                  : 'e.g. Live Tactical Workshop'
              }
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-red-600"
            />
          </div>

          <div className="md:col-span-4">
            <label className="block font-semibold text-slate-700 mb-1">
              Your YouTube Channel / Live URL <span className="text-slate-400 font-normal">(saved once)</span>
            </label>
            <input
              type="text"
              value={quickChannelUrl}
              onChange={(e) => {
                setQuickChannelUrl(e.target.value);
                if (e.target.value.trim() && isMonitorableYouTubeSource(e.target.value)) {
                  saveDefaultYouTubeChannelUrl(e.target.value);
                }
              }}
              placeholder="https://youtube.com/@YourChannel or UC..."
              className="w-full px-3 py-2.5 rounded-xl border border-red-300 bg-white text-slate-900 focus:outline-none focus:border-red-600"
            />
          </div>
        </div>

        {/* Unit / Topic / Subtopic Target for Quick-Start QA Reminder */}
        {quickCourseObj && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">
                Course Unit <span className="text-slate-400 font-normal">(loads QA brief)</span>
              </label>
              <select
                value={quickLessonId}
                onChange={(e) => {
                  setQuickLessonId(e.target.value);
                  setQuickTopicId('');
                  setQuickSubtopicId('');
                }}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
              >
                <option value="">General Course Lecture</option>
                {quickUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.title}
                  </option>
                ))}
              </select>
            </div>

            {quickLessonId && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Topic</label>
                <select
                  value={quickTopicId}
                  onChange={(e) => {
                    setQuickTopicId(e.target.value);
                    setQuickSubtopicId('');
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
                >
                  <option value="">Entire Unit (All Topics)</option>
                  {quickTopics.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {quickTopicId && quickSubtopics.length > 0 && (
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Subtopic</label>
                <select
                  value={quickSubtopicId}
                  onChange={(e) => setQuickSubtopicId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900"
                >
                  <option value="">Entire Topic (All Subtopics)</option>
                  {quickSubtopics.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        )}

        {/* Instant Curriculum QA Snapshot Reminder */}
        {quickCourseObj && (
          <div className="rounded-xl border border-amber-200 bg-white/95 px-3.5 py-2.5 text-xs text-slate-700">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-slate-900">
                QA Curriculum Brief Active: <span className="text-indigo-700">{quickBrief.scopePath}</span>
              </div>
              <div className="text-[11px] text-slate-500">
                {quickBrief.aggregated.learningOutcomes.length} outcomes · {quickBrief.aggregated.competences.length} competences · {quickBrief.aggregated.learningTools.length} tools
              </div>
            </div>
            {(quickBrief.aggregated.learningOutcomes[0] || quickBrief.aggregated.qualityWatchpoints[0]) && (
              <div className="mt-1 text-[11px] text-slate-600 line-clamp-2">
                {quickBrief.aggregated.learningOutcomes[0]
                  ? `Primary Outcome: ${quickBrief.aggregated.learningOutcomes[0].text}`
                  : ''}
                {quickBrief.aggregated.learningOutcomes[0] && quickBrief.aggregated.qualityWatchpoints[0]
                  ? ' · '
                  : ''}
                {quickBrief.aggregated.qualityWatchpoints[0]
                  ? `Watchpoint: ${quickBrief.aggregated.qualityWatchpoints[0].text}`
                  : ''}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={launchingInstant || permittedCourses.length === 0}
              onClick={() => requestInstantQAGate('instant_studio')}
              className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer disabled:opacity-50"
            >
              <Youtube className="w-4 h-4" />
              <span>{launchingInstant ? 'Arming Session...' : 'Start Live Setup & Open YouTube Studio'}</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              disabled={launchingInstant || permittedCourses.length === 0}
              onClick={() => requestInstantQAGate('instant_listen')}
              className="px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-300 text-slate-800 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Radio className="w-3.5 h-3.5 text-red-600" />
              <span>Start Listening Inside App Only</span>
            </button>
          </div>

          <span className="text-[11px] text-slate-500">
            QA check notification displays before opening YouTube Studio or going live.
          </span>
        </div>
      </div>

      {actionSuccess && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <button
          type="button"
          onClick={() => setStatusFilter('live')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            statusFilter === 'live'
              ? 'bg-red-50 border-red-300 ring-1 ring-red-400'
              : 'bg-white border-slate-200 hover:border-red-300'
          }`}
        >
          <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-red-600 animate-pulse" />
            <span>Live Now</span>
          </span>
          <div className="text-2xl font-black text-red-600 font-['Space_Grotesk'] mt-1">{counts.live}</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('scheduled')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            statusFilter === 'scheduled'
              ? 'bg-blue-50 border-blue-300 ring-1 ring-blue-400'
              : 'bg-white border-slate-200 hover:border-blue-300'
          }`}
        >
          <span className="text-[11px] font-semibold text-slate-500">Upcoming Scheduled</span>
          <div className="text-2xl font-black text-blue-600 font-['Space_Grotesk'] mt-1">{counts.scheduled}</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('ended')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            statusFilter === 'ended'
              ? 'bg-emerald-50 border-emerald-300 ring-1 ring-emerald-400'
              : 'bg-white border-slate-200 hover:border-emerald-300'
          }`}
        >
          <span className="text-[11px] font-semibold text-slate-500">Ended &amp; Archived Replays</span>
          <div className="text-2xl font-black text-emerald-600 font-['Space_Grotesk'] mt-1">{counts.ended}</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`p-4 rounded-xl border text-left transition-all cursor-pointer ${
            statusFilter === 'all'
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white border-slate-200 hover:border-slate-400'
          }`}
        >
          <span className={`text-[11px] font-semibold ${statusFilter === 'all' ? 'text-slate-300' : 'text-slate-500'}`}>
            All Sessions
          </span>
          <div className="text-2xl font-black font-['Space_Grotesk'] mt-1">{counts.all}</div>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-xl bg-white border border-slate-200 text-xs">
        <div className="flex items-center gap-2 flex-wrap">
          {(['all', 'live', 'scheduled', 'ended'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`px-3 py-1.5 rounded-lg font-semibold capitalize cursor-pointer transition-colors ${
                statusFilter === tab
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'all' ? 'All Lectures' : tab === 'live' ? 'Live Now' : tab === 'scheduled' ? 'Upcoming' : 'Past & Archived'}
            </button>
          ))}
        </div>

        <select
          value={courseFilter}
          onChange={(e) => setCourseFilter(e.target.value)}
          className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-800 font-medium focus:outline-none focus:border-blue-600"
        >
          <option value="all">
            {isAdmin ? `All Permitted Courses (${permittedCourses.length})` : `All Assigned Courses (${permittedCourses.length})`}
          </option>
          {permittedCourses.map((c) => (
            <option key={c.id} value={c.id}>
              {c.title}
            </option>
          ))}
        </select>
      </div>

      {/* Sessions Grid */}
      {loading ? (
        <div className="py-16 text-center text-xs text-slate-500">
          <span className="inline-block w-4 h-4 border-2 border-blue-600 border-t-transparent rounded-full animate-spin mr-2" />
          Syncing live lectures from Cloud Firestore...
        </div>
      ) : permittedCourses.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white border border-slate-200 text-center space-y-2">
          <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900">
            {isAdmin ? 'Create a Course First' : 'No Assigned Courses Yet'}
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            {isAdmin
              ? 'Live lectures attach to specific courses, units, and topics so enrolled students join live and later find the recorded replay inside that topic.'
              : 'You can schedule or launch live lectures only for courses assigned to you by an Administrator.'}
          </p>
        </div>
      ) : scopedSessions.length === 0 ? (
        <div className="p-10 rounded-2xl bg-white border border-slate-200 text-center space-y-3">
          <Youtube className="w-10 h-10 text-red-500 mx-auto" />
          <h3 className="text-sm font-bold text-slate-900">No Live Lectures Found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Schedule your first YouTube Live lecture attached to a Course Unit &amp; Topic. Learners watch live inside the app, and when ended the replay saves automatically into that Topic.
          </p>
          <button
            type="button"
            onClick={() => openScheduleModal()}
            className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Schedule YouTube Live Lecture</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {scopedSessions.map((session) => {
            const canManageThis =
              isAdmin || session.createdBy === currentUser.uid || session.instructorId === currentUser.uid;
            const isYt =
              session.streamMode === 'external_stream' &&
              (isYouTubeStreamUrl(session.streamUrl) || isYouTubeStreamUrl(session.recordingUrl));
            const modeLabel = isYt
              ? 'YouTube Live (In-App)'
              : session.streamMode === 'external_stream'
              ? 'External Stream'
              : session.streamMode === 'jitsi_room'
              ? 'Interactive Video Room'
              : 'In-App Camera & Screen';

            return (
              <div
                key={session.id}
                className={`p-5 rounded-2xl bg-white border shadow-xs flex flex-col justify-between gap-4 ${
                  session.status === 'live' ? 'border-red-300 ring-1 ring-red-200' : 'border-slate-200'
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {session.status === 'live' ? (
                        <span className="px-2.5 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                          <span>LIVE NOW</span>
                        </span>
                      ) : session.status === 'scheduled' && session.autoStartOnYouTubeLive ? (
                        <span className="px-2.5 py-0.5 rounded-md bg-amber-100 text-amber-900 border border-amber-300 text-[10px] font-black uppercase tracking-wider flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-red-600 animate-ping" />
                          <span>LISTENING FOR YOUTUBE STUDIO</span>
                        </span>
                      ) : session.status === 'scheduled' ? (
                        <span className="px-2.5 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-bold uppercase tracking-wider">
                          {formatCountdownUntil(session.scheduledStart)}
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-md bg-slate-100 text-slate-700 border border-slate-200 text-[10px] font-bold uppercase tracking-wider">
                          Ended
                        </span>
                      )}

                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-semibold flex items-center gap-1 ${
                          isYt ? 'bg-red-50 text-red-700 border border-red-200' : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {isYt && <Youtube className="w-3 h-3" />}
                        <span>{modeLabel}</span>
                      </span>
                    </div>

                    <span className="text-[11px] text-slate-500 font-medium">
                      {session.durationMinutes} mins
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-slate-900 font-['Space_Grotesk']">
                      {session.title}
                    </h3>
                    <p className="text-xs font-semibold text-blue-700 mt-0.5">
                      {session.courseTitle}
                      {session.lessonTitle ? ` • ${session.lessonTitle}` : ''}
                    </p>
                    {(session.topicTitle || session.subtopicTitle) && (
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        {session.topicTitle && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-purple-50 text-purple-800 border border-purple-200 text-[10px] font-bold">
                            <Layers className="w-3 h-3 text-purple-600" />
                            <span>Topic: {session.topicTitle}</span>
                          </span>
                        )}
                        {session.subtopicTitle && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-800 border border-indigo-200 text-[10px] font-bold">
                            <span>Subtopic: {session.subtopicTitle}</span>
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {session.status === 'scheduled' && session.autoStartOnYouTubeLive && (() => {
                    const latestProbe = getLatestSessionProbe(session.id);
                    const monitorSource = session.youtubeChannelUrl || session.streamUrl;
                    return (
                      <div className="p-2.5 rounded-xl bg-amber-50/80 border border-amber-200 text-[11px] text-amber-950 space-y-1">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="font-bold flex items-center gap-1.5">
                            <Satellite className="w-3.5 h-3.5 text-red-600 animate-pulse" />
                            <span>
                              {!monitorSource
                                ? 'Add Channel or Studio URL to auto-detect'
                                : latestProbe?.isUpcoming
                                ? `Scheduled stream detected (${latestProbe.videoId}) — waiting for Go Live`
                                : latestProbe?.status === 'error'
                                ? `Probe check warning: ${latestProbe.error}`
                                : 'Listening to YouTube Studio every 6s...'}
                            </span>
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {monitorSource && (
                              <button
                                type="button"
                                onClick={() => triggerImmediateYouTubeLiveCheck(session.id)}
                                className="px-2 py-0.5 rounded-md bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCw className="w-3 h-3" />
                                <span>Check Now</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleToggleAutoListening(session, false)}
                              className="px-2 py-0.5 rounded-md bg-white/80 hover:bg-red-50 border border-amber-300 text-slate-700 hover:text-red-700 font-semibold cursor-pointer"
                            >
                              Stop Listening
                            </button>
                          </div>
                        </div>
                        {monitorSource && (
                          <div className="text-[10px] text-amber-800/90 truncate font-mono">
                            Source: {monitorSource}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {session.description && (
                    <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">{session.description}</p>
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
                    {session.archivedMaterialId ? (
                      <span className="flex items-center gap-1 text-emerald-700 font-bold">
                        <FolderCheck className="w-3.5 h-3.5" />
                        <span>Archived in Unit/Topic Materials ✓</span>
                      </span>
                    ) : session.recordingUrl ? (
                      <span className="flex items-center gap-1 text-emerald-700 font-semibold">
                        <Film className="w-3.5 h-3.5" />
                        <span>Replay Attached</span>
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    {session.status === 'live' ? (
                      <button
                        type="button"
                        onClick={() => setActiveStudioSession(session)}
                        className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>Open In-App Classroom</span>
                      </button>
                    ) : session.status === 'scheduled' ? (
                      <>
                        {canManageThis && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingLiveGate({
                                kind: 'session_studio',
                                title: 'Pre-Broadcast Quality & Topic Brief',
                                subtitle: `Confirm alignment with "${session.title}" curriculum specs before opening YouTube Studio.`,
                                confirmLabel: 'Confirm QA & Open YouTube Studio',
                                studioUrl: resolveYouTubeStudioLiveUrl(
                                  session.youtubeChannelUrl || session.streamUrl || quickChannelUrl
                                ),
                                session,
                                brief: resolveBriefForSession(session),
                              })
                            }
                            className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                          >
                            <Youtube className="w-3.5 h-3.5" />
                            <span>{session.autoStartOnYouTubeLive ? 'Open YouTube Studio' : 'Setup in YouTube Studio'}</span>
                            <ExternalLink className="w-3 h-3" />
                          </button>
                        )}
                        {canManageThis && session.streamUrl && (
                          <button
                            type="button"
                            onClick={() =>
                              setPendingLiveGate({
                                kind: 'session_go_live',
                                title: 'Pre-Live Quality Readiness Gate',
                                subtitle: `Verify "${session.title}" covers its assigned outcomes, competences, and tools before going live.`,
                                confirmLabel: 'Confirm QA & Go Live Now',
                                session,
                                brief: resolveBriefForSession(session),
                              })
                            }
                            className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 shadow-xs cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>Go Live Now</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setActiveStudioSession(session)}
                          className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold cursor-pointer"
                        >
                          Open Classroom
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setActiveStudioSession(session)}
                        className="px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Film className="w-3.5 h-3.5 text-blue-600" />
                        <span>
                          {session.recordingUrl || session.streamUrl ? 'Watch Replay & Chat' : 'View Transcript'}
                        </span>
                      </button>
                    )}
                  </div>

                  {canManageThis && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openScheduleModal(session)}
                        className="p-2 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-600 hover:text-blue-700 cursor-pointer"
                        title="Edit Session"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(session)}
                        className="p-2 rounded-lg bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-600 cursor-pointer"
                        title="Delete Session"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* SCHEDULE / EDIT LIVE LECTURE MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in">
          <div className="bg-white border border-slate-200 rounded-2xl max-w-2xl w-full shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2.5">
                <Youtube className="w-5 h-5 text-red-600" />
                <h3 className="text-base font-bold text-slate-900 font-['Space_Grotesk']">
                  {editingSession ? 'Edit Scheduled Live Lecture' : 'Schedule YouTube Live Lecture'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form noValidate onSubmit={handleSaveSession} className="p-6 overflow-y-auto space-y-4 text-xs">
              {formError && (
                <PopupMessageNotice
                  variant="error"
                  title="Schedule Lecture Notice"
                  message={formError}
                  onDismiss={() => setFormError(null)}
                />
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Lecture Title *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Week 3 Live Tactical Analysis & Q&A Workshop"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Course *</label>
                  <select
                    required
                    value={courseId}
                    onChange={(e) => {
                      setCourseId(e.target.value);
                      setLessonId('');
                      setTopicId('');
                      setCustomTopicTitle('');
                      setSubtopicId('');
                      setCustomSubtopicTitle('');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    <option value="">-- Select Course --</option>
                    {permittedCourses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.title} ({c.serviceId})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Course Unit (Archive Destination)
                  </label>
                  <select
                    value={lessonId}
                    onChange={(e) => {
                      setLessonId(e.target.value);
                      setTopicId('');
                      setCustomTopicTitle('');
                      setSubtopicId('');
                      setCustomSubtopicTitle('');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    <option value="">General Course Material (All Units)</option>
                    {selectedCourseUnits.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.title}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Topic & Subtopic Selector for Structured Post-Lecture Archive */}
              {lessonId && (
                <div className="p-3.5 rounded-xl bg-purple-50/60 border border-purple-200 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="font-bold text-purple-950 flex items-center gap-1.5">
                      <Layers className="w-3.5 h-3.5 text-purple-600" />
                      <span>Specific Topic &amp; Subtopic in Unit</span>
                    </label>
                  </div>
                  <select
                    value={topicId}
                    onChange={(e) => {
                      setTopicId(e.target.value);
                      if (e.target.value !== '__custom__') setCustomTopicTitle('');
                      setSubtopicId('');
                      setCustomSubtopicTitle('');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-purple-300 bg-white text-slate-900 focus:outline-none focus:border-purple-600"
                  >
                    <option value="">General Unit Video (No specific sub-topic)</option>
                    {availableTopics.map((tp) => (
                      <option key={tp.id} value={tp.id}>
                        {tp.title}
                      </option>
                    ))}
                    <option value="__custom__">+ Enter Custom / New Topic Name...</option>
                  </select>

                  {topicId === '__custom__' && (
                    <input
                      type="text"
                      value={customTopicTitle}
                      onChange={(e) => setCustomTopicTitle(e.target.value)}
                      placeholder="e.g. Defensive Compactness & Pressing Triggers"
                      className="w-full px-3 py-2 rounded-xl border border-purple-300 bg-white text-slate-900 focus:outline-none focus:border-purple-600"
                    />
                  )}

                  {topicId && (
                    <div className="space-y-2 pt-1 border-t border-purple-200/70">
                      <label className="block font-semibold text-purple-950">
                        Subtopic ({availableScheduleSubtopics.length} authored)
                      </label>
                      <select
                        value={subtopicId}
                        onChange={(e) => {
                          setSubtopicId(e.target.value);
                          if (e.target.value !== '__custom__') setCustomSubtopicTitle('');
                        }}
                        className="w-full px-3 py-2 rounded-xl border border-purple-300 bg-white text-slate-900 focus:outline-none focus:border-purple-600"
                      >
                        <option value="">Entire Topic (All Subtopics)</option>
                        {availableScheduleSubtopics.map((sub, idx) => (
                          <option key={sub.id} value={sub.id}>
                            Subtopic {idx + 1}: {sub.title}
                          </option>
                        ))}
                        <option value="__custom__">+ Enter Custom Subtopic Name...</option>
                      </select>

                      {subtopicId === '__custom__' && (
                        <input
                          type="text"
                          value={customSubtopicTitle}
                          onChange={(e) => setCustomSubtopicTitle(e.target.value)}
                          placeholder="e.g. Subtopic 1.2: Touchline Trigger Cues"
                          className="w-full px-3 py-2 rounded-xl border border-purple-300 bg-white text-slate-900 focus:outline-none focus:border-purple-600"
                        />
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-slate-700 mb-1">Scheduled Start Date &amp; Time *</label>
                  <input
                    type="datetime-local"
                    required
                    value={scheduledLocal}
                    onChange={(e) => setScheduledLocal(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Duration (Minutes) *</label>
                  <input
                    type="number"
                    min={5}
                    max={600}
                    required
                    value={safeFiniteNumber(durationMinutes, 60)}
                    onChange={(e) => setDurationMinutes(Math.max(5, Math.min(600, safeFiniteNumber(e.target.value, 60))))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              </div>

              {isAdmin && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Assigned Lecturer / Host</label>
                  <select
                    value={instructorId}
                    onChange={(e) => setInstructorId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    <option value={currentUser.uid}>{currentUser.displayName} (You — Admin Host)</option>
                    {activeEducators.map((ed) => (
                      <option key={ed.id} value={ed.uid || ed.id}>
                        {ed.displayName} ({ed.title})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Primary YouTube Live Setup */}
              <div className="p-4 rounded-2xl bg-red-50/70 border border-red-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Youtube className="w-4 h-4 text-red-600 shrink-0" />
                    <span className="font-bold text-red-950">YouTube Live Stream Inside App</span>
                  </div>
                  <a
                    href={resolveYouTubeStudioLiveUrl(streamUrl || quickChannelUrl)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                  >
                    <span>Open YouTube Live Control Room</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>

                {streamMode === 'external_stream' && (
                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl bg-white border border-red-200 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoStartOnYouTubeLive}
                      onChange={(e) => setAutoStartOnYouTubeLive(e.target.checked)}
                      className="mt-0.5 rounded border-red-300 text-red-600 focus:ring-red-600"
                    />
                    <span className="text-[11px] text-slate-700 leading-snug">
                      <strong className="text-slate-900">Listen &amp; Auto-Start when YouTube Studio goes live:</strong>{' '}
                      Monitor my YouTube Channel (<code>@handle</code> or <code>channel/UC...</code>) or scheduled stream link and automatically launch this class for learners the instant broadcasting starts.
                    </span>
                  </label>
                )}

                <p className="text-[11px] text-slate-700 leading-relaxed">
                  1. Set up your stream in <strong>YouTube Studio</strong> (set visibility to <strong>Public</strong> or <strong>Unlisted</strong> with Embed enabled).
                  <br />
                  2. Paste your YouTube Channel URL (<code>youtube.com/@Channel</code>) or direct broadcast Share link below.
                </p>

                {streamMode === 'external_stream' && (
                  <div className="space-y-2">
                    <label className="block font-semibold text-slate-800">
                      YouTube Live URL or Channel Handle {autoStartOnYouTubeLive ? '(for Auto-Detect)' : '*'}
                    </label>
                    <input
                      type="text"
                      required={streamMode === 'external_stream' && !autoStartOnYouTubeLive}
                      value={streamUrl}
                      onChange={(e) => {
                        setStreamUrl(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      placeholder="https://youtube.com/@YourChannel or https://youtube.com/live/xxxxxxxxxxx"
                      className="w-full px-3 py-2 rounded-xl border border-red-300 bg-white text-slate-900 focus:outline-none focus:border-red-600"
                    />
                    {streamUrl.trim() && (
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div
                          className={`text-[11px] font-semibold flex items-start gap-1.5 flex-1 min-w-[200px] ${
                            autoStartOnYouTubeLive && isMonitorableYouTubeSource(streamUrl)
                              ? 'text-emerald-700'
                              : urlValidation.isYouTube && !urlValidation.isEmbeddable
                              ? 'text-red-700'
                              : urlValidation.isYouTube
                              ? 'text-emerald-700'
                              : 'text-amber-700'
                          }`}
                        >
                          {autoStartOnYouTubeLive && isMonitorableYouTubeSource(streamUrl) ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          ) : urlValidation.isYouTube && !urlValidation.isEmbeddable ? (
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          ) : (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          )}
                          <span>
                            {autoStartOnYouTubeLive && isMonitorableYouTubeSource(streamUrl) && !urlValidation.isEmbeddable
                              ? 'Channel URL accepted for background YouTube Studio Auto-Start! Sportech will resolve the live broadcast ID automatically.'
                              : urlValidation.message}
                          </span>
                        </div>
                        {previewEmbedSource.kind === 'iframe' && (
                          <button
                            type="button"
                            onClick={() => setShowEmbedPreview((v) => !v)}
                            className="px-2.5 py-1 rounded-lg bg-white hover:bg-slate-50 border border-red-200 text-red-700 text-[11px] font-bold cursor-pointer shrink-0"
                          >
                            {showEmbedPreview ? 'Hide Player Test' : 'Test Embed Inside App'}
                          </button>
                        )}
                      </div>
                    )}
                    {showEmbedPreview && previewEmbedSource.kind === 'iframe' && (
                      <div className="aspect-video w-full rounded-xl overflow-hidden border border-red-200 bg-black shadow-xs">
                        <iframe
                          key={`sched-preview-${previewEmbedSource.src}`}
                          src={previewEmbedSource.src}
                          title="YouTube Live Embed Preview"
                          className="w-full h-full border-0"
                          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                          referrerPolicy="strict-origin-when-cross-origin"
                          allowFullScreen
                        />
                      </div>
                    )}
                  </div>
                )}

                {/* Secondary Alternative Modes Toggle */}
                <div className="pt-1 border-t border-red-200/70">
                  <button
                    type="button"
                    onClick={() => setShowAlternateModes((v) => !v)}
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
                  >
                    {showAlternateModes
                      ? 'Hide alternative broadcast modes'
                      : 'Or switch to in-app camera WebRTC / Jitsi room'}
                  </button>

                  {showAlternateModes && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2.5">
                      <button
                        type="button"
                        onClick={() => setStreamMode('external_stream')}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          streamMode === 'external_stream'
                            ? 'bg-red-600 text-white border-red-600'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold text-[11px]">
                          <Youtube className="w-3.5 h-3.5" />
                          <span>YouTube Live</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setStreamMode('webrtc_broadcast')}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          streamMode === 'webrtc_broadcast'
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold text-[11px]">
                          <Video className="w-3.5 h-3.5" />
                          <span>Camera &amp; Screen</span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setStreamMode('jitsi_room')}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          streamMode === 'jitsi_room'
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-white border-slate-200 text-slate-800 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 font-bold text-[11px]">
                          <MonitorUp className="w-3.5 h-3.5" />
                          <span>Interactive Room</span>
                        </div>
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Agenda &amp; Student Preparation Notes
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Outline the key concepts, live coding demos, or match clips covered in this live session..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 resize-none focus:outline-none focus:border-blue-600"
                />
              </div>

              {courseId && (
                <EducatorLectureQualityNotice
                  mode="live_lecture"
                  brief={scheduleBrief}
                  checkedItemIds={scheduleQaCheckedIds}
                  onCheckedItemsChange={setScheduleQaCheckedIds}
                  requireConfirmation
                  compact
                  defaultExpandedBrief={false}
                />
              )}

              {editingSession && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">
                    Post-Lecture Replay Video URL (auto-filled on end for YouTube Live)
                  </label>
                  <input
                    type="text"
                    value={recordingUrl}
                    onChange={(e) => setRecordingUrl(e.target.value)}
                    placeholder="https://youtube.com/live/... or https://youtu.be/..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-slate-900 focus:outline-none focus:border-blue-600"
                  />
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{saving ? 'Saving...' : editingSession ? 'Update Lecture' : 'Schedule Live Lecture'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* PRE-BROADCAST QUALITY & CURRICULUM NOTIFICATION MODAL GATE */}
      {pendingLiveGate && (
        <PreBroadcastQANotificationModal
          isOpen
          title={pendingLiveGate.title}
          subtitle={pendingLiveGate.subtitle}
          brief={pendingLiveGate.brief}
          confirmLabel={pendingLiveGate.confirmLabel}
          externalActionHref={pendingLiveGate.studioUrl}
          submitting={launchingInstant}
          onConfirm={handleConfirmPendingGate}
          onCancel={() => setPendingLiveGate(null)}
        />
      )}

      {/* LIVE CLASSROOM STUDIO MODAL */}
      <LiveLectureClassroomModal
        isOpen={Boolean(activeStudioSession)}
        session={activeStudioSession}
        courses={courses}
        onSessionEnded={() => {
          onRefresh?.();
        }}
        currentUser={{
          uid: currentUser.uid,
          displayName: currentUser.displayName,
          email: currentUser.email,
          role: isAdmin ? 'admin' : 'educator',
        }}
        onClose={() => setActiveStudioSession(null)}
      />

      {/* DELETE CONFIRMATION MODAL */}
      <ConfirmDialogModal
        isOpen={Boolean(deleteTarget)}
        title="Delete Live Lecture?"
        message={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.title}"? Scheduled and live access for enrolled learners will be removed.`
            : ''
        }
        confirmLabel="Delete Session"
        variant="danger"
        isProcessing={deleting}
        onConfirm={handleConfirmDelete}
        onClose={() => {
          if (!deleting) setDeleteTarget(null);
        }}
      />
    </div>
  );
};
