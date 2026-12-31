import { ModuleUnitOptions } from '../courses/ModuleUnitOptions';
import { useAccountRules } from '../../hooks/useAccountRules';
import { ChildLimitNote } from '../common/ChildLimitNote';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Radio,
  X,
  Video,
  VideoOff,
  Mic,
  MicOff,
  MonitorUp,
  Users,
  MessageSquare,
  HelpCircle,
  Hand,
  Send,
  Pin,
  CheckCircle2,
  Clock,
  RefreshCw,
  Volume2,
  VolumeX,
  Maximize2,
  Power,
  StopCircle,
  AlertCircle,
  Trash2,
  ExternalLink,
  Megaphone,
  Wifi,
  Youtube,
  Layers,
  FolderCheck,
  Edit3,
  RotateCw,
  Satellite,
  BookOpen,
} from 'lucide-react';
import {
  Course,
  Lesson,
  LiveLectureMessage,
  LiveLectureParticipant,
  LiveLectureSession,
  QADeliveryAcknowledgement,
  UnitSubtopic,
  WebRtcPeerSignal,
} from '../../types';
import { educationService } from '../../services/educationService';
import {
  getLatestSessionProbe,
  resolveYouTubeStudioLiveUrl,
  saveDefaultYouTubeChannelUrl,
  subscribeYouTubeProbeUpdates,
  triggerImmediateYouTubeLiveCheck,
} from '../../services/youtubeLiveService';
import { getActionableErrorDetails, getReadableErrorMessage } from '../../firebase/errors';
import {
  dispatchRuntimeNotice,
  isTrustedYouTubeOrigin,
  notifyPopupError,
  resolveTrustedEmbedTargetOrigin,
  sanitizeSafeHref,
} from '../../utils/safeHelpers';
import { PopupMessageNotice } from '../PopupMessageNotice';
import {
  EducatorLectureQualityNotice,
  PreBroadcastQANotificationModal,
} from '../education/EducatorLectureQualityNotice';
import {
  buildPreLectureQAChecklist,
  resolveCurriculumHierarchyBrief,
  resolveTopicSubtopics,
} from '../../utils/curriculumQuality';
import {
  buildJitsiEmbedUrl,
  extractYouTubeVideoId,
  formatCountdownUntil,
  formatScheduledDateTime,
  isMonitorableYouTubeSource,
  isYouTubeStreamUrl,
  normalizeExternalStreamUrl,
  normalizeYouTubeMonitorUrl,
  resolveExternalStreamSource,
  resolveUnitTopicsForLesson,
  validateYouTubeLiveUrl,
} from '../../utils/streamEmbed';
import { playerGuard, useContentDownloads } from '../../hooks/useContentDownloads';

const RTC_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

interface LiveLectureClassroomModalProps {
  isOpen: boolean;
  session: LiveLectureSession | null;
  courses?: Course[];
  onSessionEnded?: (result: {
    sessionId: string;
    archivedMaterialId?: string;
    recordingUrl?: string;
  }) => void;
  currentUser: {
    uid: string;
    displayName: string;
    email?: string;
    role: 'learner' | 'educator' | 'admin';
  } | null;
  onClose: () => void;
}

interface HostPeerEntry {
  pc: RTCPeerConnection;
  epoch: number;
  appliedAnswerSdp?: string;
  appliedViewerIceCount: number;
  sentHostIce: string[];
  offerSent: boolean;
}

export const LiveLectureClassroomModal: React.FC<LiveLectureClassroomModalProps> = ({
  isOpen,
  session: initialSession,
  courses = [],
  onSessionEnded,
  currentUser,
  onClose,
}) => {
  const [liveSession, setLiveSession] = useState<LiveLectureSession | null>(initialSession);
  const canDownload = useContentDownloads();
  const [messages, setMessages] = useState<LiveLectureMessage[]>([]);
  const [participants, setParticipants] = useState<LiveLectureParticipant[]>([]);
  const [sideTab, setSideTab] = useState<'chat' | 'participants'>('chat');
  const [chatFilter, setChatFilter] = useState<'all' | 'questions'>('all');

  // Chat composer
  const [msgText, setMsgText] = useState('');
  const [msgType, setMsgType] = useState<'chat' | 'question' | 'announcement'>('chat');
  const { mayChat } = useAccountRules();
  const [sendingMsg, setSendingMsg] = useState(false);

  // Host broadcast & YouTube Live URL quick editor
  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [isMicEnabled, setIsMicEnabled] = useState(true);
  const [isCameraEnabled, setIsCameraEnabled] = useState(true);
  const [isScreenSharing, setIsScreenSharing] = useState(false);
  const [mediaError, setMediaErrorState] = useState<string | null>(null);
  const setMediaError = (msg: string | null, skipPopup = false) => {
    setMediaErrorState(msg);
    if (msg && !skipPopup) {
      notifyPopupError({
        title: 'Live Classroom Notice',
        where: 'Live Lecture Classroom',
        message: msg,
        source: 'LiveLectureClassroomModal',
      });
    }
  };
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [editingStreamUrlOpen, setEditingStreamUrlOpen] = useState(false);
  const [streamUrlDraft, setStreamUrlDraft] = useState('');
  const [savingStreamUrl, setSavingStreamUrl] = useState(false);
  const [showWaitingRoomPreview, setShowWaitingRoomPreview] = useState(false);
  const [playerReloadKey, setPlayerReloadKey] = useState(0);
  const [ytEmbedError, setYtEmbedError] = useState<string | null>(null);
  const [, setProbeUiTick] = useState(0);

  // End Lecture & Archive to Course Unit/Topic Modal
  const [endModalOpen, setEndModalOpen] = useState(false);
  const [recordingInput, setRecordingInput] = useState('');
  const [saveToUnitMaterials, setSaveToUnitMaterials] = useState(true);
  const [courseLessons, setCourseLessons] = useState<Lesson[]>([]);
  const [archiveLessonId, setArchiveLessonId] = useState('');
  const [archiveTopicId, setArchiveTopicId] = useState('');
  const [archiveCustomTopic, setArchiveCustomTopic] = useState('');
  const [archiveSubtopicId, setArchiveSubtopicId] = useState('');
  const [archiveCustomSubtopic, setArchiveCustomSubtopic] = useState('');
  const [archiveBanner, setArchiveBanner] = useState<string | null>(null);

  // Host Pedagogical & QA Brief states
  const [waitingRoomQaCheckedIds, setWaitingRoomQaCheckedIds] = useState<string[]>(
    initialSession?.qaDeliveryAck?.checkedItems || []
  );
  const [preLiveGateOpen, setPreLiveGateOpen] = useState(false);
  const [showHostBriefDrawer, setShowHostBriefDrawer] = useState(false);

  // Viewer stream playback & WebRTC state
  const [remoteStream, setRemoteStream] = useState<MediaStream | null>(null);
  const [viewerMuted, setViewerMuted] = useState(false);
  const [rtcState, setRtcState] = useState<'idle' | 'connecting' | 'connected' | 'waiting_host'>('idle');
  const [viewerEpoch, setViewerEpoch] = useState<number>(() => Date.now());
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const localVideoRef = useRef<HTMLVideoElement | null>(null);
  const remoteVideoRef = useRef<HTMLVideoElement | null>(null);
  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const stageIframeRef = useRef<HTMLIFrameElement | null>(null);
  const editingStreamUrlOpenRef = useRef<boolean>(false);
  editingStreamUrlOpenRef.current = editingStreamUrlOpen;
  const localStreamRef = useRef<MediaStream | null>(null);
  const hostPeersRef = useRef<Map<string, HostPeerEntry>>(new Map());
  const viewerPcRef = useRef<RTCPeerConnection | null>(null);
  const viewerAppliedOfferRef = useRef<string>('');
  const viewerAppliedHostIceRef = useRef<number>(0);
  const viewerSentIceRef = useRef<string[]>([]);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const session = liveSession || initialSession;

  const isHost = Boolean(
    currentUser &&
      session &&
      (currentUser.role === 'admin' ||
        currentUser.uid === session.instructorId ||
        currentUser.uid === session.createdBy)
  );

  // Sync prop -> state when modal opens or switches to a different session
  useEffect(() => {
    setLiveSession(initialSession);
  }, [initialSession]);

  useEffect(() => {
    if (!isOpen || !initialSession?.id) return;
    setRecordingInput(initialSession.recordingUrl || initialSession.streamUrl || '');
    setStreamUrlDraft(initialSession.streamUrl || initialSession.youtubeChannelUrl || '');
    setEditingStreamUrlOpen(false);
    setShowWaitingRoomPreview(false);
    setYtEmbedError(null);
    setMediaError(null);
    setArchiveBanner(null);
    setEndModalOpen(false);
    setWaitingRoomQaCheckedIds(initialSession.qaDeliveryAck?.checkedItems || []);
    setPreLiveGateOpen(false);
    setShowHostBriefDrawer(false);
  }, [isOpen, initialSession?.id]);

  // Fetch lessons for the session course when host opens classroom (used for End & Archive to Unit/Topic & QA Brief)
  useEffect(() => {
    if (!isOpen || !isHost || !session?.courseId) return;
    educationService
      .getCourseLessons(session.courseId)
      .then((list) => setCourseLessons(list || []))
      .catch(() => setCourseLessons([]));
  }, [isOpen, isHost, session?.courseId]);

  const hostCourseObj = useMemo(
    () => (session ? courses.find((c) => c.id === session.courseId) || null : null),
    [courses, session]
  );

  const hostLessonObj = useMemo(
    () => (session?.lessonId ? courseLessons.find((l) => l.id === session.lessonId) || null : null),
    [courseLessons, session?.lessonId]
  );

  const hostTopicObj = useMemo(() => {
    if (!session) return null;
    const topics = resolveUnitTopicsForLesson(hostLessonObj);
    return (
      topics.find(
        (t) =>
          (session.topicId && t.id === session.topicId) ||
          (session.topicTitle && t.title.toLowerCase() === session.topicTitle.toLowerCase())
      ) ||
      (session.topicTitle ? { id: session.topicId || 'topic', title: session.topicTitle } : null)
    );
  }, [hostLessonObj, session]);

  const hostSubtopicObj = useMemo(() => {
    if (!session) return null;
    const subs = resolveTopicSubtopics(hostTopicObj);
    return (
      subs.find(
        (s) =>
          (session.subtopicId && s.id === session.subtopicId) ||
          (session.subtopicTitle && s.title.toLowerCase() === session.subtopicTitle.toLowerCase())
      ) ||
      (session.subtopicTitle
        ? { id: session.subtopicId || 'subtopic', title: session.subtopicTitle }
        : null)
    );
  }, [hostTopicObj, session]);

  const hostCurriculumBrief = useMemo(
    () =>
      resolveCurriculumHierarchyBrief({
        course: hostCourseObj,
        lesson: hostLessonObj,
        topic: hostTopicObj,
        subtopic: hostSubtopicObj,
      }),
    [hostCourseObj, hostLessonObj, hostTopicObj, hostSubtopicObj]
  );

  const archiveSelectedLesson = useMemo(
    () => courseLessons.find((l) => l.id === archiveLessonId) || null,
    [courseLessons, archiveLessonId]
  );

  const archiveAvailableTopics = useMemo(
    () => resolveUnitTopicsForLesson(archiveSelectedLesson),
    [archiveSelectedLesson]
  );

  const archiveSelectedTopicObj = useMemo(
    () => archiveAvailableTopics.find((t) => t.id === archiveTopicId) || null,
    [archiveAvailableTopics, archiveTopicId]
  );

  const archiveAvailableSubtopics = useMemo<UnitSubtopic[]>(
    () => resolveTopicSubtopics(archiveSelectedTopicObj),
    [archiveSelectedTopicObj]
  );

  const openEndLectureModal = () => {
    if (!session) return;
    setRecordingInput(session.recordingUrl || session.streamUrl || '');
    setSaveToUnitMaterials(true);
    setArchiveLessonId(session.lessonId || '');
    const matchedLesson = courseLessons.find((l) => l.id === session.lessonId);
    const topics = resolveUnitTopicsForLesson(matchedLesson);
    const matchedTopic = topics.find(
      (t) =>
        (session.topicId && t.id === session.topicId) ||
        (session.topicTitle && t.title.toLowerCase() === session.topicTitle.toLowerCase())
    );
    if (matchedTopic) {
      setArchiveTopicId(matchedTopic.id);
      setArchiveCustomTopic('');
      const subs = resolveTopicSubtopics(matchedTopic);
      const matchedSub = subs.find(
        (s) =>
          (session.subtopicId && s.id === session.subtopicId) ||
          (session.subtopicTitle && s.title.toLowerCase() === session.subtopicTitle.toLowerCase())
      );
      if (matchedSub) {
        setArchiveSubtopicId(matchedSub.id);
        setArchiveCustomSubtopic('');
      } else if (session.subtopicTitle) {
        setArchiveSubtopicId('__custom__');
        setArchiveCustomSubtopic(session.subtopicTitle);
      } else {
        setArchiveSubtopicId('');
        setArchiveCustomSubtopic('');
      }
    } else if (session.topicTitle) {
      setArchiveTopicId('__custom__');
      setArchiveCustomTopic(session.topicTitle);
      setArchiveSubtopicId(session.subtopicTitle ? '__custom__' : '');
      setArchiveCustomSubtopic(session.subtopicTitle || '');
    } else {
      setArchiveTopicId('');
      setArchiveCustomTopic('');
      setArchiveSubtopicId('');
      setArchiveCustomSubtopic('');
    }
    setEndModalOpen(true);
  };

  // Real-time countdown & live clock tick
  useEffect(() => {
    if (!isOpen) return;
    const interval = setInterval(() => setNowTick(Date.now()), 1000);
    const unsubProbe = subscribeYouTubeProbeUpdates(() => setProbeUiTick((t) => t + 1));
    return () => {
      clearInterval(interval);
      unsubProbe();
    };
  }, [isOpen]);

  // Real-time Firestore subscriptions for session doc, messages, and participants
  useEffect(() => {
    if (!isOpen || !session?.id) return;

    const unsubSession = educationService.subscribeLiveSessionById(session.id, (updated) => {
      if (updated) {
        setLiveSession(updated);
        if (!editingStreamUrlOpenRef.current && updated.streamUrl) {
          setStreamUrlDraft(updated.streamUrl);
        }
      }
    });
    const unsubMsgs = educationService.subscribeLiveLectureMessages(session.id, (list) => {
      setMessages(list);
    });
    const unsubParts = educationService.subscribeLiveLectureParticipants(session.id, (list) => {
      setParticipants(list);
    });

    return () => {
      unsubSession();
      unsubMsgs();
      unsubParts();
    };
  }, [isOpen, session?.id]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sideTab]);

  // Listen for YouTube IFrame API player errors (e.g. Error 101/150 embed disabled, 100 unavailable, 153 referrer)
  useEffect(() => {
    if (!isOpen) return;
    const handleYouTubeMessage = (event: MessageEvent) => {
      if (!event.data || typeof event.data !== 'string') return;
      if (!isTrustedYouTubeOrigin(event.origin)) return;
      try {
        const data = JSON.parse(event.data);
        const errorCode =
          data.event === 'onError'
            ? Number(data.info)
            : data.event === 'infoDelivery' && typeof data.info?.errorCode === 'number'
            ? Number(data.info.errorCode)
            : null;
        if (errorCode !== null && !Number.isNaN(errorCode)) {
          if (errorCode === 101 || errorCode === 150) {
            const msg =
              'YouTube Error ' +
              errorCode +
              ': Embedding is disabled on this broadcast. In YouTube Studio → Video Details → Show More, turn ON "Allow embedding", then click Reload Player.';
            setYtEmbedError(msg);
            dispatchRuntimeNotice({
              severity: 'warning',
              title: 'YouTube Embedding Disabled',
              message: msg,
              userTaskPrompt:
                'In YouTube Studio → Video Details → Show More, turn ON "Allow embedding" or open the stream directly on YouTube.',
              actionType: 'external_link',
              actionLabel: 'Open YouTube Studio',
              actionUrl: 'https://studio.youtube.com',
              source: 'LiveLectureClassroomModal',
              dedupeKey: `yt-embed-${errorCode}`,
            });
          } else if (errorCode === 100) {
            const msg =
              'YouTube stream unavailable or Private (Error 100). Set your YouTube Live visibility to Public or Unlisted and click Reload Player.';
            setYtEmbedError(msg);
            dispatchRuntimeNotice({
              severity: 'warning',
              title: 'YouTube Stream Private or Unavailable',
              message: msg,
              userTaskPrompt:
                'Set the broadcast visibility to Public or Unlisted in YouTube Studio, then click Reload Player.',
              source: 'LiveLectureClassroomModal',
              dedupeKey: 'yt-embed-100',
            });
          } else if (errorCode === 153) {
            const msg =
              'YouTube player configuration warning (153). Click Reload Player below or open directly on YouTube.';
            setYtEmbedError(msg);
            dispatchRuntimeNotice({
              severity: 'warning',
              title: 'YouTube Player Configuration Warning',
              message: msg,
              userTaskPrompt: 'Click "Reload Player" inside the classroom or open the broadcast directly on YouTube.',
              source: 'LiveLectureClassroomModal',
              dedupeKey: 'yt-embed-153',
            });
          } else {
            const msg = `YouTube player reported warning code ${errorCode}. Verify the live stream link or open directly on YouTube.`;
            setYtEmbedError(msg);
            dispatchRuntimeNotice({
              severity: 'warning',
              title: 'YouTube Live Playback Warning',
              message: msg,
              userTaskPrompt: 'Verify the YouTube Live URL is active and embeddable, or open the stream directly on YouTube.',
              source: 'LiveLectureClassroomModal',
              dedupeKey: `yt-embed-${errorCode}`,
            });
          }
        } else if (data.event === 'onReady' || (data.event === 'infoDelivery' && data.info?.playerState === 1)) {
          setYtEmbedError(null);
        }
      } catch {
        // Ignore non-JSON YouTube frames
      }
    };
    window.addEventListener('message', handleYouTubeMessage);
    return () => window.removeEventListener('message', handleYouTubeMessage);
  }, [isOpen]);

  // Presence registration + non-destructive heartbeat + leave cleanup
  useEffect(() => {
    if (!isOpen || !session?.id || !currentUser) return;
    const joinedAt = new Date().toISOString();
    educationService.heartbeatLiveLectureParticipant(session.id, {
      userId: currentUser.uid,
      displayName: currentUser.displayName,
      role: currentUser.role,
      isOnline: true,
      joinedAt,
      lastSeenAt: joinedAt,
    });

    const hb = setInterval(() => {
      educationService.heartbeatLiveLectureParticipant(session.id, {
        userId: currentUser.uid,
        displayName: currentUser.displayName,
        role: currentUser.role,
        isOnline: true,
        joinedAt,
        lastSeenAt: new Date().toISOString(),
      });
    }, 25000);

    return () => {
      clearInterval(hb);
      educationService.upsertLiveLectureParticipant(session.id, {
        userId: currentUser.uid,
        displayName: currentUser.displayName,
        role: currentUser.role,
        isOnline: false,
        handRaised: false,
        joinedAt,
        lastSeenAt: new Date().toISOString(),
      });
    };
  }, [isOpen, session?.id, currentUser?.uid]);

  // Keep refs & <video> DOM attached to streams
  useEffect(() => {
    localStreamRef.current = localStream;
    if (localVideoRef.current) {
      localVideoRef.current.srcObject = localStream;
    }
  }, [localStream]);

  useEffect(() => {
    if (remoteVideoRef.current) {
      remoteVideoRef.current.srcObject = remoteStream;
    }
  }, [remoteStream]);

  // Cleanup all media & peer connections when modal closes
  const cleanupAllMediaAndPeers = () => {
    hostPeersRef.current.forEach((entry) => {
      try {
        entry.pc.close();
      } catch {}
    });
    hostPeersRef.current.clear();

    if (viewerPcRef.current) {
      try {
        viewerPcRef.current.close();
      } catch {}
      viewerPcRef.current = null;
    }

    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {}
      });
      localStreamRef.current = null;
    }
    setLocalStream(null);
    setRemoteStream(null);
    setIsScreenSharing(false);
    setRtcState('idle');
  };

  useEffect(() => {
    if (!isOpen) {
      cleanupAllMediaAndPeers();
    }
    return () => {
      cleanupAllMediaAndPeers();
    };
  }, [isOpen]);

  // HOST: Acquire camera/mic or screen stream (for optional webrtc_broadcast mode)
  const startHostCamera = async () => {
    setMediaError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: true,
      });
      if (localStreamRef.current) {
        localStreamRef.current.getTracks().forEach((t) => t.stop());
      }
      localStreamRef.current = stream;
      setLocalStream(stream);
      setIsCameraEnabled(true);
      setIsMicEnabled(true);
      setIsScreenSharing(false);
      await replaceOutgoingTracks(stream);
    } catch (err: any) {
      const details = getActionableErrorDetails(
        err,
        'Unable to access camera or microphone. Please allow browser permissions or switch to Screen Share / YouTube Live.'
      );
      setMediaError(`${details.message} ${details.userTaskPrompt}`, true);
      dispatchRuntimeNotice({
        ...details,
        locationLabel: details.locationLabel || 'Live Lecture Classroom · Camera & Mic',
        source: 'LiveLectureClassroomModal:Camera',
      });
    }
  };

  const startHostScreenShare = async () => {
    setMediaError(null);
    try {
      const screenStream = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: true,
      });

      const currentAudio = localStreamRef.current?.getAudioTracks()[0];
      if (screenStream.getAudioTracks().length === 0 && currentAudio && currentAudio.readyState === 'live') {
        screenStream.addTrack(currentAudio);
      }

      const videoTrack = screenStream.getVideoTracks()[0];
      if (videoTrack) {
        videoTrack.onended = () => {
          setIsScreenSharing(false);
        };
      }

      if (localStreamRef.current) {
        localStreamRef.current.getVideoTracks().forEach((t) => {
          if (t !== videoTrack) t.stop();
        });
      }

      localStreamRef.current = screenStream;
      setLocalStream(screenStream);
      setIsScreenSharing(true);
      setIsCameraEnabled(true);
      await replaceOutgoingTracks(screenStream);
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        const details = getActionableErrorDetails(
          err,
          'Screen share was cancelled or blocked by your browser.'
        );
        setMediaError(`${details.message} ${details.userTaskPrompt}`, true);
        dispatchRuntimeNotice({
          ...details,
          locationLabel: details.locationLabel || 'Live Lecture Classroom · Screen Share',
          severity: 'warning',
          source: 'LiveLectureClassroomModal:ScreenShare',
        });
      }
    }
  };

  const replaceOutgoingTracks = async (stream: MediaStream) => {
    const videoTrack = stream.getVideoTracks()[0] || null;
    const audioTrack = stream.getAudioTracks()[0] || null;

    hostPeersRef.current.forEach((entry) => {
      const senders = entry.pc.getSenders();
      if (videoTrack) {
        const videoSender = senders.find((s) => s.track?.kind === 'video');
        if (videoSender) {
          videoSender.replaceTrack(videoTrack).catch(() => {});
        } else {
          try {
            entry.pc.addTrack(videoTrack, stream);
          } catch {}
        }
      }
      if (audioTrack) {
        const audioSender = senders.find((s) => s.track?.kind === 'audio');
        if (audioSender) {
          audioSender.replaceTrack(audioTrack).catch(() => {});
        } else {
          try {
            entry.pc.addTrack(audioTrack, stream);
          } catch {}
        }
      }
    });
  };

  const toggleHostMic = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !isMicEnabled;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = next;
    });
    setIsMicEnabled(next);
  };

  const toggleHostCamera = () => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const next = !isCameraEnabled;
    stream.getVideoTracks().forEach((t) => {
      t.enabled = next;
    });
    setIsCameraEnabled(next);
  };

  // HOST WEBRTC MESH SIGNALING
  useEffect(() => {
    if (
      !isOpen ||
      !isHost ||
      !session?.id ||
      session.streamMode !== 'webrtc_broadcast' ||
      session.status !== 'live' ||
      !localStream
    ) {
      return;
    }

    const unsubPeers = educationService.subscribeAllRtcPeers(session.id, async (peers: WebRtcPeerSignal[]) => {
      const activeIds = new Set(peers.map((p) => p.viewerId));

      hostPeersRef.current.forEach((entry, viewerId) => {
        if (!activeIds.has(viewerId)) {
          try {
            entry.pc.close();
          } catch {}
          hostPeersRef.current.delete(viewerId);
        }
      });

      for (const peerDoc of peers) {
        if (!peerDoc.viewerId || peerDoc.viewerId === currentUser?.uid) continue;

        let entry = hostPeersRef.current.get(peerDoc.viewerId);

        if (!entry || entry.epoch !== peerDoc.connectionEpoch) {
          if (entry) {
            try {
              entry.pc.close();
            } catch {}
          }
          const pc = new RTCPeerConnection({ iceServers: RTC_ICE_SERVERS });
          entry = {
            pc,
            epoch: peerDoc.connectionEpoch,
            appliedAnswerSdp: undefined,
            appliedViewerIceCount: 0,
            sentHostIce: [],
            offerSent: false,
          };
          hostPeersRef.current.set(peerDoc.viewerId, entry);

          const activeStream = localStreamRef.current;
          if (activeStream) {
            activeStream.getTracks().forEach((track) => {
              pc.addTrack(track, activeStream);
            });
          }

          const currentEntry = entry;
          const targetViewerId = peerDoc.viewerId;
          const targetEpoch = peerDoc.connectionEpoch;

          pc.onicecandidate = (event) => {
            if (event.candidate) {
              currentEntry.sentHostIce.push(JSON.stringify(event.candidate.toJSON()));
              educationService.upsertViewerRtcPeer(session.id, targetViewerId, {
                connectionEpoch: targetEpoch,
                hostIceCandidates: [...currentEntry.sentHostIce],
              });
            }
          };

          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            currentEntry.offerSent = true;
            await educationService.upsertViewerRtcPeer(session.id, targetViewerId, {
              connectionEpoch: targetEpoch,
              offerSdp: JSON.stringify(pc.localDescription),
              hostIceCandidates: [...currentEntry.sentHostIce],
            });
          } catch (err) {
            console.warn('Host WebRTC offer creation warning:', err);
          }
        }

        if (peerDoc.answerSdp && peerDoc.answerSdp !== entry.appliedAnswerSdp) {
          try {
            if (entry.pc.signalingState === 'have-local-offer') {
              const answerDesc = JSON.parse(peerDoc.answerSdp) as RTCSessionDescriptionInit;
              await entry.pc.setRemoteDescription(new RTCSessionDescription(answerDesc));
              entry.appliedAnswerSdp = peerDoc.answerSdp;
            }
          } catch (err) {
            console.warn('Host setRemoteDescription warning:', err);
          }
        }

        const viewerCands = peerDoc.viewerIceCandidates || [];
        if (entry.pc.remoteDescription && viewerCands.length > entry.appliedViewerIceCount) {
          for (let i = entry.appliedViewerIceCount; i < viewerCands.length; i++) {
            try {
              const cand = JSON.parse(viewerCands[i]) as RTCIceCandidateInit;
              await entry.pc.addIceCandidate(new RTCIceCandidate(cand));
            } catch {}
          }
          entry.appliedViewerIceCount = viewerCands.length;
        }
      }
    });

    return () => {
      unsubPeers();
    };
  }, [isOpen, isHost, session?.id, session?.streamMode, session?.status, localStream, currentUser?.uid]);

  // VIEWER WEBRTC SIGNALING
  useEffect(() => {
    if (
      !isOpen ||
      isHost ||
      !currentUser?.uid ||
      !session?.id ||
      session.streamMode !== 'webrtc_broadcast' ||
      session.status !== 'live'
    ) {
      return;
    }

    setRtcState('waiting_host');
    viewerAppliedOfferRef.current = '';
    viewerAppliedHostIceRef.current = 0;
    viewerSentIceRef.current = [];

    if (viewerPcRef.current) {
      try {
        viewerPcRef.current.close();
      } catch {}
      viewerPcRef.current = null;
    }

    educationService.upsertViewerRtcPeer(session.id, currentUser.uid, {
      viewerId: currentUser.uid,
      viewerName: currentUser.displayName,
      connectionEpoch: viewerEpoch,
      offerSdp: undefined,
      answerSdp: undefined,
      viewerIceCandidates: [],
    });

    const unsubPeer = educationService.subscribeViewerRtcPeer(
      session.id,
      currentUser.uid,
      async (peerDoc) => {
        if (!peerDoc || peerDoc.connectionEpoch !== viewerEpoch) return;

        if (peerDoc.offerSdp && peerDoc.offerSdp !== viewerAppliedOfferRef.current) {
          setRtcState('connecting');
          viewerAppliedOfferRef.current = peerDoc.offerSdp;

          if (viewerPcRef.current) {
            try {
              viewerPcRef.current.close();
            } catch {}
          }

          const pc = new RTCPeerConnection({ iceServers: RTC_ICE_SERVERS });
          viewerPcRef.current = pc;
          const inboundStream = new MediaStream();

          pc.ontrack = (event) => {
            if (event.streams && event.streams[0]) {
              setRemoteStream(event.streams[0]);
            } else if (event.track) {
              inboundStream.addTrack(event.track);
              setRemoteStream(new MediaStream(inboundStream.getTracks()));
            }
            setRtcState('connected');
          };

          pc.onconnectionstatechange = () => {
            if (pc.connectionState === 'connected') {
              setRtcState('connected');
            } else if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
              setRtcState('waiting_host');
            }
          };

          pc.onicecandidate = (event) => {
            if (event.candidate) {
              viewerSentIceRef.current.push(JSON.stringify(event.candidate.toJSON()));
              educationService.upsertViewerRtcPeer(session.id, currentUser.uid, {
                connectionEpoch: viewerEpoch,
                viewerIceCandidates: [...viewerSentIceRef.current],
              });
            }
          };

          try {
            const offerDesc = JSON.parse(peerDoc.offerSdp) as RTCSessionDescriptionInit;
            await pc.setRemoteDescription(new RTCSessionDescription(offerDesc));
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            await educationService.upsertViewerRtcPeer(session.id, currentUser.uid, {
              connectionEpoch: viewerEpoch,
              answerSdp: JSON.stringify(pc.localDescription),
              viewerIceCandidates: [...viewerSentIceRef.current],
            });
          } catch (err) {
            console.warn('Viewer WebRTC answer error:', err);
          }
        }

        const hostCands = peerDoc.hostIceCandidates || [];
        if (
          viewerPcRef.current &&
          viewerPcRef.current.remoteDescription &&
          hostCands.length > viewerAppliedHostIceRef.current
        ) {
          for (let i = viewerAppliedHostIceRef.current; i < hostCands.length; i++) {
            try {
              const cand = JSON.parse(hostCands[i]) as RTCIceCandidateInit;
              await viewerPcRef.current.addIceCandidate(new RTCIceCandidate(cand));
            } catch {}
          }
          viewerAppliedHostIceRef.current = hostCands.length;
        }
      }
    );

    return () => {
      unsubPeer();
      if (viewerPcRef.current) {
        try {
          viewerPcRef.current.close();
        } catch {}
        viewerPcRef.current = null;
      }
      educationService.deleteViewerRtcPeer(session.id, currentUser.uid);
    };
  }, [isOpen, isHost, currentUser?.uid, session?.id, session?.streamMode, session?.status, viewerEpoch]);

  const myParticipant = useMemo(
    () => participants.find((p) => p.userId === currentUser?.uid),
    [participants, currentUser?.uid]
  );

  const onlineParticipants = useMemo(
    () => participants.filter((p) => p.isOnline),
    [participants]
  );

  const raisedHandsCount = useMemo(
    () => onlineParticipants.filter((p) => p.handRaised).length,
    [onlineParticipants]
  );

  const visibleMessages = useMemo(() => {
    if (chatFilter === 'questions') {
      return messages.filter((m) => m.type === 'question');
    }
    return messages;
  }, [messages, chatFilter]);

  const pinnedAnnouncement = useMemo(() => {
    const pinned = messages.filter((m) => m.isPinned);
    return pinned.length > 0 ? pinned[pinned.length - 1] : null;
  }, [messages]);

  if (!isOpen || !session) return null;

  const isYouTubeMode =
    session.streamMode === 'external_stream' &&
    (isYouTubeStreamUrl(session.streamUrl) || isYouTubeStreamUrl(session.recordingUrl) || !session.streamUrl);

  const handleSaveStreamUrl = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const raw = streamUrlDraft.trim();
    if (!raw) {
      setMediaError('Please enter a YouTube Channel URL or Live Video URL before applying.');
      return;
    }

    const directVid = extractYouTubeVideoId(raw);
    const isMonitor = isMonitorableYouTubeSource(raw);
    if (!directVid && isMonitor) {
      const monitorUrl = normalizeYouTubeMonitorUrl(raw);
      saveDefaultYouTubeChannelUrl(monitorUrl);
      setSavingStreamUrl(true);
      setMediaError(null);
      try {
        await educationService.updateLiveLectureStatus(session.id, session.status, {
          autoStartOnYouTubeLive: true,
          youtubeChannelUrl: monitorUrl,
          listeningStartedAt: new Date().toISOString(),
        });
        setLiveSession((prev) =>
          prev
            ? {
                ...prev,
                autoStartOnYouTubeLive: true,
                youtubeChannelUrl: monitorUrl,
                listeningStartedAt: new Date().toISOString(),
              }
            : prev
        );
        triggerImmediateYouTubeLiveCheck(session.id);
        setEditingStreamUrlOpen(false);
      } catch (err: any) {
        setMediaError(getReadableErrorMessage(err, 'Unable to save YouTube Channel for auto-listening.'));
      } finally {
        setSavingStreamUrl(false);
      }
      return;
    }

    const validation = validateYouTubeLiveUrl(raw);
    if (validation.isYouTube && !validation.isEmbeddable) {
      setMediaError(validation.message || 'Please enter an embeddable YouTube Live or Video link.');
      return;
    }
    const normalized = normalizeExternalStreamUrl(raw);
    setSavingStreamUrl(true);
    setMediaError(null);
    setYtEmbedError(null);
    try {
      await educationService.updateLiveLectureStatus(session.id, session.status, {
        streamUrl: normalized,
      });
      setLiveSession((prev) => (prev ? { ...prev, streamUrl: normalized } : prev));
      setStreamUrlDraft(normalized);
      setPlayerReloadKey((k) => k + 1);
      setEditingStreamUrlOpen(false);
    } catch (err: any) {
      setMediaError(getReadableErrorMessage(err, 'Unable to update YouTube Live URL.'));
    } finally {
      setSavingStreamUrl(false);
    }
  };

  const executeGoLive = async (confirmedQaItems?: string[]) => {
    setMediaError(null);
    setYtEmbedError(null);

    if (session.streamMode === 'external_stream') {
      const candidateRaw = (streamUrlDraft.trim() || session.streamUrl || '').trim();
      if (!candidateRaw) {
        setMediaError('Please paste your YouTube Live broadcast link before clicking Go Live Now.');
        return;
      }
      const validation = validateYouTubeLiveUrl(candidateRaw);
      if (validation.isYouTube && !validation.isEmbeddable) {
        setMediaError(validation.message || 'Please paste a valid YouTube Live video link (youtube.com/live/VIDEO_ID or youtu.be/VIDEO_ID).');
        return;
      }
    }

    setStatusUpdating(true);
    try {
      const normalizedDraft = streamUrlDraft.trim() ? normalizeExternalStreamUrl(streamUrlDraft) : '';
      const nowIso = new Date().toISOString();
      const effectiveChecked = confirmedQaItems && confirmedQaItems.length > 0 ? confirmedQaItems : waitingRoomQaCheckedIds;
      const qaAckPayload: QADeliveryAcknowledgement | undefined =
        effectiveChecked.length > 0
          ? {
              confirmedAt: nowIso,
              confirmedBy: currentUser?.uid || 'host',
              confirmedByName: currentUser?.displayName || 'Instructor',
              mode: 'live_lecture',
              checkedItems: effectiveChecked,
              scopeSummary: hostCurriculumBrief.scopePath,
              missingAdminSpecs: hostCurriculumBrief.completeness.missingAdminSpecs,
            }
          : session.qaDeliveryAck;

      if (session.streamMode === 'external_stream' && normalizedDraft && normalizedDraft !== (session.streamUrl || '')) {
        await educationService.updateLiveLectureStatus(session.id, 'live', {
          streamUrl: normalizedDraft,
          startedAt: nowIso,
          ...(qaAckPayload ? { qaDeliveryAck: qaAckPayload } : {}),
        });
        setLiveSession((prev) =>
          prev
            ? {
                ...prev,
                status: 'live',
                streamUrl: normalizedDraft,
                startedAt: prev.startedAt || nowIso,
                ...(qaAckPayload ? { qaDeliveryAck: qaAckPayload } : {}),
              }
            : prev
        );
        setStreamUrlDraft(normalizedDraft);
      } else {
        if (session.streamMode === 'webrtc_broadcast' && !localStreamRef.current) {
          try {
            await startHostCamera();
          } catch {}
        }
        await educationService.updateLiveLectureStatus(session.id, 'live', {
          startedAt: nowIso,
          ...(qaAckPayload ? { qaDeliveryAck: qaAckPayload } : {}),
        });
        setLiveSession((prev) =>
          prev
            ? {
                ...prev,
                status: 'live',
                startedAt: prev.startedAt || nowIso,
                ...(qaAckPayload ? { qaDeliveryAck: qaAckPayload } : {}),
              }
            : prev
        );
      }
      setShowWaitingRoomPreview(false);
      setPlayerReloadKey((k) => k + 1);
    } catch (err: any) {
      setMediaError(getReadableErrorMessage(err, 'Unable to start live session.'));
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleGoLive = async () => {
    const requiredIds = buildPreLectureQAChecklist({
      mode: 'live_lecture',
      brief: hostCurriculumBrief,
    })
      .filter((i) => i.required)
      .map((i) => i.id);
    const hasConfirmedInSession = Boolean(
      session.qaDeliveryAck?.checkedItems &&
        requiredIds.every((id) => session.qaDeliveryAck!.checkedItems.includes(id))
    );
    const hasConfirmedInRoom = requiredIds.every((id) =>
      waitingRoomQaCheckedIds.includes(id)
    );

    if (!hasConfirmedInSession && !hasConfirmedInRoom) {
      setPreLiveGateOpen(true);
      return;
    }

    await executeGoLive();
  };

  const handleConfirmEndLecture = async () => {
    if (!currentUser) return;
    const rawRec = recordingInput.trim();
    if (rawRec) {
      const recCheck = validateYouTubeLiveUrl(rawRec);
      if (recCheck.isYouTube && !recCheck.isEmbeddable) {
        setMediaError(recCheck.message || 'Please enter an embeddable YouTube replay URL.');
        return;
      }
    }
    setStatusUpdating(true);
    setMediaError(null);
    try {
      const targetLesson = courseLessons.find((l) => l.id === archiveLessonId) || null;
      let targetTopicId: string | undefined;
      let targetTopicTitle: string | undefined;

      if (archiveTopicId === '__custom__') {
        const clean = archiveCustomTopic.trim();
        if (clean) {
          targetTopicTitle = clean.slice(0, 200);
          targetTopicId = `top_${clean.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 60)}`;
        }
      } else if (archiveTopicId) {
        const matchedTopic = archiveAvailableTopics.find((t) => t.id === archiveTopicId);
        if (matchedTopic) {
          targetTopicId = matchedTopic.id;
          targetTopicTitle = matchedTopic.title;
        }
      }

      let targetSubtopicId: string | undefined;
      let targetSubtopicTitle: string | undefined;
      if (archiveSubtopicId === '__custom__') {
        const cleanSub = archiveCustomSubtopic.trim();
        if (cleanSub) {
          targetSubtopicTitle = cleanSub.slice(0, 200);
          targetSubtopicId = `sub_${cleanSub.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 60)}`;
        }
      } else if (archiveSubtopicId) {
        const matchedSub = archiveAvailableSubtopics.find((s) => s.id === archiveSubtopicId);
        if (matchedSub) {
          targetSubtopicId = matchedSub.id;
          targetSubtopicTitle = matchedSub.title;
        }
      }

      const courseObj = courses.find((c) => c.id === session.courseId);
      const result = await educationService.endLiveLectureAndArchiveVideo({
        session,
        recordingUrl: recordingInput.trim() || undefined,
        saveToCourseMaterials: saveToUnitMaterials,
        targetLessonId: archiveLessonId || '',
        targetLessonTitle: targetLesson?.title || (archiveLessonId ? session.lessonTitle : ''),
        targetTopicId: targetTopicId || '',
        targetTopicTitle: targetTopicTitle || '',
        targetSubtopicId: targetSubtopicId || '',
        targetSubtopicTitle: targetSubtopicTitle || '',
        courseMeta: courseObj
          ? {
              title: courseObj.title,
              serviceId: courseObj.serviceId,
              category: courseObj.category,
              subcategoryId: courseObj.subcategoryId,
              subcategory: courseObj.subcategory,
              year: courseObj.year,
              semester: courseObj.semester,
            }
          : undefined,
        actor: {
          uid: currentUser.uid,
          name: currentUser.displayName,
          isAdmin: currentUser.role === 'admin',
        },
      });

      setLiveSession((prev) =>
        prev
          ? {
              ...prev,
              status: 'ended',
              endedAt: new Date().toISOString(),
              recordingUrl: result.recordingUrl,
              archivedMaterialId: result.archivedMaterialId,
              lessonId: archiveLessonId || undefined,
              lessonTitle: targetLesson?.title || (archiveLessonId ? session.lessonTitle : undefined),
              topicId: targetTopicId,
              topicTitle: targetTopicTitle,
            }
          : prev
      );

      if (result.archivedMaterialId) {
        const destLabel = targetTopicTitle
          ? `${targetLesson?.title || session.lessonTitle || 'Module'} → Topic: ${targetTopicTitle}`
          : targetLesson?.title || session.lessonTitle || session.courseTitle;
        setArchiveBanner(`Replay video link saved cleanly inside "${destLabel}" course materials for later viewing.`);
      }

      cleanupAllMediaAndPeers();
      setEndModalOpen(false);
      onSessionEnded?.({
        sessionId: session.id,
        archivedMaterialId: result.archivedMaterialId,
        recordingUrl: result.recordingUrl,
      });
    } catch (err: any) {
      setMediaError(getReadableErrorMessage(err, 'Unable to end live session and archive video.'));
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !msgText.trim() || sendingMsg) return;
    setSendingMsg(true);
    try {
      await educationService.sendLiveLectureMessage(session.id, {
        userId: currentUser.uid,
        senderName: currentUser.displayName,
        senderRole: currentUser.role,
        type: msgType === 'announcement' && !isHost ? 'chat' : msgType,
        text: msgText.trim(),
      });
      setMsgText('');
      if (msgType === 'announcement') setMsgType('chat');
    } catch (err: any) {
      setMediaError(getReadableErrorMessage(err, 'Unable to send classroom message right now.'));
    } finally {
      setSendingMsg(false);
    }
  };

  const handleToggleHand = async () => {
    if (!currentUser) return;
    try {
      await educationService.updateParticipantHandRaised(
        session.id,
        currentUser.uid,
        !(myParticipant?.handRaised)
      );
    } catch (err: any) {
      setMediaError(getReadableErrorMessage(err, 'Unable to update raised-hand status.'));
    }
  };

  const handleRequestFullscreen = () => {
    const el = stageContainerRef.current;
    if (el && el.requestFullscreen) {
      el.requestFullscreen().catch(() => {});
    }
  };

  const externalSource = resolveExternalStreamSource(
    session.status === 'ended' ? session.recordingUrl || session.streamUrl : session.streamUrl
  );
  const draftValidation = validateYouTubeLiveUrl(streamUrlDraft);
  const draftPreviewSource = resolveExternalStreamSource(streamUrlDraft, { autoplay: false });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-1.5 sm:p-4 bg-slate-950/85 backdrop-blur-sm animate-in fade-in">
      <div className="bg-slate-900 border border-slate-700/80 rounded-2xl sm:rounded-3xl w-full max-w-[1680px] 3xl:max-w-[1920px] h-[96dvh] sm:h-[92dvh] max-h-[1080px] shadow-2xl overflow-hidden flex flex-col text-white">
        {/* TOP HEADER BAR */}
        <div className="px-3 sm:px-6 py-2.5 sm:py-3.5 bg-slate-950/90 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 sm:gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                session.status === 'live'
                  ? 'bg-red-600 text-white shadow-lg shadow-red-600/30 animate-pulse'
                  : session.status === 'ended'
                  ? 'bg-slate-800 text-slate-300'
                  : 'bg-blue-600 text-white'
              }`}
            >
              {isYouTubeMode ? <Youtube className="w-5 h-5" /> : <Radio className="w-5 h-5" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                {session.status === 'live' ? (
                  <span className="px-2 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-white animate-ping" />
                    <span>{isYouTubeMode ? 'YOUTUBE LIVE IN APP' : 'LIVE NOW'}</span>
                  </span>
                ) : session.status === 'scheduled' ? (
                  <span className="px-2 py-0.5 rounded-md bg-blue-500/20 text-blue-300 border border-blue-400/30 text-[10px] font-bold uppercase tracking-wider">
                    SCHEDULED LECTURE
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 border border-slate-700 text-[10px] font-bold uppercase tracking-wider">
                    ENDED &bull; REPLAY
                  </span>
                )}
                <span className="text-[11px] font-semibold text-slate-400 min-w-0 wrap-break-word">
                  {session.courseTitle}
                  {session.lessonTitle ? ` • ${session.lessonTitle}` : ''}
                  {session.topicTitle ? ` • ${session.topicTitle}` : ''}
                </span>
              </div>
              <h2 className="text-sm sm:text-base font-bold text-white min-w-0 wrap-break-word mt-0.5">
                {session.title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-emerald-400" />
              <span>{onlineParticipants.length} in room</span>
            </div>

            {raisedHandsCount > 0 && (
              <div className="px-3 py-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-300 text-xs font-bold flex items-center gap-1.5">
                <Hand className="w-3.5 h-3.5" />
                <span>{raisedHandsCount} Hand{raisedHandsCount === 1 ? '' : 's'} Raised</span>
              </div>
            )}

            {isHost && (
              <button
                type="button"
                onClick={() => setShowHostBriefDrawer((v) => !v)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border cursor-pointer transition-colors ${
                  showHostBriefDrawer
                    ? 'bg-amber-500 text-slate-950 border-amber-400'
                    : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border-slate-700'
                }`}
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{showHostBriefDrawer ? 'Hide QA Brief' : 'QA Lesson Brief'}</span>
              </button>
            )}

            {isHost && session.status === 'scheduled' && (
              <button
                type="button"
                disabled={statusUpdating}
                onClick={handleGoLive}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer disabled:opacity-50"
              >
                <Radio className="w-3.5 h-3.5" />
                <span>{statusUpdating ? 'Starting...' : 'Go Live Now'}</span>
              </button>
            )}

            {isHost && session.status === 'live' && (
              <button
                type="button"
                onClick={openEndLectureModal}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <StopCircle className="w-3.5 h-3.5" />
                <span>End Lecture &amp; Save Video</span>
              </button>
            )}

            {isHost && session.status === 'ended' && !session.archivedMaterialId && (
              <button
                type="button"
                onClick={openEndLectureModal}
                className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-md cursor-pointer"
              >
                <FolderCheck className="w-3.5 h-3.5" />
                <span>Save Video to Module/Topic</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                cleanupAllMediaAndPeers();
                onClose();
              }}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
              aria-label="Leave Classroom"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* MAIN WORKSPACE: STAGE + CHAT/PARTICIPANTS */}
        <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-12 overflow-hidden">
          {/* VIDEO / BROADCAST STAGE (LEFT 8 COLS ON DESKTOP/TV, TOP SECTION ON MOBILE/TABLET) */}
          <div className="lg:col-span-8 flex flex-col bg-slate-950 min-h-0 shrink-0 lg:shrink overflow-hidden border-b lg:border-b-0 lg:border-r border-slate-800">
            {mediaError && (
              <div className="m-3">
                <PopupMessageNotice
                  variant="error"
                  message={mediaError}
                  onDismiss={() => setMediaError(null)}
                />
              </div>
            )}

            {archiveBanner && (
              <div className="m-3">
                <PopupMessageNotice
                  variant="success"
                  message={archiveBanner}
                  onDismiss={() => setArchiveBanner(null)}
                />
              </div>
            )}

            {/* Toggleable Host Lesson QA Brief Panel (accessible during scheduled or live delivery) */}
            {isHost && showHostBriefDrawer && (
              <div className="m-3 max-h-72 overflow-y-auto rounded-xl bg-white text-slate-900 p-1">
                <EducatorLectureQualityNotice
                  mode="live_lecture"
                  brief={hostCurriculumBrief}
                  checkedItemIds={waitingRoomQaCheckedIds}
                  onCheckedItemsChange={setWaitingRoomQaCheckedIds}
                  requireConfirmation
                  compact
                  defaultExpandedBrief
                />
              </div>
            )}

            {/* Quick Host YouTube URL Editor Bar */}
            {isHost && session.streamMode === 'external_stream' && editingStreamUrlOpen && (
              <form
                noValidate
                onSubmit={handleSaveStreamUrl}
                className="m-3 p-3 rounded-xl bg-slate-900 border border-slate-700 space-y-2 text-xs"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Youtube className="w-4 h-4 text-red-500 shrink-0" />
                  <input
                    type="text"
                    required
                    value={streamUrlDraft}
                    onChange={(e) => setStreamUrlDraft(e.target.value)}
                    placeholder="https://youtube.com/live/VIDEO_ID or https://youtu.be/VIDEO_ID"
                    className="flex-1 min-w-[220px] px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-600 text-white focus:outline-none focus:border-red-500"
                  />
                  <button
                    type="submit"
                    disabled={savingStreamUrl}
                    className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer disabled:opacity-50"
                  >
                    {savingStreamUrl ? 'Updating...' : 'Apply Stream URL'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingStreamUrlOpen(false)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
                {streamUrlDraft.trim() && draftValidation.message && (
                  <p className={`text-[11px] ${draftValidation.isEmbeddable ? 'text-emerald-400' : 'text-amber-300'}`}>
                    {draftValidation.message}
                  </p>
                )}
              </form>
            )}

            <div
              ref={stageContainerRef}
              className={`relative bg-black overflow-hidden ${
                session.status === 'scheduled'
                  ? 'flex-1 min-h-[240px] max-h-[50dvh] lg:max-h-none flex flex-col overflow-y-auto'
                  : 'w-full aspect-video max-h-[46dvh] lg:max-h-none lg:aspect-auto lg:flex-1 flex items-center justify-center'
              }`}
            >
              {/* SCHEDULED WAITING ROOM */}
              {session.status === 'scheduled' && (() => {
                const latestProbe = getLatestSessionProbe(session.id);
                const monitorSource = session.youtubeChannelUrl || session.streamUrl;
                const studioHref = resolveYouTubeStudioLiveUrl(monitorSource || streamUrlDraft);

                return (
                <div className="p-5 sm:p-8 max-w-xl w-full m-auto text-center space-y-4">
                  <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-red-600/20 border border-red-500/40 text-red-400 flex items-center justify-center mx-auto relative">
                    {session.autoStartOnYouTubeLive ? (
                      <Satellite className="w-7 h-7 sm:w-8 sm:h-8 animate-pulse" />
                    ) : isYouTubeMode ? (
                      <Youtube className="w-7 h-7 sm:w-8 sm:h-8" />
                    ) : (
                      <Clock className="w-7 h-7 sm:w-8 sm:h-8" />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    {session.autoStartOnYouTubeLive ? (
                      <span className="px-3 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40 text-[11px] font-bold inline-flex items-center gap-1.5">
                        <span className="w-2 h-2 rounded-full bg-red-500 animate-ping" />
                        <span>
                          {isHost
                            ? 'Listening for YouTube Studio Broadcast...'
                            : 'Instructor Setting Up in Studio — Auto-Starting Shortly'}
                        </span>
                      </span>
                    ) : (
                      <span className="px-3 py-1 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30 text-[11px] font-bold">
                        {formatCountdownUntil(session.scheduledStart, nowTick)}
                      </span>
                    )}
                    <h3 className="text-lg sm:text-xl font-bold text-white pt-1">
                      {isHost
                        ? session.autoStartOnYouTubeLive
                          ? 'Go Live in YouTube Studio — Sportech Will Start Automatically'
                          : isYouTubeMode
                          ? 'Ready to Broadcast via YouTube Live Inside Sportech'
                          : 'Ready to Start Your Live Studio'
                        : session.autoStartOnYouTubeLive
                        ? 'Instructor Is Setting Up Live Broadcast'
                        : 'Waiting for Instructor to Start Live Broadcast'}
                    </h3>
                    <p className="text-xs text-slate-300 leading-relaxed">
                      {session.autoStartOnYouTubeLive && !isHost
                        ? `Stay right in this classroom — as soon as ${session.instructorName} starts the broadcast on YouTube Studio, your live video will start playing here automatically.`
                        : (
                          <>
                            Scheduled for <strong>{formatScheduledDateTime(session.scheduledStart)}</strong> ({session.durationMinutes} mins) with{' '}
                            <strong>{session.instructorName}</strong>.
                          </>
                        )}
                    </p>
                    {session.description && (
                      <p className="text-xs text-slate-400 pt-1">{session.description}</p>
                    )}
                  </div>

                  {isHost && !showHostBriefDrawer && (
                    <div className="text-left rounded-xl bg-white text-slate-900 p-1">
                      <EducatorLectureQualityNotice
                        mode="live_lecture"
                        brief={hostCurriculumBrief}
                        checkedItemIds={waitingRoomQaCheckedIds}
                        onCheckedItemsChange={setWaitingRoomQaCheckedIds}
                        requireConfirmation
                        compact
                        defaultExpandedBrief={false}
                      />
                    </div>
                  )}

                  {isHost && session.streamMode === 'external_stream' && (
                    <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-700 text-left space-y-3 text-xs">
                      <div className="font-bold text-white flex items-center justify-between gap-2 flex-wrap">
                        <span className="flex items-center gap-1.5">
                          <Satellite className="w-4 h-4 text-red-400" />
                          <span>YouTube Studio Auto-Start Listener</span>
                        </span>
                        <a
                          href={studioHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-bold inline-flex items-center gap-1"
                        >
                          <span>Open YouTube Studio</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      {session.autoStartOnYouTubeLive && (
                        <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-400/30 text-[11px] text-amber-200 flex items-center justify-between gap-2 flex-wrap">
                          <span className="flex-1 min-w-[180px]">
                            {!monitorSource
                              ? 'Paste your YouTube Channel (@handle or /channel/UC...) or Studio Share URL below to start listening.'
                              : latestProbe?.isUpcoming
                              ? `Detected upcoming broadcast (${latestProbe.videoId}) — waiting for you to click Go Live in YouTube Studio.`
                              : latestProbe?.status === 'error'
                              ? `Listener notice: ${latestProbe.error}`
                              : `Listening to ${monitorSource} every 6s — head to YouTube Studio and click Go Live.`}
                          </span>
                          {monitorSource && (
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => triggerImmediateYouTubeLiveCheck(session.id)}
                                className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCw className="w-3 h-3" />
                                <span>Check Now</span>
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await educationService.updateLiveLectureStatus(session.id, 'scheduled', {
                                      autoStartOnYouTubeLive: false,
                                    });
                                    setLiveSession((prev) =>
                                      prev ? { ...prev, autoStartOnYouTubeLive: false } : prev
                                    );
                                  } catch (err: any) {
                                    setMediaError(getReadableErrorMessage(err, 'Unable to pause YouTube listening.'));
                                  }
                                }}
                                className="px-2.5 py-1 rounded-lg bg-slate-800/80 hover:bg-slate-700 border border-slate-600 text-slate-300 text-[11px] font-semibold cursor-pointer"
                              >
                                Pause
                              </button>
                            </div>
                          )}
                        </div>
                      )}

                      <p className="text-[11px] text-slate-300 leading-relaxed">
                        Set up your stream in YouTube Studio (Public or Unlisted with Allow Embedding enabled). Once your live starts there, this classroom switches to <strong>LIVE</strong> automatically—or paste the link below to start immediately.
                      </p>

                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={streamUrlDraft}
                          onChange={(e) => setStreamUrlDraft(e.target.value)}
                          placeholder="https://youtube.com/@Channel or https://youtube.com/live/VIDEO_ID"
                          className="flex-1 px-3 py-2 rounded-xl bg-slate-800 border border-slate-600 text-white text-xs focus:outline-none focus:border-red-500"
                        />
                        {isMonitorableYouTubeSource(streamUrlDraft) && !extractYouTubeVideoId(streamUrlDraft) ? (
                          <button
                            type="button"
                            onClick={() => void handleSaveStreamUrl()}
                            disabled={savingStreamUrl || !streamUrlDraft.trim()}
                            className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg cursor-pointer disabled:opacity-50"
                          >
                            <Satellite className="w-4 h-4" />
                            <span>{savingStreamUrl ? 'Saving...' : 'Listen to Channel'}</span>
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handleGoLive}
                            disabled={statusUpdating || !streamUrlDraft.trim()}
                            className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-lg cursor-pointer disabled:opacity-50"
                          >
                            <Radio className="w-4 h-4" />
                            <span>Go Live Now</span>
                          </button>
                        )}
                      </div>

                      {streamUrlDraft.trim() && (
                        <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                          <span className={`text-[11px] font-medium ${
                            draftValidation.isEmbeddable || isMonitorableYouTubeSource(streamUrlDraft)
                              ? 'text-emerald-400'
                              : 'text-amber-300'
                          }`}>
                            {isMonitorableYouTubeSource(streamUrlDraft) && !extractYouTubeVideoId(streamUrlDraft)
                              ? 'Channel URL valid for background YouTube Studio Auto-Start listening.'
                              : draftValidation.message}
                          </span>
                          {draftPreviewSource.kind === 'iframe' && (
                            <button
                              type="button"
                              onClick={() => setShowWaitingRoomPreview((v) => !v)}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-200 text-[11px] font-semibold cursor-pointer"
                            >
                              {showWaitingRoomPreview ? 'Hide Embed Preview' : 'Test Embed in App'}
                            </button>
                          )}
                        </div>
                      )}

                      {showWaitingRoomPreview && draftPreviewSource.kind === 'iframe' && (
                        <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-700 bg-black">
                          <iframe
                            key={`preview-${draftPreviewSource.src}-${playerReloadKey}`}
                            src={draftPreviewSource.src}
                            title="YouTube Live Embed Test Preview"
                            className="w-full h-full border-0"
                            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                            referrerPolicy="strict-origin-when-cross-origin"
                            allowFullScreen
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {isHost && session.streamMode === 'webrtc_broadcast' && (
                    <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
                      <button
                        type="button"
                        onClick={startHostCamera}
                        className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Video className="w-4 h-4 text-blue-400" />
                        <span>Test Camera &amp; Mic</span>
                      </button>
                      <button
                        type="button"
                        onClick={startHostScreenShare}
                        className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <MonitorUp className="w-4 h-4 text-emerald-400" />
                        <span>Preview Screen Share</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleGoLive}
                        disabled={statusUpdating}
                        className="px-5 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-lg cursor-pointer"
                      >
                        <Radio className="w-4 h-4" />
                        <span>Go Live Now</span>
                      </button>
                    </div>
                  )}

                  {localStream && (
                    <div className="mt-4 rounded-2xl overflow-hidden border border-slate-700 max-w-sm mx-auto">
                      <video ref={localVideoRef} autoPlay muted playsInline className="w-full h-44 object-cover bg-slate-900" />
                    </div>
                  )}
                </div>
                );
              })()}

              {/* ENDED STATE: SHOW RECORDING OR SUMMARY */}
              {session.status === 'ended' && (
                (session.recordingUrl || session.streamUrl) && externalSource.kind !== 'none' ? (
                  externalSource.kind === 'video' ? (
                    <video src={externalSource.src} controls {...playerGuard(canDownload)} className="w-full h-full object-contain bg-black" />
                  ) : (
                    <div className="relative w-full h-full">
                      <iframe
                        ref={stageIframeRef}
                        key={`ended-${externalSource.src}-${playerReloadKey}`}
                        src={externalSource.src}
                        title={`${session.title} Recording`}
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        referrerPolicy="strict-origin-when-cross-origin"
                        allowFullScreen
                        onLoad={() => {
                          if (externalSource.isYouTube && stageIframeRef.current?.contentWindow) {
                            const targetOrigin = resolveTrustedEmbedTargetOrigin(externalSource.src) || 'https://www.youtube.com';
                            stageIframeRef.current.contentWindow.postMessage(
                              JSON.stringify({ event: 'listening', id: 'sportech-yt-stage' }),
                              targetOrigin
                            );
                          }
                        }}
                      />
                      {ytEmbedError && (
                        <div className="absolute inset-0 bg-slate-950/90 flex items-center justify-center p-6">
                          <div className="max-w-md text-center space-y-3">
                            <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
                            <p className="text-xs text-slate-200 leading-relaxed">{ytEmbedError}</p>
                            <div className="flex items-center justify-center gap-2 flex-wrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setYtEmbedError(null);
                                  setPlayerReloadKey((k) => k + 1);
                                }}
                                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                              >
                                <RotateCw className="w-3.5 h-3.5" />
                                <span>Reload Player</span>
                              </button>
                              {sanitizeSafeHref(externalSource.watchUrl) && (
                                <a
                                  href={sanitizeSafeHref(externalSource.watchUrl)}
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
                  )
                ) : externalSource.isUnembeddableYouTube ? (
                  <div className="p-6 text-center space-y-3 max-w-md">
                    <Youtube className="w-10 h-10 text-amber-400 mx-auto" />
                    <h3 className="text-base font-bold text-white">YouTube Link Needs Video ID to Embed</h3>
                    <p className="text-xs text-slate-300 leading-relaxed">{externalSource.warning}</p>
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => setEditingStreamUrlOpen(true)}
                          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Update Replay URL
                        </button>
                      )}
                      {externalSource.watchUrl && (
                        <a
                          href={externalSource.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <span>Open on YouTube</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-8 text-center space-y-3 max-w-md">
                    <div className="w-14 h-14 rounded-2xl bg-slate-800 text-emerald-400 flex items-center justify-center mx-auto border border-slate-700">
                      <CheckCircle2 className="w-7 h-7" />
                    </div>
                    <h3 className="text-lg font-bold text-white">
                      Live Lecture Has Ended
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      Thank you for attending <strong>{session.title}</strong> with {session.instructorName}. Chat &amp; Q&amp;A transcripts remain visible on the right panel.
                    </p>
                  </div>
                )
              )}

              {/* LIVE STATE: MODE-SPECIFIC PLAYER */}
              {session.status === 'live' && session.streamMode === 'webrtc_broadcast' && (
                isHost ? (
                  localStream ? (
                    <video
                      ref={localVideoRef}
                      autoPlay
                      muted
                      playsInline
                      className="w-full h-full object-contain bg-black"
                    />
                  ) : (
                    <div className="p-8 text-center space-y-4 max-w-md">
                      <div className="w-14 h-14 rounded-2xl bg-red-600/20 border border-red-500/40 text-red-400 flex items-center justify-center mx-auto">
                        <Video className="w-7 h-7" />
                      </div>
                      <h3 className="text-base font-bold text-white">
                        You Are Live — Start Camera or Screen Share
                      </h3>
                      <p className="text-xs text-slate-300 leading-relaxed">
                        Activate your camera/microphone or share your screen below to stream directly to joined learners in real time.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2.5">
                        <button
                          type="button"
                          onClick={startHostCamera}
                          className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <Video className="w-4 h-4" />
                          <span>Start Camera &amp; Mic</span>
                        </button>
                        <button
                          type="button"
                          onClick={startHostScreenShare}
                          className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                        >
                          <MonitorUp className="w-4 h-4" />
                          <span>Share Screen</span>
                        </button>
                      </div>
                    </div>
                  )
                ) : remoteStream ? (
                  <video
                    ref={remoteVideoRef}
                    autoPlay
                    muted={viewerMuted}
                    playsInline
                    className="w-full h-full object-contain bg-black"
                  />
                ) : (
                  <div className="p-8 text-center space-y-3 max-w-md">
                    <div className="w-14 h-14 rounded-2xl bg-blue-600/20 border border-blue-500/40 text-blue-400 flex items-center justify-center mx-auto">
                      <Wifi className="w-7 h-7 animate-pulse" />
                    </div>
                    <h3 className="text-base font-bold text-white">
                      {rtcState === 'connecting'
                        ? 'Connecting to Instructor Live Feed...'
                        : 'Waiting for Instructor Video Stream'}
                    </h3>
                    <p className="text-xs text-slate-400 leading-relaxed">
                      The session is live. As soon as {session.instructorName} enables their camera or screen share, the live video stream will appear here automatically.
                    </p>
                    <button
                      type="button"
                      onClick={() => setViewerEpoch(Date.now())}
                      className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>Reconnect Stream</span>
                    </button>
                  </div>
                )
              )}

              {session.status === 'live' && session.streamMode === 'jitsi_room' && (
                <iframe
                  src={buildJitsiEmbedUrl(session, currentUser?.displayName || 'Sportech Member')}
                  title={`Interactive Video Room: ${session.title}`}
                  className="w-full h-full border-0"
                  allow="camera; microphone; display-capture; autoplay"
                  referrerPolicy="strict-origin-when-cross-origin"
                  allowFullScreen
                />
              )}

              {session.status === 'live' && session.streamMode === 'external_stream' && (
                externalSource.kind === 'video' ? (
                  <video
                    src={externalSource.src}
                    controls
                    {...playerGuard(canDownload)}
                    autoPlay
                    playsInline
                    className="w-full h-full object-contain bg-black"
                  />
                ) : externalSource.kind === 'iframe' ? (
                  <div className="relative w-full h-full">
                    <iframe
                      ref={stageIframeRef}
                      key={`live-${externalSource.src}-${playerReloadKey}`}
                      src={externalSource.src}
                      title={session.title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      referrerPolicy="strict-origin-when-cross-origin"
                      allowFullScreen
                      onLoad={() => {
                        if (externalSource.isYouTube && stageIframeRef.current?.contentWindow) {
                          const targetOrigin = resolveTrustedEmbedTargetOrigin(externalSource.src) || 'https://www.youtube.com';
                          stageIframeRef.current.contentWindow.postMessage(
                            JSON.stringify({ event: 'listening', id: 'sportech-yt-stage' }),
                            targetOrigin
                          );
                        }
                      }}
                    />
                    {ytEmbedError && (
                      <div className="absolute inset-0 bg-slate-950/90 flex items-center justify-center p-6">
                        <div className="max-w-md text-center space-y-3">
                          <AlertCircle className="w-8 h-8 text-amber-400 mx-auto" />
                          <p className="text-xs text-slate-200 leading-relaxed">{ytEmbedError}</p>
                          <div className="flex items-center justify-center gap-2 flex-wrap">
                            <button
                              type="button"
                              onClick={() => {
                                setYtEmbedError(null);
                                setPlayerReloadKey((k) => k + 1);
                              }}
                              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                            >
                              <RotateCw className="w-3.5 h-3.5" />
                              <span>Reload Player</span>
                            </button>
                            {isHost && (
                              <button
                                type="button"
                                onClick={() => setEditingStreamUrlOpen(true)}
                                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                              >
                                Update YouTube URL
                              </button>
                            )}
                            {sanitizeSafeHref(externalSource.watchUrl) && (
                              <a
                                href={sanitizeSafeHref(externalSource.watchUrl)}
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
                ) : externalSource.isUnembeddableYouTube ? (
                  <div className="p-6 text-center space-y-3 max-w-md">
                    <Youtube className="w-10 h-10 text-amber-400 mx-auto" />
                    <p className="text-sm font-bold text-white">YouTube Link Cannot Be Framed Directly</p>
                    <p className="text-xs text-slate-300 leading-relaxed">{externalSource.warning}</p>
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => setEditingStreamUrlOpen(true)}
                          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold cursor-pointer"
                        >
                          Paste Embeddable YouTube URL
                        </button>
                      )}
                      {externalSource.watchUrl && (
                        <a
                          href={externalSource.watchUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                        >
                          <span>Open Broadcast on YouTube</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="p-8 text-center space-y-2 max-w-md">
                    <Youtube className="w-10 h-10 text-red-500 mx-auto" />
                    <p className="text-sm font-bold text-white">No YouTube Live URL Configured Yet</p>
                    <p className="text-xs text-slate-400">
                      {isHost
                        ? 'Click "Update YouTube URL" below to paste your YouTube Live broadcast link.'
                        : 'Instructor has not provided the YouTube Live URL for this live session yet.'}
                    </p>
                  </div>
                )
              )}

              {/* PINNED HOST ANNOUNCEMENT OVERLAY */}
              {pinnedAnnouncement && (
                <div className="absolute top-3 left-3 right-3 bg-indigo-950/90 border border-indigo-400/50 rounded-xl px-3.5 py-2 flex items-center justify-between gap-3 shadow-lg backdrop-blur-md">
                  <div className="flex items-center gap-2 min-w-0 text-xs">
                    <Megaphone className="w-4 h-4 text-amber-300 shrink-0" />
                    <span className="font-bold text-amber-200 shrink-0">Pinned:</span>
                    <span className="text-white min-w-0 wrap-break-word">{pinnedAnnouncement.text}</span>
                  </div>
                  {isHost && (
                    <button
                      type="button"
                      onClick={() =>
                        educationService.updateLiveLectureMessage(session.id, pinnedAnnouncement.id, {
                          isPinned: false,
                        })
                      }
                      className="text-[10px] text-slate-300 hover:text-white shrink-0 cursor-pointer"
                    >
                      Unpin
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* STAGE BOTTOM CONTROL BAR */}
            <div className="px-4 py-3 bg-slate-900 border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2 flex-wrap">
                {isHost && session.streamMode === 'external_stream' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setEditingStreamUrlOpen((v) => !v)}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-red-400" />
                      <span>Update YouTube URL</span>
                    </button>
                    <a
                      href="https://studio.youtube.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-xl bg-red-600/20 hover:bg-red-600/30 border border-red-500/40 text-red-200 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <Youtube className="w-3.5 h-3.5 text-red-400" />
                      <span>YouTube Studio</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </>
                )}

                {session.streamMode === 'external_stream' && (session.status === 'live' || session.status === 'ended') && externalSource.kind === 'iframe' && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setYtEmbedError(null);
                        setPlayerReloadKey((k) => k + 1);
                      }}
                      className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      title="Reload YouTube player stream"
                    >
                      <RotateCw className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Reload Stream</span>
                    </button>
                    {externalSource.watchUrl && (
                      <a
                        href={externalSource.watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
                        title="Open video on YouTube if embedding is restricted"
                      >
                        <ExternalLink className="w-3.5 h-3.5 text-red-400" />
                        <span>Open on YouTube</span>
                      </a>
                    )}
                  </>
                )}

                {session.archivedMaterialId && (
                  <span className="px-3 py-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-[11px] font-bold flex items-center gap-1.5">
                    <FolderCheck className="w-3.5 h-3.5" />
                    <span>
                      Saved in {session.topicTitle ? `Topic: ${session.topicTitle}` : session.lessonTitle || 'Course Materials'}
                    </span>
                  </span>
                )}

                {isHost && session.streamMode === 'webrtc_broadcast' && (
                  <>
                    <button
                      type="button"
                      onClick={localStream ? toggleHostMic : startHostCamera}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        localStream && !isMicEnabled
                          ? 'bg-red-600/90 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                      }`}
                    >
                      {localStream && !isMicEnabled ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5 text-emerald-400" />}
                      <span>{localStream ? (isMicEnabled ? 'Mute Mic' : 'Unmute Mic') : 'Start Mic/Cam'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={localStream ? toggleHostCamera : startHostCamera}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        localStream && !isCameraEnabled
                          ? 'bg-red-600/90 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                      }`}
                    >
                      {localStream && !isCameraEnabled ? <VideoOff className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5 text-blue-400" />}
                      <span>{localStream ? (isCameraEnabled ? 'Camera On' : 'Camera Off') : 'Enable Camera'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={isScreenSharing ? startHostCamera : startHostScreenShare}
                      className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition-colors ${
                        isScreenSharing
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700'
                      }`}
                    >
                      <MonitorUp className="w-3.5 h-3.5" />
                      <span>{isScreenSharing ? 'Switch to Camera' : 'Share Screen'}</span>
                    </button>
                  </>
                )}

                {!isHost && session.streamMode === 'webrtc_broadcast' && remoteStream && (
                  <button
                    type="button"
                    onClick={() => setViewerMuted((m) => !m)}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    {viewerMuted ? <VolumeX className="w-3.5 h-3.5 text-red-400" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                    <span>{viewerMuted ? 'Unmute Audio' : 'Mute Audio'}</span>
                  </button>
                )}

                {session.streamMode === 'jitsi_room' && (
                  <a
                    href={buildJitsiEmbedUrl(session, currentUser?.displayName || 'Sportech Member')}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
                    <span>Open Room in New Tab</span>
                  </a>
                )}
              </div>

              <div className="flex items-center gap-2">
                {currentUser && !isHost && (
                  <button
                    type="button"
                    onClick={handleToggleHand}
                    className={`px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer ${
                      myParticipant?.handRaised
                        ? 'bg-amber-500 text-slate-950 shadow-md'
                        : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700'
                    }`}
                  >
                    <Hand className="w-3.5 h-3.5" />
                    <span>{myParticipant?.handRaised ? 'Lower My Hand' : 'Raise Hand'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleRequestFullscreen}
                  className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
                  title="Fullscreen Stage"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* RIGHT SIDEBAR: LIVE CHAT / Q&A + PARTICIPANTS (4 COLS ON DESKTOP/TV, FLEX-1 ON MOBILE/TABLET) */}
          <div className="lg:col-span-4 flex-1 lg:flex-initial flex flex-col bg-slate-900 min-h-[200px] overflow-hidden">
            {/* Switcher Tabs */}
            <div className="p-2.5 bg-slate-950/60 border-b border-slate-800 flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setSideTab('chat')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  sideTab === 'chat'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>Live Chat &amp; Q&amp;A ({messages.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setSideTab('participants')}
                className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                  sideTab === 'participants'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span>Participants ({onlineParticipants.length})</span>
              </button>
            </div>

            {sideTab === 'chat' ? (
              <>
                {/* Filter Pill Row */}
                <div className="px-3 py-2 border-b border-slate-800 flex items-center justify-between text-[11px] shrink-0">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setChatFilter('all')}
                      className={`px-2.5 py-1 rounded-lg font-semibold cursor-pointer ${
                        chatFilter === 'all' ? 'bg-slate-800 text-white' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      All Messages
                    </button>
                    <button
                      type="button"
                      onClick={() => setChatFilter('questions')}
                      className={`px-2.5 py-1 rounded-lg font-semibold flex items-center gap-1 cursor-pointer ${
                        chatFilter === 'questions' ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      <HelpCircle className="w-3 h-3" />
                      <span>Questions ({messages.filter((m) => m.type === 'question').length})</span>
                    </button>
                  </div>
                </div>

                {/* Messages Feed */}
                <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
                  {visibleMessages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 space-y-1">
                      <MessageSquare className="w-7 h-7 mx-auto text-slate-600" />
                      <p className="font-semibold text-slate-400">No messages yet</p>
                      <p>Ask a question or greet your instructor and classmates below.</p>
                    </div>
                  ) : (
                    visibleMessages.map((m) => {
                      const isQuestion = m.type === 'question';
                      const isAnnouncement = m.type === 'announcement';
                      const isStaffSender = m.senderRole === 'admin' || m.senderRole === 'educator';
                      return (
                        <div
                          key={m.id}
                          className={`p-2.5 rounded-xl border text-xs space-y-1 ${
                            isAnnouncement
                              ? 'bg-indigo-950/60 border-indigo-500/40'
                              : isQuestion
                              ? 'bg-amber-950/30 border-amber-500/30'
                              : 'bg-slate-800/70 border-slate-700/60'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-bold text-white min-w-0 wrap-break-word">{m.senderName}</span>
                              {isStaffSender && (
                                <span className="px-1.5 py-0.2 rounded text-[9px] font-bold uppercase bg-blue-500/20 text-blue-300 border border-blue-400/30">
                                  {m.senderRole === 'admin' ? 'Admin' : 'Instructor'}
                                </span>
                              )}
                              {isQuestion && (
                                <span
                                  className={`px-1.5 py-0.2 rounded text-[9px] font-bold uppercase ${
                                    m.isAnswered
                                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                                      : 'bg-amber-500/20 text-amber-300 border border-amber-400/30'
                                  }`}
                                >
                                  {m.isAnswered ? 'Answered' : 'Question'}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1 shrink-0">
                              {isHost && isQuestion && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    educationService
                                      .updateLiveLectureMessage(session.id, m.id, {
                                        isAnswered: !m.isAnswered,
                                      })
                                      .catch((err: any) =>
                                        setMediaError(getReadableErrorMessage(err, 'Unable to update question status.'))
                                      )
                                  }
                                  className="p-1 rounded hover:bg-slate-700 text-emerald-400 cursor-pointer"
                                  title={m.isAnswered ? 'Unmark Answered' : 'Mark Answered'}
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {isHost && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    educationService
                                      .updateLiveLectureMessage(session.id, m.id, {
                                        isPinned: !m.isPinned,
                                      })
                                      .catch((err: any) =>
                                        setMediaError(getReadableErrorMessage(err, 'Unable to update pinned message.'))
                                      )
                                  }
                                  className={`p-1 rounded hover:bg-slate-700 cursor-pointer ${
                                    m.isPinned ? 'text-amber-300' : 'text-slate-400'
                                  }`}
                                  title={m.isPinned ? 'Unpin' : 'Pin to Stage'}
                                >
                                  <Pin className="w-3.5 h-3.5" />
                                </button>
                              )}
                              {(isHost || m.userId === currentUser?.uid) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    educationService
                                      .deleteLiveLectureMessage(session.id, m.id)
                                      .catch((err: any) =>
                                        setMediaError(getReadableErrorMessage(err, 'Unable to delete message.'))
                                      )
                                  }
                                  className="p-1 rounded hover:bg-slate-700 text-slate-400 hover:text-red-400 cursor-pointer"
                                  title="Delete message"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          </div>

                          <p className="text-slate-200 leading-relaxed wrap-break-word">{m.text}</p>
                        </div>
                      );
                    })
                  )}
                  <div ref={chatEndRef} />
                </div>

                {/* Chat Composer */}
                {currentUser && !mayChat && <ChildLimitNote about="chat" className="m-3 shrink-0" />}
                {currentUser && mayChat && (
                  <form onSubmit={handleSendMessage} className="p-3 bg-slate-950/80 border-t border-slate-800 space-y-2 shrink-0">
                    <div className="flex items-center gap-1.5 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setMsgType('chat')}
                        className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                          msgType === 'chat' ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        Chat
                      </button>
                      <button
                        type="button"
                        onClick={() => setMsgType('question')}
                        className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                          msgType === 'question' ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        Ask Question
                      </button>
                      {isHost && (
                        <button
                          type="button"
                          onClick={() => setMsgType('announcement')}
                          className={`px-2 py-1 rounded-lg font-bold cursor-pointer ${
                            msgType === 'announcement' ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400'
                          }`}
                        >
                          Announcement
                        </button>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={msgText}
                        onChange={(e) => setMsgText(e.target.value)}
                        placeholder={
                          msgType === 'question'
                            ? 'Ask a question for the lecturer...'
                            : msgType === 'announcement'
                            ? 'Broadcast announcement to class...'
                            : 'Send a live chat message...'
                        }
                        className="flex-1 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs text-white placeholder-slate-400 focus:outline-none focus:border-blue-500"
                      />
                      <button
                        type="submit"
                        disabled={!msgText.trim() || sendingMsg}
                        className="p-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white disabled:opacity-40 cursor-pointer shrink-0"
                        aria-label="Send Message"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </div>
                  </form>
                )}
              </>
            ) : (
              /* PARTICIPANTS LIST & RAISED HANDS */
              <div className="flex-1 overflow-y-auto p-3.5 space-y-2">
                {onlineParticipants.length === 0 ? (
                  <div className="py-12 text-center text-xs text-slate-500">
                    Waiting for participants to connect...
                  </div>
                ) : (
                  onlineParticipants.map((p) => (
                    <div
                      key={p.userId}
                      className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 text-xs ${
                        p.handRaised
                          ? 'bg-amber-500/15 border-amber-400/40'
                          : 'bg-slate-800/60 border-slate-700/60'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-white min-w-0 wrap-break-word">
                            {p.displayName}
                            {p.userId === currentUser?.uid ? ' (You)' : ''}
                          </div>
                          <div className="text-[10px] text-slate-400 uppercase font-bold">
                            {p.role === 'admin' ? 'Administrator' : p.role === 'educator' ? 'Instructor' : 'Learner'}
                          </div>
                        </div>
                      </div>

                      {p.handRaised && (
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="px-2 py-0.5 rounded-md bg-amber-500 text-slate-950 text-[10px] font-bold flex items-center gap-1">
                            <Hand className="w-3 h-3" />
                            <span>Hand Raised</span>
                          </span>
                          {isHost && (
                            <button
                              type="button"
                              onClick={() =>
                                educationService
                                  .updateParticipantHandRaised(session.id, p.userId, false)
                                  .catch((err: any) =>
                                    setMediaError(getReadableErrorMessage(err, 'Unable to lower participant hand.'))
                                  )
                              }
                              className="px-2 py-0.5 rounded-md bg-slate-700 hover:bg-slate-600 text-[10px] text-slate-200 cursor-pointer"
                            >
                              Lower
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* HOST END LECTURE + ARCHIVE YOUTUBE VIDEO TO UNIT / TOPIC MODAL */}
      {endModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-slate-950/75 overflow-y-auto">
          <div className="bg-white text-slate-900 rounded-2xl max-w-lg w-full p-5 sm:p-6 space-y-4 shadow-2xl border border-slate-200 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Power className="w-5 h-5 text-red-600" />
                <h3 className="font-bold text-base">
                  {session.status === 'ended' ? 'Save Lecture Replay to Course Materials' : 'End Live Lecture & Archive Video'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEndModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed">
              Your YouTube Live broadcast becomes a permanent replay video at the same link. Confirm the video link and destination Module/Topic below so it stays structured inside the course materials for students to watch anytime.
            </p>

            <div>
              <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                YouTube Replay / Recording URL
              </label>
              <input
                type="text"
                value={recordingInput}
                onChange={(e) => setRecordingInput(e.target.value)}
                placeholder="https://youtube.com/live/VIDEO_ID or https://youtu.be/VIDEO_ID"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-blue-600"
              />
            </div>

            <label className="flex items-start gap-2.5 p-3 rounded-xl bg-emerald-50 border border-emerald-200 cursor-pointer">
              <input
                type="checkbox"
                checked={saveToUnitMaterials}
                onChange={(e) => setSaveToUnitMaterials(e.target.checked)}
                className="mt-0.5 rounded border-emerald-400 text-emerald-600 focus:ring-emerald-500"
              />
              <div className="text-xs">
                <div className="font-bold text-emerald-950">
                  Save video link inside Module &amp; Topic Materials
                </div>
                <div className="text-[11px] text-emerald-800">
                  Publishes "{session.title} (Recorded Live Lecture)" in the Course Learning Room &amp; Topic tab.
                </div>
              </div>
            </label>

            {saveToUnitMaterials && (
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Target Module
                  </label>
                  <select
                    value={archiveLessonId}
                    onChange={(e) => {
                      setArchiveLessonId(e.target.value);
                      setArchiveTopicId('');
                      setArchiveCustomTopic('');
                    }}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-blue-600"
                  >
                    <option value="">General Course Materials ({session.courseTitle})</option>
                    <ModuleUnitOptions units={courseLessons} course={hostCourseObj} />
                  </select>
                </div>

                {archiveLessonId && (
                  <div className="space-y-2">
                    <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-700">
                      <Layers className="w-3.5 h-3.5 text-purple-600" />
                      <span>Target Topic inside Module</span>
                    </label>
                    <select
                      value={archiveTopicId}
                      onChange={(e) => {
                        setArchiveTopicId(e.target.value);
                        if (e.target.value !== '__custom__') setArchiveCustomTopic('');
                        setArchiveSubtopicId('');
                        setArchiveCustomSubtopic('');
                      }}
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-purple-600"
                    >
                      <option value="">General Module Video (No specific sub-topic)</option>
                      {archiveAvailableTopics.map((tp) => (
                        <option key={tp.id} value={tp.id}>
                          {tp.title}
                        </option>
                      ))}
                      <option value="__custom__">+ Enter Custom / New Topic Name...</option>
                    </select>

                    {archiveTopicId === '__custom__' && (
                      <input
                        type="text"
                        value={archiveCustomTopic}
                        onChange={(e) => setArchiveCustomTopic(e.target.value)}
                        placeholder="Enter topic name..."
                        className="w-full px-3 py-2 rounded-xl border border-purple-300 bg-white text-slate-900 focus:outline-none focus:border-purple-600"
                      />
                    )}

                    {archiveTopicId && (
                      <div className="space-y-1.5 pt-1">
                        <label className="block text-[11px] font-semibold text-slate-700">
                          Target Subtopic (Optional)
                        </label>
                        <select
                          value={archiveSubtopicId}
                          onChange={(e) => {
                            setArchiveSubtopicId(e.target.value);
                            if (e.target.value !== '__custom__') setArchiveCustomSubtopic('');
                          }}
                          className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-slate-900 focus:outline-none focus:border-purple-600"
                        >
                          <option value="">Entire Topic (All Subtopics)</option>
                          {archiveAvailableSubtopics.map((sub) => (
                            <option key={sub.id} value={sub.id}>
                              {sub.title}
                            </option>
                          ))}
                          <option value="__custom__">+ Enter Custom Subtopic...</option>
                        </select>
                        {archiveSubtopicId === '__custom__' && (
                          <input
                            type="text"
                            value={archiveCustomSubtopic}
                            onChange={(e) => setArchiveCustomSubtopic(e.target.value)}
                            placeholder="Enter subtopic title..."
                            className="w-full px-3 py-2 rounded-xl border border-purple-300 bg-white text-slate-900 focus:outline-none focus:border-purple-600"
                          />
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEndModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={statusUpdating}
                onClick={handleConfirmEndLecture}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <FolderCheck className="w-3.5 h-3.5" />
                <span>
                  {statusUpdating
                    ? 'Saving & Ending...'
                    : session.status === 'ended'
                    ? 'Save Video to Module/Topic'
                    : saveToUnitMaterials && recordingInput.trim()
                    ? 'End Lecture & Archive Video'
                    : 'End Live Session'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PRE-BROADCAST QUALITY GATE MODAL BEFORE TRANSITIONING TO LIVE */}
      <PreBroadcastQANotificationModal
        isOpen={preLiveGateOpen}
        title="Confirm Lesson Outcomes & QA Readiness Before Going Live"
        subtitle={`Verify that this live lecture matches "${hostCurriculumBrief.scopePath}" specifications.`}
        brief={hostCurriculumBrief}
        confirmLabel="Confirm QA & Start Live Lecture"
        submitting={statusUpdating}
        onConfirm={async (checkedIds) => {
          setWaitingRoomQaCheckedIds(checkedIds);
          setPreLiveGateOpen(false);
          await executeGoLive(checkedIds);
        }}
        onCancel={() => setPreLiveGateOpen(false)}
      />
    </div>
  );
};
