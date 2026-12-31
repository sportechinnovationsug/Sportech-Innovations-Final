import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  X,
  Maximize2,
  Minimize2,
  FileText,
  Video,
  BookOpen,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Clock,
  Lock,
  Check,
  RotateCcw,
  Info,
  Volume2,
  GraduationCap,
  ThumbsUp,
  MessageSquare,
  ExternalLink,
  RotateCw,
} from 'lucide-react';
import { parseEmbeddableMedia } from '../../utils/mediaEmbed';
import {
  calculateEducationalPacing,
  learningSessionTracker,
  parseDurationToSeconds,
} from '../../utils/learningSessionTracker';
import { educationService } from '../../services/educationService';
import { CourseInteraction, ServiceId } from '../../types';
import {
  isTrustedVimeoOrigin,
  isTrustedYouTubeOrigin,
  notifyPopupError,
  resolveTrustedEmbedTargetOrigin,
  sanitizeSafeHref,
} from '../../utils/safeHelpers';
import {
  StudentInstructorFeedbackModal,
  InteractionTargetContext,
} from './StudentInstructorFeedbackPanel';
import { playerGuard, useContentDownloads, usePrintGuard } from '../../hooks/useContentDownloads';

export interface InAppMediaItem {
  id?: string;
  materialId?: string;
  title: string;
  url: string;
  type?: string;
  description?: string;
  content?: string;
  pageCount?: number;
  fileSize?: string;
  courseTitle?: string;
  courseId?: string;
  serviceId?: string;
  lessonId?: string;
  lessonTitle?: string;
  duration?: string;
  topicId?: string;
  topicTitle?: string;
  instructorId?: string;
  instructorName?: string;
  instructorEmail?: string;
  instructorRole?: string;
}

interface InAppMediaViewerModalProps {
  media: InAppMediaItem | null;
  onClose: () => void;
  userId?: string;
  currentUser?: {
    uid: string;
    displayName?: string | null;
    email?: string | null;
  } | null;
  onMarkCompleted?: (materialId: string) => void;
  onInteractionCreated?: (created: CourseInteraction) => void;
  isAlreadyCompleted?: boolean;
}

export const InAppMediaViewerModal: React.FC<InAppMediaViewerModalProps> = ({
  media,
  onClose,
  userId = 'learner',
  currentUser = null,
  onMarkCompleted,
  onInteractionCreated,
  isAlreadyCompleted = false,
}) => {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const canDownload = useContentDownloads();
  usePrintGuard(Boolean(media) && !canDownload);
  const [iframeError, setIframeError] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showConsultantPlan, setShowConsultantPlan] = useState(true);

  // Resume state & strict completion tracking
  const [resumedBanner, setResumedBanner] = useState<string | null>(null);
  const [scrollPercent, setScrollPercent] = useState<number>(0);
  const [hasScrolledToEnd, setHasScrolledToEnd] = useState<boolean>(false);
  const [timeSpentSeconds, setTimeSpentSeconds] = useState<number>(0);

  // Video tracking
  const [videoTimestamp, setVideoTimestamp] = useState<number>(0);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [maxWatchedSeconds, setMaxWatchedSeconds] = useState<number>(0);
  const [videoWatchedToEnd, setVideoWatchedToEnd] = useState<boolean>(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);
  const [skipWarning, setSkipWarning] = useState<string | null>(null);
  const [ytApiConnected, setYtApiConnected] = useState<boolean>(false);
  const [ytIframeLoaded, setYtIframeLoaded] = useState<boolean>(false);
  const [ytEmbedError, setYtEmbedError] = useState<string | null>(null);
  const [playerReloadKey, setPlayerReloadKey] = useState<number>(0);

  // Audio tracking
  const [audioTimestamp, setAudioTimestamp] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [audioWatchedSeconds, setAudioWatchedSeconds] = useState<number>(0);
  const [audioListenedToEnd, setAudioListenedToEnd] = useState<boolean>(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState<boolean>(false);
  const [audioFallbackActive, setAudioFallbackActive] = useState<boolean>(false);
  const [embedApiGraceElapsed, setEmbedApiGraceElapsed] = useState<boolean>(false);

  const [completionVerified, setCompletionVerified] = useState<boolean>(isAlreadyCompleted);
  const [feedbackTarget, setFeedbackTarget] = useState<InteractionTargetContext | null>(null);

  const openInstructorFeedback = (initialMode: 'question' | 'praise') => {
    if (!media) return;
    setFeedbackTarget({
      courseId: media.courseId || 'general_course',
      courseTitle: media.courseTitle || 'Enrolled Course',
      serviceId: (media.serviceId as ServiceId) || 'code-academy',
      lessonId: media.lessonId || 'unit_general',
      lessonTitle: media.lessonTitle || 'Module',
      topicId: media.topicId,
      topicTitle: media.topicTitle,
      materialId: targetMaterialId,
      materialTitle: media.title,
      materialType: isVideo ? 'video' : isAudio ? 'audio' : media.type || 'document',
      instructorId: media.instructorId,
      instructorName: media.instructorName || 'Sportech Faculty Instructor',
      instructorEmail: media.instructorEmail,
      instructorRole: media.instructorRole || 'Material & Module Instructor',
      initialMode,
    });
  };

  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const lastVideoTickRef = useRef<number>(0);
  const lastAudioTickRef = useRef<number>(0);
  const seekedResumeRef = useRef<boolean>(false);

  const targetMaterialId = media?.materialId || media?.id || media?.url || '';
  const targetCourseId = media?.courseId || 'general_course';
  const targetLessonId = media?.lessonId || '';

  // Educational consultant pacing calculation based on page count and content density
  const pacing = useMemo(() => {
    return calculateEducationalPacing(
      media?.content,
      media?.pageCount,
      media?.description,
      media?.fileSize
    );
  }, [media?.content, media?.pageCount, media?.description, media?.fileSize]);

  const parsed = useMemo(() => {
    if (!media) return { type: 'unknown', embedUrl: '', originalUrl: '', canEmbed: false, platform: undefined };
    return parseEmbeddableMedia(media.url, media.type);
  }, [media?.url, media?.type]);

  const [safePdfBlobUrl, setSafePdfBlobUrl] = useState<string>('');

  useEffect(() => {
    if (
      parsed.canEmbed &&
      parsed.type === 'pdf_embed' &&
      parsed.embedUrl.startsWith('data:application/pdf;base64,')
    ) {
      try {
        const b64 = parsed.embedUrl.split(',')[1] || '';
        const binary = window.atob(b64);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i++) {
          bytes[i] = binary.charCodeAt(i);
        }
        const blob = new Blob([bytes], { type: 'application/pdf' });
        const blobUrl = URL.createObjectURL(blob);
        setSafePdfBlobUrl(blobUrl);
        return () => {
          URL.revokeObjectURL(blobUrl);
        };
      } catch {
        setSafePdfBlobUrl('');
      }
    } else {
      setSafePdfBlobUrl('');
    }
    return undefined;
  }, [parsed.canEmbed, parsed.type, parsed.embedUrl]);

  const effectiveDocEmbedUrl =
    parsed.type === 'pdf_embed' && parsed.embedUrl.startsWith('data:application/pdf;base64,')
      ? safePdfBlobUrl
      : parsed.embedUrl;
  // The PDF reader of the browser has buttons to save and print, and a preview of Google Drive has one that opens the file
  // itself. Without the permission to download these are left out.
  const isPlainPdf = Boolean(effectiveDocEmbedUrl) && (effectiveDocEmbedUrl.startsWith('blob:') || /\.pdf(?:$|\?)/i.test(effectiveDocEmbedUrl));
  const docFrameUrl = isPlainPdf && !canDownload && !effectiveDocEmbedUrl.includes('#') ? `${effectiveDocEmbedUrl}#toolbar=0&navpanes=0` : effectiveDocEmbedUrl;
  const popups = canDownload || parsed.type === 'iframe_web' ? ' allow-popups' : '';

  const isAudio = parsed.type === 'audio' || media?.type === 'audio';
  const isVideo = !isAudio && (parsed.type === 'video_embed' || parsed.type === 'video_direct' || media?.type === 'video');
  const isPdfOrDoc = parsed.type === 'pdf_embed' || parsed.type === 'office_embed';
  const isYouTubeEmbed =
    isVideo &&
    parsed.type === 'video_embed' &&
    (parsed.platform === 'youtube' ||
      parsed.embedUrl.includes('youtube.com') ||
      parsed.embedUrl.includes('youtube-nocookie.com'));
  const isVimeoEmbed =
    isVideo &&
    parsed.type === 'video_embed' &&
    (parsed.platform === 'vimeo' || parsed.embedUrl.includes('vimeo.com'));
  const isAudioIframeFallback =
    isAudio &&
    (parsed.platform === 'google_drive' || audioFallbackActive);
  const safeOriginParam =
    typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : '';
  const youtubeEmbedSrc = isYouTubeEmbed
    ? `${parsed.embedUrl}${parsed.embedUrl.includes('?') ? '&' : '?'}enablejsapi=1${safeOriginParam}`
    : parsed.embedUrl;

  const configuredMediaDurationSeconds = useMemo(
    () => parseDurationToSeconds(media?.duration),
    [media?.duration]
  );

  const expectedMediaDurationSeconds = useMemo(() => {
    if (isVideo && videoDuration > 0) return Math.round(videoDuration);
    if (isAudio && audioDuration > 0) return Math.round(audioDuration);
    if (configuredMediaDurationSeconds > 0) return configuredMediaDurationSeconds;
    return 600; // Fallback only if external embed provides no duration API or label
  }, [isVideo, isAudio, videoDuration, audioDuration, configuredMediaDurationSeconds]);

  // Ref for latest progress state so timers, listeners, and unmount cleanup never capture stale closures
  const latestStateRef = useRef({
    timeSpentSeconds: 0,
    scrollPercent: 0,
    scrollTop: 0,
    hasScrolledToEnd: false,
    videoTimestamp: 0,
    videoDuration: 0,
    maxWatchedSeconds: 0,
    videoWatchedToEnd: false,
    isVideoPlaying: false,
    ytApiConnected: false,
    audioTimestamp: 0,
    audioDuration: 0,
    audioWatchedSeconds: 0,
    audioListenedToEnd: false,
    isAudioPlaying: false,
    audioFallbackActive: false,
    embedApiGraceElapsed: false,
    expectedMediaDurationSeconds: 600,
  });

  latestStateRef.current = {
    timeSpentSeconds,
    scrollPercent,
    scrollTop: scrollContainerRef.current?.scrollTop || latestStateRef.current.scrollTop,
    hasScrolledToEnd,
    videoTimestamp,
    videoDuration,
    maxWatchedSeconds,
    videoWatchedToEnd,
    isVideoPlaying,
    ytApiConnected,
    audioTimestamp,
    audioDuration,
    audioWatchedSeconds,
    audioListenedToEnd,
    isAudioPlaying,
    audioFallbackActive,
    embedApiGraceElapsed,
    expectedMediaDurationSeconds,
  };

  // Load saved study session on open ("Resume where you left off")
  useEffect(() => {
    if (!media || !targetMaterialId) return;

    seekedResumeRef.current = false;
    setSkipWarning(null);
    setYtApiConnected(false);
    setYtIframeLoaded(false);
    setYtEmbedError(null);
    setIsVideoPlaying(false);
    setIsAudioPlaying(false);
    setAudioFallbackActive(false);
    setEmbedApiGraceElapsed(false);
    setLoading(true);
    setIframeError(false);

    const saved = learningSessionTracker.getMaterialProgress(
      userId,
      targetCourseId,
      targetMaterialId
    );

    setTimeSpentSeconds(saved.timeSpentSeconds || 0);
    setScrollPercent(saved.scrollPercent || 0);
    setHasScrolledToEnd(saved.hasScrolledToEnd || isAlreadyCompleted);
    setVideoTimestamp(saved.videoTimestamp || 0);
    setVideoDuration(saved.videoDuration || 0);
    setMaxWatchedSeconds(saved.maxWatchedSeconds || 0);
    setVideoWatchedToEnd(saved.videoWatchedToEnd || isAlreadyCompleted);
    setAudioTimestamp(saved.audioTimestamp || 0);
    setAudioDuration(saved.audioDuration || 0);
    setAudioWatchedSeconds(saved.audioWatchedSeconds || 0);
    setAudioListenedToEnd(saved.audioListenedToEnd || isAlreadyCompleted);
    setCompletionVerified(saved.isCompleted || isAlreadyCompleted);

    // Mark as explicitly opened in tracker
    learningSessionTracker.saveMaterialProgress(userId, targetCourseId, {
      materialId: targetMaterialId,
      lessonId: targetLessonId,
      hasOpened: true,
      materialTitle: media.title,
    });

    // Save resume pointer both locally and in Firestore
    learningSessionTracker.saveLastPosition(userId, {
      courseId: targetCourseId,
      courseTitle: media.courseTitle,
      serviceId: media.serviceId,
      lessonId: targetLessonId,
      lessonTitle: media.lessonTitle,
      materialId: targetMaterialId,
      materialTitle: media.title,
      materialType: isVideo ? 'video' : isAudio ? 'audio' : 'document',
      scrollPercent: saved.scrollPercent,
      videoTimestamp: isAudio ? saved.audioTimestamp : saved.videoTimestamp,
      timeSpentSeconds: saved.timeSpentSeconds,
    });

    if (userId && userId !== 'learner' && targetCourseId !== 'general_course' && targetLessonId) {
      educationService.saveLearnerJourneySession(userId, {
        courseId: targetCourseId,
        courseTitle: media.courseTitle,
        serviceId: media.serviceId,
        lessonId: targetLessonId,
        lessonTitle: media.lessonTitle,
        materialId: targetMaterialId,
        materialTitle: media.title,
        scrollPercent: saved.scrollPercent,
        videoTimestamp: isAudio ? saved.audioTimestamp : saved.videoTimestamp,
        timeSpentSeconds: saved.timeSpentSeconds,
      });
    }

    if (saved.timeSpentSeconds > 3 || saved.scrollPercent > 5 || saved.videoTimestamp > 3 || saved.audioTimestamp > 3) {
      if (isVideo && saved.videoTimestamp > 0) {
        setResumedBanner(
          `Resuming video where you left off at ${learningSessionTracker.formatTime(saved.videoTimestamp)}`
        );
      } else if (isAudio && saved.audioTimestamp > 0) {
        setResumedBanner(
          `Resuming audio lecture where you left off at ${learningSessionTracker.formatTime(saved.audioTimestamp)}`
        );
      } else {
        setResumedBanner(
          `Resuming reading where you left off: ${saved.scrollPercent}% scrolled • ${learningSessionTracker.formatTime(saved.timeSpentSeconds)} studied`
        );
      }
      const bannerTimer = setTimeout(() => setResumedBanner(null), 6000);
      return () => clearTimeout(bannerTimer);
    }
  }, [media?.url, targetMaterialId, targetCourseId, targetLessonId, userId, isAlreadyCompleted]);

  // Allow 3s grace window for YouTube/Vimeo postMessage API before falling back on unreadable iframe clock
  useEffect(() => {
    if (!media || !isVideo || parsed.type !== 'video_embed') return;
    if (!isYouTubeEmbed && !isVimeoEmbed) {
      setEmbedApiGraceElapsed(true);
      return;
    }
    const t = setTimeout(() => setEmbedApiGraceElapsed(true), 3000);
    return () => clearTimeout(t);
  }, [media?.url, isVideo, parsed.type, isYouTubeEmbed, isVimeoEmbed]);

  // Restore scrollTop smoothly for documents
  useEffect(() => {
    if (!media || isVideo || isAudio || !scrollContainerRef.current) return;
    const saved = learningSessionTracker.getMaterialProgress(
      userId,
      targetCourseId,
      targetMaterialId
    );
    if (saved.scrollTop && saved.scrollTop > 0) {
      const t = setTimeout(() => {
        if (scrollContainerRef.current) {
          scrollContainerRef.current.scrollTop = saved.scrollTop;
        }
      }, 180);
      return () => clearTimeout(t);
    }
  }, [media?.url, targetMaterialId, targetCourseId, userId, isVideo, isAudio]);

  // Save on close / unmount so learner always picks up from exact position
  const persistCurrentState = () => {
    if (!media || !targetMaterialId) return;
    const st = latestStateRef.current;
    learningSessionTracker.saveMaterialProgress(userId, targetCourseId, {
      materialId: targetMaterialId,
      lessonId: targetLessonId,
      hasOpened: true,
      timeSpentSeconds: st.timeSpentSeconds,
      scrollPercent: st.scrollPercent,
      scrollTop: st.scrollTop,
      hasScrolledToEnd: st.hasScrolledToEnd,
      videoTimestamp: st.videoTimestamp,
      videoDuration: st.videoDuration,
      maxWatchedSeconds: st.maxWatchedSeconds,
      videoWatchedToEnd: st.videoWatchedToEnd,
      audioTimestamp: st.audioTimestamp,
      audioDuration: st.audioDuration,
      audioWatchedSeconds: st.audioWatchedSeconds,
      audioListenedToEnd: st.audioListenedToEnd,
    });
    learningSessionTracker.saveLastPosition(userId, {
      courseId: targetCourseId,
      courseTitle: media.courseTitle,
      serviceId: media.serviceId,
      lessonId: targetLessonId,
      lessonTitle: media.lessonTitle,
      materialId: targetMaterialId,
      materialTitle: media.title,
      materialType: isVideo ? 'video' : isAudio ? 'audio' : 'document',
      scrollPercent: st.scrollPercent,
      videoTimestamp: isAudio ? st.audioTimestamp : st.videoTimestamp,
      timeSpentSeconds: st.timeSpentSeconds,
    });
  };

  const persistRef = useRef<() => void>(() => {});
  persistRef.current = persistCurrentState;

  // Active study timer loop (1s interval while modal is open & visible)
  useEffect(() => {
    if (!media) return;

    const interval = setInterval(() => {
      if (document.visibilityState === 'hidden') return;

      const st = latestStateRef.current;
      const isNativeOrApiMedia =
        (isVideo && (parsed.type === 'video_direct' || st.ytApiConnected)) ||
        (isAudio && !st.audioFallbackActive && parsed.platform !== 'google_drive');

      const isFallbackVideoEmbed =
        isVideo &&
        parsed.type === 'video_embed' &&
        !st.ytApiConnected &&
        ((!isYouTubeEmbed && !isVimeoEmbed) || st.embedApiGraceElapsed);

      const isFallbackAudioEmbed =
        isAudio && (st.audioFallbackActive || parsed.platform === 'google_drive');

      // For documents: always count visible reading time.
      // For native/API video & audio: only count time when actively playing so timer stays locked to media length & pauses with playback.
      let nextTime = st.timeSpentSeconds;
      if (!isVideo && !isAudio) {
        nextTime = st.timeSpentSeconds + 1;
        latestStateRef.current.timeSpentSeconds = nextTime;
        setTimeSpentSeconds(nextTime);
      } else if (isNativeOrApiMedia) {
        if ((isVideo && st.isVideoPlaying) || (isAudio && st.isAudioPlaying)) {
          nextTime = st.timeSpentSeconds + 1;
          latestStateRef.current.timeSpentSeconds = nextTime;
          setTimeSpentSeconds(nextTime);
        }
      } else if (isFallbackVideoEmbed) {
        if (!st.videoWatchedToEnd) {
          const targetDur = st.expectedMediaDurationSeconds;
          const nextWatched = Math.min(targetDur, st.maxWatchedSeconds + 1);
          latestStateRef.current.maxWatchedSeconds = nextWatched;
          latestStateRef.current.videoTimestamp = nextWatched;
          latestStateRef.current.timeSpentSeconds = nextWatched;
          setMaxWatchedSeconds(nextWatched);
          setVideoTimestamp(nextWatched);
          setTimeSpentSeconds(nextWatched);
          setIsVideoPlaying(nextWatched < targetDur);
          if (nextWatched >= targetDur) {
            latestStateRef.current.videoWatchedToEnd = true;
            setVideoWatchedToEnd(true);
            setIsVideoPlaying(false);
          }
          nextTime = nextWatched;
        }
      } else if (isFallbackAudioEmbed) {
        if (!st.audioListenedToEnd) {
          const targetDur = st.expectedMediaDurationSeconds;
          const nextListened = Math.min(targetDur, st.audioWatchedSeconds + 1);
          latestStateRef.current.audioWatchedSeconds = nextListened;
          latestStateRef.current.audioTimestamp = nextListened;
          latestStateRef.current.timeSpentSeconds = nextListened;
          setAudioWatchedSeconds(nextListened);
          setAudioTimestamp(nextListened);
          setTimeSpentSeconds(nextListened);
          setIsAudioPlaying(nextListened < targetDur);
          if (nextListened >= targetDur) {
            latestStateRef.current.audioListenedToEnd = true;
            setAudioListenedToEnd(true);
            setIsAudioPlaying(false);
          }
          nextTime = nextListened;
        }
      }

      if (nextTime > 0 && nextTime % 5 === 0) {
        learningSessionTracker.saveMaterialProgress(userId, targetCourseId, {
          materialId: targetMaterialId,
          lessonId: targetLessonId,
          hasOpened: true,
          timeSpentSeconds: nextTime,
          scrollPercent: st.scrollPercent,
          scrollTop: scrollContainerRef.current?.scrollTop || st.scrollTop,
          hasScrolledToEnd: st.hasScrolledToEnd,
          videoTimestamp: st.videoTimestamp,
          videoDuration: st.videoDuration,
          maxWatchedSeconds: st.maxWatchedSeconds,
          videoWatchedToEnd: st.videoWatchedToEnd,
          audioTimestamp: st.audioTimestamp,
          audioDuration: st.audioDuration,
          audioWatchedSeconds: st.audioWatchedSeconds,
          audioListenedToEnd: st.audioListenedToEnd,
        });
        learningSessionTracker.saveLastPosition(userId, {
          courseId: targetCourseId,
          courseTitle: media.courseTitle,
          serviceId: media.serviceId,
          lessonId: targetLessonId,
          lessonTitle: media.lessonTitle,
          materialId: targetMaterialId,
          materialTitle: media.title,
          materialType: isVideo ? 'video' : isAudio ? 'audio' : 'document',
          scrollPercent: st.scrollPercent,
          videoTimestamp: isAudio ? st.audioTimestamp : st.videoTimestamp,
          timeSpentSeconds: nextTime,
        });
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      persistRef.current();
    };
  }, [media?.url, userId, targetCourseId, targetMaterialId, targetLessonId, isVideo, isAudio, parsed.type, parsed.platform, isYouTubeEmbed, isVimeoEmbed]);

  // Ensure YouTube IFrame API handshake runs only after iframe loads
  useEffect(() => {
    if (!media || !isYouTubeEmbed || !ytIframeLoaded || ytApiConnected) return;
    let attempts = 0;
    const ytTargetOrigin = resolveTrustedEmbedTargetOrigin(youtubeEmbedSrc) || 'https://www.youtube.com';
    const sendListening = () => {
      if (ytIframeRef.current?.contentWindow && !latestStateRef.current.ytApiConnected) {
        ytIframeRef.current.contentWindow.postMessage(
          JSON.stringify({ event: 'listening', id: 'sportech-yt-player' }),
          ytTargetOrigin
        );
      }
    };
    sendListening();
    const retryInterval = setInterval(() => {
      attempts += 1;
      if (latestStateRef.current.ytApiConnected || attempts >= 10) {
        clearInterval(retryInterval);
        return;
      }
      sendListening();
    }, 500);
    return () => clearInterval(retryInterval);
  }, [Boolean(media), media?.url, youtubeEmbedSrc, isYouTubeEmbed, ytIframeLoaded, ytApiConnected, playerReloadKey]);

  // Listen for YouTube & Vimeo IFrame postMessage events (currentTime, duration, playerState, onError)
  useEffect(() => {
    if (!media || (!isYouTubeEmbed && !isVimeoEmbed)) return;
    const ytTargetOrigin = resolveTrustedEmbedTargetOrigin(youtubeEmbedSrc) || 'https://www.youtube.com';
    const vimeoTargetOrigin = resolveTrustedEmbedTargetOrigin(youtubeEmbedSrc) || 'https://player.vimeo.com';

    const handleEmbedMessage = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== 'string') return;
      const isYtOrigin = isTrustedYouTubeOrigin(event.origin);
      const isVimeoOrigin = isTrustedVimeoOrigin(event.origin);
      if (!isYtOrigin && !isVimeoOrigin) return;

      try {
        const payload = JSON.parse(event.data);
        const st = latestStateRef.current;

        if (isYtOrigin) {
          const ytErrCode =
            payload.event === 'onError'
              ? Number(payload.info)
              : payload.event === 'infoDelivery' && typeof payload.info?.errorCode === 'number'
              ? Number(payload.info.errorCode)
              : null;
          if (ytErrCode !== null && !Number.isNaN(ytErrCode)) {
            let errText = `YouTube player reported error code ${ytErrCode}.`;
            if (ytErrCode === 101 || ytErrCode === 150) {
              errText = `YouTube Error ${ytErrCode}: Embedding is disabled by the uploader. Enable "Allow embedding" in YouTube Studio or open on YouTube.`;
            } else if (ytErrCode === 100) {
              errText = 'YouTube video is Private or unavailable (Error 100). Ensure visibility is set to Public or Unlisted.';
            } else if (ytErrCode === 153) {
              errText = 'YouTube player configuration error (153). Click Reload Player or open on YouTube.';
            }
            setYtEmbedError(errText);
            notifyPopupError({
              title: 'Media Player Playback Issue',
              where: 'In-App Media Viewer · YouTube Embed',
              message: errText,
              howToFix: 'Click "Open in New Tab" / "Open on YouTube" in the viewer, or verify embedding permissions.',
              severity: 'warning',
              source: 'InAppMediaViewerModal.youtube',
              dedupeKey: `viewer-yt-err-${ytErrCode}`,
            });
          }
          if (payload.event === 'onReady') {
            setYtEmbedError(null);
            if (!seekedResumeRef.current && st.videoTimestamp > 3) {
              seekedResumeRef.current = true;
              ytIframeRef.current?.contentWindow?.postMessage(
                JSON.stringify({ event: 'command', func: 'seekTo', args: [st.videoTimestamp, true] }),
                ytTargetOrigin
              );
            }
          }
          if (payload.event === 'infoDelivery' && payload.info) {
            if (!st.ytApiConnected) {
              st.ytApiConnected = true;
              setYtApiConnected(true);
            }
            const { currentTime, duration, playerState } = payload.info;
            if (playerState === 1) {
              setYtEmbedError(null);
            }

            if (typeof duration === 'number' && duration > 0 && duration !== st.videoDuration) {
              st.videoDuration = duration;
              setVideoDuration(duration);
            }

            if (typeof currentTime === 'number') {
              const delta = currentTime - st.videoTimestamp;
              if ((playerState === 1 || playerState === undefined) && delta > 0 && delta <= 3.5) {
                const nextWatched = st.maxWatchedSeconds + delta;
                st.maxWatchedSeconds = nextWatched;
                setMaxWatchedSeconds(nextWatched);
              }

              if (!seekedResumeRef.current && st.videoTimestamp > 3 && currentTime < 2) {
                seekedResumeRef.current = true;
                ytIframeRef.current?.contentWindow?.postMessage(
                  JSON.stringify({ event: 'command', func: 'seekTo', args: [st.videoTimestamp, true] }),
                  ytTargetOrigin
                );
              } else {
                st.videoTimestamp = currentTime;
                setVideoTimestamp(currentTime);
              }
            }

            if (typeof playerState === 'number') {
              const playing = playerState === 1;
              st.isVideoPlaying = playing;
              setIsVideoPlaying(playing);
              // playerState === 0 means YouTube video playback ENDED
              if (playerState === 0) {
                const dur = typeof duration === 'number' && duration > 0 ? duration : st.videoDuration;
                const watched = st.maxWatchedSeconds;
                if (dur > 0 && watched < dur * 0.85) {
                  setSkipWarning(
                    `You skipped ahead in the video (${Math.round((watched / dur) * 100)}% continuously watched). Please watch the lecture from start to end without skipping.`
                  );
                } else {
                  setSkipWarning(null);
                  if (dur > 0) {
                    st.videoTimestamp = dur;
                    setVideoTimestamp(dur);
                  }
                  st.videoWatchedToEnd = true;
                  setVideoWatchedToEnd(true);
                }
              }
            }
          }
        } else if (isVimeoOrigin) {
          if (payload.event === 'ready') {
            if (!st.ytApiConnected) {
              st.ytApiConnected = true;
              setYtApiConnected(true);
            }
            const win = ytIframeRef.current?.contentWindow;
            ['play', 'pause', 'playProgress', 'finish'].forEach((evtName) => {
              win?.postMessage(JSON.stringify({ method: 'addEventListener', value: evtName }), vimeoTargetOrigin);
            });
            win?.postMessage(JSON.stringify({ method: 'getDuration' }), vimeoTargetOrigin);
            if (!seekedResumeRef.current && st.videoTimestamp > 3) {
              seekedResumeRef.current = true;
              win?.postMessage(JSON.stringify({ method: 'setCurrentTime', value: st.videoTimestamp }), vimeoTargetOrigin);
            }
          } else if (payload.method === 'getDuration' && typeof payload.value === 'number' && payload.value > 0) {
            st.videoDuration = payload.value;
            setVideoDuration(payload.value);
          } else if (payload.event === 'play') {
            st.isVideoPlaying = true;
            setIsVideoPlaying(true);
          } else if (payload.event === 'pause') {
            st.isVideoPlaying = false;
            setIsVideoPlaying(false);
          } else if (payload.event === 'playProgress' && payload.data) {
            if (!st.ytApiConnected) {
              st.ytApiConnected = true;
              setYtApiConnected(true);
            }
            const { seconds, duration } = payload.data;
            if (typeof duration === 'number' && duration > 0 && duration !== st.videoDuration) {
              st.videoDuration = duration;
              setVideoDuration(duration);
            }
            if (typeof seconds === 'number') {
              const delta = seconds - st.videoTimestamp;
              if (delta > 0 && delta <= 3.5) {
                const nextWatched = st.maxWatchedSeconds + delta;
                st.maxWatchedSeconds = nextWatched;
                setMaxWatchedSeconds(nextWatched);
              }
              st.videoTimestamp = seconds;
              setVideoTimestamp(seconds);
              st.isVideoPlaying = true;
              setIsVideoPlaying(true);
            }
          } else if (payload.event === 'finish') {
            st.isVideoPlaying = false;
            setIsVideoPlaying(false);
            const dur = st.videoDuration;
            if (dur > 0 && st.maxWatchedSeconds < dur * 0.85) {
              setSkipWarning(
                `You skipped ahead in the video (${Math.round((st.maxWatchedSeconds / dur) * 100)}% continuously watched). Please watch the lecture from start to end without skipping.`
              );
            } else {
              setSkipWarning(null);
              if (dur > 0) {
                st.videoTimestamp = dur;
                setVideoTimestamp(dur);
              }
              st.videoWatchedToEnd = true;
              setVideoWatchedToEnd(true);
            }
          }
        }
      } catch {
        // Ignore non-JSON player messages
      }
    };

    window.addEventListener('message', handleEmbedMessage);
    return () => window.removeEventListener('message', handleEmbedMessage);
  }, [Boolean(media), media?.url, isYouTubeEmbed, isVimeoEmbed]);

  // Document scroll handler: tracks scroll depth & unlocks scroll requirement only at the end
  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    const maxScroll = Math.max(1, scrollHeight - clientHeight);
    const currentPercent = Math.min(100, Math.round((scrollTop / maxScroll) * 100));

    latestStateRef.current.scrollTop = scrollTop;
    latestStateRef.current.scrollPercent = currentPercent;
    setScrollPercent(currentPercent);

    // Must scroll to at least 95% or within 25px of the very end of the document container
    const reachedBottom = scrollHeight > clientHeight
      ? currentPercent >= 95 || scrollTop + clientHeight >= scrollHeight - 25
      : true;

    if (reachedBottom && !latestStateRef.current.hasScrolledToEnd) {
      latestStateRef.current.hasScrolledToEnd = true;
      setHasScrolledToEnd(true);
    }

    learningSessionTracker.saveMaterialProgress(userId, targetCourseId, {
      materialId: targetMaterialId,
      lessonId: targetLessonId,
      hasOpened: true,
      scrollTop,
      scrollPercent: currentPercent,
      hasScrolledToEnd: reachedBottom || latestStateRef.current.hasScrolledToEnd,
    });
  };

  // Direct HTML5 Video playback tracking (with skip protection + resume position)
  const handleVideoTimeUpdate = () => {
    if (!videoRef.current) return;
    const { currentTime, duration, paused } = videoRef.current;
    const now = Date.now();
    const st = latestStateRef.current;

    if (duration > 0 && duration !== st.videoDuration) {
      st.videoDuration = duration;
      setVideoDuration(duration);
    }

    if (!paused && lastVideoTickRef.current > 0) {
      const elapsedWall = (now - lastVideoTickRef.current) / 1000;
      const elapsedVideo = Math.abs(currentTime - st.videoTimestamp);
      // Only credit continuous playback (reject scrubbing jumps > 4s)
      if (elapsedWall <= 4 && elapsedVideo <= 4.5) {
        const nextWatched = st.maxWatchedSeconds + elapsedVideo;
        st.maxWatchedSeconds = nextWatched;
        setMaxWatchedSeconds(nextWatched);
      }
    }
    lastVideoTickRef.current = now;
    st.videoTimestamp = currentTime;
    setVideoTimestamp(currentTime);

    if (duration > 0 && (currentTime / duration >= 0.985 || duration - currentTime <= 1)) {
      if (st.maxWatchedSeconds >= duration * 0.85 || duration <= 5) {
        setSkipWarning(null);
        st.videoWatchedToEnd = true;
        setVideoWatchedToEnd(true);
      } else {
        setSkipWarning(
          `Video reached the end, but only ${Math.round((st.maxWatchedSeconds / duration) * 100)}% was actively watched. Please watch the full lecture without skipping ahead.`
        );
      }
    }
  };

  const handleVideoEnded = () => {
    setIsVideoPlaying(false);
    latestStateRef.current.isVideoPlaying = false;
    const st = latestStateRef.current;
    const dur = videoRef.current?.duration || st.videoDuration;
    if (dur > 0 && st.maxWatchedSeconds < dur * 0.85 && dur > 5) {
      setSkipWarning(
        `Skipping ahead detected (${Math.round((st.maxWatchedSeconds / dur) * 100)}% watched). Please watch the full video up to the end.`
      );
      return;
    }
    setSkipWarning(null);
    if (dur > 0) {
      st.videoDuration = dur;
      st.videoTimestamp = dur;
      setVideoDuration(dur);
      setVideoTimestamp(dur);
    }
    st.videoWatchedToEnd = true;
    setVideoWatchedToEnd(true);
  };

  // Direct HTML5 Audio playback tracking
  const handleAudioTimeUpdate = () => {
    if (!audioRef.current) return;
    const { currentTime, duration, paused } = audioRef.current;
    const now = Date.now();
    const st = latestStateRef.current;

    if (duration > 0 && duration !== st.audioDuration) {
      st.audioDuration = duration;
      setAudioDuration(duration);
    }
    if (!paused && lastAudioTickRef.current > 0) {
      const elapsedWall = (now - lastAudioTickRef.current) / 1000;
      const elapsedAudio = Math.abs(currentTime - st.audioTimestamp);
      if (elapsedWall <= 4 && elapsedAudio <= 4.5) {
        const nextWatched = st.audioWatchedSeconds + elapsedAudio;
        st.audioWatchedSeconds = nextWatched;
        setAudioWatchedSeconds(nextWatched);
      }
    }
    lastAudioTickRef.current = now;
    st.audioTimestamp = currentTime;
    setAudioTimestamp(currentTime);

    if (duration > 0 && (currentTime / duration >= 0.985 || duration - currentTime <= 1)) {
      if (st.audioWatchedSeconds >= duration * 0.85 || duration <= 5) {
        setSkipWarning(null);
        st.audioListenedToEnd = true;
        setAudioListenedToEnd(true);
      } else {
        setSkipWarning(
          `Audio reached the end, but only ${Math.round((st.audioWatchedSeconds / duration) * 100)}% was actively listened. Please listen to the full lecture without skipping ahead.`
        );
      }
    }
  };

  const handleAudioEnded = () => {
    setIsAudioPlaying(false);
    latestStateRef.current.isAudioPlaying = false;
    const st = latestStateRef.current;
    const dur = audioRef.current?.duration || st.audioDuration;
    if (dur > 0 && st.audioWatchedSeconds < dur * 0.85 && dur > 5) {
      setSkipWarning(
        `Skipping ahead detected (${Math.round((st.audioWatchedSeconds / dur) * 100)}% listened). Please listen to the audio lecture up to the end.`
      );
      return;
    }
    setSkipWarning(null);
    if (dur > 0) {
      st.audioDuration = dur;
      st.audioTimestamp = dur;
      setAudioDuration(dur);
      setAudioTimestamp(dur);
    }
    st.audioListenedToEnd = true;
    setAudioListenedToEnd(true);
  };

  // Keyboard Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        persistRef.current();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!media) return null;

  // Completion Gate Evaluation:
  // 1. Document: Must have opened + scrolled to end + studied for >= minimumRequiredSeconds (30m if >15 pages, 10m if <=15 pages)
  const isTimeRequirementMet = timeSpentSeconds >= pacing.minimumRequiredSeconds;
  const isScrollRequirementMet = hasScrolledToEnd;
  const isDocumentReadyToComplete = isScrollRequirementMet && isTimeRequirementMet;

  // 2. Video: Must have opened + watched video up to the end (or if non-API iframe without duration API, watched full expected duration)
  const isUsingFallbackVideoClock =
    isVideo &&
    parsed.type === 'video_embed' &&
    !ytApiConnected &&
    ((!isYouTubeEmbed && !isVimeoEmbed) || embedApiGraceElapsed);
  const isEmbedFallbackComplete =
    isUsingFallbackVideoClock && maxWatchedSeconds >= expectedMediaDurationSeconds;
  const isVideoReadyToComplete = videoWatchedToEnd || isEmbedFallbackComplete;

  // 3. Audio: Must have opened + listened up to the end
  const isAudioReadyToComplete = audioListenedToEnd;

  const isReadyToComplete = isVideo
    ? isVideoReadyToComplete
    : isAudio
    ? isAudioReadyToComplete
    : isDocumentReadyToComplete;

  // Synchronized Timer & Countdown equal to the exact video or audio length
  const rawDetectedMediaDuration = isVideo ? videoDuration : isAudio ? audioDuration : 0;
  const mediaTotalSeconds =
    rawDetectedMediaDuration > 0
      ? Math.round(rawDetectedMediaDuration)
      : configuredMediaDurationSeconds > 0
      ? configuredMediaDurationSeconds
      : isUsingFallbackVideoClock || isAudioIframeFallback
      ? 600
      : 0;

  const currentMediaPosition = isVideo
    ? videoDuration > 0
      ? videoTimestamp
      : maxWatchedSeconds
    : isAudio
    ? audioDuration > 0
      ? audioTimestamp
      : audioWatchedSeconds
    : 0;

  const mediaElapsedSeconds =
    mediaTotalSeconds > 0
      ? isReadyToComplete
        ? mediaTotalSeconds
        : Math.min(mediaTotalSeconds, Math.floor(Math.max(0, currentMediaPosition)))
      : Math.floor(Math.max(0, currentMediaPosition));

  const mediaCountdownSeconds =
    mediaTotalSeconds > 0
      ? isReadyToComplete || mediaTotalSeconds - currentMediaPosition <= 0.25
        ? 0
        : Math.max(0, mediaTotalSeconds - mediaElapsedSeconds)
      : 0;

  const handleVerifyCompletion = () => {
    if (!isReadyToComplete) return;

    const syncedTime =
      (isVideo || isAudio) && mediaTotalSeconds > 0
        ? Math.max(timeSpentSeconds, mediaTotalSeconds)
        : timeSpentSeconds;

    learningSessionTracker.saveMaterialProgress(userId, targetCourseId, {
      materialId: targetMaterialId,
      lessonId: targetLessonId,
      hasOpened: true,
      isCompleted: true,
      hasScrolledToEnd: !isVideo && !isAudio ? true : undefined,
      videoWatchedToEnd: isVideo ? true : undefined,
      audioListenedToEnd: isAudio ? true : undefined,
      timeSpentSeconds: syncedTime,
      completedAt: new Date().toISOString(),
    });

    setCompletionVerified(true);
    if (onMarkCompleted) {
      onMarkCompleted(targetMaterialId);
    }
  };

  const remainingDocSeconds = Math.max(0, pacing.minimumRequiredSeconds - timeSpentSeconds);
  const docTimeProgressPercent = Math.min(
    100,
    Math.round((timeSpentSeconds / pacing.minimumRequiredSeconds) * 100)
  );

  const videoProgressPercent = isVideoReadyToComplete
    ? 100
    : mediaTotalSeconds > 0
    ? Math.min(100, Math.round((mediaElapsedSeconds / mediaTotalSeconds) * 100))
    : 0;

  const audioProgressPercent = isAudioReadyToComplete
    ? 100
    : mediaTotalSeconds > 0
    ? Math.min(100, Math.round((mediaElapsedSeconds / mediaTotalSeconds) * 100))
    : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in"
    >
      <div
        className={`relative w-full bg-white border border-slate-200 rounded-2xl sm:rounded-3xl shadow-2xl flex flex-col overflow-hidden transition-all duration-200 ${
          isFullscreen
            ? 'h-full max-h-[99dvh] max-w-[99vw]'
            : 'max-h-[95dvh] max-w-5xl 2xl:max-w-7xl 3xl:max-w-[1600px] h-[93dvh] sm:h-[91dvh]'
        }`}
      >
        {/* Header Bar */}
        <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className={`p-2 rounded-xl flex items-center justify-center shrink-0 ${
                isVideo
                  ? 'bg-purple-50 text-purple-600 border border-purple-200'
                  : isAudio
                  ? 'bg-indigo-50 text-indigo-600 border border-indigo-200'
                  : 'bg-blue-50 text-blue-700 border border-blue-200'
              }`}
            >
              {isVideo ? <Video className="w-4 h-4" /> : isAudio ? <Volume2 className="w-4 h-4" /> : <FileText className="w-4 h-4" />}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-slate-200 text-slate-800">
                  {isVideo ? 'Video Lecture Room' : isAudio ? 'Audio Study Room' : 'In-App Study Reader'}
                </span>
                {(isVideo || isAudio) && mediaTotalSeconds > 0 && (
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold border flex items-center gap-1 ${
                      isVideo
                        ? 'bg-purple-50 text-purple-700 border-purple-200'
                        : 'bg-indigo-50 text-indigo-700 border-indigo-200'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    <span>
                      Length: {learningSessionTracker.formatTime(mediaTotalSeconds)} • Countdown:{' '}
                      {learningSessionTracker.formatTime(mediaCountdownSeconds)}
                    </span>
                  </span>
                )}
                {!isVideo && !isAudio && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                    <Clock className="w-3 h-3 text-blue-600" />
                    <span>
                      {pacing.pageCount} {pacing.pageCount === 1 ? 'Page' : 'Pages'} •{' '}
                      {pacing.pageCount > 15 ? 'Min 30m Study' : 'Min 10m Study'}
                    </span>
                  </span>
                )}
                {completionVerified && (
                  <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    Study Verified
                  </span>
                )}
              </div>
              <h3 className="font-bold text-sm sm:text-base text-slate-900 min-w-0 wrap-break-word mt-0.5">
                {media.title || 'Course Material'}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openInstructorFeedback('praise')}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 flex items-center gap-1 transition-colors cursor-pointer"
              title="Send Praise / Thumbs Up to Instructor"
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Praise 👍</span>
            </button>

            <button
              type="button"
              onClick={() => openInstructorFeedback('question')}
              className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-blue-600 hover:bg-blue-700 text-white flex items-center gap-1 transition-colors cursor-pointer shadow-xs"
              title="Ask this material's instructor a question"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ask Instructor</span>
            </button>

            {!isVideo && !isAudio && (
              <button
                type="button"
                onClick={() => setShowConsultantPlan(!showConsultantPlan)}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer ${
                  showConsultantPlan
                    ? 'bg-blue-50 text-blue-800 border-blue-200'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <GraduationCap className="w-3.5 h-3.5 text-blue-600" />
                <span className="hidden sm:inline">Consultant Guide</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setIsFullscreen(!isFullscreen)}
              className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer hidden sm:flex items-center justify-center"
              title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen Reader'}
            >
              {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                persistCurrentState();
                onClose();
              }}
              className="p-2 text-slate-400 hover:text-slate-800 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              title="Save Progress & Close Reader"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Resumed Journey Notification Toast */}
        {resumedBanner && (
          <div className="px-5 py-2 bg-indigo-50 border-b border-indigo-200 text-indigo-900 text-xs flex items-center justify-between gap-3 animate-in slide-in-from-top-1 shrink-0">
            <div className="flex items-center gap-2 min-w-0 wrap-break-word">
              <RotateCcw className="w-4 h-4 text-indigo-600 shrink-0" />
              <span className="min-w-0 wrap-break-word font-semibold">{resumedBanner}</span>
            </div>
            <button
              type="button"
              onClick={() => setResumedBanner(null)}
              className="text-indigo-400 hover:text-indigo-700 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Skip Warning Banner */}
        {skipWarning && (
          <div className="px-5 py-2.5 bg-rose-50 border-b border-rose-200 text-rose-900 text-xs flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
              <span className="font-medium">{skipWarning}</span>
            </div>
            <button
              type="button"
              onClick={() => setSkipWarning(null)}
              className="text-rose-500 hover:text-rose-800 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Live Telemetry & Study Progress Bar */}
        <div className="px-5 py-2.5 bg-white border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-4 text-xs flex-wrap">
            {/* Active Study Timer */}
            <div className="flex items-center gap-2">
              <div
                className={`w-7 h-7 rounded-lg flex items-center justify-center border shrink-0 ${
                  isVideo
                    ? 'bg-purple-50 text-purple-600 border-purple-200'
                    : isAudio
                    ? 'bg-indigo-50 text-indigo-600 border-indigo-200'
                    : 'bg-blue-50 text-blue-600 border-blue-200'
                }`}
              >
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {isVideo ? 'Video Timer (Matched to Length)' : isAudio ? 'Audio Timer (Matched to Length)' : 'Active Reading Time'}
                </div>
                <div className="font-mono font-bold text-slate-800">
                  {isVideo || isAudio ? (
                    <>
                      {learningSessionTracker.formatTime(mediaElapsedSeconds)}
                      <span className="text-slate-400 font-normal">
                        {' '}
                        / {mediaTotalSeconds > 0 ? learningSessionTracker.formatTime(mediaTotalSeconds) : 'Detecting length...'}
                      </span>
                    </>
                  ) : (
                    <>
                      {learningSessionTracker.formatTime(timeSpentSeconds)}
                      <span className="text-slate-400 font-normal">
                        {' '}
                        / {pacing.minimumRequiredMinutes}:00 min mandatory
                      </span>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Scroll / Playback Countdown */}
            {!isVideo && !isAudio ? (
              <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
                <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center border border-emerald-200 shrink-0">
                  <BookOpen className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Document Scroll Depth
                  </div>
                  <div className="font-mono font-bold text-slate-800 flex items-center gap-1.5">
                    <span>{scrollPercent}%</span>
                    {hasScrolledToEnd ? (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                        Scrolled to End ✓
                      </span>
                    ) : (
                      <span className="text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.2 rounded border border-amber-200">
                        Scroll to end required
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : isVideo ? (
              <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
                <div className="w-7 h-7 rounded-lg bg-purple-50 text-purple-600 flex items-center justify-center border border-purple-200 shrink-0">
                  <Video className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Countdown (Finishes with Video)
                  </div>
                  <div className="font-mono font-bold text-slate-800 flex items-center gap-1.5">
                    <span>
                      {mediaTotalSeconds > 0
                        ? learningSessionTracker.formatTime(mediaCountdownSeconds)
                        : '--:--'}
                    </span>
                    {isVideoReadyToComplete ? (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                        00:00 — Finished ✓
                      </span>
                    ) : (
                      <span className="text-[10px] text-purple-700 bg-purple-50 px-1.5 py-0.2 rounded border border-purple-200">
                        {isVideoPlaying ? 'Playing Lecture...' : 'Paused — Syncs with Video'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-center gap-2 pl-3 border-l border-slate-200">
                <div className="w-7 h-7 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center border border-indigo-200 shrink-0">
                  <Volume2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Countdown (Finishes with Audio)
                  </div>
                  <div className="font-mono font-bold text-slate-800 flex items-center gap-1.5">
                    <span>
                      {mediaTotalSeconds > 0
                        ? learningSessionTracker.formatTime(mediaCountdownSeconds)
                        : '--:--'}
                    </span>
                    {isAudioReadyToComplete ? (
                      <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200">
                        00:00 — Finished ✓
                      </span>
                    ) : (
                      <span className="text-[10px] text-indigo-700 bg-indigo-50 px-1.5 py-0.2 rounded border border-indigo-200">
                        {isAudioPlaying ? 'Listening...' : 'Paused — Syncs with Audio'}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Progress Bar */}
          <div className="flex items-center gap-3">
            <div className="w-44 bg-slate-100 rounded-full h-2 overflow-hidden border border-slate-200">
              <div
                className={`h-full transition-all duration-300 ${
                  isReadyToComplete ? 'bg-emerald-500' : isVideo ? 'bg-purple-600' : isAudio ? 'bg-indigo-600' : 'bg-blue-600'
                }`}
                style={{
                  width: `${
                    isVideo ? videoProgressPercent : isAudio ? audioProgressPercent : docTimeProgressPercent
                  }%`,
                }}
              />
            </div>
            <span className="text-[11px] font-mono font-semibold text-slate-500 shrink-0">
              {isVideo ? `${videoProgressPercent}% watched` : isAudio ? `${audioProgressPercent}% listened` : `${docTimeProgressPercent}% time`}
            </span>
          </div>
        </div>

        {/* Main Canvas */}
        <div className="flex-1 bg-slate-100 relative overflow-hidden flex flex-col">
          {isVideo ? (
            /* VIDEO LECTURE PLAYER */
            <div className="flex-1 bg-black flex flex-col justify-center items-center relative overflow-hidden">
              {parsed.type === 'video_direct' ? (
                <div className="w-full h-full flex flex-col">
                  <div className="flex-1 flex items-center justify-center overflow-hidden bg-black">
                    <video
                      ref={videoRef}
                      src={parsed.embedUrl}
                      controls
                      {...playerGuard(canDownload)}
                      className="max-w-full max-h-full"
                      onPlay={() => {
                        lastVideoTickRef.current = Date.now();
                        latestStateRef.current.isVideoPlaying = true;
                        setIsVideoPlaying(true);
                      }}
                      onPause={() => {
                        latestStateRef.current.isVideoPlaying = false;
                        setIsVideoPlaying(false);
                      }}
                      onTimeUpdate={handleVideoTimeUpdate}
                      onEnded={handleVideoEnded}
                      onLoadedMetadata={(e) => {
                        setLoading(false);
                        const dur = e.currentTarget.duration;
                        if (dur > 0) {
                          latestStateRef.current.videoDuration = dur;
                          setVideoDuration(dur);
                        }
                        if (videoTimestamp > 2 && videoTimestamp < dur - 2 && !seekedResumeRef.current) {
                          seekedResumeRef.current = true;
                          e.currentTarget.currentTime = videoTimestamp;
                        }
                      }}
                    />
                  </div>
                  <div className="px-5 py-2.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs text-slate-300 gap-3 flex-wrap">
                    <span className="flex items-center gap-2">
                      <Video className="w-4 h-4 text-purple-400 shrink-0" />
                      <span>
                        {isVideoReadyToComplete
                          ? 'Video watched completely up to the end (00:00 remaining). Click Mark Material Done below.'
                          : `Timer ${learningSessionTracker.formatTime(mediaElapsedSeconds)} / ${mediaTotalSeconds > 0 ? learningSessionTracker.formatTime(mediaTotalSeconds) : '--:--'} • Countdown ${mediaTotalSeconds > 0 ? learningSessionTracker.formatTime(mediaCountdownSeconds) : '--:--'} left`}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono text-purple-300">
                      Timer & Countdown Match Video Length
                    </span>
                  </div>
                </div>
              ) : (
                <div className="w-full h-full flex flex-col relative">
                  <div className="relative flex-1 min-h-0 flex">
                    {parsed.canEmbed && youtubeEmbedSrc ? (
                      <iframe
                        key={`media-yt-${targetMaterialId}-${playerReloadKey}`}
                        ref={ytIframeRef}
                        id="sportech-yt-player"
                        src={youtubeEmbedSrc}
                        title={media.title}
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                        onLoad={() => {
                          setLoading(false);
                          setYtIframeLoaded(true);
                          if (isYouTubeEmbed && ytIframeRef.current?.contentWindow) {
                            const targetOrigin = resolveTrustedEmbedTargetOrigin(youtubeEmbedSrc) || 'https://www.youtube.com';
                            ytIframeRef.current.contentWindow.postMessage(
                              JSON.stringify({ event: 'listening', id: 'sportech-yt-player' }),
                              targetOrigin
                            );
                          }
                        }}
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center text-white bg-slate-950 space-y-2">
                        <AlertCircle className="w-8 h-8 text-amber-400" />
                        <h4 className="text-sm font-bold text-white">Video Preview Restricted</h4>
                        <p className="text-xs text-slate-300 max-w-md">
                          This video link did not pass safe embed verification and cannot be loaded inside the frame.
                        </p>
                      </div>
                    )}
                    {ytEmbedError && (
                      <div className="absolute inset-0 bg-slate-950/92 flex items-center justify-center p-6 z-10">
                        <div className="max-w-md text-center space-y-3 text-white">
                          <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
                          <p className="text-xs text-slate-200 leading-relaxed">{ytEmbedError}</p>
                          <div className="flex items-center justify-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setYtEmbedError(null);
                                setYtIframeLoaded(false);
                                setPlayerReloadKey((k) => k + 1);
                              }}
                              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <RotateCw className="w-3.5 h-3.5" />
                              <span>Reload Player</span>
                            </button>
                            {sanitizeSafeHref(media.url) && (
                              <a
                                href={sanitizeSafeHref(media.url)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                              >
                                <span>Watch on YouTube</span>
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="px-5 py-2.5 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-xs text-slate-300 gap-3 flex-wrap">
                    <span className="flex items-center gap-2">
                      <Video className="w-4 h-4 text-purple-400 shrink-0" />
                      <span>
                        {isVideoReadyToComplete
                          ? 'Video watched completely up to the end (00:00 remaining). You may now verify completion below.'
                          : mediaTotalSeconds > 0
                          ? `Timer ${learningSessionTracker.formatTime(mediaElapsedSeconds)} / ${learningSessionTracker.formatTime(mediaTotalSeconds)} • Countdown ${learningSessionTracker.formatTime(mediaCountdownSeconds)} left`
                          : 'Connecting player & reading exact video length...'}
                      </span>
                    </span>
                    <span className="text-[10px] font-mono text-slate-400 hidden sm:inline">
                      Auto-Resume & Countdown Synced
                    </span>
                  </div>
                </div>
              )}
            </div>
          ) : isAudio ? (
            /* AUDIO LECTURE STUDY PLAYER */
            <div className="flex-1 bg-slate-950 flex flex-col items-center justify-center p-6 sm:p-10 space-y-6 text-white">
              <div className="w-24 h-24 rounded-full bg-indigo-600/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300 shadow-lg">
                <Volume2 className={`w-10 h-10 ${isAudioPlaying ? 'animate-pulse' : ''}`} />
              </div>
              <div className="text-center max-w-lg space-y-2">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                  Audio Study Session
                </span>
                <h4 className="text-lg sm:text-xl font-bold text-white">{media.title}</h4>
                {media.description && (
                  <p className="text-xs text-slate-300 leading-relaxed">{media.description}</p>
                )}
              </div>

              {/* Synchronized Audio Length Timer & Countdown Card */}
              <div className="w-full max-w-lg grid grid-cols-2 gap-3 bg-slate-900/90 border border-indigo-500/30 rounded-2xl p-3.5">
                <div className="text-left">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-slate-400">
                    Audio Timer
                  </div>
                  <div className="font-mono text-base font-bold text-white mt-0.5">
                    {learningSessionTracker.formatTime(mediaElapsedSeconds)}{' '}
                    <span className="text-xs text-slate-400 font-normal">
                      / {mediaTotalSeconds > 0 ? learningSessionTracker.formatTime(mediaTotalSeconds) : '--:--'}
                    </span>
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] uppercase tracking-wider font-bold text-indigo-300">
                    Countdown (Matches Length)
                  </div>
                  <div className="font-mono text-base font-bold text-emerald-400 mt-0.5">
                    {mediaTotalSeconds > 0 ? learningSessionTracker.formatTime(mediaCountdownSeconds) : '--:--'}
                  </div>
                </div>
              </div>

              {isAudioIframeFallback && parsed.embedUrl ? (
                <div className="w-full max-w-lg h-32 rounded-xl overflow-hidden border border-slate-700 bg-slate-900">
                  <iframe
                    src={parsed.embedUrl}
                    title={media.title}
                    className="w-full h-full border-0"
                    allow="autoplay"
                  />
                </div>
              ) : (
                <audio
                  ref={audioRef}
                  src={parsed.embedUrl || media.url}
                  controls
                  {...playerGuard(canDownload)}
                  className="w-full max-w-lg"
                  onPlay={() => {
                    lastAudioTickRef.current = Date.now();
                    latestStateRef.current.isAudioPlaying = true;
                    setIsAudioPlaying(true);
                  }}
                  onPause={() => {
                    latestStateRef.current.isAudioPlaying = false;
                    setIsAudioPlaying(false);
                  }}
                  onTimeUpdate={handleAudioTimeUpdate}
                  onEnded={handleAudioEnded}
                  onError={() => {
                    latestStateRef.current.audioFallbackActive = true;
                    setAudioFallbackActive(true);
                  }}
                  onLoadedMetadata={(e) => {
                    setLoading(false);
                    const dur = e.currentTarget.duration;
                    if (dur > 0) {
                      latestStateRef.current.audioDuration = dur;
                      setAudioDuration(dur);
                    }
                    if (audioTimestamp > 2 && audioTimestamp < dur - 2 && !seekedResumeRef.current) {
                      seekedResumeRef.current = true;
                      e.currentTarget.currentTime = audioTimestamp;
                    }
                  }}
                />
              )}
              <p className="text-[11px] text-slate-400 text-center max-w-md">
                The timer and countdown match the exact length of this audio lecture and finish at 00:00 together when playback completes. Your timestamp is saved automatically if you pause or close.
              </p>
            </div>
          ) : (
            /* SCROLL-TRACKED DOCUMENT & INSTRUCTIONAL TEXT READER */
            <div
              ref={scrollContainerRef}
              onScroll={handleScroll}
              className="flex-1 overflow-y-auto p-6 sm:p-10 bg-white space-y-6 max-w-4xl mx-auto w-full shadow-xs"
            >
              {/* Document Title & Metadata */}
              <div className="space-y-2 border-b border-slate-200 pb-5">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                    Study Document
                  </span>
                  <span className="text-xs text-slate-600 font-semibold font-mono bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                    {pacing.pageCount} {pacing.pageCount === 1 ? 'Page' : 'Pages'} • ~{pacing.wordCount} Words
                  </span>
                  <span className="text-xs text-indigo-700 font-semibold bg-indigo-50 px-2.5 py-0.5 rounded-full border border-indigo-200">
                    {pacing.studyIntensity}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold text-slate-900">
                  {media.title}
                </h1>
                {media.description && (
                  <p className="text-xs sm:text-sm text-slate-600 leading-relaxed font-medium">
                    {media.description}
                  </p>
                )}
              </div>

              {/* Professional Educational Consultant Pacing Card */}
              {showConsultantPlan && (
                <div className="p-4 sm:p-5 rounded-2xl bg-linear-to-br from-blue-50 via-indigo-50/60 to-white border border-blue-200 space-y-3 shadow-2xs">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                        <GraduationCap className="w-5 h-5" />
                      </div>
                      <div>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 block">
                          Educational Consultant Pacing Plan
                        </span>
                        <h4 className="font-bold text-slate-900 text-xs sm:text-sm">
                          Mandatory Minimum: {pacing.minimumRequiredMinutes} Mins • Recommended Total: {pacing.recommendedMinutes} Mins
                        </h4>
                      </div>
                    </div>
                    <span className="text-[10px] font-mono font-semibold text-blue-800 bg-white px-2 py-1 rounded-lg border border-blue-200 shrink-0">
                      {pacing.pageCount > 15 ? '> 15 Pages Rule (30m Min)' : '≤ 15 Pages Rule (10m Min)'}
                    </span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">
                    {pacing.consultantGuidance}
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1">
                    {pacing.studyCheckpoints.map((cp, idx) => (
                      <div
                        key={idx}
                        className="p-2.5 rounded-xl bg-white/90 border border-blue-100 text-[11px] text-slate-700 leading-snug"
                      >
                        <span className="font-bold text-blue-700 block text-[10px] mb-0.5">
                          Step {idx + 1}
                        </span>
                        {cp}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* In-App PDF / Office Document Embed */}
              {(isPdfOrDoc || parsed.type === 'iframe_web') && (
                parsed.canEmbed && effectiveDocEmbedUrl ? (
                  <div className="rounded-2xl overflow-hidden border border-slate-200 bg-slate-50 h-[560px] relative shadow-inner">
                    {loading && (
                      <div className="absolute inset-0 flex items-center justify-center bg-slate-100/80 z-10 text-slate-600 gap-2 text-xs">
                        <Sparkles className="w-4 h-4 animate-pulse text-blue-600" />
                        <span>Rendering document inside study room...</span>
                      </div>
                    )}
                    <iframe
                      src={docFrameUrl}
                      title={media.title}
                      className="w-full h-full border-0"
                      referrerPolicy="strict-origin-when-cross-origin"
                      {...(!effectiveDocEmbedUrl.startsWith('blob:')
                        ? {
                            sandbox:
                              parsed.type === 'iframe_web' && parsed.platform !== 'google_forms'
                                ? `allow-scripts allow-forms${popups}`
                                : `allow-scripts allow-same-origin allow-forms${popups}`,
                          }
                        : {})}
                      onLoad={() => setLoading(false)}
                      onError={() => {
                        setLoading(false);
                        setIframeError(true);
                      }}
                    />
                    {iframeError && (
                      <div className="absolute inset-0 bg-slate-900/90 flex flex-col items-center justify-center text-center p-6 text-white space-y-2">
                        <AlertCircle className="w-8 h-8 text-amber-400" />
                        <h4 className="text-sm font-bold text-white">Embedded Preview Notice</h4>
                        <p className="text-xs text-slate-300 max-w-md">
                          Review the complete instructional notes and curriculum directives below, then scroll to the bottom landmark to verify completion.
                        </p>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-6 flex flex-col items-center justify-center text-center space-y-2">
                    <AlertCircle className="w-7 h-7 text-amber-600" />
                    <h4 className="text-sm font-bold text-slate-900">Inline Document Frame Restricted</h4>
                    <p className="text-xs text-slate-600 max-w-lg">
                      {!parsed.canEmbed
                        ? 'This file format or URL is blocked from active HTML/script framing for your protection. Read the curriculum directives below or use an authorized document download where provided.'
                        : 'Preparing secure document preview...'}
                    </p>
                  </div>
                )
              )}

              {/* Instructional Text & Reading Body */}
              <div className="space-y-4 text-slate-800 leading-relaxed text-sm sm:text-base">
                {media.content ? (
                  <div className="p-6 sm:p-8 rounded-2xl bg-slate-50/70 border border-slate-200 whitespace-pre-line font-sans text-sm leading-loose text-slate-800">
                    {media.content}
                  </div>
                ) : (
                  <div className="p-6 sm:p-8 rounded-2xl bg-blue-50/40 border border-blue-200 text-xs sm:text-sm text-slate-700 space-y-4">
                    <h4 className="font-bold text-blue-950 text-sm">
                      Curriculum Instructional Guide & Comprehension Notes
                    </h4>
                    <p className="leading-relaxed">
                      {media.description ||
                        'This document outlines essential theoretical principles, operational standards, and applied scenarios required for competency in this module. Study every section carefully and connect the material to practical decision-making.'}
                    </p>
                    <div className="p-4 bg-white rounded-xl border border-blue-100 text-xs text-slate-600 space-y-2">
                      <div className="font-bold text-slate-800">Active Reading Directives ({pacing.pageCount} Pages):</div>
                      <ul className="list-disc pl-5 space-y-1.5">
                        <li>Read through the entire document above and review all headings, definitions, and diagrams.</li>
                        <li>Pace your session using our Educational Consultant standard: {pacing.readingPaceLabel}.</li>
                        <li>Mandatory reading minimum for {pacing.pageCount} pages: <strong>{pacing.minimumRequiredMinutes} minutes</strong> (Recommended: {pacing.recommendedMinutes} minutes).</li>
                        <li>Your scroll position and reading timer are continuously saved so you can close and resume later from this exact line.</li>
                      </ul>
                    </div>
                  </div>
                )}
              </div>

              {/* Generous Reflection Block to Ensure Genuine Scroll to Bottom */}
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs text-slate-600">
                <div className="font-bold text-slate-800 uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-blue-600" />
                  <span>Post-Reading Synthesis Checklist</span>
                </div>
                <p className="leading-relaxed">
                  Before marking this material complete, confirm that you can articulate the central principles covered across these {pacing.pageCount} pages, apply the practical rules to match or engineering scenarios, and complete any accompanying module quizzes or assignments.
                </p>
              </div>

              {/* End of Document Landmark */}
              <div className="pt-8 pb-6 border-t-2 border-dashed border-emerald-200 flex flex-col items-center justify-center text-center space-y-2 bg-emerald-50/40 rounded-2xl p-6">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center font-bold ${
                  hasScrolledToEnd ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'
                }`}>
                  <Check className="w-5 h-5" />
                </div>
                <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                  End of Document Reached
                </div>
                <p className="text-[11px] text-slate-600 max-w-md">
                  Scroll requirement satisfied! Once your minimum {pacing.minimumRequiredMinutes}-minute reading timer completes, the button below will unlock.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Footer Verification Gate */}
        <div className="p-4 sm:p-5 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-4 shrink-0">
          {/* Requirement Status Indicators */}
          <div className="flex items-center gap-4 text-xs flex-wrap">
            {!isVideo && !isAudio ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      isScrollRequirementMet
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {isScrollRequirementMet ? '✓' : '1'}
                  </span>
                  <span className={isScrollRequirementMet ? 'text-emerald-800 font-semibold' : 'text-slate-600'}>
                    Scrolled to End {isScrollRequirementMet ? '(Done)' : `(${scrollPercent}%)`}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                      isTimeRequirementMet
                        ? 'bg-emerald-100 text-emerald-700'
                        : 'bg-amber-100 text-amber-700'
                    }`}
                  >
                    {isTimeRequirementMet ? '✓' : '2'}
                  </span>
                  <span className={isTimeRequirementMet ? 'text-emerald-800 font-semibold' : 'text-slate-600'}>
                    {isTimeRequirementMet
                      ? `Min Study Time Met (${pacing.minimumRequiredMinutes}m)`
                      : `${learningSessionTracker.formatTime(remainingDocSeconds)} Reading Time Left`}
                  </span>
                </div>
              </>
            ) : isVideo ? (
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    isVideoReadyToComplete
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-purple-100 text-purple-700'
                  }`}
                >
                  {isVideoReadyToComplete ? '✓' : '1'}
                </span>
                <span className={isVideoReadyToComplete ? 'text-emerald-800 font-semibold' : 'text-slate-600'}>
                  {isVideoReadyToComplete
                    ? 'Video Watched Up to the End (00:00 Left — Verified)'
                    : mediaTotalSeconds > 0
                    ? `Countdown: ${learningSessionTracker.formatTime(mediaCountdownSeconds)} left (${learningSessionTracker.formatTime(mediaTotalSeconds)} video length)`
                    : 'Watch video continuously up to the end to unlock completion'}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5">
                <span
                  className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    isAudioReadyToComplete
                      ? 'bg-emerald-100 text-emerald-700'
                      : 'bg-indigo-100 text-indigo-700'
                  }`}
                >
                  {isAudioReadyToComplete ? '✓' : '1'}
                </span>
                <span className={isAudioReadyToComplete ? 'text-emerald-800 font-semibold' : 'text-slate-600'}>
                  {isAudioReadyToComplete
                    ? 'Audio Listened Up to the End (00:00 Left — Verified)'
                    : mediaTotalSeconds > 0
                    ? `Countdown: ${learningSessionTracker.formatTime(mediaCountdownSeconds)} left (${learningSessionTracker.formatTime(mediaTotalSeconds)} audio length)`
                    : 'Listen to audio lecture up to the end to unlock completion'}
                </span>
              </div>
            )}
          </div>

          {/* Action Buttons */}
          <div className="flex items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              onClick={() => {
                persistCurrentState();
                onClose();
              }}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-200 font-semibold text-xs transition-colors cursor-pointer"
            >
              Pause & Save Position
            </button>

            <button
              type="button"
              onClick={handleVerifyCompletion}
              disabled={!isReadyToComplete || completionVerified}
              className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl font-semibold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-all shadow-xs ${
                completionVerified
                  ? 'bg-emerald-600 text-white cursor-default'
                  : isReadyToComplete
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer ring-2 ring-emerald-400 ring-offset-1'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
              }`}
            >
              {completionVerified ? (
                <>
                  <CheckCircle2 className="w-4 h-4 text-white" />
                  <span>Material Marked Done</span>
                </>
              ) : !isReadyToComplete ? (
                <>
                  <Lock className="w-4 h-4" />
                  <span>
                    {isVideo
                      ? mediaTotalSeconds > 0
                        ? `Watch Video (${learningSessionTracker.formatTime(mediaCountdownSeconds)} Left)`
                        : 'Watch Video to End First'
                      : isAudio
                      ? mediaTotalSeconds > 0
                        ? `Listen Audio (${learningSessionTracker.formatTime(mediaCountdownSeconds)} Left)`
                        : 'Listen to Audio End First'
                      : !isScrollRequirementMet
                      ? 'Scroll to End of Document First'
                      : `Read ${learningSessionTracker.formatTime(remainingDocSeconds)} More to Unlock`}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Mark Material Done</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* In-Study Ask Instructor / Praise Topic Modal */}
      <StudentInstructorFeedbackModal
        target={feedbackTarget}
        onClose={() => setFeedbackTarget(null)}
        currentUser={
          currentUser ||
          (userId && userId !== 'learner'
            ? { uid: userId, displayName: 'Learner', email: '' }
            : null)
        }
        onInteractionCreated={onInteractionCreated}
      />
    </div>
  );
};
