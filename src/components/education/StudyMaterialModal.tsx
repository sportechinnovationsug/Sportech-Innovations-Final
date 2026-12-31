import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  X,
  BookOpen,
  FileText,
  Video,
  Headphones,
  Layers,
  ArrowRight,
  Clock,
  Lock,
  CheckCircle2,
  Check,
  RotateCcw,
  GraduationCap,
  AlertCircle,
  Volume2,
  ThumbsUp,
  MessageSquare,
  ExternalLink,
  RotateCw,
} from 'lucide-react';
import { Course, CourseInteraction, LearningMaterial, Lesson } from '../../types';
import {
  calculateEducationalPacing,
  learningSessionTracker,
  parseDurationToSeconds,
} from '../../utils/learningSessionTracker';
import { parseEmbeddableMedia } from '../../utils/mediaEmbed';
import { educationService } from '../../services/educationService';
import {
  isTrustedVimeoOrigin,
  isTrustedYouTubeOrigin,
  notifyPopupError,
  resolveTrustedEmbedTargetOrigin,
  sanitizeSafeHref,
} from '../../utils/safeHelpers';
import {
  collectAvailableUnitInstructors,
  resolveTargetInstructor,
} from '../../utils/instructorResolver';
import {
  InteractionTargetContext,
  StudentInstructorFeedbackModal,
} from './StudentInstructorFeedbackPanel';
import { playerGuard, useContentDownloads, usePrintGuard } from '../../hooks/useContentDownloads';

interface StudyMaterialModalProps {
  material: LearningMaterial | null;
  isOpen: boolean;
  onClose: () => void;
  onEnterStudyRoom?: (courseId: string, lessonId?: string) => void;
  userId?: string;
  currentUser?: {
    uid: string;
    displayName?: string | null;
    email?: string | null;
  } | null;
  lesson?: Lesson | null;
  course?: Course | null;
  onMarkCompleted?: (materialId: string) => void;
  onInteractionCreated?: (created: CourseInteraction) => void;
  isAlreadyCompleted?: boolean;
}

export const StudyMaterialModal: React.FC<StudyMaterialModalProps> = ({
  material,
  isOpen,
  onClose,
  onEnterStudyRoom,
  userId = 'learner',
  currentUser = null,
  lesson = null,
  course = null,
  onMarkCompleted,
  onInteractionCreated,
  isAlreadyCompleted = false,
}) => {
  const [copiedLink, setCopiedLink] = useState<string | null>(null);
  const canDownload = useContentDownloads();
  usePrintGuard(isOpen && !canDownload);
  const [resumedBanner, setResumedBanner] = useState<string | null>(null);
  const [scrollPercent, setScrollPercent] = useState<number>(0);
  const [hasScrolledToEnd, setHasScrolledToEnd] = useState<boolean>(false);
  const [timeSpentSeconds, setTimeSpentSeconds] = useState<number>(0);

  // Video & Audio completion state
  const [videoTimestamp, setVideoTimestamp] = useState<number>(0);
  const [videoDuration, setVideoDuration] = useState<number>(0);
  const [maxWatchedSeconds, setMaxWatchedSeconds] = useState<number>(0);
  const [videoWatchedToEnd, setVideoWatchedToEnd] = useState<boolean>(false);
  const [isVideoPlaying, setIsVideoPlaying] = useState<boolean>(false);
  const [ytApiConnected, setYtApiConnected] = useState<boolean>(false);
  const [ytIframeLoaded, setYtIframeLoaded] = useState<boolean>(false);
  const [ytEmbedError, setYtEmbedError] = useState<string | null>(null);
  const [playerReloadKey, setPlayerReloadKey] = useState<number>(0);
  const [embedApiGraceElapsed, setEmbedApiGraceElapsed] = useState<boolean>(false);

  const [audioTimestamp, setAudioTimestamp] = useState<number>(0);
  const [audioDuration, setAudioDuration] = useState<number>(0);
  const [audioWatchedSeconds, setAudioWatchedSeconds] = useState<number>(0);
  const [audioListenedToEnd, setAudioListenedToEnd] = useState<boolean>(false);
  const [isAudioPlaying, setIsAudioPlaying] = useState<boolean>(false);
  const [audioFallbackActive, setAudioFallbackActive] = useState<boolean>(false);

  const [skipWarning, setSkipWarning] = useState<string | null>(null);
  const [completionVerified, setCompletionVerified] = useState<boolean>(isAlreadyCompleted);
  const [feedbackTarget, setFeedbackTarget] = useState<InteractionTargetContext | null>(null);

  const openFeedback = (initialMode: 'question' | 'praise') => {
    if (!material) return;
    const resolved = resolveTargetInstructor({ material, lesson, course });
    const available = collectAvailableUnitInstructors({ material, lesson, course });
    setFeedbackTarget({
      courseId: material.courseId,
      courseTitle: material.courseTitle || course?.title || 'Enrolled Course',
      serviceId: material.serviceId || course?.serviceId || 'code-academy',
      lessonId: material.lessonId || lesson?.id || 'unit_general',
      lessonTitle: material.lessonTitle || lesson?.title || 'Module',
      topicId: material.topicId,
      topicTitle: material.topicTitle,
      materialId: material.id,
      materialTitle: material.title,
      materialType: material.type,
      instructorId: resolved.instructorId,
      instructorName: resolved.instructorName,
      instructorEmail: resolved.instructorEmail,
      instructorRole: resolved.instructorRole,
      availableInstructors: available,
      unitTopics: lesson?.topics || [],
      initialMode,
    });
  };

  const scrollBodyRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const lastVideoTickRef = useRef<number>(0);
  const lastAudioTickRef = useRef<number>(0);
  const seekedResumeRef = useRef<boolean>(false);

  const parsedMedia = useMemo(() => {
    if (!material?.mediaUrl) return { type: 'unknown', embedUrl: '', platform: undefined };
    return parseEmbeddableMedia(material.mediaUrl, material.type);
  }, [material?.mediaUrl, material?.type]);

  const isAudio = material?.type === 'audio' || parsedMedia.type === 'audio';
  const isVideo = !isAudio && (material?.type === 'video' || parsedMedia.type === 'video_embed' || parsedMedia.type === 'video_direct');
  const isYouTubeEmbed =
    isVideo &&
    parsedMedia.type === 'video_embed' &&
    (parsedMedia.platform === 'youtube' ||
      parsedMedia.embedUrl.includes('youtube.com') ||
      parsedMedia.embedUrl.includes('youtube-nocookie.com'));
  const isVimeoEmbed =
    isVideo &&
    parsedMedia.type === 'video_embed' &&
    (parsedMedia.platform === 'vimeo' || parsedMedia.embedUrl.includes('vimeo.com'));
  const isAudioIframeFallback =
    isAudio && (parsedMedia.platform === 'google_drive' || audioFallbackActive);

  const pacing = useMemo(() => {
    if (!material) {
      return calculateEducationalPacing('', 1, '');
    }
    return calculateEducationalPacing(material.content, material.pageCount, material.description);
  }, [material]);

  const configuredMediaDuration = useMemo(
    () => parseDurationToSeconds(material?.duration),
    [material?.duration]
  );

  const expectedMediaDuration = useMemo(() => {
    if (isVideo && videoDuration > 0) return Math.round(videoDuration);
    if (isAudio && audioDuration > 0) return Math.round(audioDuration);
    if (configuredMediaDuration > 0) return configuredMediaDuration;
    return 600;
  }, [isVideo, isAudio, videoDuration, audioDuration, configuredMediaDuration]);

  const stateRef = useRef({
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
    embedApiGraceElapsed: false,
    audioTimestamp: 0,
    audioDuration: 0,
    audioWatchedSeconds: 0,
    audioListenedToEnd: false,
    isAudioPlaying: false,
    audioFallbackActive: false,
    expectedMediaDuration: 600,
  });

  stateRef.current = {
    timeSpentSeconds,
    scrollPercent,
    scrollTop: scrollBodyRef.current?.scrollTop || stateRef.current.scrollTop,
    hasScrolledToEnd,
    videoTimestamp,
    videoDuration,
    maxWatchedSeconds,
    videoWatchedToEnd,
    isVideoPlaying,
    ytApiConnected,
    embedApiGraceElapsed,
    audioTimestamp,
    audioDuration,
    audioWatchedSeconds,
    audioListenedToEnd,
    isAudioPlaying,
    audioFallbackActive,
    expectedMediaDuration,
  };

  // Load saved study session on open
  useEffect(() => {
    if (!isOpen || !material) return;

    seekedResumeRef.current = false;
    setSkipWarning(null);
    setYtApiConnected(false);
    setYtIframeLoaded(false);
    setYtEmbedError(null);
    setIsVideoPlaying(false);
    setIsAudioPlaying(false);
    setAudioFallbackActive(false);
    setEmbedApiGraceElapsed(false);

    const saved = learningSessionTracker.getMaterialProgress(
      userId,
      material.courseId,
      material.id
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

    learningSessionTracker.saveMaterialProgress(userId, material.courseId, {
      materialId: material.id,
      lessonId: material.lessonId || '',
      hasOpened: true,
      materialTitle: material.title,
    });

    learningSessionTracker.saveLastPosition(userId, {
      courseId: material.courseId,
      courseTitle: material.courseTitle,
      serviceId: material.serviceId,
      lessonId: material.lessonId || '',
      lessonTitle: material.lessonTitle,
      materialId: material.id,
      materialTitle: material.title,
      materialType: material.type,
      scrollPercent: saved.scrollPercent,
      videoTimestamp: isAudio ? saved.audioTimestamp : saved.videoTimestamp,
      timeSpentSeconds: saved.timeSpentSeconds,
    });

    if (userId && userId !== 'learner' && material.courseId && material.lessonId) {
      educationService.saveLearnerJourneySession(userId, {
        courseId: material.courseId,
        courseTitle: material.courseTitle,
        serviceId: material.serviceId,
        lessonId: material.lessonId,
        lessonTitle: material.lessonTitle,
        materialId: material.id,
        materialTitle: material.title,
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
      const timer = setTimeout(() => setResumedBanner(null), 6000);
      return () => clearTimeout(timer);
    }
  }, [isOpen, material?.id, userId, isAlreadyCompleted, isVideo, isAudio]);

  // Allow 3s grace for YT/Vimeo API connection before enabling fallback timer
  useEffect(() => {
    if (!isOpen || !material || !isVideo || parsedMedia.type !== 'video_embed') return;
    if (!isYouTubeEmbed && !isVimeoEmbed) {
      setEmbedApiGraceElapsed(true);
      return;
    }
    const t = setTimeout(() => setEmbedApiGraceElapsed(true), 3000);
    return () => clearTimeout(t);
  }, [isOpen, material?.id, isVideo, parsedMedia.type, isYouTubeEmbed, isVimeoEmbed]);

  // Restore scroll position
  useEffect(() => {
    if (!isOpen || !material || isVideo || isAudio || !scrollBodyRef.current) return;
    const saved = learningSessionTracker.getMaterialProgress(userId, material.courseId, material.id);
    if (saved.scrollTop && saved.scrollTop > 0) {
      const t = setTimeout(() => {
        if (scrollBodyRef.current) scrollBodyRef.current.scrollTop = saved.scrollTop;
      }, 150);
      return () => clearTimeout(t);
    }
  }, [isOpen, material?.id, userId, isVideo, isAudio]);

  const persistSession = () => {
    if (!material) return;
    const st = stateRef.current;
    learningSessionTracker.saveMaterialProgress(userId, material.courseId, {
      materialId: material.id,
      lessonId: material.lessonId || '',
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
      courseId: material.courseId,
      courseTitle: material.courseTitle,
      serviceId: material.serviceId,
      lessonId: material.lessonId || '',
      lessonTitle: material.lessonTitle,
      materialId: material.id,
      materialTitle: material.title,
      materialType: material.type,
      scrollPercent: st.scrollPercent,
      videoTimestamp: isAudio ? st.audioTimestamp : st.videoTimestamp,
      timeSpentSeconds: st.timeSpentSeconds,
    });
  };

  const persistRef = useRef<() => void>(() => {});
  persistRef.current = persistSession;

  // Active 1s study timer (synced with active playback for videos & audios)
  useEffect(() => {
    if (!isOpen || !material) return;

    const interval = setInterval(() => {
      if (document.visibilityState === 'hidden') return;

      const st = stateRef.current;
      const isNativeOrApiMedia =
        (isVideo && (parsedMedia.type === 'video_direct' || st.ytApiConnected)) ||
        (isAudio && !st.audioFallbackActive && parsedMedia.platform !== 'google_drive');

      const isFallbackVideoEmbed =
        isVideo &&
        parsedMedia.type === 'video_embed' &&
        !st.ytApiConnected &&
        ((!isYouTubeEmbed && !isVimeoEmbed) || st.embedApiGraceElapsed);

      const isFallbackAudioEmbed =
        isAudio && (st.audioFallbackActive || parsedMedia.platform === 'google_drive');

      let nextTime = st.timeSpentSeconds;
      if (!isVideo && !isAudio) {
        nextTime = st.timeSpentSeconds + 1;
        st.timeSpentSeconds = nextTime;
        setTimeSpentSeconds(nextTime);
      } else if (isNativeOrApiMedia) {
        if ((isVideo && st.isVideoPlaying) || (isAudio && st.isAudioPlaying)) {
          nextTime = st.timeSpentSeconds + 1;
          st.timeSpentSeconds = nextTime;
          setTimeSpentSeconds(nextTime);
        }
      } else if (isFallbackVideoEmbed) {
        if (!st.videoWatchedToEnd) {
          const targetDur = st.expectedMediaDuration;
          const nextWatched = Math.min(targetDur, st.maxWatchedSeconds + 1);
          st.maxWatchedSeconds = nextWatched;
          st.videoTimestamp = nextWatched;
          st.timeSpentSeconds = nextWatched;
          setMaxWatchedSeconds(nextWatched);
          setVideoTimestamp(nextWatched);
          setTimeSpentSeconds(nextWatched);
          setIsVideoPlaying(nextWatched < targetDur);
          if (nextWatched >= targetDur) {
            st.videoWatchedToEnd = true;
            setVideoWatchedToEnd(true);
            setIsVideoPlaying(false);
          }
          nextTime = nextWatched;
        }
      } else if (isFallbackAudioEmbed) {
        if (!st.audioListenedToEnd) {
          const targetDur = st.expectedMediaDuration;
          const nextListened = Math.min(targetDur, st.audioWatchedSeconds + 1);
          st.audioWatchedSeconds = nextListened;
          st.audioTimestamp = nextListened;
          st.timeSpentSeconds = nextListened;
          setAudioWatchedSeconds(nextListened);
          setAudioTimestamp(nextListened);
          setTimeSpentSeconds(nextListened);
          setIsAudioPlaying(nextListened < targetDur);
          if (nextListened >= targetDur) {
            st.audioListenedToEnd = true;
            setAudioListenedToEnd(true);
            setIsAudioPlaying(false);
          }
          nextTime = nextListened;
        }
      }

      if (nextTime > 0 && nextTime % 5 === 0) {
        learningSessionTracker.saveMaterialProgress(userId, material.courseId, {
          materialId: material.id,
          lessonId: material.lessonId || '',
          hasOpened: true,
          timeSpentSeconds: nextTime,
          scrollPercent: st.scrollPercent,
          scrollTop: scrollBodyRef.current?.scrollTop || st.scrollTop,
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
      }
    }, 1000);

    return () => {
      clearInterval(interval);
      persistRef.current();
    };
  }, [isOpen, material?.id, userId, isVideo, isAudio, parsedMedia.type, parsedMedia.platform, isYouTubeEmbed, isVimeoEmbed]);

  // Ensure reliable YouTube listening handshake after iframe loads
  useEffect(() => {
    if (!isOpen || !isYouTubeEmbed || !ytIframeLoaded || ytApiConnected) return;
    let attempts = 0;
    const ytTargetOrigin = resolveTrustedEmbedTargetOrigin(parsedMedia.embedUrl) || 'https://www.youtube.com';
    const sendListening = () => {
      if (ytIframeRef.current?.contentWindow && !stateRef.current.ytApiConnected) {
        ytIframeRef.current.contentWindow.postMessage(
          JSON.stringify({ event: 'listening', id: 'study-modal-yt-player' }),
          ytTargetOrigin
        );
      }
    };
    sendListening();
    const retryInterval = setInterval(() => {
      attempts += 1;
      if (stateRef.current.ytApiConnected || attempts >= 10) {
        clearInterval(retryInterval);
        return;
      }
      sendListening();
    }, 500);
    return () => clearInterval(retryInterval);
  }, [isOpen, isYouTubeEmbed, material?.id, parsedMedia.embedUrl, ytIframeLoaded, ytApiConnected, playerReloadKey]);

  // Listen to YouTube & Vimeo postMessage telemetry
  useEffect(() => {
    if (!isOpen || (!isYouTubeEmbed && !isVimeoEmbed)) return;
    const ytTargetOrigin = resolveTrustedEmbedTargetOrigin(parsedMedia.embedUrl) || 'https://www.youtube.com';
    const vimeoTargetOrigin = resolveTrustedEmbedTargetOrigin(parsedMedia.embedUrl) || 'https://player.vimeo.com';
    const onMessage = (e: MessageEvent) => {
      if (!e.data || typeof e.data !== 'string') return;
      const isYtOrigin = isTrustedYouTubeOrigin(e.origin);
      const isVimeoOrigin = isTrustedVimeoOrigin(e.origin);
      if (!isYtOrigin && !isVimeoOrigin) return;
      try {
        const payload = JSON.parse(e.data);
        const st = stateRef.current;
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
              errText = 'YouTube video is Private or unavailable (Error 100). Set visibility to Public or Unlisted.';
            } else if (ytErrCode === 153) {
              errText = 'YouTube player configuration error (153). Click Reload Player or open on YouTube.';
            }
            setYtEmbedError(errText);
            notifyPopupError({
              title: 'YouTube Video Playback Issue',
              where: 'Video Study Player · YouTube Embed',
              message: errText,
              howToFix: 'Click "Open on YouTube" inside the player, or ask your instructor to enable embedding and Public/Unlisted visibility.',
              severity: 'warning',
              source: 'StudyMaterialModal.youtube',
              dedupeKey: `study-yt-err-${ytErrCode}`,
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
              if (playerState === 0) {
                const dur = typeof duration === 'number' && duration > 0 ? duration : st.videoDuration;
                const watched = st.maxWatchedSeconds;
                if (dur > 0 && watched < dur * 0.85) {
                  setSkipWarning(`Please watch the full video continuously to the end without skipping.`);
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
              setSkipWarning(`Please watch the full video continuously to the end without skipping.`);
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
      } catch {}
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [isOpen, isYouTubeEmbed, isVimeoEmbed, material?.id]);

  if (!isOpen || !material) return null;

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;
    const maxScroll = Math.max(1, scrollHeight - clientHeight);
    const pct = Math.min(100, Math.round((scrollTop / maxScroll) * 100));
    stateRef.current.scrollTop = scrollTop;
    stateRef.current.scrollPercent = pct;
    setScrollPercent(pct);

    const reachedEnd = scrollHeight > clientHeight
      ? pct >= 95 || scrollTop + clientHeight >= scrollHeight - 25
      : true;

    if (reachedEnd && !stateRef.current.hasScrolledToEnd) {
      stateRef.current.hasScrolledToEnd = true;
      setHasScrolledToEnd(true);
    }

    learningSessionTracker.saveMaterialProgress(userId, material.courseId, {
      materialId: material.id,
      lessonId: material.lessonId || '',
      hasOpened: true,
      scrollTop,
      scrollPercent: pct,
      hasScrolledToEnd: reachedEnd || stateRef.current.hasScrolledToEnd,
    });
  };

  const isTimeRequirementMet = timeSpentSeconds >= pacing.minimumRequiredSeconds;
  const isScrollRequirementMet = hasScrolledToEnd;
  const isUsingFallbackVideoClock =
    isVideo &&
    parsedMedia.type === 'video_embed' &&
    !ytApiConnected &&
    ((!isYouTubeEmbed && !isVimeoEmbed) || embedApiGraceElapsed);
  const isVideoReadyToComplete =
    videoWatchedToEnd ||
    (isUsingFallbackVideoClock && maxWatchedSeconds >= expectedMediaDuration);
  const isReadyToComplete = isVideo
    ? isVideoReadyToComplete
    : isAudio
    ? audioListenedToEnd
    : isScrollRequirementMet && isTimeRequirementMet;

  // Synchronized Timer & Countdown matching exact video/audio length
  const rawDetectedMediaDuration = isVideo ? videoDuration : isAudio ? audioDuration : 0;
  const mediaTotalSeconds =
    rawDetectedMediaDuration > 0
      ? Math.round(rawDetectedMediaDuration)
      : configuredMediaDuration > 0
      ? configuredMediaDuration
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

  const mediaProgressPercent = isReadyToComplete
    ? 100
    : mediaTotalSeconds > 0
    ? Math.min(100, Math.round((mediaElapsedSeconds / mediaTotalSeconds) * 100))
    : 0;

  const remainingSeconds = Math.max(0, pacing.minimumRequiredSeconds - timeSpentSeconds);

  const handleMarkDone = () => {
    if (!isReadyToComplete) return;
    const syncedTime =
      (isVideo || isAudio) && mediaTotalSeconds > 0
        ? Math.max(timeSpentSeconds, mediaTotalSeconds)
        : timeSpentSeconds;

    learningSessionTracker.saveMaterialProgress(userId, material.courseId, {
      materialId: material.id,
      lessonId: material.lessonId || '',
      hasOpened: true,
      isCompleted: true,
      hasScrolledToEnd: !isVideo && !isAudio ? true : undefined,
      videoWatchedToEnd: isVideo ? true : undefined,
      audioListenedToEnd: isAudio ? true : undefined,
      timeSpentSeconds: syncedTime,
      completedAt: new Date().toISOString(),
    });
    setCompletionVerified(true);
    if (onMarkCompleted) onMarkCompleted(material.id);
  };

  const getTypeIcon = () => {
    switch (material.type) {
      case 'video':
        return <Video className="w-5 h-5 text-purple-600" />;
      case 'audio':
        return <Headphones className="w-5 h-5 text-indigo-600" />;
      case 'tactical_diagram':
        return <Layers className="w-5 h-5 text-emerald-600" />;
      default:
        return <FileText className="w-5 h-5 text-blue-600" />;
    }
  };

  const getFormatBadge = () => {
    switch (material.type) {
      case 'video':
        return 'Video Lecture';
      case 'audio':
        return 'Audio Lecture';
      case 'tactical_diagram':
        return 'Tactical Diagram & Playbook';
      default:
        return 'Study Guide & Reading Document';
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="study-material-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 backdrop-blur-xs animate-in fade-in"
    >
      <div className="relative w-full max-w-3xl bg-white rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 bg-linear-to-r from-blue-50 via-white to-indigo-50 border-b border-slate-200 flex items-start justify-between gap-4 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-blue-600/10 border border-blue-200 flex items-center justify-center text-blue-600 shrink-0 mt-0.5">
              {getTypeIcon()}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-800 border border-blue-200">
                  {getFormatBadge()}
                </span>
                {(isVideo || isAudio) && mediaTotalSeconds > 0 && (
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-md border flex items-center gap-1 ${
                      isVideo
                        ? 'text-purple-700 bg-purple-50 border-purple-200'
                        : 'text-indigo-700 bg-indigo-50 border-indigo-200'
                    }`}
                  >
                    <Clock className="w-3 h-3" />
                    <span>
                      Length {learningSessionTracker.formatTime(mediaTotalSeconds)} • Countdown{' '}
                      {learningSessionTracker.formatTime(mediaCountdownSeconds)}
                    </span>
                  </span>
                )}
                {!isVideo && !isAudio && (
                  <span className="text-[10px] font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded-md border border-indigo-200 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    <span>
                      {pacing.pageCount} Pages • Min {pacing.minimumRequiredMinutes}m Read
                    </span>
                  </span>
                )}
                {completionVerified && (
                  <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200 flex items-center gap-1">
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    Completed ✓
                  </span>
                )}
              </div>
              <h3 id="study-material-title" className="text-base sm:text-lg font-bold text-slate-900 mt-1 leading-snug min-w-0 wrap-break-word">
                {material.title}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openFeedback('praise')}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer"
              title="Send Praise / Thumbs Up to Instructor"
            >
              <ThumbsUp className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Praise</span>
            </button>

            <button
              type="button"
              onClick={() => openFeedback('question')}
              className="px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer shadow-2xs"
              title="Send Question / Enquiry to Instructor"
            >
              <MessageSquare className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Ask Instructor</span>
            </button>

            <button
              onClick={() => {
                persistSession();
                onClose();
              }}
              className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer shrink-0"
              aria-label="Close study material"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Resume Banner */}
        {resumedBanner && (
          <div className="px-5 py-2 bg-indigo-50 border-b border-indigo-200 text-indigo-900 text-xs flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0 wrap-break-word">
              <RotateCcw className="w-3.5 h-3.5 text-indigo-600 shrink-0" />
              <span className="font-semibold min-w-0 wrap-break-word">{resumedBanner}</span>
            </div>
          </div>
        )}

        {/* Skip Warning */}
        {skipWarning && (
          <div className="px-5 py-2 bg-rose-50 border-b border-rose-200 text-rose-900 text-xs flex items-center gap-2 shrink-0">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{skipWarning}</span>
          </div>
        )}

        {/* Scrollable Content Body */}
        <div
          ref={scrollBodyRef}
          onScroll={handleScroll}
          className="p-5 sm:p-7 overflow-y-auto space-y-5 text-slate-700 flex-1"
        >
          {/* Educational Consultant Guidance (for Documents / Study Guides) */}
          {!isVideo && !isAudio && (
            <div className="p-4 rounded-2xl bg-blue-50/70 border border-blue-200 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-blue-800 flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-blue-600" />
                  <span>Educational Consultant Study Allocation</span>
                </span>
                <span className="text-[10px] font-mono font-bold text-blue-900 bg-white px-2.5 py-0.5 rounded-full border border-blue-200">
                  {learningSessionTracker.formatTime(timeSpentSeconds)} / {pacing.minimumRequiredMinutes}:00 min ({scrollPercent}% scrolled)
                </span>
              </div>
              <p className="text-xs text-slate-700 leading-relaxed">
                {pacing.consultantGuidance}
              </p>
            </div>
          )}

          {/* Description */}
          {material.description && (
            <div className="space-y-1">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Overview & Objectives
              </span>
              <p className="text-xs sm:text-sm text-slate-700 leading-relaxed font-medium">
                {material.description}
              </p>
            </div>
          )}

          {/* Synchronized Video/Audio Length Timer & Countdown Bar */}
          {(isVideo || isAudio) && (
            <div
              className={`p-3.5 rounded-2xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                isVideo ? 'bg-purple-50/70 border-purple-200' : 'bg-indigo-50/70 border-indigo-200'
              }`}
            >
              <div className="flex items-center gap-4 flex-wrap text-xs">
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    {isVideo ? 'Video Timer (Equal to Length)' : 'Audio Timer (Equal to Length)'}
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {learningSessionTracker.formatTime(mediaElapsedSeconds)}{' '}
                    <span className="text-slate-500 font-normal">
                      / {mediaTotalSeconds > 0 ? learningSessionTracker.formatTime(mediaTotalSeconds) : 'Detecting length...'}
                    </span>
                  </span>
                </div>
                <div className="pl-3 border-l border-slate-300/70">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                    Synchronized Countdown
                  </span>
                  <span className="font-mono font-bold text-slate-900">
                    {mediaTotalSeconds > 0 ? learningSessionTracker.formatTime(mediaCountdownSeconds) : '--:--'}{' '}
                    <span
                      className={`text-[10px] font-semibold ${
                        isReadyToComplete ? 'text-emerald-700' : isVideo ? 'text-purple-700' : 'text-indigo-700'
                      }`}
                    >
                      {isReadyToComplete
                        ? '(Finished ✓)'
                        : (isVideo && isVideoPlaying) || (isAudio && isAudioPlaying)
                        ? 'left (playing)'
                        : 'left (paused)'}
                    </span>
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2.5">
                <div className="w-32 bg-white rounded-full h-2 overflow-hidden border border-slate-200">
                  <div
                    className={`h-full transition-all duration-300 ${
                      isReadyToComplete ? 'bg-emerald-500' : isVideo ? 'bg-purple-600' : 'bg-indigo-600'
                    }`}
                    style={{ width: `${mediaProgressPercent}%` }}
                  />
                </div>
                <span className="text-[11px] font-mono font-bold text-slate-700">{mediaProgressPercent}%</span>
              </div>
            </div>
          )}

          {/* Media / Video / Audio Stream */}
          {material.mediaUrl && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Attached Media / Stream
              </span>
              {isYouTubeEmbed || isVimeoEmbed ? (
                <div className="relative aspect-video rounded-2xl overflow-hidden border border-slate-200 bg-black shadow-xs">
                  <iframe
                    key={`study-yt-${material.id}-${playerReloadKey}`}
                    ref={ytIframeRef}
                    id="study-modal-yt-player"
                    src={`${parsedMedia.embedUrl}${parsedMedia.embedUrl.includes('?') ? '&' : '?'}enablejsapi=1${
                      typeof window !== 'undefined' && /^https?:\/\//i.test(window.location.origin)
                        ? `&origin=${encodeURIComponent(window.location.origin)}`
                        : ''
                    }`}
                    title={material.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    referrerPolicy="strict-origin-when-cross-origin"
                    allowFullScreen
                    onLoad={() => {
                      setYtIframeLoaded(true);
                      if (isYouTubeEmbed) {
                        const targetOrigin = resolveTrustedEmbedTargetOrigin(parsedMedia.embedUrl) || 'https://www.youtube.com';
                        ytIframeRef.current?.contentWindow?.postMessage(
                          JSON.stringify({ event: 'listening', id: 'study-modal-yt-player' }),
                          targetOrigin
                        );
                      }
                    }}
                  />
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
                          {sanitizeSafeHref(material.mediaUrl) && (
                            <a
                              href={sanitizeSafeHref(material.mediaUrl)}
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
              ) : parsedMedia.type === 'video_direct' ? (
                <div className="rounded-2xl overflow-hidden border border-slate-200 bg-black">
                  <video
                    ref={videoRef}
                    src={parsedMedia.embedUrl}
                    controls
                    {...playerGuard(canDownload)}
                    className="w-full max-h-80"
                    onPlay={() => {
                      lastVideoTickRef.current = Date.now();
                      stateRef.current.isVideoPlaying = true;
                      setIsVideoPlaying(true);
                    }}
                    onPause={() => {
                      stateRef.current.isVideoPlaying = false;
                      setIsVideoPlaying(false);
                    }}
                    onTimeUpdate={() => {
                      if (!videoRef.current) return;
                      const { currentTime, duration, paused } = videoRef.current;
                      const st = stateRef.current;
                      if (duration > 0 && duration !== st.videoDuration) {
                        st.videoDuration = duration;
                        setVideoDuration(duration);
                      }
                      const now = Date.now();
                      if (!paused && lastVideoTickRef.current > 0) {
                        const dt = (now - lastVideoTickRef.current) / 1000;
                        const dv = Math.abs(currentTime - st.videoTimestamp);
                        if (dt <= 4 && dv <= 4.5) {
                          const nextWatched = st.maxWatchedSeconds + dv;
                          st.maxWatchedSeconds = nextWatched;
                          setMaxWatchedSeconds(nextWatched);
                        }
                      }
                      lastVideoTickRef.current = now;
                      st.videoTimestamp = currentTime;
                      setVideoTimestamp(currentTime);
                      if (duration > 0 && (currentTime / duration >= 0.985 || duration - currentTime <= 1) && st.maxWatchedSeconds >= duration * 0.85) {
                        st.videoWatchedToEnd = true;
                        setVideoWatchedToEnd(true);
                      }
                    }}
                    onEnded={() => {
                      stateRef.current.isVideoPlaying = false;
                      setIsVideoPlaying(false);
                      const st = stateRef.current;
                      const dur = videoRef.current?.duration || st.videoDuration;
                      if (dur > 5 && st.maxWatchedSeconds < dur * 0.85) {
                        setSkipWarning(`Please watch the entire video up to the end without skipping.`);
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
                    }}
                    onLoadedMetadata={(e) => {
                      const dur = e.currentTarget.duration;
                      if (dur > 0) {
                        stateRef.current.videoDuration = dur;
                        setVideoDuration(dur);
                      }
                      if (stateRef.current.videoTimestamp > 2 && stateRef.current.videoTimestamp < dur - 2 && !seekedResumeRef.current) {
                        seekedResumeRef.current = true;
                        e.currentTarget.currentTime = stateRef.current.videoTimestamp;
                      }
                    }}
                  />
                </div>
              ) : isAudio ? (
                <div className="p-4 rounded-2xl bg-indigo-50 border border-indigo-200 space-y-2">
                  <div className="flex items-center justify-between text-xs text-indigo-900 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Volume2 className="w-4 h-4 text-indigo-600" />
                      <span>Listen completely to mark done</span>
                    </span>
                    <span className="text-[11px] font-mono">
                      {audioListenedToEnd
                        ? '00:00 Left — Finished ✓'
                        : mediaTotalSeconds > 0
                        ? `${learningSessionTracker.formatTime(mediaCountdownSeconds)} left`
                        : 'In Progress'}
                    </span>
                  </div>
                  {isAudioIframeFallback && parsedMedia.embedUrl ? (
                    <div className="w-full h-24 rounded-xl overflow-hidden border border-indigo-200 bg-white">
                      <iframe
                        src={parsedMedia.embedUrl}
                        title={material.title}
                        className="w-full h-full border-0"
                        allow="autoplay"
                      />
                    </div>
                  ) : (
                    <audio
                      ref={audioRef}
                      src={parsedMedia.embedUrl || material.mediaUrl}
                      controls
                      {...playerGuard(canDownload)}
                      className="w-full"
                      onPlay={() => {
                        lastAudioTickRef.current = Date.now();
                        stateRef.current.isAudioPlaying = true;
                        setIsAudioPlaying(true);
                      }}
                      onPause={() => {
                        stateRef.current.isAudioPlaying = false;
                        setIsAudioPlaying(false);
                      }}
                      onTimeUpdate={() => {
                        if (!audioRef.current) return;
                        const { currentTime, duration, paused } = audioRef.current;
                        const st = stateRef.current;
                        if (duration > 0 && duration !== st.audioDuration) {
                          st.audioDuration = duration;
                          setAudioDuration(duration);
                        }
                        const now = Date.now();
                        if (!paused && lastAudioTickRef.current > 0) {
                          const dt = (now - lastAudioTickRef.current) / 1000;
                          const da = Math.abs(currentTime - st.audioTimestamp);
                          if (dt <= 4 && da <= 4.5) {
                            const nextWatched = st.audioWatchedSeconds + da;
                            st.audioWatchedSeconds = nextWatched;
                            setAudioWatchedSeconds(nextWatched);
                          }
                        }
                        lastAudioTickRef.current = now;
                        st.audioTimestamp = currentTime;
                        setAudioTimestamp(currentTime);
                        if (duration > 0 && (currentTime / duration >= 0.985 || duration - currentTime <= 1) && st.audioWatchedSeconds >= duration * 0.85) {
                          st.audioListenedToEnd = true;
                          setAudioListenedToEnd(true);
                        }
                      }}
                      onEnded={() => {
                        stateRef.current.isAudioPlaying = false;
                        setIsAudioPlaying(false);
                        const st = stateRef.current;
                        const dur = audioRef.current?.duration || st.audioDuration;
                        if (dur > 5 && st.audioWatchedSeconds < dur * 0.85) {
                          setSkipWarning(`Please listen to the complete audio lecture without skipping.`);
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
                      }}
                      onError={() => {
                        stateRef.current.audioFallbackActive = true;
                        setAudioFallbackActive(true);
                      }}
                      onLoadedMetadata={(e) => {
                        const dur = e.currentTarget.duration;
                        if (dur > 0) {
                          stateRef.current.audioDuration = dur;
                          setAudioDuration(dur);
                        }
                        if (stateRef.current.audioTimestamp > 2 && stateRef.current.audioTimestamp < dur - 2 && !seekedResumeRef.current) {
                          seekedResumeRef.current = true;
                          e.currentTarget.currentTime = stateRef.current.audioTimestamp;
                        }
                      }}
                    />
                  )}
                </div>
              ) : (
                <div className="p-3.5 rounded-2xl bg-blue-50 border border-blue-200 flex items-center justify-between text-xs gap-3">
                  <div className="flex items-center gap-2 min-w-0">
                    <BookOpen className="w-4 h-4 text-blue-600 shrink-0" />
                    <span className="font-medium text-blue-900 min-w-0 wrap-anywhere">{material.mediaUrl}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(material.mediaUrl || '').catch(() => {});
                      setCopiedLink('media');
                      setTimeout(() => setCopiedLink(null), 2500);
                    }}
                    className="px-3 py-1.5 bg-white hover:bg-blue-600 hover:text-white text-blue-700 rounded-lg border border-blue-200 font-semibold text-xs transition-colors shrink-0 shadow-2xs cursor-pointer"
                  >
                    {copiedLink === 'media' ? 'Copied URL!' : 'Copy Reference URL'}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Full Study Notes & Content */}
          {material.content && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Instructional Notes & Document Text
              </span>
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-xs sm:text-sm text-slate-800 leading-loose whitespace-pre-line font-sans">
                {material.content}
              </div>
            </div>
          )}

          {/* Additional Resource Links */}
          {material.resourceLinks && material.resourceLinks.length > 0 && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Study References & Supplementary Material
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {material.resourceLinks.map((rl, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-xl bg-white border border-slate-200 hover:border-blue-300 flex items-center justify-between gap-2 text-xs transition-colors"
                  >
                    <div className="flex items-center gap-2 min-w-0 wrap-break-word">
                      <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                      <span className="font-semibold text-slate-800 min-w-0 wrap-break-word">{rl.title}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(rl.url).catch(() => {});
                        setCopiedLink(`res-${idx}`);
                        setTimeout(() => setCopiedLink(null), 2500);
                      }}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-slate-50 hover:bg-blue-50 text-slate-600 hover:text-blue-700 rounded-md border border-slate-200 transition-colors shrink-0 cursor-pointer"
                    >
                      {copiedLink === `res-${idx}` ? 'Copied!' : 'Copy Reference'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* End of Material Landmark */}
          {!isVideo && !isAudio && (
            <div className="pt-6 pb-4 border-t-2 border-dashed border-emerald-200 flex flex-col items-center justify-center text-center space-y-1.5 bg-emerald-50/40 rounded-2xl p-5">
              <div className={`w-9 h-9 rounded-full flex items-center justify-center ${hasScrolledToEnd ? 'bg-emerald-600 text-white' : 'bg-slate-200 text-slate-500'}`}>
                <Check className="w-4 h-4" />
              </div>
              <div className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                End of Material Reached
              </div>
              <p className="text-[11px] text-slate-500 max-w-md">
                Complete the {pacing.minimumRequiredMinutes}-minute study timer and scroll to the end to mark this material done.
              </p>
            </div>
          )}
        </div>

        {/* Footer Actions with Strict Gating */}
        <div className="p-4 sm:p-5 bg-slate-50 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
          <div className="text-[11px] font-medium text-slate-600 flex items-center gap-2">
            {completionVerified ? (
              <span className="text-emerald-700 font-bold flex items-center gap-1">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                Verified & saved to your learning progress
              </span>
            ) : isVideo ? (
              <span>
                {mediaTotalSeconds > 0
                  ? `Countdown: ${learningSessionTracker.formatTime(mediaCountdownSeconds)} left (${learningSessionTracker.formatTime(mediaTotalSeconds)} length)`
                  : 'Watch the video up to the end to mark done'}
              </span>
            ) : isAudio ? (
              <span>
                {mediaTotalSeconds > 0
                  ? `Countdown: ${learningSessionTracker.formatTime(mediaCountdownSeconds)} left (${learningSessionTracker.formatTime(mediaTotalSeconds)} length)`
                  : 'Listen to the audio up to the end to mark done'}
              </span>
            ) : (
              <span>
                {!hasScrolledToEnd
                  ? `Scroll to end (${scrollPercent}%)`
                  : isTimeRequirementMet
                  ? 'All reading requirements met!'
                  : `${learningSessionTracker.formatTime(remainingSeconds)} remaining (${pacing.minimumRequiredMinutes}m min)`}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap">
            <button
              type="button"
              onClick={() => {
                persistSession();
                onClose();
              }}
              className="px-4 py-2 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 font-semibold text-xs transition-colors cursor-pointer"
            >
              Pause & Save
            </button>

            <button
              type="button"
              onClick={handleMarkDone}
              disabled={!isReadyToComplete || completionVerified}
              className={`px-4 py-2 rounded-xl font-semibold text-xs flex items-center justify-center gap-1.5 transition-all ${
                completionVerified
                  ? 'bg-emerald-600 text-white cursor-default'
                  : isReadyToComplete
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer shadow-xs'
                  : 'bg-slate-200 text-slate-400 cursor-not-allowed border border-slate-300'
              }`}
            >
              {completionVerified ? (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Marked Done ✓</span>
                </>
              ) : !isReadyToComplete ? (
                <>
                  <Lock className="w-3.5 h-3.5" />
                  <span>
                    {isVideo
                      ? mediaTotalSeconds > 0
                        ? `Watch (${learningSessionTracker.formatTime(mediaCountdownSeconds)} Left)`
                        : 'Watch Video to End'
                      : isAudio
                      ? mediaTotalSeconds > 0
                        ? `Listen (${learningSessionTracker.formatTime(mediaCountdownSeconds)} Left)`
                        : 'Listen to End'
                      : !hasScrolledToEnd
                      ? 'Scroll to End First'
                      : `Read ${learningSessionTracker.formatTime(remainingSeconds)}`}
                  </span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  <span>Mark Material Done</span>
                </>
              )}
            </button>

            {onEnterStudyRoom && material.courseId && (
              <button
                type="button"
                onClick={() => {
                  persistSession();
                  onClose();
                  onEnterStudyRoom(material.courseId, material.lessonId);
                }}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 transition-colors shadow-xs cursor-pointer"
              >
                <span>Study Room</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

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
